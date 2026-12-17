"""Validation helpers for supported AWS Textract document types and sizes."""

from __future__ import annotations

import base64
from pathlib import Path

SUPPORTED_TEXTRACT_EXTENSIONS = {"pdf", "png", "jpg", "jpeg", "tiff", "tif", "docx"}
SUPPORTED_TEXTRACT_MIME_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/tiff",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

SYNC_TEXTRACT_MAX_BYTES = 5 * 1024 * 1024


class DocumentValidationError(ValueError):
    """Raised when a document fails format, signature, or size validation."""


def validate_document_bytes(
    *,
    filename: str,
    raw_bytes: bytes,
    mime_type: str | None = None,
    max_size_mb: int = 10,
) -> str:
    """Validate extension, MIME type, non-empty payload, size limit, and magic header."""
    cleaned_name = Path(filename).name.strip()
    if not cleaned_name or "." not in cleaned_name:
        raise DocumentValidationError("Document filename must include a valid extension.")

    ext = cleaned_name.rsplit(".", 1)[-1].lower()
    if ext not in SUPPORTED_TEXTRACT_EXTENSIONS:
        allowed = ", ".join(sorted(SUPPORTED_TEXTRACT_EXTENSIONS))
        raise DocumentValidationError(
            f"Unsupported document format '.{ext}'. Textract supports: {allowed}."
        )

    if mime_type:
        normalized_mime = mime_type.split(";", 1)[0].strip().lower()
        if (
            normalized_mime != "application/octet-stream"
            and normalized_mime not in SUPPORTED_TEXTRACT_MIME_TYPES
        ):
            raise DocumentValidationError(
                f"Unsupported MIME type '{normalized_mime}' for document extraction."
            )

    if not raw_bytes:
        raise DocumentValidationError("Document payload cannot be empty.")

    max_bytes = max_size_mb * 1024 * 1024
    if len(raw_bytes) > max_bytes:
        raise DocumentValidationError(
            f"Document exceeds maximum allowed size of {max_size_mb} MB."
        )

    _validate_magic_signature(ext, raw_bytes)
    return ext


def _validate_magic_signature(ext: str, raw_bytes: bytes) -> None:
    """Check leading file signature bytes so mislabeled files are rejected early."""
    if ext == "pdf" and not raw_bytes.startswith(b"%PDF-"):
        raise DocumentValidationError("File extension is .pdf but content is not a valid PDF header.")
    if ext == "png" and not raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        raise DocumentValidationError("File extension is .png but content is not a valid PNG header.")
    if ext in ("jpg", "jpeg") and not raw_bytes.startswith(b"\xff\xd8\xff"):
        raise DocumentValidationError("File extension is .jpg/.jpeg but content is not a valid JPEG header.")
    if ext in ("tiff", "tif") and not (
        raw_bytes.startswith(b"II*\x00") or raw_bytes.startswith(b"MM\x00*")
    ):
        raise DocumentValidationError("File extension is .tiff but content is not a valid TIFF header.")
    if ext == "docx" and not raw_bytes.startswith(b"PK\x03\x04"):
        raise DocumentValidationError("File extension is .docx but content is not a valid DOCX archive.")


def decode_base64_document(content_base64: str) -> bytes:
    """Decode base64-encoded document bytes with clear validation error."""
    try:
        return base64.b64decode(content_base64, validate=True)
    except Exception as exc:
        raise DocumentValidationError("Invalid base64 document payload.") from exc
