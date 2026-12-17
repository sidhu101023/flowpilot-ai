"""Business logic for sandboxed workspace files, uploads, and AWS Textract extractions."""

from __future__ import annotations

import base64
import hashlib
import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.db.base import utc_now
from app.models.identity import User
from app.models.workspace import DocumentExtraction, WorkspaceFile
from app.repositories import user_repository, workspace_repository
from app.schemas.workspace import (
    DocumentExtractionResponse,
    WorkspaceConnectionResponse,
    WorkspaceDownloadResponse,
    WorkspaceItemResponse,
)
from app.services.agent_client import AgentServiceError, request_document_extraction

PREVIEWABLE_EXTENSIONS = {
    "md",
    "txt",
    "json",
    "ts",
    "tsx",
    "js",
    "jsx",
    "py",
    "yml",
    "yaml",
    "csv",
    "tsv",
    "log",
    "html",
    "css",
    "xml",
    "sql",
    "java",
    "c",
    "cpp",
    "h",
    "sh",
    "toml",
    "ini",
    "rst",
}

OFFICE_XML_EXTENSIONS = {"docx", "pptx", "xlsx"}

TEXTRACT_SUPPORTED_EXTENSIONS = {"pdf", "png", "jpg", "jpeg", "tiff", "tif"}


def _extract_office_text(file_path: Path, ext: str) -> str | None:
    """Safely extract readable text from .docx, .pptx, or .xlsx files using stdlib zipfile."""
    max_xml_bytes = 2 * 1024 * 1024
    try:
        with zipfile.ZipFile(file_path, "r") as zf:
            names = zf.namelist()
            if ext == "docx":
                targets = [n for n in ("word/document.xml", "word/header1.xml", "word/footer1.xml") if n in names]
            elif ext == "pptx":
                targets = sorted(n for n in names if n.startswith("ppt/slides/slide") and n.endswith(".xml"))[:30]
            elif ext == "xlsx":
                targets = [n for n in ("xl/sharedStrings.xml",) if n in names] + sorted(
                    n for n in names if n.startswith("xl/worksheets/sheet") and n.endswith(".xml")
                )[:10]
            else:
                return None

            chunks: list[str] = []
            for name in targets:
                info = zf.getinfo(name)
                if info.file_size > max_xml_bytes:
                    continue
                xml_bytes = zf.read(name)
                root = ET.fromstring(xml_bytes)
                texts = [t.strip() for t in root.itertext() if t and t.strip()]
                if texts:
                    chunks.append(" ".join(texts))
            joined = "\n\n".join(chunks).strip()
            return joined[:20000] if joined else None
    except (zipfile.BadZipFile, ET.ParseError, OSError):
        return None


def _sanitize_name(raw_name: str) -> str:
    """Strip path segments and unsafe characters from user-supplied file/folder names."""
    base = Path(raw_name).name.strip()
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", base)
    if not cleaned or cleaned in (".", ".."):
        raise AppError(
            code="VALIDATION_ERROR",
            message="Invalid file or folder name.",
            status_code=400,
        )
    return cleaned


def _parse_optional_uuid(raw_id: str | None, *, label: str = "resource") -> UUID | None:
    if not raw_id:
        return None
    try:
        return UUID(raw_id)
    except ValueError as exc:
        raise AppError(
            code="NOT_FOUND",
            message=f"{label.capitalize()} not found.",
            status_code=404,
        ) from exc


def _resolve_storage_path(storage_key: str) -> Path:
    """Resolve a storage key strictly inside workspace_storage_dir."""
    root = Path(get_settings().workspace_storage_dir).resolve()
    target = (root / storage_key).resolve()
    if root not in target.parents:
        raise AppError(
            code="FORBIDDEN",
            message="Access outside authorized workspace storage is blocked.",
            status_code=403,
        )
    return target


