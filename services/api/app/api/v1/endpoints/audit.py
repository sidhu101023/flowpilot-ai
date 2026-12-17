"""Audit log and notification endpoints for the User Portal."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.identity import User
from app.models.system import AuditLog, Notification
from app.models.workflow import Workflow
from app.schemas.portal import AuditLogResponse, PortalNotificationResponse
from app.schemas.workflow import ApiResponse

audit_router = APIRouter(prefix="/audit", tags=["audit"])
notifications_router = APIRouter(prefix="/notifications", tags=["notifications"])


@audit_router.get("", response_model=ApiResponse[list[AuditLogResponse]])
def list_audit_logs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[AuditLogResponse]]:
    rows = list(
        db.scalars(
            select(AuditLog)
            .where(AuditLog.actor_user_id == current_user.id)
            .order_by(AuditLog.created_at.desc())
            .limit(200)
        ).all()
    )
    wf_ids = {r.workflow_id for r in rows if r.workflow_id}
    wf_names = (
        {
            w.id: w.name
            for w in db.scalars(select(Workflow).where(Workflow.id.in_(wf_ids))).all()
        }
        if wf_ids
        else {}
    )
    return ApiResponse(
        data=[
            AuditLogResponse(
                id=str(row.id),
                userId=str(current_user.id),
                timestamp=row.created_at.isoformat(),
                workflowId=str(row.workflow_id) if row.workflow_id else None,
                workflowName=(
                    wf_names.get(row.workflow_id)
                    if row.workflow_id and row.workflow_id in wf_names
                    else (row.resource_name or "FlowPilot Workspace")
                ),
                executionId=str(row.execution_id) if row.execution_id else None,
                action=row.action,
                actionLabel=row.action_label,
                description=row.description,
                status=row.result,  # type: ignore[arg-type]
                actor=row.actor_name,
                metadata=row.event_metadata or {},
            )
            for row in rows
        ]
    )


@notifications_router.get("", response_model=ApiResponse[list[PortalNotificationResponse]])
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[PortalNotificationResponse]]:
    rows = list(
        db.scalars(
            select(Notification)
            .where(Notification.user_id == current_user.id)
            .order_by(Notification.created_at.desc())
            .limit(50)
        ).all()
    )
    return ApiResponse(
        data=[
            PortalNotificationResponse(
                id=str(n.id),
                userId=str(n.user_id),
                type=n.notification_type,
                title=n.title,
                message=n.message,
                createdAt=n.created_at.isoformat(),
                read=n.is_read,
                actionUrl=n.action_url,
                executionId=str(n.execution_id) if n.execution_id else None,
                workflowId=str(n.workflow_id) if n.workflow_id else None,
            )
            for n in rows
        ]
    )


@notifications_router.post("/{notification_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    try:
        uid = UUID(notification_id)
    except ValueError as exc:
        raise AppError(code="NOT_FOUND", message="Notification not found.", status_code=404) from exc

    row = db.scalar(
        select(Notification).where(
            Notification.id == uid, Notification.user_id == current_user.id
        )
    )
    if row is not None and not row.is_read:
        row.is_read = True
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@notifications_router.post("/read-all", status_code=status.HTTP_204_NO_CONTENT)
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    db.execute(
        update(Notification)
        .where(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .values(is_read=True)
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
