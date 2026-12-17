"""Business logic for workflow persistence, versioning, duplication, and export."""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.models.identity import User
from app.models.workflow import Workflow, WorkflowTemplate
from app.repositories import user_repository, workflow_repository
from app.schemas.workflow import (
    CreateWorkflowRequest,
    MarketplaceTemplateResponse,
    UpdateWorkflowRequest,
    UserWorkflowResponse,
    WorkflowExportResponse,
)

DEFAULT_ADAPTATION_POLICY = {
    "handleMissingFiles": "ask_user",
    "adaptFolderStructure": True,
    "adaptInputFormats": True,
    "autoRecoveryAttempts": 1,
}


def _bump_patch_version(version: str) -> str:
    """Increment SemVer patch number (e.g. 1.0.0 -> 1.0.1)."""
    parts = version.split(".")
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        return f"{parts[0]}.{parts[1]}.{int(parts[2]) + 1}"
    return f"{version}.1"


def serialize_workflow(workflow: Workflow) -> UserWorkflowResponse:
    """Map a SQLAlchemy Workflow row to UserWorkflowResponse."""
    return UserWorkflowResponse(
        id=str(workflow.id),
        userId=str(workflow.user_id),
        name=workflow.name,
        description=workflow.description,
        category=workflow.category,
        version=workflow.current_version,
        status=workflow.status,  # type: ignore[arg-type]
        sourceType=workflow.source_type,  # type: ignore[arg-type]
        templateId=str(workflow.template_id) if workflow.template_id else None,
        naturalLanguagePrompt=workflow.natural_language_prompt,
        createdAt=workflow.created_at.isoformat(),
        updatedAt=workflow.updated_at.isoformat(),
        lastExecutedAt=(
            workflow.last_executed_at.isoformat() if workflow.last_executed_at else None
        ),
        executionCount=workflow.execution_count,
        isPinned=workflow.is_pinned,
        scheduleLabel=workflow.schedule_label,
        steps=workflow.steps or [],
        permissions=workflow.permissions or [],
        inputSchema=workflow.input_schema or [],
        defaultInputs=workflow.default_inputs or {},
        adaptationPolicy=workflow.adaptation_policy or DEFAULT_ADAPTATION_POLICY,
    )


def serialize_template(template: WorkflowTemplate) -> MarketplaceTemplateResponse:
    """Map a SQLAlchemy WorkflowTemplate row to MarketplaceTemplateResponse."""
    return MarketplaceTemplateResponse(
        id=str(template.id),
        slug=template.slug,
        title=template.title,
        summary=template.summary,
        description=template.description,
        audience=template.audience,  # type: ignore[arg-type]
        category=template.category,
        permissionTier=template.permission_tier,  # type: ignore[arg-type]
        stepsCount=len(template.steps or []),
        estimatedTimeSaved=template.estimated_time_saved,
        sampleInstruction=template.sample_instruction,
        version=template.current_version,
        tags=template.tags or [],
        steps=template.steps or [],
        permissions=template.permissions or [],
        inputSchema=template.input_schema or [],
        defaultInputs=template.default_inputs or {},
    )


def _parse_workflow_uuid(workflow_id: str) -> UUID:
    try:
        return UUID(workflow_id)
    except ValueError as exc:
        raise AppError(
            code="NOT_FOUND",
            message="Workflow not found.",
            status_code=404,
        ) from exc


def _get_owned_workflow(db: Session, *, workflow_id: str, user: User) -> Workflow:
    uid = _parse_workflow_uuid(workflow_id)
    workflow = workflow_repository.get_user_workflow(db, workflow_id=uid, user_id=user.id)
    if workflow is None:
        raise AppError(
            code="NOT_FOUND",
            message="Workflow not found.",
            status_code=404,
        )
    return workflow


def list_templates(db: Session) -> list[MarketplaceTemplateResponse]:
    rows = workflow_repository.list_published_templates(db)
    return [serialize_template(row) for row in rows]