def _serialize_item(
    item: WorkspaceFile, *, include_preview: bool = False
) -> WorkspaceItemResponse:
    preview_content: str | None = None
    if include_preview and item.preview_supported and item.storage_key:
        file_path = _resolve_storage_path(item.storage_key)
        if file_path.exists() and file_path.stat().st_size <= 150_000:
            try:
                preview_content = file_path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                preview_content = None

    return WorkspaceItemResponse(
        id=str(item.id),
        userId=str(item.user_id),
        parentId=str(item.parent_id) if item.parent_id else None,
        name=item.name,
        path=item.virtual_path,
        type="folder" if item.resource_type == "folder" else "file",
        sizeBytes=item.size_bytes,
        mimeType=item.mime_type,
        extension=item.extension,
        modifiedAt=item.updated_at.isoformat(),
        previewContent=preview_content,
        previewSupported=item.preview_supported,
    )


def _serialize_extraction(row: DocumentExtraction) -> DocumentExtractionResponse:
    return DocumentExtractionResponse(
        id=str(row.id),
        workspaceFileId=str(row.workspace_file_id),
        provider=row.provider,
        status=row.status,
        extractedText=row.extracted_text,
        keyValuePairs=row.key_value_pairs or [],
        tables=row.tables or [],
        metadata=row.extraction_metadata or {},
        errorMessage=row.error_message,
        createdAt=row.created_at.isoformat(),
        completedAt=row.completed_at.isoformat() if row.completed_at else None,
    )


def get_workspace_connection(user: User) -> WorkspaceConnectionResponse:
    """Return sandboxed workspace metadata for the authenticated user."""
    return WorkspaceConnectionResponse(
        id=f"ws-{str(user.id)[:8]}",
        name="FlowPilot Cloud Workspace",
        rootPath="/workspace",
        runtimeType="cloud_workspace",
        status="connected",
        capabilities=["read", "write", "upload", "preview"],
        lastSyncedAt=utc_now().isoformat(),
        note="Sandboxed FastAPI workspace storage connected to Supabase PostgreSQL.",
    )


def list_items(
    db: Session,
    *,
    user: User,
    parent_id: str | None = None,
    all_items: bool = False,
) -> list[WorkspaceItemResponse]:
    parent_uuid = _parse_optional_uuid(parent_id, label="folder")
    rows = workspace_repository.list_workspace_items(
        db,
        user_id=user.id,
        parent_id=parent_uuid,
        include_all=all_items,
    )
    return [_serialize_item(row, include_preview=all_items) for row in rows]


def create_folder(
    db: Session, *, user: User, name: str, parent_id: str | None
) -> WorkspaceItemResponse:
    folder_name = _sanitize_name(name)
    parent_uuid = _parse_optional_uuid(parent_id, label="parent folder")
    base_path = "/workspace"

    if parent_uuid is not None:
        parent = workspace_repository.get_workspace_item(
            db, item_id=parent_uuid, user_id=user.id
        )
        if parent is None or parent.resource_type != "folder":
            raise AppError(
                code="NOT_FOUND",
                message="Parent folder not found.",
                status_code=404,
            )
        base_path = parent.virtual_path

    virtual_path = f"{base_path}/{folder_name}"
    if workspace_repository.get_workspace_item_by_path(
        db, user_id=user.id, virtual_path=virtual_path
    ):
        raise AppError(
            code="DUPLICATE_FOLDER",
            message=f'A resource named "{folder_name}" already exists in this folder.',
            status_code=409,
        )

    folder = workspace_repository.create_workspace_item(
        db,
        user_id=user.id,
        parent_id=parent_uuid,
        name=folder_name,
        virtual_path=virtual_path,
        resource_type="folder",
    )
    user_repository.append_audit_log(
        db,
        actor=user,
        action="folder_created",
        action_label="Folder Created",
        resource_type="workspace",
        resource_id=str(folder.id),
        resource_name=folder.virtual_path,
        description=f"Created workspace folder {folder.virtual_path}.",
    )
    db.commit()
    db.refresh(folder)
    return _serialize_item(folder)


