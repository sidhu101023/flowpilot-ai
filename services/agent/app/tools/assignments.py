"""Assignment discovery, requirement extraction, and readiness analysis helpers."""

from __future__ import annotations

import re
from pathlib import PurePosixPath
from typing import Any, Literal

from app.schemas.execution import WorkspaceResourceInput

AssignmentRole = Literal["instructions", "rubric", "submission_draft", "reference"]

_ASSIGNMENT_KEYWORDS_RE = re.compile(
    r"\b(assignment|rubric|submission|deadline|syllabus|mini[\s_-]*project|coursework|word[\s_-]*count|lms)\b",
    re.IGNORECASE,
)


def is_assignment_workflow(text: str, resource_paths: list[str] | None = None) -> bool:
    """Return True when the workflow prompt, name, or paths relate to student assignments."""
    if _ASSIGNMENT_KEYWORDS_RE.search(text or ""):
        return True
    if resource_paths:
        joined = " ".join(resource_paths)
        if _ASSIGNMENT_KEYWORDS_RE.search(joined):
            return True
    return False


def classify_assignment_role(
    name: str,
    path: str,
    content_hint: str = "",
) -> AssignmentRole:
    """Classify an assignment workspace file into instructions, rubric, draft, or reference."""
    filename_lower = name.lower()
    if any(tok in filename_lower for tok in ("rubric", "grading", "marking", "evaluation")):
        return "rubric"
    if any(tok in filename_lower for tok in ("draft", "submission", "solution", "final_report", "answer")):
        return "submission_draft"
    if any(
        tok in filename_lower
        for tok in ("instruction", "spec", "prompt", "problem", "brief", "guideline", "task_sheet")
    ):
        return "instructions"
    if "assignment" in filename_lower and not any(
        tok in filename_lower for tok in ("ref", "note", "slide", "sample", "template", "guide")
    ):
        return "instructions"

    hint_lower = content_hint.lower()[:500]
    if "submission instructions" in hint_lower or "grading rubric" in hint_lower:
        return "instructions"
    return "reference"


def _extract_field(text: str, labels: tuple[str, ...]) -> str | None:
    """Extract a `Label: value` line from extracted document text."""
    for label in labels:
        pattern = re.compile(
            rf"(?:^|\n)\s*(?:[-*]\s*)?(?:\*\*)?{re.escape(label)}(?:\*\*)?\s*[:\-]\s*(.+)",
            re.IGNORECASE,
        )
        match = pattern.search(text)
        if match:
            val = match.group(1).strip().strip("*")
            if val:
                return val[:200]
    return None


def _extract_questions(text: str) -> list[str]:
    """Extract numbered deliverables or questions from assignment instructions."""
    questions: list[str] = []
    for line in text.splitlines():
        stripped = line.strip()
        if re.match(r"^(?:Q\d+|Task\s*\d+|Part\s*[A-Z0-9]+|\d+[.)])\s+.{8,}", stripped, re.IGNORECASE):
            cleaned = re.sub(r"\s+", " ", stripped)
            if cleaned not in questions:
                questions.append(cleaned[:220])
        if len(questions) >= 8:
            break
    return questions


def _infer_assignment_title(
    workflow_name: str,
    resources: list[WorkspaceResourceInput],
    combined_text: str,
) -> str:
    """Infer a concise assignment title (e.g. 'DBMS Mini Project') from text or paths."""
    explicit = _extract_field(combined_text, ("Assignment", "Project", "Title", "Course Project"))
    if explicit:
        return explicit

    for res in resources:
        parts = [p for p in PurePosixPath(res.path).parts if p not in ("/", "workspace", "Assignments", "Inbox", "Courses")]
        if len(parts) >= 2:
            folder_name = parts[0].replace("_", " ").replace("-", " ").strip()
            if folder_name and folder_name.lower() not in ("reports", "drafts"):
                return folder_name

    return workflow_name


