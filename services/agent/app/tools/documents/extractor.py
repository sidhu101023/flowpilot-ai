"""High-level document extraction orchestrator combining validation, Textract, and parsing."""

from __future__ import annotations

from app.core.config import AgentSettings, get_agent_settings
from app.tools.documents.parser import parse_textract_blocks
from app.tools.documents.schemas import (
    DocumentExtractionRequest,
    DocumentExtractionResult,
)
from app.tools.documents.textract_client import (
    AwsTextractClient,
    BaseTextractClient,
    MockTextractClient,
    TextractProcessingError,
)
from app.tools.documents.validators import (
    decode_base64_document,
    validate_document_bytes,
)


def get_textract_client(settings: AgentSettings | None = None) -> BaseTextractClient:
    """Resolve the configured Textract provider ('mock' or 'aws')."""
    cfg = settings or get_agent_settings()
    provider = cfg.textract_provider.strip().lower()
    if provider in ("aws", "aws_textract"):
        return AwsTextractClient(
            region_name=cfg.aws_region,
            max_retries=cfg.textract_max_retries,
        )
    if provider in ("mock", "mock_textract"):
        return MockTextractClient()
    raise TextractProcessingError(
        f"Unsupported TEXTRACT_PROVIDER '{cfg.textract_provider}'. Use 'mock' or 'aws'."
    )


def extract_document_content(
    request: DocumentExtractionRequest,
    *,
    client: BaseTextractClient | None = None,
) -> DocumentExtractionResult:
    """Validate document bytes, invoke Textract (or mock), and return structured extraction."""
    settings = get_agent_settings()
    raw_bytes = decode_base64_document(request.contentBase64)
    ext = validate_document_bytes(
        filename=request.filename,
        raw_bytes=raw_bytes,
        mime_type=request.mimeType,
        max_size_mb=settings.textract_max_file_size_mb,
    )

    active_client = client or get_textract_client(settings)
    blocks = active_client.analyze_bytes(
        document_bytes=raw_bytes,
        filename=request.filename,
        extract_forms=request.extractForms,
        extract_tables=request.extractTables,
    )
    text, key_values, tables, metadata = parse_textract_blocks(
        blocks=blocks,
        file_extension=ext,
        size_bytes=len(raw_bytes),
    )

    return DocumentExtractionResult(
        provider=active_client.provider_id,  # type: ignore[arg-type]
        status="completed",
        extractedText=text,
        keyValuePairs=key_values,
        tables=tables,
        metadata=metadata,
    )
