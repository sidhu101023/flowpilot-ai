"""Execution and Approval REST endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.identity import User
from app.schemas.portal import (
    ApprovalDecisionRequest,
    ApprovalDecisionResponse,
    ApprovalRequestResponse,
    StartExecutionRequest,
    WorkflowExecutionResponse,
)
from app.schemas.workflow import ApiResponse
from app.services import execution_service

executions_router = APIRouter(prefix="/executions", tags=["executions"])
approvals_router = APIRouter(prefix="/approvals", tags=["approvals"])


@executions_router.get("", response_model=ApiResponse[list[WorkflowExecutionResponse]])
def list_executions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[WorkflowExecutionResponse]]:
    return ApiResponse(data=execution_service.list_executions(db, user=current_user))


@executions_router.get("/{execution_id}", response_model=ApiResponse[WorkflowExecutionResponse])
def get_execution(
    execution_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[WorkflowExecutionResponse]:
    return ApiResponse(
        data=execution_service.get_execution(
            db, user=current_user, execution_id=execution_id
        )
    )


@executions_router.post("", response_model=ApiResponse[WorkflowExecutionResponse], status_code=201)
def start_execution(
    payload: StartExecutionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[WorkflowExecutionResponse]:
    return ApiResponse(
        data=execution_service.start_execution(db, user=current_user, payload=payload)
    )


@executions_router.post(
    "/{execution_id}/cancel",
    response_model=ApiResponse[WorkflowExecutionResponse],
)
def cancel_execution(
    execution_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[WorkflowExecutionResponse]:
    return ApiResponse(
        data=execution_service.cancel_execution(
            db, user=current_user, execution_id=execution_id
        )
    )


@approvals_router.get("", response_model=ApiResponse[list[ApprovalRequestResponse]])
def list_approvals(
    status: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[ApprovalRequestResponse]]:
    return ApiResponse(
        data=execution_service.list_approvals(
            db, user=current_user, status_filter=status
        )
    )


@approvals_router.get("/{approval_id}", response_model=ApiResponse[ApprovalRequestResponse])
def get_approval(
    approval_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ApprovalRequestResponse]:
    return ApiResponse(
        data=execution_service.get_approval(
            db, user=current_user, approval_id=approval_id
        )
    )


@approvals_router.post(
    "/{approval_id}/decision",
    response_model=ApiResponse[ApprovalDecisionResponse],
)
def decide_approval(
    approval_id: str,
    payload: ApprovalDecisionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ApprovalDecisionResponse]:
    return ApiResponse(
        data=execution_service.decide_approval(
            db, user=current_user, approval_id=approval_id, payload=payload
        )
    )
