"""Unit tests for /agent/execute Gemini execution synthesis and path sanitization."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.graph.nodes.execute import execute_workflow_with_llm
from app.llm.base import BaseLLMProvider
from app.main import app
from app.schemas.execution import (
    AgentExecuteRequest,
    LlmExecutionArtifactOutput,
    WorkspaceResourceInput,
)


class FakeExecuteGeminiProvider(BaseLLMProvider):
    @property
    def provider_name(self) -> str:
        return "gemini"

    @property
    def model_name(self) -> str:
        return "gemini-2.5-flash"

    def is_configured(self) -> bool:
        return True

    def generate_structured(self, *, system_prompt: str, user_prompt: str, schema):
        return LlmExecutionArtifactOutput(
            outputSummary="Summarized invoice totals into /workspace/Reports/invoice-summary.md.",
            targetFolderPath="../../etc/unsafe",  # should be clamped back into /workspace/Reports
            outputFilename="../invoice summary?.md",
            mimeType="text/markdown",
            outputContent="# Invoice Summary\n\n- Acme Cloud Services: $1,250.00\n",
            stepNotes=["Processed 1 invoice PDF."],
        )


def test_execute_clamps_unsafe_paths_and_returns_real_content() -> None:
    req = AgentExecuteRequest(
        workflowName="Invoice Summary",
        workflowDescription="Summarize invoices",
        inputs={"source": "/workspace/Invoices"},
        resources=[
            WorkspaceResourceInput(
                id="f1",
                name="invoice.pdf",
                path="/workspace/Invoices/invoice.pdf",
                resourceType="file",
                extractionSummary="Invoice #INV-1042 Total $1,250.00",
            )
        ],
    )
    res = execute_workflow_with_llm(req, llm_provider=FakeExecuteGeminiProvider())

    assert res.isDemoFallback is False
    assert res.targetFolderPath == "/workspace/Reports"
    assert res.outputFilename == "invoice-summary-.md"
    assert "$1,250.00" in res.outputContent


def test_agent_execute_endpoint_fallback_works(monkeypatch) -> None:
    from app.llm.gemini_provider import GeminiProvider

    monkeypatch.setattr(
        "app.graph.nodes.execute.get_llm_provider",
        lambda _settings=None: GeminiProvider(api_key="", model="gemini-flash-latest"),
    )
    client = TestClient(app)
    resp = client.post(
        "/agent/execute",
        json={
            "workflowName": "Study Digest",
            "workflowDescription": "Summarize lecture notes",
            "inputs": {"folder": "/workspace/Notes"},
            "steps": [{"title": "Summarize Notes"}],
            "resources": [
                {
                    "id": "n1",
                    "name": "lec1.txt",
                    "path": "/workspace/Notes/lec1.txt",
                    "resourceType": "file",
                    "textContent": "Linear regression minimizes squared error.",
                }
            ],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["targetFolderPath"].startswith("/workspace")
    assert body["outputFilename"].endswith((".md", ".txt", ".json"))
    assert len(body["outputContent"]) > 20
