"""End-to-end integration test for Auth + Workflow Persistence against Supabase PostgreSQL."""

from __future__ import annotations

import json
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db.session import SessionLocal
from app.main import app
from app.models.identity import User
from app.models.system import AuditLog


def test_auth_and_workflow_crud_roundtrip_on_supabase() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    unique_email = f"verify-{uuid4().hex[:10]}@flowpilot.test"
    password = "StrongPassword123!"
    created_user_id: UUID | None = None

    try:
        # 1. Register
        reg_resp = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Supabase Test User",
                "email": unique_email,
                "password": password,
                "accepted_terms": True,
            },
        )
        assert reg_resp.status_code == 201, reg_resp.text
        reg_data = reg_resp.json()["data"]
        created_user_id = UUID(reg_data["user"]["id"])
        assert reg_data["user"]["email"] == unique_email
        assert reg_data["user"]["onboardingCompleted"] is False

        # 2. Login with same credentials
        login_resp = client.post(
            "/api/v1/auth/login",
            json={
                "email": unique_email,
                "password": password,
                "rememberMe": True,
            },
        )
        assert login_resp.status_code == 200, login_resp.text
        token = login_resp.json()["data"]["accessToken"]
        headers = {"Authorization": f"Bearer {token}"}

        # 3. Verify /auth/me and onboarding update
        me_resp = client.get("/api/v1/auth/me", headers=headers)
        assert me_resp.status_code == 200
        assert me_resp.json()["data"]["email"] == unique_email

        onboard_resp = client.put(
            "/api/v1/users/me/onboarding",
            headers=headers,
            json={
                "fullName": "Supabase Test User",
                "country": "India",
                "timezone": "Asia/Kolkata",
                "professionalRole": "college_student",
                "interests": ["ai_machine_learning"],
                "automationGoals": "Automate document workflows",
                "preferredProvider": "google_gemini",
                "aiExecutionLocation": "cloud",
                "language": "en",
            },
        )
        assert onboard_resp.status_code == 200

        # 4. Create workflow in Supabase
        create_resp = client.post(
            "/api/v1/workflows",
            headers=headers,
            json={
                "name": "Invoice Digest Flow",
                "description": "Summarize PDF invoices safely.",
                "category": "Documentation & Reports",
                "sourceType": "ai_generated",
                "naturalLanguagePrompt": "Summarize PDF invoices",
                "steps": [
                    {
                        "id": "ai-step-1",
                        "order": 1,
                        "title": "Discover Invoices",
                        "description": "Scan /workspace/Invoices",
                        "actionType": "discover",
                        "requiresApproval": False,
                    }
                ],
                "permissions": [],
                "inputSchema": [],
                "defaultInputs": {},
            },
        )
        assert create_resp.status_code == 201, create_resp.text
        wf = create_resp.json()["data"]
        wf_id = wf["id"]
        assert wf["version"] == "1.0.0"

        # 5. List, update (bumps version), duplicate, export, delete
        list_resp = client.get("/api/v1/workflows", headers=headers)
        assert list_resp.status_code == 200
        assert any(item["id"] == wf_id for item in list_resp.json()["data"])

        patch_resp = client.patch(
            f"/api/v1/workflows/{wf_id}",
            headers=headers,
            json={
                "isPinned": True,
                "steps": [
                    {
                        "id": "ai-step-1",
                        "order": 1,
                        "title": "Discover Invoices",
                        "description": "Scan /workspace/Invoices",
                        "actionType": "discover",
                        "requiresApproval": False,
                    },
                    {
                        "id": "ai-step-2",
                        "order": 2,
                        "title": "Verify Totals",
                        "description": "Verify summary output",
                        "actionType": "verify",
                        "requiresApproval": False,
                    },
                ],
            },
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["data"]["version"] == "1.0.1"
        assert patch_resp.json()["data"]["isPinned"] is True

        dup_resp = client.post(f"/api/v1/workflows/{wf_id}/duplicate", headers=headers)
        assert dup_resp.status_code == 201
        dup_id = dup_resp.json()["data"]["id"]
        assert dup_resp.json()["data"]["name"] == "Invoice Digest Flow (Copy)"

        exp_resp = client.get(f"/api/v1/workflows/{wf_id}/export", headers=headers)
        assert exp_resp.status_code == 200
        exported = json.loads(exp_resp.json()["data"]["content"])
        assert exported["name"] == "Invoice Digest Flow"

        assert client.delete(f"/api/v1/workflows/{dup_id}", headers=headers).status_code == 204
        assert client.delete(f"/api/v1/workflows/{wf_id}", headers=headers).status_code == 204

        # 6. Logout revokes JWT session immediately
        logout_resp = client.post("/api/v1/auth/logout", headers=headers)
        assert logout_resp.status_code == 200

        revoked_me = client.get("/api/v1/auth/me", headers=headers)
        assert revoked_me.status_code == 401
        assert revoked_me.json()["code"] == "SESSION_REVOKED"
    finally:
        if created_user_id is not None:
            with SessionLocal() as db:
                db.execute(delete(AuditLog).where(AuditLog.actor_user_id == created_user_id))
                db.execute(delete(User).where(User.id == created_user_id))
                db.commit()