async def upload_file(
    db: Session,
    *,
    user: User,
    file: UploadFile,
    parent_id: str | None,
) -> WorkspaceItemResponse:
    filename = _sanitize_name(file.filename or "")
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    raw_bytes = await file.read()
    max_mb = get_settings().max_upload_size_mb
    if not raw_bytes:
        raise AppError(
            code="EMPTY_FILE",
            message="Uploaded file cannot be empty.",
            status_code=400,
        )
    if len(raw_bytes) > max_mb * 1024 * 1024:
        raise AppError(
            code="FILE_TOO_LARGE",
            message=f"File exceeds maximum allowed size of {max_mb} MB.",
            status_code=413,
        )

    parent_uuid = _parse_optional_uuid(parent_id, label="parent folder")
    base_path = "/workspace"
    if parent_uuid is not None:
        parent = workspace_repository.get_workspace_item(
            db, item_id=parent_uuid, user_id=user.id
        )
        if parent is None or parent.resource_type != "folder":
            raise AppError(
                code="NOT_FOUND",
                message="Parent folder not found.",
                status_code=404,
            )
        base_path = parent.virtual_path

    virtual_path = f"{base_path}/{filename}"
    if workspace_repository.get_workspace_item_by_path(
        db, user_id=user.id, virtual_path=virtual_path
    ):
        raise AppError(
            code="DUPLICATE_FILE",
            message=f'A file named "{filename}" already exists in this folder.',
            status_code=409,
        )

    storage_key = f"{user.id}/{uuid4().hex}_{filename}"
    dest_path = _resolve_storage_path(storage_key)
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    dest_path.write_bytes(raw_bytes)

    checksum = hashlib.sha256(raw_bytes).hexdigest()
    preview_supported = ext in PREVIEWABLE_EXTENSIONS

    item = workspace_repository.create_workspace_item(
        db,
        user_id=user.id,
        parent_id=parent_uuid,
        name=filename,
        virtual_path=virtual_path,
        resource_type="file",
        storage_key=storage_key,
        mime_type=file.content_type or "application/octet-stream",
        extension=ext,
        size_bytes=len(raw_bytes),
        sha256_checksum=checksum,
        preview_supported=preview_supported,
    )
    user_repository.append_audit_log(
        db,
        actor=user,
        action="file_uploaded",
        action_label="File Uploaded",
        resource_type="workspace",
        resource_id=str(item.id),
        resource_name=item.virtual_path,
        description=f"Uploaded {item.virtual_path} ({len(raw_bytes)} bytes).",
    )
    db.commit()
    db.refresh(item)
    return _serialize_item(item, include_preview=True)


def _get_owned_file(db: Session, *, user: User, item_id: str) -> WorkspaceFile:
    uid = _parse_optional_uuid(item_id, label="file")
    if uid is None:
        raise AppError(code="NOT_FOUND", message="File not found.", status_code=404)
    item = workspace_repository.get_workspace_item(db, item_id=uid, user_id=user.id)
    if item is None or item.resource_type != "file" or not item.storage_key:
        raise AppError(code="NOT_FOUND", message="File not found.", status_code=404)
    return item


def get_download_payload(
    db: Session, *, user: User, item_id: str
) -> WorkspaceDownloadResponse:
    item = _get_owned_file(db, user=user, item_id=item_id)
    file_path = _resolve_storage_path(item.storage_key or "")
    if not file_path.exists():
        raise AppError(
            code="NOT_FOUND",
            message="Stored file contents could not be found.",
            status_code=404,
        )

    raw_bytes = file_path.read_bytes()
    if item.preview_supported:
        return WorkspaceDownloadResponse(
            filename=item.name,
            content=raw_bytes.decode("utf-8", errors="replace"),
            mimeType=item.mime_type or "application/octet-stream",
            encoding="utf-8",
        )

    return WorkspaceDownloadResponse(
        filename=item.name,
        content=base64.b64encode(raw_bytes).decode("ascii"),
        mimeType=item.mime_type or "application/octet-stream",
        encoding="base64",
    )


