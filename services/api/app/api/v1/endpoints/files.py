"""Workspace file, folder, download, and Textract extraction endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.identity import User
from app.schemas.workflow import ApiResponse
from app.schemas.workspace import (
    CreateFolderRequest,
    DocumentExtractionResponse,
    WorkspaceConnectionResponse,
    WorkspaceDownloadResponse,
    WorkspaceItemResponse,
)
from app.services import workspace_service

router = APIRouter(prefix="/files", tags=["files"])


@router.get("/workspace", response_model=ApiResponse[WorkspaceConnectionResponse])
def get_workspace_connection(
    current_user: User = Depends(get_current_user),
) -> ApiResponse[WorkspaceConnectionResponse]:
    """Return active sandboxed workspace runtime status and capabilities."""
    return ApiResponse(data=workspace_service.get_workspace_connection(current_user))


@router.get("", response_model=ApiResponse[list[WorkspaceItemResponse]])
def list_workspace_items(
    parent_id: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[WorkspaceItemResponse]]:
    """List workspace items inside a folder (or root when parent_id is omitted)."""
    return ApiResponse(
        data=workspace_service.list_items(
            db, user=current_user, parent_id=parent_id, all_items=False
        )
    )


@router.get("/all", response_model=ApiResponse[list[WorkspaceItemResponse]])
def list_all_workspace_items(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[WorkspaceItemResponse]]:
    """List all folders and files in the authenticated user's workspace."""
    return ApiResponse(
        data=workspace_service.list_items(db, user=current_user, all_items=True)
    )


@router.post("/folders", response_model=ApiResponse[WorkspaceItemResponse], status_code=201)
def create_workspace_folder(
    payload: CreateFolderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[WorkspaceItemResponse]:
    """Create a virtual folder inside the user's authorized workspace."""
    return ApiResponse(
        data=workspace_service.create_folder(
            db, user=current_user, name=payload.name, parent_id=payload.parent_id
        )
    )


@router.post("/upload", response_model=ApiResponse[WorkspaceItemResponse], status_code=201)
async def upload_workspace_file(
    file: UploadFile = File(...),
    parent_id: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[WorkspaceItemResponse]:
    """Upload a validated file into the user's sandboxed workspace."""
    item = await workspace_service.upload_file(
        db, user=current_user, file=file, parent_id=parent_id
    )
    return ApiResponse(data=item)


@router.get("/{item_id}/download", response_model=ApiResponse[WorkspaceDownloadResponse])
def download_workspace_file(
    item_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[WorkspaceDownloadResponse]:
    """Download file payload owned by the authenticated user."""
    return ApiResponse(
        data=workspace_service.get_download_payload(
            db, user=current_user, item_id=item_id
        )
    )


@router.post("/{item_id}/extract", response_model=ApiResponse[DocumentExtractionResponse])
def extract_file_with_textract(
    item_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[DocumentExtractionResponse]:
    """Run AWS Textract (or local mock) extraction and persist results in Supabase."""
    return ApiResponse(
        data=workspace_service.extract_file_with_textract(
            db, user=current_user, item_id=item_id
        )
    )


@router.get("/{item_id}/extraction", response_model=ApiResponse[DocumentExtractionResponse])
def get_file_extraction(
    item_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[DocumentExtractionResponse]:
    """Fetch the latest persisted Textract extraction for a workspace file."""
    return ApiResponse(
        data=workspace_service.get_latest_extraction(
            db, user=current_user, item_id=item_id
        )
    )
