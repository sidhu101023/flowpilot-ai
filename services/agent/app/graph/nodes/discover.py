"""Workspace resource discovery nodes for planning and execution graphs."""

from __future__ import annotations

from pathlib import PurePosixPath

from app.graph.nodes.validate import _is_safe_virtual_path
from app.graph.state import ExecutionGraphState, PlanningGraphState
from app.schemas.execution import AdaptationPolicySchema, WorkspaceResourceInput
from app.tools.assignments import classify_assignment_role, is_assignment_workflow

_DOCUMENT_EXTS = {".pdf", ".docx", ".doc", ".md", ".txt", ".rtf"}
_DATA_EXTS = {".csv", ".json", ".xlsx", ".xls", ".yaml", ".yml", ".xml"}
_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".tiff", ".webp"}
_CODE_EXTS = {".py", ".ts", ".tsx", ".js", ".jsx", ".sql", ".sh"}


def _classify_virtual_path(raw_path: str) -> dict[str, str]:
    """Classify a sanitized virtual workspace path by kind and domain hint."""
    normalized = raw_path.strip().replace("\\", "/")
    if not normalized.startswith("/"):
        normalized = f"/workspace/{normalized.lstrip('/')}"
    pure = PurePosixPath(normalized)
    ext = pure.suffix.lower()

    if not ext:
        kind = "folder"
    elif ext in _DOCUMENT_EXTS:
        kind = "document"
    elif ext in _DATA_EXTS:
        kind = "data"
    elif ext in _IMAGE_EXTS:
        kind = "image"
    elif ext in _CODE_EXTS:
        kind = "code"
    else:
        kind = "file"

    lowered = normalized.lower()
    if "invoice" in lowered or "receipt" in lowered or "bill" in lowered:
        domain = "finance/invoices"
    elif "report" in lowered or "summary" in lowered:
        domain = "reports"
    elif "note" in lowered or "lecture" in lowered or "study" in lowered:
        domain = "notes"
    elif "temp" in lowered or "tmp" in lowered or "cache" in lowered:
        domain = "temporary"
    else:
        domain = "general"

    return {
        "path": normalized,
        "name": pure.name or "workspace",
        "kind": kind,
        "extension": ext or "(folder)",
        "domain": domain,
    }


def discover_planning_context(state: PlanningGraphState) -> PlanningGraphState:
    """Index and summarize sanitized workspace paths before LLM planning."""
    raw_paths = state.get("sanitized_resource_paths") or []
    seen: set[str] = set()
    discovered: list[dict[str, str]] = []

    for path in raw_paths:
        info = _classify_virtual_path(path)
        if info["path"] not in seen:
            seen.add(info["path"])
            discovered.append(info)

    notes: list[str] = []
    if not discovered:
        summary = "No specific workspace paths selected; planning against default '/workspace' root."
        notes.append("Discovery defaulted to '/workspace' because no resource paths were supplied.")
    else:
        kinds: dict[str, int] = {}
        for item in discovered:
            kinds[item["kind"]] = kinds.get(item["kind"], 0) + 1
        breakdown = ", ".join(f"{count} {kind}" for kind, count in sorted(kinds.items()))
        summary = f"Discovered {len(discovered)} authorized workspace resource(s): {breakdown}."

        if any(item["extension"] in {".pdf", ".png", ".jpg", ".jpeg", ".tiff"} for item in discovered):
            notes.append(
                "Detected PDF/image assets; include document extraction (Textract) before synthesis."
            )
        if any(item["kind"] == "folder" for item in discovered):
            notes.append(
                "Folder targets selected; start with a discovery/listing step to adapt to nested files."
            )

    if is_assignment_workflow(state.get("prompt", ""), raw_paths):
        notes.append(
            "Assignment workflow detected: separate instructions/rubrics from references, "
            "extract deadlines/format/word count, generate subtasks, verify readiness, and pause for student approval."
        )

    return {
        "discovered_resources": discovered,
        "discovery_summary": summary,
        "discovery_notes": notes,
    }


