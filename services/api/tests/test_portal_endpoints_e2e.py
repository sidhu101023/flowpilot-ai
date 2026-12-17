"""End-to-end test for executions, approvals, artifact generation, audit, and settings on Supabase."""

from __future__ import annotations

import shutil
from pathlib import Path
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.main import app
from app.models.identity import User
from app.models.system import AuditLog


def test_execution_approval_gate_artifact_audit_and_settings(monkeypatch) -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    unique_email = f"portal-{uuid4().hex[:10]}@flowpilot.test"
    created_user_id: UUID | None = None

    monkeypatch.setattr(
        "app.services.execution_service.agent_client.request_workflow_execution",
        lambda **kwargs: {
            "outputSummary": "Generated /workspace/Reports/cleanup-summary.md from workspace audit.",
            "targetFolderPath": "/workspace/Reports",
            "outputFilename": "cleanup-summary.md",
            "mimeType": "text/markdown",
            "outputContent": "# Cleanup Summary\n\nAll stale draft checks completed.\n",
            "providerLabel": "Google Gemini (gemini-2.5-flash)",
            "isDemoFallback": False,
        },
    )

    try:
        reg_resp = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Portal Tester",
                "email": unique_email,
                "password": "StrongPassword123!",
                "accepted_terms": True,
            },
        )
        assert reg_resp.status_code == 201, reg_resp.text
        reg_data = reg_resp.json()["data"]
        created_user_id = UUID(reg_data["user"]["id"])
        headers = {"Authorization": f"Bearer {reg_data['accessToken']}"}

        # 1. Published templates should be listed from Supabase
        tpl_resp = client.get("/api/v1/workflows/templates")
        assert tpl_resp.status_code == 200
        assert len(tpl_resp.json()["data"]) >= 1

        # 2. Create a workflow with a destructive approval-gated step
        wf_resp = client.post(
            "/api/v1/workflows",
            headers=headers,
            json={
                "name": "Cleanup Flow",
                "description": "Scan then delete stale files with approval.",
                "category": "File & Folder Management",
                "sourceType": "custom",
                "steps": [
                    {
                        "id": "s1",
                        "order": 1,
                        "title": "Scan Folder",
                        "description": "Inspect files",
                        "actionType": "discover",
                        "requiresApproval": False,
                    },
                    {
                        "id": "s2",
                        "order": 2,
                        "title": "Delete Stale Files",
                        "description": "Remove matched files",
                        "actionType": "delete",
                        "requiresApproval": True,
                        "isDestructive": True,
                    },
                ],
                "permissions": [],
                "inputSchema": [],
                "defaultInputs": {"target": "/workspace/Drafts"},
            },
        )
        assert wf_resp.status_code == 201
        wf_id = wf_resp.json()["data"]["id"]

        # 3. Start execution -> pauses at waiting_approval (no output file saved yet!)
        exec_resp = client.post(
            "/api/v1/executions",
            headers=headers,
            json={
                "workflowId": wf_id,
                "inputs": {"target": "/workspace/Drafts"},
                "selectedResourceIds": [],
                "confirmedPermissions": True,
            },
        )
        assert exec_resp.status_code == 201, exec_resp.text
        exec_data = exec_resp.json()["data"]
        assert exec_data["status"] == "waiting_approval"
        assert exec_data["generatedFiles"] == []
        approval_id = exec_data["pendingApprovalId"]
        assert approval_id is not None

        # 4. Approve with explicit destructive confirmation -> completes & creates real output file
        dec_resp = client.post(
            f"/api/v1/approvals/{approval_id}/decision",
            headers=headers,
            json={
                "decision": "approved",
                "note": "Verified safe to clean.",
                "destructiveConfirmed": True,
            },
        )
        assert dec_resp.status_code == 200, dec_resp.text
        dec_data = dec_resp.json()["data"]
        assert dec_data["approval"]["status"] == "approved"
        assert dec_data["execution"]["status"] == "completed"
        assert dec_data["execution"]["progressPercent"] == 100
        assert len(dec_data["execution"]["generatedFiles"]) == 1

        artifact = dec_data["execution"]["generatedFiles"][0]
        assert artifact["path"] == "/workspace/Reports/cleanup-summary.md"

        # 5. Generated file & folder exist in Files & Workspace and download cleanly
        dl_resp = client.get(f"/api/v1/files/{artifact['id']}/download", headers=headers)
        assert dl_resp.status_code == 200
        assert "Cleanup Summary" in dl_resp.json()["data"]["content"]

        all_files_resp = client.get("/api/v1/files/all", headers=headers)
        assert all_files_resp.status_code == 200
        paths = {item["path"] for item in all_files_resp.json()["data"]}
        assert "/workspace/Reports" in paths
        assert "/workspace/Reports/cleanup-summary.md" in paths

        # 6. Audit logs & notifications reflect execution + approval
        audit_resp = client.get("/api/v1/audit", headers=headers)
        assert audit_resp.status_code == 200
        actions = {entry["action"] for entry in audit_resp.json()["data"]}
        assert {"execution_started", "approval_granted", "execution_completed"} <= actions

        notif_resp = client.get("/api/v1/notifications", headers=headers)
        assert notif_resp.status_code == 200
        assert len(notif_resp.json()["data"]) >= 1
        assert client.post("/api/v1/notifications/read-all", headers=headers).status_code == 204

        # 7. User settings load cleanly
        settings_resp = client.get("/api/v1/users/me/settings", headers=headers)
        assert settings_resp.status_code == 200
        assert settings_resp.json()["data"]["aiSettings"]["selectedProvider"] == "google_gemini"
    finally:
        if created_user_id is not None:
            user_storage = Path(get_settings().workspace_storage_dir) / str(created_user_id)
            if user_storage.exists():
                shutil.rmtree(user_storage, ignore_errors=True)
            with SessionLocal() as db:
                db.execute(delete(AuditLog).where(AuditLog.actor_user_id == created_user_id))
                db.execute(delete(User).where(User.id == created_user_id))
                db.commit()
