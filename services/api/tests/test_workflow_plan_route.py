"""Tests for POST /api/v1/workflows/plan proxy endpoint and auth protection."""

from __future__ import annotations

from datetime import datetime, timezone
from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient

from app.core.security import get_current_user
from app.main import app
from app.schemas.workflow import AiWorkflowPlanResponse


def test_workflows_plan_requires_authentication() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    resp = client.post(
        "/api/v1/workflows/plan",
        json={
            "prompt": "Summarize PDF invoices into a weekly report",
            "category": "Documentation & Reports",
            "selectedResourcePaths": ["/workspace/Invoices"],
        },
    )
    assert resp.status_code == 401
    assert resp.json()["code"] == "UNAUTHORIZED"


def test_workflows_plan_envelopes_agent_response(monkeypatch) -> None:
    fake_user = SimpleNamespace(
        id=uuid4(),
        email="tester@example.com",
        full_name="Test User",
        account_role="user",
        platform_role=SimpleNamespace(slug="member", name="Member", grants_admin_portal=False),
        onboarding_completed=True,
        created_at=datetime.now(timezone.utc),
    )
    app.dependency_overrides[get_current_user] = lambda: fake_user

    fake_plan = AiWorkflowPlanResponse(
        isDemoFallback=False,
        providerLabel="Google Gemini (gemini-2.5-flash)",
        proposedName="Invoice Summary",
        proposedDescription="Extracts totals from PDF invoices.",
        proposedCategory="Documentation & Reports",
        steps=[],
        permissions=[],
        inputSchema=[],
        defaultInputs={},
        adaptationNotes=[],
    )

    monkeypatch.setattr(
        "app.api.v1.endpoints.workflows.request_workflow_plan",
        lambda payload: fake_plan,
    )

    try:
        client = TestClient(app)
        resp = client.post(
            "/api/v1/workflows/plan",
            json={
                "prompt": "Summarize PDF invoices into a weekly report",
                "category": "Documentation & Reports",
                "selectedResourcePaths": ["/workspace/Invoices"],
            },
        )

        assert resp.status_code == 200
        body = resp.json()
        assert body["data"]["proposedName"] == "Invoice Summary"
        assert body["data"]["providerLabel"] == "Google Gemini (gemini-2.5-flash)"
        assert "requestId" in body["meta"]
        assert "timestamp" in body["meta"]
    finally:
        app.dependency_overrides.clear()