def extract_file_with_textract(
    db: Session,
    *,
    user: User,
    item_id: str,
    extract_forms: bool = True,
    extract_tables: bool = True,
) -> DocumentExtractionResponse:
    item = _get_owned_file(db, user=user, item_id=item_id)
    ext = (item.extension or "").lower()
    if ext not in TEXTRACT_SUPPORTED_EXTENSIONS:
        raise AppError(
            code="UNSUPPORTED_EXTRACTION_FORMAT",
            message=f"AWS Textract supports PDF and image files (not '.{ext or 'unknown'}').",
            status_code=400,
        )

    file_path = _resolve_storage_path(item.storage_key or "")
    if not file_path.exists():
        raise AppError(
            code="NOT_FOUND",
            message="Stored file contents could not be found.",
            status_code=404,
        )

    raw_bytes = file_path.read_bytes()
    try:
        result = request_document_extraction(
            filename=item.name,
            mime_type=item.mime_type,
            raw_bytes=raw_bytes,
            extract_forms=extract_forms,
            extract_tables=extract_tables,
        )
    except AgentServiceError as exc:
        failed_row = workspace_repository.create_document_extraction(
            db,
            workspace_file_id=item.id,
            user_id=user.id,
            provider="mock_textract",
            status="failed",
            extracted_text=None,
            key_value_pairs=[],
            tables=[],
            metadata={"fileExtension": ext, "sizeBytes": len(raw_bytes)},
            error_message=str(exc),
        )
        db.commit()
        db.refresh(failed_row)
        raise AppError(
            code="EXTRACTION_FAILED",
            message=str(exc),
            status_code=exc.status_code,
        ) from exc

    row = workspace_repository.create_document_extraction(
        db,
        workspace_file_id=item.id,
        user_id=user.id,
        provider=str(result.get("provider", "mock_textract")),
        status=str(result.get("status", "completed")),
        extracted_text=result.get("extractedText"),
        key_value_pairs=list(result.get("keyValuePairs") or []),
        tables=list(result.get("tables") or []),
        metadata=dict(result.get("metadata") or {}),
    )
    user_repository.append_audit_log(
        db,
        actor=user,
        action="document_extracted",
        action_label="Document Extracted",
        resource_type="workspace",
        resource_id=str(item.id),
        resource_name=item.virtual_path,
        description=f"Extracted structured text and tables from {item.virtual_path} ({row.provider}).",
    )
    db.commit()
    db.refresh(row)
    return _serialize_extraction(row)


def get_latest_extraction(
    db: Session, *, user: User, item_id: str
) -> DocumentExtractionResponse:
    item = _get_owned_file(db, user=user, item_id=item_id)
    row = workspace_repository.get_latest_extraction_for_file(
        db, workspace_file_id=item.id, user_id=user.id
    )
    if row is None:
        raise AppError(
            code="NOT_FOUND",
            message="No extraction results found for this file yet.",
            status_code=404,
        )
    return _serialize_extraction(row)


def collect_resources_for_execution(
    db: Session,
    *,
    user: User,
    selected_resource_ids: list[str],
) -> list[dict[str, Any]]:
    """Read selected workspace items (or recent files) and their text/Textract content."""
    all_items = workspace_repository.list_workspace_items(
        db, user_id=user.id, include_all=True
    )
    items_by_id = {str(item.id): item for item in all_items}

    chosen: list[WorkspaceFile] = []
    for raw_id in selected_resource_ids:
        matched = items_by_id.get(raw_id)
        if matched:
            chosen.append(matched)
            if matched.resource_type == "folder":
                chosen.extend(
                    child for child in all_items if child.parent_id == matched.id
                )

    if not chosen:
        chosen = [item for item in all_items if item.resource_type == "file"][:5]

    seen_ids: set[UUID] = set()
    resources_payload: list[dict[str, Any]] = []
    for item in chosen:
        if item.id in seen_ids:
            continue
        seen_ids.add(item.id)

        text_content: str | None = None
        extraction_summary: str | None = None

        if item.resource_type == "file" and item.storage_key:
            file_path = _resolve_storage_path(item.storage_key)
            if file_path.exists():
                ext = (item.extension or "").lower()
                if ext in PREVIEWABLE_EXTENSIONS and file_path.stat().st_size <= 200_000:
                    text_content = file_path.read_text(encoding="utf-8", errors="replace")
                elif ext in OFFICE_XML_EXTENSIONS:
                    text_content = _extract_office_text(file_path, ext)
                elif ext in TEXTRACT_SUPPORTED_EXTENSIONS:
                    existing_ext = workspace_repository.get_latest_extraction_for_file(
                        db, workspace_file_id=item.id, user_id=user.id
                    )
                    if existing_ext is None:
                        try:
                            extracted = extract_file_with_textract(
                                db, user=user, item_id=str(item.id)
                            )
                            extraction_summary = (
                                f"Text:\n{extracted.extractedText or ''}\n"
                                f"KeyValues: {extracted.keyValuePairs}\n"
                                f"Tables: {extracted.tables}"
                            )
                        except AppError:
                            extraction_summary = None
                    else:
                        extraction_summary = (
                            f"Text:\n{existing_ext.extracted_text or ''}\n"
                            f"KeyValues: {existing_ext.key_value_pairs}\n"
                            f"Tables: {existing_ext.tables}"
                        )
                else:
                    extraction_summary = (
                        f"Binary/media file metadata: name={item.name}, "
                        f"extension=.{ext or 'none'}, sizeBytes={item.size_bytes or 0}, "
                        f"mimeType={item.mime_type or 'application/octet-stream'}."
                    )

        resources_payload.append(
            {
                "id": str(item.id),
                "name": item.name,
                "path": item.virtual_path,
                "resourceType": "folder" if item.resource_type == "folder" else "file",
                "mimeType": item.mime_type,
                "textContent": text_content,
                "extractionSummary": extraction_summary,
            }
        )

    return resources_payload[:10]


