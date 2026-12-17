"""Bounded recovery and adaptation node for workflow execution."""

from __future__ import annotations

import json
import re

from app.graph.nodes.execute import (
    _build_fallback_execution,
    _sanitize_filename,
    _sanitize_target_folder,
)
from app.graph.state import ExecutionGraphState
from app.schemas.execution import AdaptationPolicySchema, AgentExecuteResponse

_REDACT_PATTERNS = (
    re.compile(r"AIza[0-9A-Za-z_-]{20,}"),
    re.compile(r"\bsk-[A-Za-z0-9]{16,}\b"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"),
)
_DANGEROUS_CMD_PATTERNS = (
    re.compile(r"\brm\s+-rf\s+/[^\s]*"),
    re.compile(r"\bmkfs(?:\.\w+)?\b[^\n]*"),
)


def _redact_unsafe_text(text: str) -> str:
    """Scrub detected secret tokens or dangerous host shell snippets."""
    cleaned = text
    for pattern in _REDACT_PATTERNS:
        cleaned = pattern.sub("[REDACTED_SECRET]", cleaned)
    for pattern in _DANGEROUS_CMD_PATTERNS:
        cleaned = pattern.sub("[REMOVED_UNSAFE_COMMAND]", cleaned)
    return cleaned


def _repair_json_content(response: AgentExecuteResponse) -> str:
    """Wrap non-JSON text into a valid structured JSON document as a deterministic repair."""
    return json.dumps(
        {
            "summary": response.outputSummary,
            "content": response.outputContent,
            "recovered": True,
        },
        indent=2,
    )


def recover_execution_output(state: ExecutionGraphState) -> ExecutionGraphState:
    """Apply WorkflowAdaptationPolicy and bounded self-recovery after verification issues."""
    request = state["request"]
    policy = request.adaptationPolicy or AdaptationPolicySchema()
    attempts = state.get("recovery_attempts", 0)
    max_attempts = state.get("max_recovery_attempts", policy.autoRecoveryAttempts)
    issues = list(state.get("verification_issues") or [])
    warnings = list(state.get("verification_warnings") or [])
    adaptation_events = list(state.get("adaptation_events") or [])
    response = state.get("execution_response")

    # Strict configuration errors (when demo fallback is disabled) must surface as 503.
    if state.get("execution_error_is_config"):
        return {
            "recovery_action": "fail",
            "adaptation_events": adaptation_events,
        }

    # Explicit 'fail' policy on missing files halts without fabricating output.
    if policy.handleMissingFiles == "fail" and any("handleMissingFiles='fail'" in i for i in issues):
        adaptation_events.append("Recovery halted execution because handleMissingFiles is set to 'fail'.")
        return {
            "recovery_action": "fail",
            "adaptation_events": adaptation_events,
        }

    # Transient execution failure with no response yet.
    if response is None:
        err_msg = state.get("execution_error") or "Unknown execution error."
        if attempts < max_attempts:
            next_attempt = attempts + 1
            adaptation_events.append(
                f"Recovery attempt {next_attempt}/{max_attempts}: retrying after error ({err_msg})."
            )
            return {
                "recovery_attempts": next_attempt,
                "recovery_action": "retry_execute",
                "recovery_feedback": f"Previous run failed with: {err_msg}. Produce a valid artifact.",
                "execution_error": None,
                "adaptation_events": adaptation_events,
            }

        fallback = _build_fallback_execution(request, reason=f"Recovered after: {err_msg}")
        adaptation_events.append(
            f"Recovery fallback activated after {attempts} retry attempt(s): {err_msg}."
        )
        updated_notes = list(fallback.stepNotes) + [
            f"Recovered using safe fallback summary after error: {err_msg}"
        ]
        repaired = fallback.model_copy(
            update={
                "stepNotes": updated_notes,
                "adaptationEvents": adaptation_events,
                "recoveryAttempts": attempts,
            }
        )
        return {
            "execution_response": repaired,
            "execution_error": None,
            "recovery_action": "reverify",
            "adaptation_events": adaptation_events,
        }

    # Verification passed (warnings only, e.g., ask_user on missing inputs) -> finalize cleanly.
    if state.get("verification_passed", True):
        if policy.handleMissingFiles == "ask_user" and warnings:
            missing_list = ", ".join(state.get("missing_inputs") or [])
            ask_banner = (
                f"\n\n> **Action Needed:** Missing workspace inputs ({missing_list or 'unspecified'}). "
                "Confirm or upload files and re-run.\n"
            )
            adaptation_events.append(
                "Adapted output with user clarification prompt (handleMissingFiles='ask_user')."
            )
            response = response.model_copy(
                update={
                    "outputContent": response.outputContent + ask_banner,
                    "adaptationEvents": adaptation_events,
                    "stepNotes": list(response.stepNotes)
                    + ["Added user clarification prompt for missing resources."],
                }
            )
        return {
            "execution_response": response,
            "recovery_action": "complete",
            "adaptation_events": adaptation_events,
        }

    # Verification failed with an existing response: retry LLM if budget permits for format issues,
    # or deterministically repair safety/path/JSON issues.
    next_attempt = attempts + 1
    can_retry_llm = (
        attempts < max_attempts
        and not response.isDemoFallback
        and any("JSON output validation failed" in i or "too short" in i for i in issues)
    )
    if can_retry_llm:
        feedback = "; ".join(issues)
        adaptation_events.append(
            f"Recovery attempt {next_attempt}/{max_attempts}: re-running synthesis to fix ({feedback})."
        )
        return {
            "recovery_attempts": next_attempt,
            "recovery_action": "retry_execute",
            "recovery_feedback": f"Fix these verification issues: {feedback}",
            "adaptation_events": adaptation_events,
        }

    # Deterministic repair pass.
    safe_folder = _sanitize_target_folder(response.targetFolderPath)
    safe_filename = _sanitize_filename(response.outputFilename)
    safe_summary = _redact_unsafe_text(response.outputSummary)
    safe_content = _redact_unsafe_text(response.outputContent)

    if len(safe_summary.strip()) < 10:
        safe_summary = f'Completed "{request.workflowName}" with recovered output summary.'
    if len(safe_content.strip()) < 20:
        safe_content = f"# {request.workflowName}\n\n{safe_summary}\n"

    repaired = response.model_copy(
        update={
            "targetFolderPath": safe_folder,
            "outputFilename": safe_filename,
            "outputSummary": safe_summary,
            "outputContent": safe_content,
        }
    )

    expects_json = (
        repaired.mimeType == "application/json"
        or repaired.outputFilename.lower().endswith(".json")
    )
    if expects_json and any("JSON output validation failed" in i for i in issues):
        repaired = repaired.model_copy(update={"outputContent": _repair_json_content(repaired)})

    adaptation_events.append(
        f"Recovery pass ({next_attempt}) repaired verification issue(s): {'; '.join(issues)}."
    )
    repaired = repaired.model_copy(
        update={
            "stepNotes": list(repaired.stepNotes) + [f"Auto-recovered: {'; '.join(issues)}"],
            "adaptationEvents": adaptation_events,
            "recoveryAttempts": next_attempt,
        }
    )

    return {
        "execution_response": repaired,
        "recovery_attempts": next_attempt,
        "recovery_action": "reverify" if next_attempt <= max_attempts + 1 else "complete",
        "adaptation_events": adaptation_events,
    }