def analyze_assignment_resources(
    *,
    workflow_name: str,
    prompt: str,
    resources: list[WorkspaceResourceInput],
) -> dict[str, Any]:
    """Analyze assignment files to extract requirements, subtasks, and verification status."""
    instruction_files: list[WorkspaceResourceInput] = []
    rubric_files: list[WorkspaceResourceInput] = []
    reference_files: list[WorkspaceResourceInput] = []
    draft_files: list[WorkspaceResourceInput] = []

    text_chunks: list[str] = []
    for res in resources:
        if res.resourceType == "folder":
            continue
        body = "\n".join(p for p in (res.extractionSummary, res.textContent) if p).strip()
        if body:
            text_chunks.append(f"--- {res.name} ---\n{body}")
        role = classify_assignment_role(res.name, res.path, body)
        if role == "instructions":
            instruction_files.append(res)
        elif role == "rubric":
            rubric_files.append(res)
        elif role == "submission_draft":
            draft_files.append(res)
        else:
            reference_files.append(res)

    combined_text = "\n\n".join(text_chunks)
    title = _infer_assignment_title(workflow_name, resources, combined_text)

    deadline = _extract_field(combined_text, ("Deadline", "Due Date", "Due", "Submission Deadline"))
    if not deadline:
        date_match = re.search(
            r"\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}\b|\b\d{4}-\d{2}-\d{2}\b",
            combined_text,
        )
        deadline = date_match.group(0) if date_match else "Not explicitly stated in uploaded files (verify on LMS)"

    required_format = _extract_field(
        combined_text,
        ("Format", "File Format", "Submission Format", "Required Format"),
    ) or "Final PDF report + supporting source/SQL files"

    naming_convention = _extract_field(
        combined_text,
        ("Naming Convention", "File Naming", "Filename", "Naming"),
    ) or f"<StudentID>_{re.sub(r'[^A-Za-z0-9]+', '_', title).strip('_')}_Final.pdf"

    word_count = _extract_field(combined_text, ("Word Count", "Length", "Page Limit"))
    if not word_count:
        wc_match = re.search(r"\b\d{3,5}\s*(?:-|to)?\s*\d{0,5}\s*(?:words|pages)\b", combined_text, re.IGNORECASE)
        word_count = wc_match.group(0) if wc_match else "Check rubric for page/word limits"

    submission_instructions = _extract_field(
        combined_text,
        ("Submission", "Submission Instructions", "Submit Via", "LMS Portal"),
    ) or "Upload verified final PDF package to course LMS before deadline."

    questions = _extract_questions(combined_text)

    subtasks = [
        f"1. Review identified instruction brief ({instruction_files[0].name if instruction_files else 'assignment spec'}) and confirm scope",
        f"2. Confirm deadline ({deadline}) and grading rubric criteria",
        f"3. Organize {len(reference_files)} reference document(s) by topic/deliverable",
        f"4. Complete core requirements: {questions[0] if questions else 'Problem analysis & system design'}",
        f"5. Implement & document: {questions[1] if len(questions) > 1 else 'Schema, queries, or primary deliverable'}",
        f"6. Assemble draft package adhering to format ({required_format}) and length ({word_count})",
        f"7. Verify naming convention ({naming_convention}) and missing components",
        "8. Student final review & explicit approval before LMS PDF submission",
    ]

    has_final_pdf = any(
        r.name.lower().endswith(".pdf") and classify_assignment_role(r.name, r.path) == "submission_draft"
        for r in draft_files
    )

    missing_components: list[str] = []
    if not instruction_files:
        missing_components.append("Primary assignment instructions document not explicitly identified")
    if not reference_files:
        missing_components.append("No supporting reference documents found")
    if not has_final_pdf:
        missing_components.append("Final PDF export pending student review and approval")

    return {
        "title": title,
        "instruction_files": instruction_files,
        "rubric_files": rubric_files,
        "reference_files": reference_files,
        "draft_files": draft_files,
        "deadline": deadline,
        "required_format": required_format,
        "naming_convention": naming_convention,
        "word_count": word_count,
        "submission_instructions": submission_instructions,
        "questions": questions,
        "subtasks": subtasks,
        "missing_components": missing_components,
        "has_final_pdf": has_final_pdf,
    }
