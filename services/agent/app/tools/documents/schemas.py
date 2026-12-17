"""Pydantic schemas for AWS Textract document extraction."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class DocumentKeyValue(BaseModel):
    """Extracted form key-value pair from a document."""

    key: str
    value: str
    confidence: float | None = Field(default=None, ge=0.0, le=100.0)


class DocumentTable(BaseModel):
    """Extracted table grid from a document."""

    page: int = Field(default=1, ge=1)
    rows: list[list[str]] = Field(default_factory=list)


class DocumentExtractionMetadata(BaseModel):
    """Summary metadata for a completed extraction."""

    pageCount: int = Field(default=1, ge=1)
    lineCount: int = Field(default=0, ge=0)
    keyValueCount: int = Field(default=0, ge=0)
    tableCount: int = Field(default=0, ge=0)
    averageConfidence: float | None = Field(default=None, ge=0.0, le=100.0)
    fileExtension: str
    sizeBytes: int = Field(ge=0)


class DocumentExtractionRequest(BaseModel):
    """Payload sent to /agent/documents/extract."""

    filename: str = Field(min_length=1, max_length=255)
    mimeType: str | None = None
    contentBase64: str = Field(min_length=1)
    extractForms: bool = True
    extractTables: bool = True


class DocumentExtractionResult(BaseModel):
    """Structured extraction output persisted to document_extractions."""

    provider: Literal["aws_textract", "mock_textract", "docx_xml"]
    status: Literal["completed", "failed"]
    textractJobId: str | None = None
    extractedText: str = ""
    keyValuePairs: list[DocumentKeyValue] = Field(default_factory=list)
    tables: list[DocumentTable] = Field(default_factory=list)
    metadata: DocumentExtractionMetadata
