"""High-level document extraction orchestrator combining validation, Textract, and parsing."""

from __future__ import annotations

import io
import xml.etree.ElementTree as ET
import zipfile

from app.core.config import AgentSettings, get_agent_settings
from app.tools.documents.parser import parse_textract_blocks
from app.tools.documents.schemas import (
    DocumentExtractionMetadata,
    DocumentExtractionRequest,
    DocumentExtractionResult,
    DocumentKeyValue,
    DocumentTable,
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


def _extract_docx_content(
    *,
    raw_bytes: bytes,
    extract_forms: bool,
    extract_tables: bool,
) -> DocumentExtractionResult:
    """Extract paragraphs, key-value lines, and tables from a .docx archive."""
    lines: list[str] = []
    tables: list[DocumentTable] = []
    key_values: list[DocumentKeyValue] = []

    try:
        with zipfile.ZipFile(io.BytesIO(raw_bytes), "r") as zf:
            xml_targets = [
                name
                for name in ("word/document.xml", "word/header1.xml", "word/footer1.xml")
                if name in zf.namelist()
            ]
            if not xml_targets:
                raise TextractProcessingError("DOCX file does not contain word/document.xml.")

            for target in xml_targets:
                root = ET.fromstring(zf.read(target))
                container = root.find(".//{*}body")
                children = list(container) if container is not None else list(root)
                for elem in children:
                    tag = elem.tag.rsplit("}", 1)[-1]
                    if tag == "p":
                        text = "".join(t for t in elem.itertext() if t).strip()
                        if text:
                            lines.append(text)
                    elif tag == "tbl":
                        rows: list[list[str]] = []
                        for tr in elem:
                            if tr.tag.rsplit("}", 1)[-1] != "tr":
                                continue
                            row_cells: list[str] = []
                            for tc in tr:
                                if tc.tag.rsplit("}", 1)[-1] != "tc":
                                    continue
                                cell_text = " ".join(
                                    t.strip() for t in tc.itertext() if t and t.strip()
                                )
                                row_cells.append(cell_text)
                            if row_cells:
                                rows.append(row_cells)
                                lines.append(" | ".join(c for c in row_cells if c))
                        if rows and extract_tables:
                            tables.append(DocumentTable(page=1, rows=rows))
    except (zipfile.BadZipFile, ET.ParseError) as exc:
        raise TextractProcessingError(f"Failed to parse DOCX document: {exc}") from exc

    if extract_forms:
        for line in lines:
            if ":" in line:
                k, v = line.split(":", 1)
                k_clean, v_clean = k.strip(), v.strip()
                if k_clean and v_clean and len(k_clean) <= 60:
                    key_values.append(DocumentKeyValue(key=k_clean, value=v_clean, confidence=100.0))

    extracted_text = "\n".join(lines)
    return DocumentExtractionResult(
        provider="docx_xml",
        status="completed",
        extractedText=extracted_text,
        keyValuePairs=key_values,
        tables=tables,
        metadata=DocumentExtractionMetadata(
            pageCount=1,
            lineCount=len(lines),
            keyValueCount=len(key_values),
            tableCount=len(tables),
            averageConfidence=100.0 if lines else None,
            fileExtension="docx",
            sizeBytes=len(raw_bytes),
        ),
    )


def extract_document_content(
    request: DocumentExtractionRequest,
    *,
    client: BaseTextractClient | None = None,
) -> DocumentExtractionResult:
    """Validate document bytes, invoke Textract (or DOCX parser), and return structured extraction."""
    settings = get_agent_settings()
    raw_bytes = decode_base64_document(request.contentBase64)
    ext = validate_document_bytes(
        filename=request.filename,
        raw_bytes=raw_bytes,
        mime_type=request.mimeType,
        max_size_mb=settings.textract_max_file_size_mb,
    )

    if ext == "docx" and client is None:
        return _extract_docx_content(
            raw_bytes=raw_bytes,
            extract_forms=request.extractForms,
            extract_tables=request.extractTables,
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
