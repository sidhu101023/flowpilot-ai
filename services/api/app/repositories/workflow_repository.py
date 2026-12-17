"""Data-access layer for workflows, workflow versions, and published templates."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.workflow import Workflow, WorkflowTemplate, WorkflowVersion


def list_published_templates(db: Session) -> list[WorkflowTemplate]:
    """Return all published workflow templates ordered by title."""
    return list(
        db.scalars(
            select(WorkflowTemplate)
            .where(WorkflowTemplate.publication_status == "published")
            .order_by(WorkflowTemplate.title.asc())
        ).all()
    )


def get_template_by_id_or_slug(
    db: Session, identifier: str
) -> WorkflowTemplate | None:
    """Lookup a template either by UUID or slug."""
    try:
        uid = UUID(identifier)
        row = db.get(WorkflowTemplate, uid)
        if row is not None:
            return row
    except ValueError:
        pass
    return db.scalar(
        select(WorkflowTemplate).where(WorkflowTemplate.slug == identifier)
    )


def list_user_workflows(db: Session, user_id: UUID) -> list[Workflow]:
    """Return workflows owned by the user, pinned first then newest updated."""
    return list(
        db.scalars(
            select(Workflow)
            .where(Workflow.user_id == user_id)
            .order_by(Workflow.is_pinned.desc(), Workflow.updated_at.desc())
        ).all()
    )


def get_user_workflow(
    db: Session, *, workflow_id: UUID, user_id: UUID
) -> Workflow | None:
    """Fetch a workflow scoped strictly to its owner."""
    return db.scalar(
        select(Workflow).where(
            Workflow.id == workflow_id,
            Workflow.user_id == user_id,
        )
    )


def create_workflow_with_version(
    db: Session,
    *,
    user_id: UUID,
    name: str,
    description: str,
    category: str,
    source_type: str,
    template_id: UUID | None,
    natural_language_prompt: str | None,
    schedule_label: str | None,
    steps: list[dict[str, Any]],
    permissions: list[dict[str, Any]],
    input_schema: list[dict[str, Any]],
    default_inputs: dict[str, str],
    adaptation_policy: dict[str, Any],
    changelog: str = "Initial workflow version",
) -> Workflow:
    """Create a Workflow row and its immutable v1.0.0 WorkflowVersion snapshot."""
    workflow = Workflow(
        user_id=user_id,
        template_id=template_id,
        name=name,
        description=description,
        category=category,
        current_version="1.0.0",
        status="active",
        source_type=source_type,
        natural_language_prompt=natural_language_prompt,
        schedule_label=schedule_label,
        steps=steps,
        permissions=permissions,
        input_schema=input_schema,
        default_inputs=default_inputs,
        adaptation_policy=adaptation_policy,
    )
    db.add(workflow)
    db.flush()

    snapshot = {
        "name": workflow.name,
        "description": workflow.description,
        "category": workflow.category,
        "version": workflow.current_version,
        "steps": workflow.steps,
        "permissions": workflow.permissions,
        "inputSchema": workflow.input_schema,
        "defaultInputs": workflow.default_inputs,
        "adaptationPolicy": workflow.adaptation_policy,
    }
    db.add(
        WorkflowVersion(
            workflow_id=workflow.id,
            version=workflow.current_version,
            changelog=changelog,
            definition_snapshot=snapshot,
            published_by_user_id=user_id,
        )
    )
    db.flush()
    return workflow


def create_workflow_version_snapshot(
    db: Session,
    *,
    workflow: Workflow,
    new_version: str,
    changelog: str,
    user_id: UUID,
) -> WorkflowVersion:
    """Record a new immutable WorkflowVersion snapshot after an update."""
    snapshot = {
        "name": workflow.name,
        "description": workflow.description,
        "category": workflow.category,
        "version": new_version,
        "steps": workflow.steps,
        "permissions": workflow.permissions,
        "inputSchema": workflow.input_schema,
        "defaultInputs": workflow.default_inputs,
        "adaptationPolicy": workflow.adaptation_policy,
    }
    version_row = WorkflowVersion(
        workflow_id=workflow.id,
        version=new_version,
        changelog=changelog,
        definition_snapshot=snapshot,
        published_by_user_id=user_id,
    )
    db.add(version_row)
    db.flush()
    return version_row


def delete_workflow(db: Session, workflow: Workflow) -> None:
    """Delete a workflow and cascade its versions."""
    db.delete(workflow)
    db.flush()
