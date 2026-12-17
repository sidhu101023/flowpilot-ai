"""End-to-end test for the Student Assignment Organizer & Submission Readiness workflow."""

from __future__ import annotations

import base64
import io
import zipfile
from xml.sax.saxutils import escape as xml_escape

from fastapi.testclient import TestClient

from app.main import app


def _make_literal_pdf(lines: list[str]) -> bytes:
    """Create a minimal valid PDF containing uncompressed literal text lines."""
    stream_lines = "\n".join(f"BT ({line}) Tj ET" for line in lines)
    body = f"%PDF-1.4\n1 0 obj\n<<>>\nstream\n{stream_lines}\nendstream\nendobj\n%%EOF"
    return body.encode("utf-8")


def _make_docx_bytes(paragraphs: list[str], table_rows: list[list[str]]) -> bytes:
    """Create a valid minimal .docx ZIP archive with paragraphs and a grading table."""
    p_xml = "".join(
        f"<w:p><w:r><w:t>{xml_escape(p)}</w:t></w:r></w:p>" for p in paragraphs
    )
    tr_xml = ""
    for row in table_rows:
        cells = "".join(
            f"<w:tc><w:p><w:r><w:t>{xml_escape(cell)}</w:t></w:r></w:p></w:tc>"
            for cell in row
        )
        tr_xml += f"<w:tr>{cells}</w:tr>"
    tbl_xml = f"<w:tbl>{tr_xml}</w:tbl>" if table_rows else ""

    doc_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{p_xml}{tbl_xml}</w:body>"
        "</w:document>"
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(
            "[Content_Types].xml",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="xml" ContentType="application/xml"/>'
            "</Types>",
        )
        zf.writestr("word/document.xml", doc_xml)
    return buf.getvalue()


