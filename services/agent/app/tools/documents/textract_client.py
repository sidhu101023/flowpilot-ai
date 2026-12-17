"""Textract client abstraction with Boto3 AWS provider, retries, and local Mock provider."""

from __future__ import annotations

import re
import time
from abc import ABC, abstractmethod
from typing import Any

import boto3
from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError

from app.tools.documents.validators import SYNC_TEXTRACT_MAX_BYTES

_TRANSIENT_AWS_ERROR_CODES = {
    "ProvisionedThroughputExceededException",
    "ThrottlingException",
    "InternalServerError",
    "LimitExceededException",
}


class TextractProcessingError(RuntimeError):
    """Raised when document extraction fails after configured retries."""


class BaseTextractClient(ABC):
    """Interface shared by AWS Textract and local mock providers."""

    @property
    @abstractmethod
    def provider_id(self) -> str:
        """Canonical provider identifier ('aws_textract' or 'mock_textract')."""

    @abstractmethod
    def analyze_bytes(
        self,
        *,
        document_bytes: bytes,
        filename: str,
        extract_forms: bool = True,
        extract_tables: bool = True,
    ) -> list[dict[str, Any]]:
        """Extract raw Textract Blocks from document bytes."""


class AwsTextractClient(BaseTextractClient):
    """Production AWS Textract client using Boto3 (env/IAM credentials only)."""

    def __init__(self, *, region_name: str = "us-east-1", max_retries: int = 2) -> None:
        self._region_name = region_name
        self._max_retries = max(0, max_retries)
        self._client = None

    @property
    def provider_id(self) -> str:
        return "aws_textract"

    def _get_boto_client(self):
        if self._client is None:
            self._client = boto3.client("textract", region_name=self._region_name)
        return self._client

    def analyze_bytes(
        self,
        *,
        document_bytes: bytes,
        filename: str,
        extract_forms: bool = True,
        extract_tables: bool = True,
    ) -> list[dict[str, Any]]:
        if len(document_bytes) > SYNC_TEXTRACT_MAX_BYTES:
            raise TextractProcessingError(
                "Document exceeds AWS Textract synchronous 5 MB byte limit. "
                "Upload to S3 and start an async StartDocumentAnalysis job for larger PDFs."
            )

        feature_types: list[str] = []
        if extract_forms:
            feature_types.append("FORMS")
        if extract_tables:
            feature_types.append("TABLES")

        client = self._get_boto_client()
        attempt = 0
        while True:
            try:
                if feature_types:
                    response = client.analyze_document(
                        Document={"Bytes": document_bytes},
                        FeatureTypes=feature_types,
                    )
                else:
                    response = client.detect_document_text(
                        Document={"Bytes": document_bytes},
                    )
                return list(response.get("Blocks", []))
            except NoCredentialsError as exc:
                raise TextractProcessingError(
                    "AWS credentials not found. Configure AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY "
                    "or an IAM role, or set TEXTRACT_PROVIDER=mock for local development."
                ) from exc
            except ClientError as exc:
                code = exc.response.get("Error", {}).get("Code", "")
                if code in _TRANSIENT_AWS_ERROR_CODES and attempt < self._max_retries:
                    attempt += 1
                    time.sleep(0.5 * attempt)
                    continue
                raise TextractProcessingError(f"AWS Textract error ({code}): {exc}") from exc
            except BotoCoreError as exc:
                if attempt < self._max_retries:
                    attempt += 1
                    time.sleep(0.5 * attempt)
                    continue
                raise TextractProcessingError(f"AWS Textract transport error: {exc}") from exc


