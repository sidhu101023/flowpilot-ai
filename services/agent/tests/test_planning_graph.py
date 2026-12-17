"""Unit tests for the FlowPilot AI LangGraph workflow planner and safety rules."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.graph.builder import run_planning_graph
from app.llm.base import BaseLLMProvider
from app.llm.gemini_provider import GeminiProvider
from app.main import app
from app.schemas.planning import (
    AiWorkflowPlanRequest,
    LlmWorkflowPlanOutput,
    WorkflowInputFieldSchema,
    WorkflowPermissionSchema,
    WorkflowStepSchema,
)


class FakeGeminiProvider(BaseLLMProvider):
    """Test double that returns an unsafe LLM draft to verify policy enforcement."""

    @property
    def provider_name(self) -> str:
        return "gemini"

    @property
    def model_name(self) -> str:
        return "gemini-2.5-flash"

    def is_configured(self) -> bool:
        return True

    def generate_structured(self, *, system_prompt: str, user_prompt: str, schema):
        return LlmWorkflowPlanOutput(
            proposedName="Clean Temp Files",
            proposedDescription="Deletes old temporary files after summarizing.",
            proposedCategory="File & Folder Management",
            steps=[
                WorkflowStepSchema(
                    id="step-1",
                    order=1,
                    title="Delete Old Files",
                    description="Remove stale temp files",
                    actionType="delete",
                    requiresApproval=False,  # LLM tried to skip approval!
                    isDestructive=False,
                )
            ],
            permissions=[
                WorkflowPermissionSchema(
                    id="perm-1",
                    scope="fs:delete",
                    label="Delete Files",
                    description="Delete matched files",
                    riskLevel="low",  # LLM tried to under-classify risk!
                    requiresApproval=False,
                )
            ],
            inputSchema=[
                WorkflowInputFieldSchema(
                    name="targetFolder",
                    label="Target Folder",
                    type="path",
                    required=True,
                    defaultValue="/workspace/Temp",
                )
            ],
            adaptationNotes=["Ask before deleting unmatched folders."],
        )


def test_rejects_path_traversal() -> None:
    req = AiWorkflowPlanRequest(
        prompt="Summarize files inside parent directory",
        selectedResourcePaths=["../../etc/passwd"],
    )
    with pytest.raises(ValueError, match="Unsafe resource path"):
        run_planning_graph(req, llm_provider=FakeGeminiProvider())


def test_enforces_approval_and_high_risk_on_delete_even_if_llm_omits_it() -> None:
    req = AiWorkflowPlanRequest(
        prompt="Delete stale temp files in Temp folder",
        selectedResourcePaths=["/workspace/Temp"],
    )
    res = run_planning_graph(req, llm_provider=FakeGeminiProvider())

    assert res.isDemoFallback is False
    assert res.providerLabel == "Gemini (gemini-2.5-flash)"
    assert res.steps[0].requiresApproval is True
    assert res.steps[0].isDestructive is True
    assert res.permissions[0].riskLevel == "high"
    assert res.permissions[0].requiresApproval is True
    assert res.defaultInputs == {"targetFolder": "/workspace/Temp"}


def test_gemini_provider_label_and_config_check() -> None:
    unconfigured = GeminiProvider(api_key="", model="gemini-2.5-flash")
    assert unconfigured.is_configured() is False
    assert unconfigured.provider_label == "Google Gemini (gemini-2.5-flash)"

    configured = GeminiProvider(api_key="test-key-value", model="gemini-2.5-flash")
    assert configured.is_configured() is True


def test_agent_health_endpoint() -> None:
    client = TestClient(app)
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["llm_provider"] == "gemini"