def ensure_folder_path(
    db: Session, *, user: User, virtual_folder_path: str
) -> WorkspaceFile | None:
    """Create missing nested folders under /workspace and return the leaf folder."""
    cleaned = virtual_folder_path.strip().replace("\\", "/")
    segments = [
        _sanitize_name(seg)
        for seg in cleaned.split("/")
        if seg and seg not in (".", "..")
    ]
    if segments and segments[0].lower() == "workspace":
        segments = segments[1:]

    if not segments:
        return None

    parent_id: UUID | None = None
    current_path = "/workspace"
    current_folder: WorkspaceFile | None = None

    for seg in segments[:5]:
        current_path = f"{current_path}/{seg}"
        existing = workspace_repository.get_workspace_item_by_path(
            db, user_id=user.id, virtual_path=current_path
        )
        if existing is not None:
            current_folder = existing
            parent_id = existing.id
            continue

        folder = workspace_repository.create_workspace_item(
            db,
            user_id=user.id,
            parent_id=parent_id,
            name=seg,
            virtual_path=current_path,
            resource_type="folder",
        )
        user_repository.append_audit_log(
            db,
            actor=user,
            action="folder_created",
            action_label="Folder Created",
            resource_type="workspace",
            resource_id=str(folder.id),
            resource_name=folder.virtual_path,
            description=f"Workflow created workspace folder {folder.virtual_path}.",
        )
        current_folder = folder
        parent_id = folder.id

    return current_folder


def save_generated_file(
    db: Session,
    *,
    user: User,
    folder_path: str,
    filename: str,
    content_text: str,
    mime_type: str = "text/markdown",
) -> WorkspaceFile:
    """Save an AI-generated output file into disk storage and Supabase workspace_files."""
    folder = ensure_folder_path(db, user=user, virtual_folder_path=folder_path)
    base_virtual_dir = folder.virtual_path if folder else "/workspace"
    parent_id = folder.id if folder else None

    clean_name = _sanitize_name(filename)
    candidate_name = clean_name
    virtual_path = f"{base_virtual_dir}/{candidate_name}"
    if workspace_repository.get_workspace_item_by_path(
        db, user_id=user.id, virtual_path=virtual_path
    ):
        stem, dot, ext = clean_name.rpartition(".")
        suffix = utc_now().strftime("%Y%m%d-%H%M%S")
        candidate_name = f"{stem}-{suffix}.{ext}" if dot else f"{clean_name}-{suffix}"
        virtual_path = f"{base_virtual_dir}/{candidate_name}"

    raw_bytes = content_text.encode("utf-8")
    storage_key = f"{user.id}/{uuid4().hex}_{candidate_name}"
    dest_path = _resolve_storage_path(storage_key)
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    dest_path.write_bytes(raw_bytes)

    ext = candidate_name.rsplit(".", 1)[-1].lower() if "." in candidate_name else "md"
    item = workspace_repository.create_workspace_item(
        db,
        user_id=user.id,
        parent_id=parent_id,
        name=candidate_name,
        virtual_path=virtual_path,
        resource_type="file",
        storage_key=storage_key,
        mime_type=mime_type,
        extension=ext,
        size_bytes=len(raw_bytes),
        sha256_checksum=hashlib.sha256(raw_bytes).hexdigest(),
        preview_supported=ext in PREVIEWABLE_EXTENSIONS,
    )
    db.flush()
    return item
