"""Execution engine and human-in-the-loop approval service backed by Supabase."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import AppError
from app.db.base import utc_now
from app.models.execution import (
    Approval,
    ExecutionLog,
    ExecutionStep,
    WorkflowExecution,
)
from app.models.identity import User
from app.models.system import Notification
from app.models.workflow import Workflow
from app.repositories import user_repository, workflow_repository
from app.services import agent_client, workspace_service
from app.schemas.portal import (
    ApprovalDecisionRequest,
    ApprovalDecisionResponse,
    ApprovalRequestResponse,
    ExecutionLogResponse,
    ExecutionStepResponse,
    StartExecutionRequest,
    WorkflowExecutionResponse,
)


def _parse_uuid(raw_id: str, *, label: str = "resource") -> UUID:
    try:
        return UUID(raw_id)
    except ValueError as exc:
        raise AppError(
            code="NOT_FOUND",
            message=f"{label.capitalize()} not found.",
            status_code=404,
        ) from exc


def _duration_ms(started_at: datetime | None, ended_at: datetime | None) -> int | None:
    if not started_at or not ended_at:
        return None
    return max(0, int((ended_at - started_at).total_seconds() * 1000))


def serialize_execution(
    execution: WorkflowExecution, *, workflow_name: str
) -> WorkflowExecutionResponse:
    pending_approval = next(
        (a for a in execution.approvals if a.status == "pending"),
        None,
    )
    return WorkflowExecutionResponse(
        id=str(execution.id),
        workflowId=str(execution.workflow_id),
        workflowName=workflow_name,
        userId=str(execution.user_id),
        status=execution.status,  # type: ignore[arg-type]
        startedAt=execution.started_at.isoformat(),
        endedAt=execution.ended_at.isoformat() if execution.ended_at else None,
        durationMs=execution.duration_ms,
        progressPercent=execution.progress_percent,
        currentStepId=str(execution.current_step_id) if execution.current_step_id else None,
        triggerSource=execution.trigger_source,  # type: ignore[arg-type]
        inputs=execution.inputs or {},
        selectedResourceIds=execution.selected_resource_ids or [],
        steps=[
            ExecutionStepResponse(
                id=str(s.id),
                order=s.step_order,
                title=s.title,
                description=s.description,
                status=s.status,  # type: ignore[arg-type]
                startedAt=s.started_at.isoformat() if s.started_at else None,
                completedAt=s.completed_at.isoformat() if s.completed_at else None,
                durationMs=s.duration_ms,
                requiresApproval=s.requires_approval,
                isDestructive=s.is_destructive,
                errorMessage=s.error_message,
                recoveryNote=s.recovery_note,
                adaptationApplied=s.adaptation_applied,
                outputSummary=s.output_summary,
            )
            for s in sorted(execution.steps, key=lambda x: x.step_order)
        ],
        logs=[
            ExecutionLogResponse(
                id=str(log.id),
                timestamp=log.created_at.isoformat(),
                level=log.level,  # type: ignore[arg-type]
                stepId=str(log.step_id) if log.step_id else None,
                message=log.message,
                details=log.details,
            )
            for log in sorted(execution.logs, key=lambda x: x.created_at)
        ],
        outputSummary=execution.output_summary,
        errorMessage=execution.error_message,
        generatedFiles=execution.generated_files or [],
        pendingApprovalId=str(pending_approval.id) if pending_approval else None,
        adaptationEvents=execution.adaptation_events or [],
        isMockExecution=False,
    )


def serialize_approval(
    approval: Approval, *, workflow_name: str, step_title: str
) -> ApprovalRequestResponse:
    return ApprovalRequestResponse(
        id=str(approval.id),
        executionId=str(approval.execution_id),
        workflowId=str(approval.workflow_id),
        workflowName=workflow_name,
        stepId=str(approval.step_id),
        stepTitle=step_title,
        userId=str(approval.requested_for_user_id),
        actionSummary=approval.action_summary,
        reason=approval.reason,
        affectedPaths=approval.affected_paths or [],
        permissionRequired=approval.permission_required,
        riskLevel=approval.risk_level,  # type: ignore[arg-type]
        isDestructive=approval.is_destructive,
        consequences=approval.consequences or [],
        status=approval.status,  # type: ignore[arg-type]
        requestedAt=approval.requested_at.isoformat(),
        decidedAt=approval.decided_at.isoformat() if approval.decided_at else None,
        decisionNote=approval.decision_note,
    )


def _load_execution(
    db: Session, *, execution_id: UUID, user_id: UUID
) -> tuple[WorkflowExecution, str]:
    execution = db.scalar(
        select(WorkflowExecution)
        .options(
            joinedload(WorkflowExecution.steps),
            joinedload(WorkflowExecution.logs),
            joinedload(WorkflowExecution.approvals),
        )
        .execution_options(populate_existing=True)
        .where(
            WorkflowExecution.id == execution_id,
            WorkflowExecution.user_id == user_id,
        )
    )
    if execution is None:
        raise AppError(code="NOT_FOUND", message="Execution not found.", status_code=404)
    wf = db.get(Workflow, execution.workflow_id)
    return execution, (wf.name if wf else "Workflow")


def list_executions(db: Session, *, user: User) -> list[WorkflowExecutionResponse]:
    rows = list(
        db.scalars(
            select(WorkflowExecution)
            .options(
                joinedload(WorkflowExecution.steps),
                joinedload(WorkflowExecution.logs),
                joinedload(WorkflowExecution.approvals),
            )
            .where(WorkflowExecution.user_id == user.id)
            .order_by(WorkflowExecution.started_at.desc())
        )
        .unique()
        .all()
    )
    wf_ids = {row.workflow_id for row in rows}
    wf_names = (
        {
            w.id: w.name
            for w in db.scalars(select(Workflow).where(Workflow.id.in_(wf_ids))).all()
        }
        if wf_ids
        else {}
    )
    return [
        serialize_execution(row, workflow_name=wf_names.get(row.workflow_id, "Workflow"))
        for row in rows
    ]


def get_execution(
    db: Session, *, user: User, execution_id: str
) -> WorkflowExecutionResponse:
    uid = _parse_uuid(execution_id, label="execution")
    row, wf_name = _load_execution(db, execution_id=uid, user_id=user.id)
    return serialize_execution(row, workflow_name=wf_name)


def _advance_steps_until_gate(
    db: Session,
    *,
    execution: WorkflowExecution,
    workflow: Workflow,
    user: User,
) -> None:
    """Execute pending steps sequentially until a step requires approval or all finish."""
    ordered_steps = sorted(execution.steps, key=lambda s: s.step_order)
    total = max(1, len(ordered_steps))
    completed_count = sum(1 for s in ordered_steps if s.status == "completed")

    for step in ordered_steps:
        if step.status == "completed":
            continue

        if step.requires_approval:
            existing_approved = db.scalar(
                select(Approval).where(
                    Approval.execution_id == execution.id,
                    Approval.step_id == step.id,
                    Approval.status == "approved",
                )
            )
            if existing_approved is None:
                step.status = "waiting_approval"
                execution.status = "waiting_approval"
                execution.current_step_id = step.id
                execution.progress_percent = int((completed_count / total) * 100)

                approval = Approval(
                    execution_id=execution.id,
                    workflow_id=workflow.id,
                    step_id=step.id,
                    requested_for_user_id=user.id,
                    action_summary=step.title,
                    reason=step.description or "Action requires explicit human approval before proceeding.",
                    affected_paths=[
                        v for v in (execution.inputs or {}).values() if isinstance(v, str) and v.startswith("/")
                    ]
                    or ["/workspace"],
                    permission_required="fs:delete" if step.is_destructive else "fs:write",
                    risk_level="high" if step.is_destructive else "medium",
                    is_destructive=step.is_destructive,
                    consequences=[
                        "Modifies or removes authorized workspace files."
                        if step.is_destructive
                        else "Writes or updates output artifacts inside your workspace."
                    ],
                    status="pending",
                )
                db.add(approval)
                db.add(
                    ExecutionLog(
                        execution_id=execution.id,
                        step_id=step.id,
                        level="approval",
                        message=f'Paused for human approval before "{step.title}".',
                    )
                )
                db.add(
                    Notification(
                        user_id=user.id,
                        audience="user",
                        notification_type="approval_required",
                        severity="warning",
                        title="Approval required",
                        message=f'"{workflow.name}" is waiting for approval on "{step.title}".',
                        action_url=f"/dashboard/executions/{execution.id}",
                        workflow_id=workflow.id,
                        execution_id=execution.id,
                    )
                )
                db.flush()
                return

        now = utc_now()
        step.started_at = step.started_at or now
        step.completed_at = now
        step.duration_ms = 250
        step.status = "completed"
        step.output_summary = f'Completed "{step.title}".'
        completed_count += 1
        db.add(
            ExecutionLog(
                execution_id=execution.id,
                step_id=step.id,
                level="info",
                message=f'Completed step {step.step_order}: {step.title}.',
            )
        )

    resources = workspace_service.collect_resources_for_execution(
        db,
        user=user,
        selected_resource_ids=list(execution.selected_resource_ids or []),
    )

    output_summary = f'Workflow "{workflow.name}" completed all {total} step(s).'
    generated_files: list[dict[str, Any]] = []

    try:
        agent_result = agent_client.request_workflow_execution(
            workflow_name=workflow.name,
            workflow_description=workflow.description,
            natural_language_prompt=workflow.natural_language_prompt,
            inputs=dict(execution.inputs or {}),
            steps=list(workflow.steps or []),
            resources=resources,
        )
        output_summary = str(agent_result.get("outputSummary") or output_summary)
        folder_path = str(agent_result.get("targetFolderPath") or "/workspace/Reports")
        filename = str(agent_result.get("outputFilename") or "workflow-output.md")
        content_text = str(agent_result.get("outputContent") or output_summary)
        mime_type = str(agent_result.get("mimeType") or "text/markdown")

        saved_item = workspace_service.save_generated_file(
            db,
            user=user,
            folder_path=folder_path,
            filename=filename,
            content_text=content_text,
            mime_type=mime_type,
        )
        generated_files.append(
            {
                "id": str(saved_item.id),
                "name": saved_item.name,
                "path": saved_item.virtual_path,
                "sizeBytes": saved_item.size_bytes or len(content_text.encode("utf-8")),
                "mimeType": saved_item.mime_type or mime_type,
                "createdAt": saved_item.created_at.isoformat(),
            }
        )
        db.add(
            ExecutionLog(
                execution_id=execution.id,
                level="info",
                message=(
                    f"Saved output file {saved_item.virtual_path} "
                    f"({agent_result.get('providerLabel', 'AI Agent')})."
                ),
            )
        )
    except agent_client.AgentServiceError as exc:
        # Keep execution resilient if agent service is offline during unit tests or local runs
        fallback_content = (
            f"# {workflow.name} — Summary\n\n"
            f"Processed {len(resources)} workspace resource(s).\n\n"
            f"Note: Live AI agent synthesis was unavailable ({exc}).\n"
        )
        saved_item = workspace_service.save_generated_file(
            db,
            user=user,
            folder_path="/workspace/Reports",
            filename="workflow-summary.md",
            content_text=fallback_content,
            mime_type="text/markdown",
        )
        generated_files.append(
            {
                "id": str(saved_item.id),
                "name": saved_item.name,
                "path": saved_item.virtual_path,
                "sizeBytes": saved_item.size_bytes or len(fallback_content.encode("utf-8")),
                "mimeType": "text/markdown",
                "createdAt": saved_item.created_at.isoformat(),
            }
        )
        output_summary = (
            f'Completed "{workflow.name}" and saved fallback summary to {saved_item.virtual_path}.'
        )
        db.add(
            ExecutionLog(
                execution_id=execution.id,
                level="warning",
                message=f"Agent unreachable; saved summary report to {saved_item.virtual_path}.",
            )
        )

    finished_at = utc_now()
    execution.status = "completed"
    execution.ended_at = finished_at
    execution.duration_ms = _duration_ms(execution.started_at, finished_at) or 500
    execution.progress_percent = 100
    execution.current_step_id = None
    execution.output_summary = output_summary
    execution.generated_files = generated_files
    db.add(
        Notification(
            user_id=user.id,
            audience="user",
            notification_type="workflow_completed",
            severity="info",
            title="Workflow completed",
            message=f'"{workflow.name}" finished successfully.',
            action_url=f"/dashboard/executions/{execution.id}",
            workflow_id=workflow.id,
            execution_id=execution.id,
        )
    )
    user_repository.append_audit_log(
        db,
        actor=user,
        action="execution_completed",
        action_label="Execution Completed",
        resource_type="execution",
        resource_id=str(execution.id),
        resource_name=workflow.name,
        workflow_id=workflow.id,
        execution_id=execution.id,
        description=f'Completed execution of "{workflow.name}".',
    )


def start_execution(
    db: Session, *, user: User, payload: StartExecutionRequest
) -> WorkflowExecutionResponse:
    if not payload.confirmedPermissions:
        raise AppError(
            code="PERMISSIONS_NOT_CONFIRMED",
            message="Please review and confirm workflow permissions before running.",
            status_code=400,
        )

    wf_uuid = _parse_uuid(payload.workflowId, label="workflow")
    workflow = workflow_repository.get_user_workflow(
        db, workflow_id=wf_uuid, user_id=user.id
    )
    if workflow is None:
        raise AppError(code="NOT_FOUND", message="Workflow not found.", status_code=404)

    now = utc_now()
    execution = WorkflowExecution(
        workflow_id=workflow.id,
        user_id=user.id,
        status="running",
        trigger_source="manual",
        progress_percent=0,
        inputs=payload.inputs,
        selected_resource_ids=payload.selectedResourceIds,
        started_at=now,
    )
    db.add(execution)
    db.flush()

    raw_steps: list[dict[str, Any]] = workflow.steps or [
        {
            "order": 1,
            "title": "Run Workflow Task",
            "description": workflow.description or "Execute workflow",
            "actionType": "transform",
            "requiresApproval": False,
            "isDestructive": False,
        }
    ]
    for idx, step_cfg in enumerate(raw_steps, start=1):
        action_type = str(step_cfg.get("actionType") or "transform")
        is_destructive = bool(step_cfg.get("isDestructive")) or action_type in (
            "delete",
            "command",
        )
        requires_approval = bool(step_cfg.get("requiresApproval")) or is_destructive
        db.add(
            ExecutionStep(
                execution_id=execution.id,
                step_order=int(step_cfg.get("order") or idx),
                title=str(step_cfg.get("title") or f"Step {idx}"),
                description=str(step_cfg.get("description") or ""),
                action_type=action_type,
                status="pending",
                requires_approval=requires_approval,
                is_destructive=is_destructive,
            )
        )

    db.add(
        ExecutionLog(
            execution_id=execution.id,
            level="info",
            message=f'Started execution for "{workflow.name}".',
        )
    )
    workflow.execution_count += 1
    workflow.last_executed_at = now
    user_repository.append_audit_log(
        db,
        actor=user,
        action="execution_started",
        action_label="Execution Started",
        resource_type="execution",
        resource_id=str(execution.id),
        resource_name=workflow.name,
        workflow_id=workflow.id,
        execution_id=execution.id,
        description=f'Started execution of "{workflow.name}".',
    )
    db.flush()

    loaded_exec, wf_name = _load_execution(db, execution_id=execution.id, user_id=user.id)
    _advance_steps_until_gate(db, execution=loaded_exec, workflow=workflow, user=user)
    db.commit()

    refreshed, wf_name = _load_execution(db, execution_id=execution.id, user_id=user.id)
    return serialize_execution(refreshed, workflow_name=wf_name)


def cancel_execution(
    db: Session, *, user: User, execution_id: str
) -> WorkflowExecutionResponse:
    uid = _parse_uuid(execution_id, label="execution")
    execution, wf_name = _load_execution(db, execution_id=uid, user_id=user.id)

    if execution.status in ("completed", "failed", "cancelled"):
        return serialize_execution(execution, workflow_name=wf_name)

    now = utc_now()
    execution.status = "cancelled"
    execution.ended_at = now
    execution.duration_ms = _duration_ms(execution.started_at, now)

    for step in execution.steps:
        if step.status in ("pending", "running", "waiting_approval"):
            step.status = "skipped"

    for approval in execution.approvals:
        if approval.status == "pending":
            approval.status = "rejected"
            approval.decided_at = now
            approval.decided_by_user_id = user.id
            approval.decision_note = "Execution cancelled by user."

    db.add(
        ExecutionLog(
            execution_id=execution.id,
            level="warning",
            message="Execution cancelled by user.",
        )
    )
    user_repository.append_audit_log(
        db,
        actor=user,
        action="execution_cancelled",
        action_label="Execution Cancelled",
        resource_type="execution",
        resource_id=str(execution.id),
        resource_name=wf_name,
        workflow_id=execution.workflow_id,
        execution_id=execution.id,
        description=f'Cancelled execution for "{wf_name}".',
        result="warning",
    )
    db.commit()
    refreshed, wf_name = _load_execution(db, execution_id=uid, user_id=user.id)
    return serialize_execution(refreshed, workflow_name=wf_name)


def list_approvals(
    db: Session, *, user: User, status_filter: str | None = None
) -> list[ApprovalRequestResponse]:
    stmt = select(Approval).where(Approval.requested_for_user_id == user.id)
    if status_filter:
        stmt = stmt.where(Approval.status == status_filter)
    rows = list(db.scalars(stmt.order_by(Approval.requested_at.desc())).all())

    wf_ids = {r.workflow_id for r in rows}
    step_ids = {r.step_id for r in rows}
    wf_names = (
        {
            w.id: w.name
            for w in db.scalars(select(Workflow).where(Workflow.id.in_(wf_ids))).all()
        }
        if wf_ids
        else {}
    )
    step_titles = (
        {
            s.id: s.title
            for s in db.scalars(select(ExecutionStep).where(ExecutionStep.id.in_(step_ids))).all()
        }
        if step_ids
        else {}
    )
    return [
        serialize_approval(
            r,
            workflow_name=wf_names.get(r.workflow_id, "Workflow"),
            step_title=step_titles.get(r.step_id, r.action_summary),
        )
        for r in rows
    ]


def get_approval(
    db: Session, *, user: User, approval_id: str
) -> ApprovalRequestResponse:
    uid = _parse_uuid(approval_id, label="approval")
    row = db.scalar(
        select(Approval).where(
            Approval.id == uid, Approval.requested_for_user_id == user.id
        )
    )
    if row is None:
        raise AppError(code="NOT_FOUND", message="Approval not found.", status_code=404)
    wf = db.get(Workflow, row.workflow_id)
    step = db.get(ExecutionStep, row.step_id)
    return serialize_approval(
        row,
        workflow_name=wf.name if wf else "Workflow",
        step_title=step.title if step else row.action_summary,
    )


def decide_approval(
    db: Session,
    *,
    user: User,
    approval_id: str,
    payload: ApprovalDecisionRequest,
) -> ApprovalDecisionResponse:
    uid = _parse_uuid(approval_id, label="approval")
    approval = db.scalar(
        select(Approval).where(
            Approval.id == uid, Approval.requested_for_user_id == user.id
        )
    )
    if approval is None:
        raise AppError(code="NOT_FOUND", message="Approval request not found.", status_code=404)
    if approval.status != "pending":
        raise AppError(
            code="APPROVAL_ALREADY_DECIDED",
            message=f"Approval has already been {approval.status}.",
            status_code=409,
        )
    if (
        payload.decision == "approved"
        and approval.is_destructive
        and not payload.destructiveConfirmed
    ):
        raise AppError(
            code="DESTRUCTIVE_CONFIRMATION_REQUIRED",
            message="Explicit destructive confirmation is required to approve this action.",
            status_code=400,
        )

    now = utc_now()
    approval.status = payload.decision
    approval.decided_at = now
    approval.decided_by_user_id = user.id
    approval.decision_note = payload.note
    db.flush()

    execution, wf_name = _load_execution(
        db, execution_id=approval.execution_id, user_id=user.id
    )
    workflow = db.get(Workflow, approval.workflow_id)
    target_step = next((s for s in execution.steps if s.id == approval.step_id), None)

    if payload.decision == "approved":
        db.add(
            ExecutionLog(
                execution_id=execution.id,
                step_id=approval.step_id,
                level="approval",
                message=f'Human approval granted for "{approval.action_summary}".',
                details=payload.note,
            )
        )
        user_repository.append_audit_log(
            db,
            actor=user,
            action="approval_granted",
            action_label="Approval Granted",
            resource_type="execution",
            resource_id=str(approval.id),
            resource_name=wf_name,
            workflow_id=approval.workflow_id,
            execution_id=execution.id,
            description=f'Approved "{approval.action_summary}" ({approval.permission_required}).',
        )
        db.flush()
        if workflow is not None:
            _advance_steps_until_gate(db, execution=execution, workflow=workflow, user=user)
    else:
        if target_step is not None:
            target_step.status = "failed"
            target_step.error_message = "Rejected by user during human approval gate."
        execution.status = "cancelled"
        execution.ended_at = now
        execution.duration_ms = _duration_ms(execution.started_at, now)
        execution.error_message = "Execution stopped because human approval was rejected."
        db.add(
            ExecutionLog(
                execution_id=execution.id,
                step_id=approval.step_id,
                level="warning",
                message=f'Human approval rejected for "{approval.action_summary}". Execution halted.',
                details=payload.note,
            )
        )
        user_repository.append_audit_log(
            db,
            actor=user,
            action="approval_rejected",
            action_label="Approval Rejected",
            resource_type="execution",
            resource_id=str(approval.id),
            resource_name=wf_name,
            workflow_id=approval.workflow_id,
            execution_id=execution.id,
            description=f'Rejected "{approval.action_summary}" — prevented execution.',
            result="blocked",
        )

    db.commit()
    refreshed_exec, wf_name = _load_execution(
        db, execution_id=approval.execution_id, user_id=user.id
    )
    db.refresh(approval)
    return ApprovalDecisionResponse(
        approval=serialize_approval(
            approval,
            workflow_name=wf_name,
            step_title=target_step.title if target_step else approval.action_summary,
        ),
        execution=serialize_execution(refreshed_exec, workflow_name=wf_name),
    )
