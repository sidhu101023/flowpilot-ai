"""Unit and LangGraph integration tests for discover, verify, and recover nodes."""

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from app.graph.builder import run_execution_graph, run_planning_graph
from app.llm.base import BaseLLMProvider
from app.main import app
from app.schemas.execution import (
    AdaptationPolicySchema,
    AgentExecuteRequest,
    LlmExecutionArtifactOutput,
    WorkspaceResourceInput,
)
from app.schemas.planning import AiWorkflowPlanRequest


class _UnsafeOutputProvider(BaseLLMProvider):
    """Returns output with a secret token and bad JSON to test verify -> recover."""

    def __init__(self, *, mode: str = "secret") -> None:
        self.mode = mode
        self.calls = 0

    @property
    def provider_name(self) -> str:
        return "gemini"

    @property
    def model_name(self) -> str:
        return "gemini-2.5-flash"

    def is_configured(self) -> bool:
        return True

    def generate_structured(self, *, system_prompt: str, user_prompt: str, schema):
        self.calls += 1
        if self.mode == "secret":
            return LlmExecutionArtifactOutput(
                outputSummary="Processed files with key AIzaSyDummySecretToken123456789012345.",
                targetFolderPath="/workspace/Reports",
                outputFilename="audit-report.md",
                mimeType="text/markdown",
                outputContent="# Report\n\nCommand: rm -rf /tmp/bad and AIzaSyDummySecretToken123456789012345",
                stepNotes=["Generated initial draft."],
            )
        if self.mode == "bad_json_then_fix":
            if self.calls == 1:
                return LlmExecutionArtifactOutput(
                    outputSummary="Structured JSON summary of workspace.",
                    targetFolderPath="/workspace/Reports",
                    outputFilename="summary.json",
                    mimeType="application/json",
                    outputContent="{not valid json",
                    stepNotes=["Attempt 1."],
                )
            assert "Recovery Feedback" in user_prompt
            return LlmExecutionArtifactOutput(
                outputSummary="Valid JSON summary of workspace.",
                targetFolderPath="/workspace/Reports",
                outputFilename="summary.json",
                mimeType="application/json",
                outputContent=json.dumps({"status": "ok", "count": 2}),
                stepNotes=["Attempt 2 succeeded."],
            )
        if self.mode == "always_bad_json":
            return LlmExecutionArtifactOutput(
                outputSummary="Structured JSON summary of workspace.",
                targetFolderPath="/workspace/Reports",
                outputFilename="summary.json",
                mimeType="application/json",
                outputContent="plain non-json text output for testing deterministic wrap",
                stepNotes=["Raw text."],
            )
        raise RuntimeError("Transient Gemini timeout")


def test_planning_graph_discovery_adds_pdf_and_folder_hints(monkeypatch) -> None:
    from app.llm.gemini_provider import GeminiProvider

    monkeypatch.setattr(
        "app.graph.nodes.plan.get_llm_provider",
        lambda _settings=None: GeminiProvider(api_key="", model="gemini-flash-latest"),
    )
    req = AiWorkflowPlanRequest(
        prompt="Extract totals from invoice PDFs in Inbox",
        category="Documentation & Reports",
        selectedResourcePaths=["/workspace/Inbox", "/workspace/Inbox/jan_invoice.pdf"],
    )
    res = run_planning_graph(req)
    joined_notes = " ".join(res.adaptationNotes)
    assert "Textract" in joined_notes
    assert "discovery" in joined_notes.lower()