def get_template(db: Session, template_id: str) -> MarketplaceTemplateResponse:
    row = workflow_repository.get_template_by_id_or_slug(db, template_id)
    if row is None or row.publication_status != "published":
        raise AppError(
            code="NOT_FOUND",
            message="Workflow template not found.",
            status_code=404,
        )
    return serialize_template(row)


def list_my_workflows(db: Session, *, user: User) -> list[UserWorkflowResponse]:
    rows = workflow_repository.list_user_workflows(db, user.id)
    return [serialize_workflow(row) for row in rows]


def get_my_workflow(
    db: Session, *, workflow_id: str, user: User
) -> UserWorkflowResponse:
    row = _get_owned_workflow(db, workflow_id=workflow_id, user=user)
    return serialize_workflow(row)


def create_workflow(
    db: Session, *, user: User, payload: CreateWorkflowRequest
) -> UserWorkflowResponse:
    template_uuid: UUID | None = None
    if payload.templateId:
        template = workflow_repository.get_template_by_id_or_slug(
            db, payload.templateId
        )
        if template is not None:
            template_uuid = template.id
            template.installations_count += 1

    workflow = workflow_repository.create_workflow_with_version(
        db,
        user_id=user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        category=payload.category.strip(),
        source_type=payload.sourceType,
        template_id=template_uuid,
        natural_language_prompt=payload.naturalLanguagePrompt,
        schedule_label=payload.scheduleLabel,
        steps=payload.steps,
        permissions=payload.permissions,
        input_schema=payload.inputSchema,
        default_inputs=payload.defaultInputs,
        adaptation_policy=payload.adaptationPolicy.model_dump(),
    )

    user_repository.append_audit_log(
        db,
        actor=user,
        action="workflow_created",
        action_label="Workflow Created",
        resource_type="workflow",
        resource_id=str(workflow.id),
        resource_name=workflow.name,
        workflow_id=workflow.id,
        description=f'Created workflow "{workflow.name}" ({workflow.source_type}).',
    )
    db.commit()
    db.refresh(workflow)
    return serialize_workflow(workflow)


def update_workflow(
    db: Session,
    *,
    workflow_id: str,
    user: User,
    payload: UpdateWorkflowRequest,
) -> UserWorkflowResponse:
    workflow = _get_owned_workflow(db, workflow_id=workflow_id, user=user)
    patch = payload.model_dump(exclude_unset=True)

    structural_fields = {"steps", "permissions", "inputSchema", "adaptationPolicy"}
    bump_version = any(field in patch for field in structural_fields)

    if "name" in patch and patch["name"] is not None:
        workflow.name = patch["name"].strip()
    if "description" in patch and patch["description"] is not None:
        workflow.description = patch["description"].strip()
    if "category" in patch and patch["category"] is not None:
        workflow.category = patch["category"].strip()
    if "status" in patch and patch["status"] is not None:
        workflow.status = patch["status"]
    if "scheduleLabel" in patch:
        workflow.schedule_label = patch["scheduleLabel"]
    if "isPinned" in patch and patch["isPinned"] is not None:
        workflow.is_pinned = patch["isPinned"]
    if "steps" in patch and patch["steps"] is not None:
        workflow.steps = patch["steps"]
    if "permissions" in patch and patch["permissions"] is not None:
        workflow.permissions = patch["permissions"]
    if "inputSchema" in patch and patch["inputSchema"] is not None:
        workflow.input_schema = patch["inputSchema"]
    if "defaultInputs" in patch and patch["defaultInputs"] is not None:
        workflow.default_inputs = patch["defaultInputs"]
    if "adaptationPolicy" in patch and patch["adaptationPolicy"] is not None:
        workflow.adaptation_policy = payload.adaptationPolicy.model_dump()  # type: ignore[union-attr]

    if bump_version:
        next_version = _bump_patch_version(workflow.current_version)
        workflow.current_version = next_version
        workflow_repository.create_workflow_version_snapshot(
            db,
            workflow=workflow,
            new_version=next_version,
            changelog="Updated workflow steps, permissions, or inputs.",
            user_id=user.id,
        )

    user_repository.append_audit_log(
        db,
        actor=user,
        action="workflow_updated",
        action_label="Workflow Updated",
        resource_type="workflow",
        resource_id=str(workflow.id),
        resource_name=workflow.name,
        workflow_id=workflow.id,
        description=f'Updated configuration or status for "{workflow.name}".',
    )
    db.commit()
    db.refresh(workflow)
    return serialize_workflow(workflow)