def test_assignment_workflow_end_to_end_pdf_docx_plan_execute_verify(tmp_path, monkeypatch) -> None:
    from app.llm.gemini_provider import GeminiProvider

    monkeypatch.setattr(
        "app.graph.nodes.plan.get_llm_provider",
        lambda _settings=None: GeminiProvider(api_key="", model="gemini-flash-lite-latest"),
    )
    monkeypatch.setattr(
        "app.graph.nodes.execute.get_llm_provider",
        lambda _settings=None: GeminiProvider(api_key="", model="gemini-flash-lite-latest"),
    )

    # 1. Create realistic assignment folder on disk (PDF + DOCX + 4 references)
    folder = tmp_path / "DBMS_Mini_Project"
    folder.mkdir()

    inst_pdf = folder / "DBMS_Mini_Project_Instructions.pdf"
    inst_pdf.write_bytes(
        _make_literal_pdf(
            [
                "Assignment: DBMS Mini Project",
                "Deadline: 2026-12-24",
                "Format: Final PDF report + SQL schema appendix",
                "Word Count: 2500-3500 words",
                "Naming Convention: CS301_DBMS_Mini_Project_Final.pdf",
                "1. Design an ER diagram with at least 6 entities and relationships.",
                "2. Normalize relational schema up to BCNF and justify decompositions.",
                "Submission: Upload single verified PDF to University LMS portal.",
            ]
        )
    )

    rubric_docx = folder / "DBMS_Grading_Rubric.docx"
    rubric_docx.write_bytes(
        _make_docx_bytes(
            paragraphs=[
                "DBMS Mini Project Grading Rubric",
                "Format: PDF submission following IEEE style guide.",
            ],
            table_rows=[
                ["Criterion", "Marks"],
                ["ER Diagram & Schema", "30"],
                ["Normalization & SQL Queries", "40"],
                ["Report Clarity & Formatting", "30"],
            ],
        )
    )

    ref1_pdf = folder / "ER_Modeling_Reference.pdf"
    ref1_pdf.write_bytes(_make_literal_pdf(["ER Modeling Reference Guide", "Cardinality and weak entities."]))

    ref2_md = folder / "Normalization_Notes.md"
    ref2_md.write_text("# Normalization Notes\n1NF, 2NF, 3NF, and BCNF worked examples.", encoding="utf-8")

    ref3_sql = folder / "SQL_Schema_Template.sql"
    ref3_sql.write_text("CREATE TABLE students (student_id INT PRIMARY KEY);", encoding="utf-8")

    ref4_docx = folder / "IEEE_Report_Format_Guide.docx"
    ref4_docx.write_bytes(_make_docx_bytes(["IEEE Two-Column Report Formatting Guide"], []))

    client = TestClient(app)

    # 2. Extract PDF instructions & DOCX rubric via /agent/documents/extract
    pdf_extract = client.post(
        "/agent/documents/extract",
        json={
            "filename": inst_pdf.name,
            "mimeType": "application/pdf",
            "contentBase64": base64.b64encode(inst_pdf.read_bytes()).decode("ascii"),
        },
    )
    assert pdf_extract.status_code == 200
    pdf_body = pdf_extract.json()
    assert "Assignment: DBMS Mini Project" in pdf_body["extractedText"]
    assert "Deadline: 2026-12-24" in pdf_body["extractedText"]

    docx_extract = client.post(
        "/agent/documents/extract",
        json={
            "filename": rubric_docx.name,
            "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "contentBase64": base64.b64encode(rubric_docx.read_bytes()).decode("ascii"),
        },
    )
    assert docx_extract.status_code == 200
    docx_body = docx_extract.json()
    assert docx_body["provider"] == "docx_xml"
    assert "DBMS Mini Project Grading Rubric" in docx_body["extractedText"]
    assert len(docx_body["tables"]) == 1

    ref1_extract = client.post(
        "/agent/documents/extract",
        json={
            "filename": ref1_pdf.name,
            "mimeType": "application/pdf",
            "contentBase64": base64.b64encode(ref1_pdf.read_bytes()).decode("ascii"),
        },
    ).json()
    ref4_extract = client.post(
        "/agent/documents/extract",
        json={
            "filename": ref4_docx.name,
            "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "contentBase64": base64.b64encode(ref4_docx.read_bytes()).decode("ascii"),
        },
    ).json()

    # 3. Plan workflow via /agent/plan
    plan_resp = client.post(
        "/agent/plan",
        json={
            "prompt": (
                "Organize my DBMS Mini Project assignment folder, extract deadline, format, "
                "word count and questions, create 8 subtasks, verify readiness, and require approval."
            ),
            "category": "Education & Coursework",
            "selectedResourcePaths": ["/workspace/Assignments/DBMS_Mini_Project"],
        },
    )
    assert plan_resp.status_code == 200
    plan = plan_resp.json()
    assert len(plan["steps"]) == 7
    assert plan["steps"][0]["actionType"] == "discover"
    assert plan["steps"][-1]["actionType"] == "write"
    assert plan["steps"][-1]["requiresApproval"] is True

    # 4. Execute full Discover -> Execute -> Verify graph via /agent/execute
    exec_resp = client.post(
        "/agent/execute",
        json={
            "workflowName": plan["proposedName"],
            "workflowDescription": plan["proposedDescription"],
            "naturalLanguagePrompt": plan["proposedDescription"],
            "inputs": {
                "assignmentFolder": "/workspace/Assignments/DBMS_Mini_Project",
                "submissionFormat": "PDF",
            },
            "steps": plan["steps"],
            "resources": [
                {
                    "id": "res-inst",
                    "name": inst_pdf.name,
                    "path": f"/workspace/Assignments/DBMS_Mini_Project/{inst_pdf.name}",
                    "resourceType": "file",
                    "mimeType": "application/pdf",
                    "extractionSummary": pdf_body["extractedText"],
                },
                {
                    "id": "res-rubric",
                    "name": rubric_docx.name,
                    "path": f"/workspace/Assignments/DBMS_Mini_Project/{rubric_docx.name}",
                    "resourceType": "file",
                    "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    "extractionSummary": docx_body["extractedText"],
                },
                {
                    "id": "res-ref1",
                    "name": ref1_pdf.name,
                    "path": f"/workspace/Assignments/DBMS_Mini_Project/{ref1_pdf.name}",
                    "resourceType": "file",
                    "mimeType": "application/pdf",
                    "extractionSummary": ref1_extract["extractedText"],
                },
                {
                    "id": "res-ref2",
                    "name": ref2_md.name,
                    "path": f"/workspace/Assignments/DBMS_Mini_Project/{ref2_md.name}",
                    "resourceType": "file",
                    "mimeType": "text/markdown",
                    "textContent": ref2_md.read_text(encoding="utf-8"),
                },
                {
                    "id": "res-ref3",
                    "name": ref3_sql.name,
                    "path": f"/workspace/Assignments/DBMS_Mini_Project/{ref3_sql.name}",
                    "resourceType": "file",
                    "mimeType": "text/plain",
                    "textContent": ref3_sql.read_text(encoding="utf-8"),
                },
                {
                    "id": "res-ref4",
                    "name": ref4_docx.name,
                    "path": f"/workspace/Assignments/DBMS_Mini_Project/{ref4_docx.name}",
                    "resourceType": "file",
                    "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    "extractionSummary": ref4_extract["extractedText"],
                },
            ],
        },
    )
    assert exec_resp.status_code == 200
    result = exec_resp.json()

    assert result["verificationPassed"] is True
    assert result["targetFolderPath"] == "/workspace/Assignments"
    assert result["outputFilename"] == "dbms-mini-project-submission-package.md"
    assert "Assignment: DBMS Mini Project" in result["outputContent"]
    assert "Ready for review" in result["outputContent"]
    assert "Assignment instructions identified" in result["outputContent"]
    assert "4 reference document(s) organized" in result["outputContent"]
    assert "8 subtasks generated" in result["outputContent"]
    assert "Submission checklist prepared" in result["outputContent"]
    assert "Final PDF requires student approval" in result["outputContent"]
    assert "2026-12-24" in result["outputContent"]
    assert "2500-3500 words" in result["outputContent"]
    assert "CS301_DBMS_Mini_Project_Final.pdf" in result["outputContent"]
    assert any("1 instruction doc(s)" in e and "4 reference doc(s)" in e for e in result["adaptationEvents"])