class MockTextractClient(BaseTextractClient):
    """Local development & test Textract provider emitting authentic Textract Blocks."""

    @property
    def provider_id(self) -> str:
        return "mock_textract"

    def analyze_bytes(
        self,
        *,
        document_bytes: bytes,
        filename: str,
        extract_forms: bool = True,
        extract_tables: bool = True,
    ) -> list[dict[str, Any]]:
        # If the PDF contains uncompressed literal text strings `(line)`, extract them cleanly.
        literal_texts = [
            match.replace(rb"\(", b"(").replace(rb"\)", b")").strip()
            for match in re.findall(rb"\(([^()]{3,300})\)", document_bytes)
        ]
        decoded_lines = [
            bytes_chunk.decode("utf-8", errors="ignore").strip()
            for bytes_chunk in literal_texts
        ]
        readable_lines = [line for line in decoded_lines if any(ch.isalnum() for ch in line)]
        if readable_lines:
            blocks: list[dict[str, Any]] = [
                {
                    "Id": f"line-{idx}",
                    "BlockType": "LINE",
                    "Page": 1,
                    "Text": line,
                    "Confidence": 98.5,
                }
                for idx, line in enumerate(readable_lines[:80], start=1)
            ]
            if extract_forms:
                for idx, line in enumerate(readable_lines[:20], start=1):
                    if ":" in line:
                        k_part, v_part = line.split(":", 1)
                        k_clean, v_clean = k_part.strip(), v_part.strip()
                        if k_clean and v_clean:
                            blocks.extend(
                                [
                                    {"Id": f"w-k{idx}", "BlockType": "WORD", "Text": f"{k_clean}:"},
                                    {"Id": f"w-v{idx}", "BlockType": "WORD", "Text": v_clean},
                                    {
                                        "Id": f"kv-k{idx}",
                                        "BlockType": "KEY_VALUE_SET",
                                        "EntityTypes": ["KEY"],
                                        "Confidence": 97.5,
                                        "Relationships": [
                                            {"Type": "CHILD", "Ids": [f"w-k{idx}"]},
                                            {"Type": "VALUE", "Ids": [f"kv-v{idx}"]},
                                        ],
                                    },
                                    {
                                        "Id": f"kv-v{idx}",
                                        "BlockType": "KEY_VALUE_SET",
                                        "EntityTypes": ["VALUE"],
                                        "Relationships": [{"Type": "CHILD", "Ids": [f"w-v{idx}"]}],
                                    },
                                ]
                            )
            return blocks

        size_kb = max(1, round(len(document_bytes) / 1024))
        blocks: list[dict[str, Any]] = [
            {
                "Id": "line-1",
                "BlockType": "LINE",
                "Page": 1,
                "Text": f"FlowPilot Document Preview ({filename})",
                "Confidence": 99.4,
            },
            {
                "Id": "line-2",
                "BlockType": "LINE",
                "Page": 1,
                "Text": "Vendor: Acme Cloud Services | Invoice #: INV-2026-1042",
                "Confidence": 98.7,
            },
            {
                "Id": "line-3",
                "BlockType": "LINE",
                "Page": 1,
                "Text": f"Document Size: {size_kb} KB | Total Amount: $1,250.00",
                "Confidence": 98.2,
            },
        ]

        if extract_forms:
            blocks.extend(
                [
                    {"Id": "w-k1", "BlockType": "WORD", "Text": "Invoice Number:"},
                    {"Id": "w-v1", "BlockType": "WORD", "Text": "INV-2026-1042"},
                    {
                        "Id": "kv-k1",
                        "BlockType": "KEY_VALUE_SET",
                        "EntityTypes": ["KEY"],
                        "Confidence": 98.5,
                        "Relationships": [
                            {"Type": "CHILD", "Ids": ["w-k1"]},
                            {"Type": "VALUE", "Ids": ["kv-v1"]},
                        ],
                    },
                    {
                        "Id": "kv-v1",
                        "BlockType": "KEY_VALUE_SET",
                        "EntityTypes": ["VALUE"],
                        "Relationships": [{"Type": "CHILD", "Ids": ["w-v1"]}],
                    },
                    {"Id": "w-k2", "BlockType": "WORD", "Text": "Total Amount:"},
                    {"Id": "w-v2", "BlockType": "WORD", "Text": "$1,250.00"},
                    {
                        "Id": "kv-k2",
                        "BlockType": "KEY_VALUE_SET",
                        "EntityTypes": ["KEY"],
                        "Confidence": 97.9,
                        "Relationships": [
                            {"Type": "CHILD", "Ids": ["w-k2"]},
                            {"Type": "VALUE", "Ids": ["kv-v2"]},
                        ],
                    },
                    {
                        "Id": "kv-v2",
                        "BlockType": "KEY_VALUE_SET",
                        "EntityTypes": ["VALUE"],
                        "Relationships": [{"Type": "CHILD", "Ids": ["w-v2"]}],
                    },
                ]
            )

        if extract_tables:
            blocks.extend(
                [
                    {"Id": "tc-1", "BlockType": "WORD", "Text": "Item"},
                    {"Id": "tc-2", "BlockType": "WORD", "Text": "Amount"},
                    {"Id": "tc-3", "BlockType": "WORD", "Text": "Cloud Hosting"},
                    {"Id": "tc-4", "BlockType": "WORD", "Text": "$1,250.00"},
                    {
                        "Id": "cell-1",
                        "BlockType": "CELL",
                        "RowIndex": 1,
                        "ColumnIndex": 1,
                        "Relationships": [{"Type": "CHILD", "Ids": ["tc-1"]}],
                    },
                    {
                        "Id": "cell-2",
                        "BlockType": "CELL",
                        "RowIndex": 1,
                        "ColumnIndex": 2,
                        "Relationships": [{"Type": "CHILD", "Ids": ["tc-2"]}],
                    },
                    {
                        "Id": "cell-3",
                        "BlockType": "CELL",
                        "RowIndex": 2,
                        "ColumnIndex": 1,
                        "Relationships": [{"Type": "CHILD", "Ids": ["tc-3"]}],
                    },
                    {
                        "Id": "cell-4",
                        "BlockType": "CELL",
                        "RowIndex": 2,
                        "ColumnIndex": 2,
                        "Relationships": [{"Type": "CHILD", "Ids": ["tc-4"]}],
                    },
                    {
                        "Id": "table-1",
                        "BlockType": "TABLE",
                        "Page": 1,
                        "Relationships": [
                            {
                                "Type": "CHILD",
                                "Ids": ["cell-1", "cell-2", "cell-3", "cell-4"],
                            }
                        ],
                    },
                ]
            )

        return blocks
