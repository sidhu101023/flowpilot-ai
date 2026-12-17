"""Data-access layer for workspace_files and document_extractions."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import utc_now
from app.models.workspace import DocumentExtraction, WorkspaceFile


def list_workspace_items(
    db: Session,
    *,
    user_id: UUID,
    parent_id: UUID | None = None,
    include_all: bool = False,
) -> list[WorkspaceFile]:
    """List workspace folders and files scoped strictly to user_id."""
    stmt = select(WorkspaceFile).where(WorkspaceFile.user_id == user_id)
    if not include_all:
        stmt = stmt.where(WorkspaceFile.parent_id == parent_id)
    stmt = stmt.order_by(
        WorkspaceFile.resource_type.desc(),
        WorkspaceFile.updated_at.desc(),
    )
    return list(db.scalars(stmt).all())


def get_workspace_item(
    db: Session, *, item_id: UUID, user_id: UUID
) -> WorkspaceFile | None:
    """Fetch a workspace item owned by user_id."""
    return db.scalar(
        select(WorkspaceFile).where(
            WorkspaceFile.id == item_id,
            WorkspaceFile.user_id == user_id,
        )
    )


def get_workspace_item_by_path(
    db: Session, *, user_id: UUID, virtual_path: str
) -> WorkspaceFile | None:
    """Check if a virtual path already exists for user_id."""
    return db.scalar(
        select(WorkspaceFile).where(
            WorkspaceFile.user_id == user_id,
            WorkspaceFile.virtual_path == virtual_path,
        )
    )


def create_workspace_item(
    db: Session,
    *,
    user_id: UUID,
    parent_id: UUID | None,
    name: str,
    virtual_path: str,
    resource_type: str,
    storage_key: str | None = None,
    mime_type: str | None = None,
    extension: str | None = None,
    size_bytes: int | None = None,
    sha256_checksum: str | None = None,
    preview_supported: bool = False,
) -> WorkspaceFile:
    """Insert a new workspace folder or uploaded file record."""
    item = WorkspaceFile(
        user_id=user_id,
        parent_id=parent_id,
        name=name,
        virtual_path=virtual_path,
        storage_key=storage_key,
        resource_type=resource_type,
        mime_type=mime_type,
        extension=extension,
        size_bytes=size_bytes,
        sha256_checksum=sha256_checksum,
        preview_supported=preview_supported,
    )
    db.add(item)
    db.flush()
    return item


def create_document_extraction(
    db: Session,
    *,
    workspace_file_id: UUID,
    user_id: UUID,
    provider: str,
    status: str,
    extracted_text: str | None,
    key_value_pairs: list[dict[str, Any]],
    tables: list[dict[str, Any]],
    metadata: dict[str, Any],
    error_message: str | None = None,
) -> DocumentExtraction:
    """Persist a completed or failed Textract extraction result."""
    extraction = DocumentExtraction(
        workspace_file_id=workspace_file_id,
        user_id=user_id,
        provider=provider,
        status=status,
        extracted_text=extracted_text,
        key_value_pairs=key_value_pairs,
        tables=tables,
        extraction_metadata=metadata,
        error_message=error_message,
        completed_at=utc_now() if status in ("completed", "failed") else None,
    )
    db.add(extraction)
    db.flush()
    return extraction


def get_latest_extraction_for_file(
    db: Session, *, workspace_file_id: UUID, user_id: UUID
) -> DocumentExtraction | None:
    """Fetch the most recent extraction record for a user's workspace file."""
    return db.scalar(
        select(DocumentExtraction)
        .where(
            DocumentExtraction.workspace_file_id == workspace_file_id,
            DocumentExtraction.user_id == user_id,
        )
        .order_by(DocumentExtraction.created_at.desc())
    )