def duplicate_workflow(
    db: Session, *, workflow_id: str, user: User
) -> UserWorkflowResponse:
    source = _get_owned_workflow(db, workflow_id=workflow_id, user=user)
    copy = workflow_repository.create_workflow_with_version(
        db,
        user_id=user.id,
        name=f"{source.name} (Copy)",
        description=source.description,
        category=source.category,
        source_type=source.source_type,
        template_id=source.template_id,
        natural_language_prompt=source.natural_language_prompt,
        schedule_label=source.schedule_label,
        steps=list(source.steps or []),
        permissions=list(source.permissions or []),
        input_schema=list(source.input_schema or []),
        default_inputs=dict(source.default_inputs or {}),
        adaptation_policy=dict(source.adaptation_policy or DEFAULT_ADAPTATION_POLICY),
        changelog=f'Duplicated from "{source.name}" (v{source.current_version}).',
    )
    user_repository.append_audit_log(
        db,
        actor=user,
        action="workflow_created",
        action_label="Workflow Duplicated",
        resource_type="workflow",
        resource_id=str(copy.id),
        resource_name=copy.name,
        workflow_id=copy.id,
        description=f'Duplicated workflow "{source.name}" into "{copy.name}".',
    )
    db.commit()
    db.refresh(copy)
    return serialize_workflow(copy)


def delete_workflow(db: Session, *, workflow_id: str, user: User) -> None:
    workflow = _get_owned_workflow(db, workflow_id=workflow_id, user=user)
    workflow_name = workflow.name
    workflow_repository.delete_workflow(db, workflow)
    user_repository.append_audit_log(
        db,
        actor=user,
        action="workflow_deleted",
        action_label="Workflow Deleted",
        resource_type="workflow",
        resource_id=workflow_id,
        resource_name=workflow_name,
        description=f'Removed workflow "{workflow_name}" from My Workflows.',
        result="warning",
    )
    db.commit()


def export_workflow_json(
    db: Session, *, workflow_id: str, user: User
) -> WorkflowExportResponse:
    workflow = _get_owned_workflow(db, workflow_id=workflow_id, user=user)
    now = datetime.now(timezone.utc).isoformat()
    safe_slug = re.sub(r"[^a-z0-9]+", "-", workflow.name.lower()).strip("-")

    payload = {
        "schemaVersion": "1.0",
        "exportedAt": now,
        "name": workflow.name,
        "description": workflow.description,
        "category": workflow.category,
        "version": workflow.current_version,
        "steps": workflow.steps or [],
        "permissions": workflow.permissions or [],
        "inputSchema": workflow.input_schema or [],
        "defaultInputs": workflow.default_inputs or {},
        "adaptationPolicy": workflow.adaptation_policy or DEFAULT_ADAPTATION_POLICY,
    }

    user_repository.append_audit_log(
        db,
        actor=user,
        action="workflow_exported",
        action_label="Workflow Exported",
        resource_type="workflow",
        resource_id=str(workflow.id),
        resource_name=workflow.name,
        workflow_id=workflow.id,
        description=f'Exported portable workflow JSON definition for "{workflow.name}".',
    )
    db.commit()

    return WorkflowExportResponse(
        filename=f"{safe_slug or 'workflow'}.flowpilot.json",
        content=json.dumps(payload, indent=2),
    )
