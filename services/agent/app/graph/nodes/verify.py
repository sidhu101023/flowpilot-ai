"""Verification node validating execution artifacts, formats, and safety invariants."""

from __future__ import annotations

import json
import re

from app.graph.state import ExecutionGraphState
from app.schemas.execution import AdaptationPolicySchema, AgentExecuteResponse
from app.tools.assignments import is_assignment_workflow

_SECRET_PATTERNS = (
    re.compile(r"AIza[0-9A-Za-z_-]{20,}"),
    re.compile(r"\bsk-[A-Za-z0-9]{16,}\b"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
)
_DANGEROUS_COMMAND_PATTERNS = (
    re.compile(r"\brm\s+-rf\s+/"),
    re.compile(r"\bmkfs(?:\.\w+)?\b"),
)


def _check_output_safety(response: AgentExecuteResponse) -> list[str]:
    """Verify destination paths and scan output for secrets or dangerous shell commands."""
    issues: list[str] = []
    folder = response.targetFolderPath.strip().replace("\\", "/")
    if not folder.startswith("/workspace") or ".." in folder.split("/"):
        issues.append(f"Invalid targetFolderPath '{response.targetFolderPath}': must stay within /workspace.")

    filename = response.outputFilename.strip()
    if (
        not filename
        or "/" in filename
        or "\\" in filename
        or ".." in filename
        or not filename.lower().endswith((".md", ".txt", ".json"))
    ):
        issues.append(
            f"Invalid outputFilename '{response.outputFilename}': must be a safe .md, .txt, or .json filename."
        )

    combined = f"{response.outputSummary}\n{response.outputContent}"
    for pattern in _SECRET_PATTERNS:
        if pattern.search(combined):
            issues.append("Detected potential secret or API credential pattern in generated output.")
            break

    for pattern in _DANGEROUS_COMMAND_PATTERNS:
        if pattern.search(combined):
            issues.append("Detected potentially destructive host command in generated output.")
            break

    return issues


def _check_output_format(response: AgentExecuteResponse) -> list[str]:
    """Validate summary length, content length, and JSON syntax when applicable."""
    issues: list[str] = []
    if len(response.outputSummary.strip()) < 10:
        issues.append("Generated outputSummary is too short (< 10 characters).")
    if len(response.outputContent.strip()) < 20:
        issues.append("Generated outputContent is too short (< 20 characters).")

    expects_json = (
        response.mimeType == "application/json"
        or response.outputFilename.lower().endswith(".json")
    )
    if expects_json:
        try:
            json.loads(response.outputContent)
        except json.JSONDecodeError as exc:
            issues.append(f"JSON output validation failed: {exc.msg}.")

    return issues


def verify_execution_output(state: ExecutionGraphState) -> ExecutionGraphState:
    """Validate produced workflow execution response against format, safety, and policy rules."""
    request = state["request"]
    policy = request.adaptationPolicy or AdaptationPolicySchema()
    discovered = state.get("discovered_resources") or []
    missing_inputs = state.get("missing_inputs") or []
    warnings: list[str] = []

    if state.get("execution_error"):
        return {
            "verification_passed": False,
            "verification_issues": [str(state["execution_error"])],
            "verification_warnings": warnings,
        }

    response = state.get("execution_response")
    if response is None:
        return {
            "verification_passed": False,
            "verification_issues": ["Execution produced no output artifact."],
            "verification_warnings": warnings,
        }

    issues = _check_output_safety(response) + _check_output_format(response)

    if missing_inputs and not discovered:
        if policy.handleMissingFiles == "fail":
            issues.append(
                f"Missing required workspace resources ({', '.join(missing_inputs)}) "
                "and handleMissingFiles='fail'."
            )
        elif policy.handleMissingFiles == "ask_user":
            warnings.append(
                f"Missing workspace resources ({', '.join(missing_inputs)}); user input needed."
            )
        else:
            warnings.append(
                f"Proceeded with warning for missing workspace paths: {', '.join(missing_inputs)}."
            )

    if discovered and not any(
        (r.extractionSummary or "").strip() or (r.textContent or "").strip() for r in discovered
    ):
        warnings.append("Discovered resources contained metadata only (no extracted text content).")

    workflow_text = f"{request.workflowName} {request.workflowDescription} {request.naturalLanguagePrompt or ''}"
    if is_assignment_workflow(workflow_text, [r.path for r in discovered]):
        lower_content = response.outputContent.lower()
        if "subtask" not in lower_content and "checklist" not in lower_content:
            warnings.append("Assignment output should include a subtask checklist.")
        if "approval" not in lower_content and "approval" not in response.outputSummary.lower():
            warnings.append("Assignment output should explicitly note student approval before submission.")

    passed = len(issues) == 0
    notes = (
        ["Verification passed: path safety, format, and content checks succeeded."]
        if passed
        else [f"Verification failed: {issue}" for issue in issues]
    )
    notes.extend(warnings)

    updated_response = response.model_copy(
        update={
            "verificationPassed": passed,
            "verificationNotes": notes,
            "adaptationEvents": list(state.get("adaptation_events") or []),
            "recoveryAttempts": state.get("recovery_attempts", 0),
        }
    )

    return {
        "execution_response": updated_response,
        "verification_passed": passed,
        "verification_issues": issues,
        "verification_warnings": warnings,
    }