def test_execution_graph_skips_unsafe_resource_and_redacts_secrets() -> None:
    req = AgentExecuteRequest(
        workflowName="Security Audit",
        workflowDescription="Audit workspace files",
        inputs={"source": "/workspace/Docs"},
        resources=[
            WorkspaceResourceInput(
                id="bad",
                name="passwd",
                path="../../etc/passwd",
                resourceType="file",
                textContent="root:x:0:0",
            ),
            WorkspaceResourceInput(
                id="good",
                name="notes.md",
                path="/workspace/Docs/notes.md",
                resourceType="file",
                textContent="Quarterly audit notes.",
            ),
        ],
    )
    res = run_execution_graph(req, llm_provider=_UnsafeOutputProvider(mode="secret"))

    assert res.verificationPassed is True
    assert res.recoveryAttempts >= 1
    assert "AIza" not in res.outputSummary
    assert "AIza" not in res.outputContent
    assert "[REDACTED_SECRET]" in res.outputContent
    assert "[REMOVED_UNSAFE_COMMAND]" in res.outputContent
    assert any("skipped unsafe resource path" in e.lower() for e in res.adaptationEvents)


def test_execution_graph_retries_llm_on_invalid_json_then_passes() -> None:
    provider = _UnsafeOutputProvider(mode="bad_json_then_fix")
    req = AgentExecuteRequest(
        workflowName="Export JSON",
        workflowDescription="Export structured JSON report",
        adaptationPolicy=AdaptationPolicySchema(autoRecoveryAttempts=1),
    )
    res = run_execution_graph(req, llm_provider=provider)

    assert provider.calls == 2
    assert res.verificationPassed is True
    assert res.recoveryAttempts == 1
    assert json.loads(res.outputContent) == {"status": "ok", "count": 2}


def test_execution_graph_deterministically_repairs_json_when_retries_exhausted() -> None:
    provider = _UnsafeOutputProvider(mode="always_bad_json")
    req = AgentExecuteRequest(
        workflowName="Export JSON",
        workflowDescription="Export structured JSON report",
        adaptationPolicy=AdaptationPolicySchema(autoRecoveryAttempts=0),
    )
    res = run_execution_graph(req, llm_provider=provider)

    assert res.verificationPassed is True
    parsed = json.loads(res.outputContent)
    assert parsed["recovered"] is True


def test_execution_graph_recovers_after_transient_llm_error() -> None:
    provider = _UnsafeOutputProvider(mode="transient_error")
    req = AgentExecuteRequest(
        workflowName="Weekly Digest",
        workflowDescription="Summarize workspace docs",
        adaptationPolicy=AdaptationPolicySchema(autoRecoveryAttempts=1),
        resources=[
            WorkspaceResourceInput(
                id="r1",
                name="summary.txt",
                path="/workspace/Docs/summary.txt",
                resourceType="file",
                textContent="Project milestone reached.",
            )
        ],
    )
    res = run_execution_graph(req, llm_provider=provider)

    assert provider.calls == 2
    assert res.isDemoFallback is True
    assert res.verificationPassed is True
    assert any("fallback activated" in e.lower() for e in res.adaptationEvents)


def test_execution_endpoint_enforces_fail_and_ask_user_missing_file_policies(monkeypatch) -> None:
    from app.llm.gemini_provider import GeminiProvider

    monkeypatch.setattr(
        "app.graph.nodes.execute.get_llm_provider",
        lambda _settings=None: GeminiProvider(api_key="", model="gemini-flash-latest"),
    )
    client = TestClient(app)

    fail_resp = client.post(
        "/agent/execute",
        json={
            "workflowName": "Missing File Check",
            "workflowDescription": "Read invoices",
            "inputs": {"folder": "/workspace/MissingFolder"},
            "resources": [],
            "adaptationPolicy": {"handleMissingFiles": "fail", "autoRecoveryAttempts": 1},
        },
    )
    assert fail_resp.status_code == 400
    assert "handleMissingFiles='fail'" in fail_resp.json()["detail"]

    ask_resp = client.post(
        "/agent/execute",
        json={
            "workflowName": "Missing File Ask",
            "workflowDescription": "Read invoices",
            "inputs": {"folder": "/workspace/MissingFolder"},
            "resources": [],
            "adaptationPolicy": {"handleMissingFiles": "ask_user", "autoRecoveryAttempts": 1},
        },
    )
    assert ask_resp.status_code == 200
    body = ask_resp.json()
    assert body["verificationPassed"] is True
    assert "Action Needed" in body["outputContent"]
    assert any("ask_user" in e for e in body["adaptationEvents"])
