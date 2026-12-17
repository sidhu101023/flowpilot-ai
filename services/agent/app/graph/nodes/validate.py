"""Input validation node for workflow planning."""

from __future__ import annotations

import re

from app.graph.state import PlanningGraphState

_WINDOWS_DRIVE_RE = re.compile(r"^[A-Za-z]:[\\/]")


def _is_safe_virtual_path(path: str) -> bool:
    """Allow only relative/virtual workspace paths without traversal or host roots."""
    cleaned = path.strip()
    if not cleaned or "\x00" in cleaned:
        return False
    normalized = cleaned.replace("\\", "/")
    if ".." in normalized.split("/"):
        return False
    if _WINDOWS_DRIVE_RE.match(cleaned):
        return False
    return True


def validate_planning_input(state: PlanningGraphState) -> PlanningGraphState:
    """Validate prompt and sanitize selected workspace resource paths."""
    errors: list[str] = []
    prompt = (state.get("prompt") or "").strip()
    if len(prompt) < 5:
        errors.append("Workflow prompt must be at least 5 characters long.")

    raw_paths = state.get("selected_resource_paths") or []
    sanitized: list[str] = []
    for path in raw_paths:
        if not _is_safe_virtual_path(path):
            errors.append(f"Unsafe resource path rejected: '{path}'.")
        else:
            sanitized.append(path.strip().replace("\\", "/"))

    if errors:
        raise ValueError(" ".join(errors))

    return {
        "prompt": prompt,
        "category": (state.get("category") or "File & Folder Management").strip(),
        "sanitized_resource_paths": sanitized,
        "validation_errors": [],
    }