def _path_matches_resource(expected_path: str, resources: list[WorkspaceResourceInput]) -> bool:
    """Return True if expected_path matches or is a parent/child of any discovered resource."""
    norm_expected = expected_path.strip().replace("\\", "/").rstrip("/")
    for res in resources:
        norm_res = res.path.strip().replace("\\", "/").rstrip("/")
        if norm_res == norm_expected or norm_res.startswith(f"{norm_expected}/"):
            return True
    return False


def discover_execution_resources(state: ExecutionGraphState) -> ExecutionGraphState:
    """Validate, index, and inspect workspace resources prior to execution."""
    request = state["request"]
    policy = request.adaptationPolicy or AdaptationPolicySchema()

    discovered: list[WorkspaceResourceInput] = []
    skipped: list[str] = []
    adaptation_events: list[str] = []
    seen_paths: set[str] = set()

    for res in request.resources:
        if not _is_safe_virtual_path(res.path):
            skipped.append(res.path)
            adaptation_events.append(f"Discovery skipped unsafe resource path '{res.path}'.")
            continue
        norm_path = res.path.strip().replace("\\", "/")
        if norm_path in seen_paths:
            continue
        seen_paths.add(norm_path)
        discovered.append(res.model_copy(update={"path": norm_path}))

    missing_inputs: list[str] = []
    for key, val in request.inputs.items():
        if not isinstance(val, str):
            continue
        candidate = val.strip().replace("\\", "/")
        if candidate.startswith("/") and _is_safe_virtual_path(candidate):
            if not _path_matches_resource(candidate, discovered):
                missing_inputs.append(f"{key}={candidate}")
                if policy.adaptFolderStructure:
                    adaptation_events.append(
                        f"Input path '{candidate}' ({key}) had no exact pre-loaded files; "
                        "adapting execution to available workspace context."
                    )

    readable_count = sum(
        1 for r in discovered if (r.extractionSummary or "").strip() or (r.textContent or "").strip()
    )
    unreadable_files = [
        r.path
        for r in discovered
        if r.resourceType == "file"
        and not (r.extractionSummary or "").strip()
        and not (r.textContent or "").strip()
    ]
    if unreadable_files:
        adaptation_events.append(
            f"Discovery found {len(unreadable_files)} file(s) without extracted text; "
            "using file metadata fallback."
        )

    if not discovered:
        summary = "Discovery found 0 workspace resources; running from workflow prompt and inputs."
    else:
        summary = (
            f"Discovery indexed {len(discovered)} authorized resource(s) "
            f"({readable_count} with readable text/Textract content)."
        )

    workflow_text = f"{request.workflowName} {request.workflowDescription} {request.naturalLanguagePrompt or ''}"
    if discovered and is_assignment_workflow(workflow_text, [r.path for r in discovered]):
        role_counts = {"instructions": 0, "rubric": 0, "reference": 0, "submission_draft": 0}
        for res in discovered:
            if res.resourceType == "folder":
                continue
            hint = f"{res.extractionSummary or ''} {res.textContent or ''}"
            role = classify_assignment_role(res.name, res.path, hint)
            role_counts[role] += 1
        role_summary = (
            f"Assignment discovery classified {role_counts['instructions']} instruction doc(s), "
            f"{role_counts['rubric']} rubric(s), {role_counts['reference']} reference doc(s), "
            f"and {role_counts['submission_draft']} draft(s)."
        )
        summary = f"{summary} {role_summary}"
        adaptation_events.append(role_summary)

    return {
        "discovered_resources": discovered,
        "skipped_resources": skipped,
        "missing_inputs": missing_inputs,
        "discovery_summary": summary,
        "adaptation_events": adaptation_events,
        "recovery_attempts": state.get("recovery_attempts", 0),
        "max_recovery_attempts": policy.autoRecoveryAttempts,
    }
