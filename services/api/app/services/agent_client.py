"""HTTP client adapter communicating with the FlowPilot AI Agent service."""

from __future__ import annotations

import base64
from typing import Any

import httpx

from app.core.config import get_settings
from app.schemas.workflow import AiWorkflowPlanRequest, AiWorkflowPlanResponse


class AgentServiceError(RuntimeError):
    """Raised when the AI Agent service is unreachable or returns an error."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


def _post_to_agent(
    path: str,
    payload: dict[str, Any],
    *,
    timeout_sec: float = 45.0,
) -> dict[str, Any]:
    settings = get_settings()
    target_url = f"{settings.agent_service_url.rstrip('/')}{path}"
    try:
        response = httpx.post(
            target_url,
            json=payload,
            timeout=timeout_sec,
        )
    except httpx.RequestError as exc:
        raise AgentServiceError(
            f"AI Agent service unreachable at {target_url}: {exc}",
            status_code=503,
        ) from exc

    if response.status_code >= 400:
        detail = response.text
        try:
            detail = response.json().get("detail", detail)
        except ValueError:
            pass
        raise AgentServiceError(
            f"AI Agent error: {detail}",
            status_code=response.status_code,
        )

    return response.json()


def request_workflow_plan(
    payload: AiWorkflowPlanRequest,
    *,
    timeout_sec: float = 45.0,
) -> AiWorkflowPlanResponse:
    """Forward workflow planning requests to services/agent (/agent/plan)."""
    raw = _post_to_agent("/agent/plan", payload.model_dump(), timeout_sec=timeout_sec)
    return AiWorkflowPlanResponse.model_validate(raw)


def request_document_extraction(
    *,
    filename: str,
    mime_type: str | None,
    raw_bytes: bytes,
    extract_forms: bool = True,
    extract_tables: bool = True,
    timeout_sec: float = 60.0,
) -> dict[str, Any]:
    """Forward uploaded document bytes to services/agent (/agent/documents/extract)."""
    encoded = base64.b64encode(raw_bytes).decode("ascii")
    return _post_to_agent(
        "/agent/documents/extract",
        {
            "filename": filename,
            "mimeType": mime_type,
            "contentBase64": encoded,
            "extractForms": extract_forms,
            "extractTables": extract_tables,
        },
        timeout_sec=timeout_sec,
    )


def request_workflow_execution(
    *,
    workflow_name: str,
    workflow_description: str,
    natural_language_prompt: str | None,
    inputs: dict[str, str],
    steps: list[dict[str, Any]],
    resources: list[dict[str, Any]],
    timeout_sec: float = 60.0,
) -> dict[str, Any]:
    """Forward execution synthesis request to services/agent (/agent/execute)."""
    return _post_to_agent(
        "/agent/execute",
        {
            "workflowName": workflow_name,
            "workflowDescription": workflow_description,
            "naturalLanguagePrompt": natural_language_prompt,
            "inputs": inputs,
            "steps": steps,
            "resources": resources,
        },
        timeout_sec=timeout_sec,
    )
