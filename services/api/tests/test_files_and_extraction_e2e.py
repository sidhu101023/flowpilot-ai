"""End-to-end test for workspace files, uploads, and Textract persistence on Supabase."""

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

SAMPLE_PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"


def test_workspace_folders_upload_and_textract_persistence(monkeypatch) -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    unique_email = f"files-{uuid4().hex[:10]}@flowpilot.test"
    created_user_id: UUID | None = None

    def fake_post_to_agent(path: str, payload: dict, *, timeout_sec: float = 45.0):
        assert path == "/agent/documents/extract"
        return {
            "provider": "mock_textract",
            "status": "completed",
            "extractedText": f"Mock extracted text for {payload['filename']}",
            "keyValuePairs": [{"key": "Invoice Number", "value": "INV-100", "confidence": 99.0}],
            "tables": [{"page": 1, "rows": [["Item", "Total"], ["Hosting", "$50"]]}],
            "metadata": {"pageCount": 1, "fileExtension": "pdf", "sizeBytes": len(SAMPLE_PDF_BYTES)},
        }

    monkeypatch.setattr(
        "app.services.agent_client._post_to_agent",
        fake_post_to_agent,
    )

    try:
        reg_resp = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Workspace Tester",
                "email": unique_email,
                "password": "StrongPassword123!",
                "accepted_terms": True,
            },
        )
        assert reg_resp.status_code == 201, reg_resp.text
        reg_data = reg_resp.json()["data"]
        created_user_id = UUID(reg_data["user"]["id"])
        headers = {"Authorization": f"Bearer {reg_data['accessToken']}"}

        # 1. Check workspace connection
        conn_resp = client.get("/api/v1/files/workspace", headers=headers)
        assert conn_resp.status_code == 200
        assert conn_resp.json()["data"]["status"] == "connected"

        # 2. Create folder
        folder_resp = client.post(
            "/api/v1/files/folders",
            headers=headers,
            json={"name": "Invoices", "parent_id": None},
        )
        assert folder_resp.status_code == 201, folder_resp.text
        folder = folder_resp.json()["data"]
        assert folder["path"] == "/workspace/Invoices"

        # 3. Reject disallowed executable upload
        bad_upload = client.post(
            "/api/v1/files/upload",
            headers=headers,
            files={"file": ("malware.exe", b"MZ", "application/octet-stream")},
        )
        assert bad_upload.status_code == 400

        # 4. Upload text file & preview/download it
        txt_upload = client.post(
            "/api/v1/files/upload",
            headers=headers,
            data={"parent_id": folder["id"]},
            files={"file": ("notes.txt", b"hello flowpilot", "text/plain")},
        )
        assert txt_upload.status_code == 201, txt_upload.text
        txt_item = txt_upload.json()["data"]
        assert txt_item["previewSupported"] is True
        assert txt_item["previewContent"] == "hello flowpilot"

        dl_resp = client.get(f"/api/v1/files/{txt_item['id']}/download", headers=headers)
        assert dl_resp.status_code == 200
        assert dl_resp.json()["data"]["content"] == "hello flowpilot"

        # 5. Upload PDF and run Textract extraction persisted to Supabase
        pdf_upload = client.post(
            "/api/v1/files/upload",
            headers=headers,
            data={"parent_id": folder["id"]},
            files={"file": ("invoice.pdf", SAMPLE_PDF_BYTES, "application/pdf")},
        )
        assert pdf_upload.status_code == 201, pdf_upload.text
        pdf_id = pdf_upload.json()["data"]["id"]

        extract_resp = client.post(f"/api/v1/files/{pdf_id}/extract", headers=headers)
        assert extract_resp.status_code == 200, extract_resp.text
        ext_data = extract_resp.json()["data"]
        assert ext_data["provider"] == "mock_textract"
        assert ext_data["status"] == "completed"
        assert ext_data["keyValuePairs"][0]["key"] == "Invoice Number"

        fetch_resp = client.get(f"/api/v1/files/{pdf_id}/extraction", headers=headers)
        assert fetch_resp.status_code == 200
        assert fetch_resp.json()["data"]["id"] == ext_data["id"]

        all_resp = client.get("/api/v1/files/all", headers=headers)
        assert all_resp.status_code == 200
        assert len(all_resp.json()["data"]) == 3
    finally:
        if created_user_id is not None:
            user_storage = Path(get_settings().workspace_storage_dir) / str(created_user_id)
            if user_storage.exists():
                shutil.rmtree(user_storage, ignore_errors=True)
            with SessionLocal() as db:
                db.execute(delete(AuditLog).where(AuditLog.actor_user_id == created_user_id))
                db.execute(delete(User).where(User.id == created_user_id))
                db.commit()
