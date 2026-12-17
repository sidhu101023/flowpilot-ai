"""Workflow CRUD, templates, export, and Gemini AI planning endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.identity import User
from app.schemas.workflow import (
    AiWorkflowPlanRequest,
    AiWorkflowPlanResponse,
    ApiResponse,
    CreateWorkflowRequest,
    MarketplaceTemplateResponse,
    UpdateWorkflowRequest,
    UserWorkflowResponse,
    WorkflowExportResponse,
)
from app.services import workflow_service
from app.services.agent_client import AgentServiceError, request_workflow_plan

router = APIRouter(prefix="/workflows", tags=["workflows"])


@router.get("/templates", response_model=ApiResponse[list[MarketplaceTemplateResponse]])
def list_templates(
    db: Session = Depends(get_db),
) -> ApiResponse[list[MarketplaceTemplateResponse]]:
    """List published reusable workflow templates."""
    return ApiResponse(data=workflow_service.list_templates(db))


@router.get("/templates/{template_id}", response_model=ApiResponse[MarketplaceTemplateResponse])
def get_template(
    template_id: str,
    db: Session = Depends(get_db),
) -> ApiResponse[MarketplaceTemplateResponse]:
    """Get a single published workflow template by ID or slug."""
    return ApiResponse(data=workflow_service.get_template(db, template_id))


@router.post("/plan", response_model=ApiResponse[AiWorkflowPlanResponse])
def generate_workflow_plan(
    payload: AiWorkflowPlanRequest,
    _current_user: User = Depends(get_current_user),
) -> ApiResponse[AiWorkflowPlanResponse]:
    """Generate a structured AI workflow plan via the Gemini-powered Agent service."""
    try:
        plan = request_workflow_plan(payload)
        return ApiResponse(data=plan)
    except AgentServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.get("", response_model=ApiResponse[list[UserWorkflowResponse]])
def list_my_workflows(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[UserWorkflowResponse]]:
    """List workflows owned by the authenticated user."""
    return ApiResponse(data=workflow_service.list_my_workflows(db, user=current_user))


@router.post("", response_model=ApiResponse[UserWorkflowResponse], status_code=201)
def create_workflow(
    payload: CreateWorkflowRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserWorkflowResponse]:
    """Save a new workflow and its initial v1.0.0 version snapshot to Supabase."""
    return ApiResponse(
        data=workflow_service.create_workflow(db, user=current_user, payload=payload)
    )


@router.get("/{workflow_id}", response_model=ApiResponse[UserWorkflowResponse])
def get_workflow(
    workflow_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserWorkflowResponse]:
    """Fetch a single workflow owned by the authenticated user."""
    return ApiResponse(
        data=workflow_service.get_my_workflow(
            db, workflow_id=workflow_id, user=current_user
        )
    )


@router.patch("/{workflow_id}", response_model=ApiResponse[UserWorkflowResponse])
def update_workflow(
    workflow_id: str,
    payload: UpdateWorkflowRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserWorkflowResponse]:
    """Update a workflow and record a new version snapshot when structure changes."""
    return ApiResponse(
        data=workflow_service.update_workflow(
            db, workflow_id=workflow_id, user=current_user, payload=payload
        )
    )


@router.post(
    "/{workflow_id}/duplicate",
    response_model=ApiResponse[UserWorkflowResponse],
    status_code=201,
)
def duplicate_workflow(
    workflow_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserWorkflowResponse]:
    """Duplicate an existing workflow owned by the authenticated user."""
    return ApiResponse(
        data=workflow_service.duplicate_workflow(
            db, workflow_id=workflow_id, user=current_user
        )
    )


@router.get("/{workflow_id}/export", response_model=ApiResponse[WorkflowExportResponse])
def export_workflow(
    workflow_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[WorkflowExportResponse]:
    """Export a workflow as a portable `.flowpilot.json` definition."""
    return ApiResponse(
        data=workflow_service.export_workflow_json(
            db, workflow_id=workflow_id, user=current_user
        )
    )


@router.delete("/{workflow_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workflow(
    workflow_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Delete a workflow owned by the authenticated user."""
    workflow_service.delete_workflow(db, workflow_id=workflow_id, user=current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
