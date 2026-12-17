"""Workspace file, folder, and Textract extraction Pydantic schemas."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class WorkspaceConnectionResponse(BaseModel):
    """Matches apps/web WorkspaceConnection."""

    id: str
    name: str
    rootPath: str
    runtimeType: Literal["sandbox_demo", "rings_local", "cloud_workspace"]
    status: Literal["connected", "disconnected", "limited"]
    capabilities: list[Literal["read", "write", "upload", "preview"]]
    lastSyncedAt: str
    note: str


class WorkspaceItemResponse(BaseModel):
    """Matches apps/web WorkspaceItem."""

    id: str
    userId: str
    parentId: str | None = None
    name: str
    path: str
    type: Literal["folder", "file"]
    sizeBytes: int | None = None
    mimeType: str | None = None
    extension: str | None = None
    modifiedAt: str
    previewContent: str | None = None
    previewSupported: bool = False


class CreateFolderRequest(BaseModel):
    """Request body for POST /api/v1/files/folders."""

    name: str = Field(min_length=1, max_length=180)
    parent_id: str | None = None


class WorkspaceDownloadResponse(BaseModel):
    """Matches apps/web getDownloadPayload return shape."""

    filename: str
    content: str
    mimeType: str
    encoding: Literal["utf-8", "base64"] = "utf-8"


class DocumentExtractionResponse(BaseModel):
    """Persisted Textract extraction returned by POST/GET extraction endpoints."""

    id: str
    workspaceFileId: str
    provider: str
    status: str
    extractedText: str | None = None
    keyValuePairs: list[dict[str, Any]] = Field(default_factory=list)
    tables: list[dict[str, Any]] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)
    errorMessage: str | None = None
    createdAt: str
    completedAt: str | None = None
