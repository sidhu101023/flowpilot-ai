"""Unit tests for the AWS Textract document processing module."""

from __future__ import annotations

import base64

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.tools.documents.extractor import extract_document_content
from app.tools.documents.schemas import DocumentExtractionRequest
from app.tools.documents.textract_client import MockTextractClient
from app.tools.documents.validators import DocumentValidationError

SAMPLE_PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"


def test_extracts_text_forms_and_tables_with_mock_textract() -> None:
    req = DocumentExtractionRequest(
        filename="invoice_jan.pdf",
        mimeType="application/pdf",
        contentBase64=base64.b64encode(SAMPLE_PDF_BYTES).decode("ascii"),
    )
    result = extract_document_content(req, client=MockTextractClient())

    assert result.provider == "mock_textract"
    assert result.status == "completed"
    assert "FlowPilot Document Preview (invoice_jan.pdf)" in result.extractedText
    assert len(result.keyValuePairs) == 2
    assert result.keyValuePairs[0].key == "Invoice Number"
    assert result.keyValuePairs[0].value == "INV-2026-1042"
    assert len(result.tables) == 1
    assert result.tables[0].rows[0] == ["Item", "Amount"]
    assert result.metadata.fileExtension == "pdf"
    assert result.metadata.sizeBytes == len(SAMPLE_PDF_BYTES)


def test_rejects_unsupported_extension() -> None:
    req = DocumentExtractionRequest(
        filename="script.exe",
        mimeType="application/octet-stream",
        contentBase64=base64.b64encode(b"MZ1234").decode("ascii"),
    )
    with pytest.raises(DocumentValidationError, match="Unsupported document format"):
        extract_document_content(req, client=MockTextractClient())


def test_rejects_mislabeled_pdf_magic_bytes() -> None:
    req = DocumentExtractionRequest(
        filename="fake.pdf",
        mimeType="application/pdf",
        contentBase64=base64.b64encode(b"NOT_A_REAL_PDF").decode("ascii"),
    )
    with pytest.raises(DocumentValidationError, match="not a valid PDF header"):
        extract_document_content(req, client=MockTextractClient())


def test_agent_document_extract_endpoint() -> None:
    client = TestClient(app)
    resp = client.post(
        "/agent/documents/extract",
        json={
            "filename": "receipt.pdf",
            "mimeType": "application/pdf",
            "contentBase64": base64.b64encode(SAMPLE_PDF_BYTES).decode("ascii"),
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["provider"] == "mock_textract"
    assert body["metadata"]["keyValueCount"] == 2
