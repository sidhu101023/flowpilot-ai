"""Structured LangGraph state definitions for workflow planning and execution."""

from __future__ import annotations

from typing import Literal, TypedDict

from app.schemas.execution import (
    AgentExecuteRequest,
    AgentExecuteResponse,
    WorkspaceResourceInput,
)
from app.schemas.planning import AiWorkflowPlanResponse


class PlanningGraphState(TypedDict, total=False):
    """State passed across LangGraph planning nodes."""

    prompt: str
    category: str
    selected_resource_paths: list[str]
    sanitized_resource_paths: list[str]
    discovered_resources: list[dict[str, str]]
    discovery_summary: str
    discovery_notes: list[str]
    validation_errors: list[str]
    plan_response: AiWorkflowPlanResponse


class ExecutionGraphState(TypedDict, total=False):
    """State passed across LangGraph execution, verification, and recovery nodes."""

    request: AgentExecuteRequest
    discovered_resources: list[WorkspaceResourceInput]
    skipped_resources: list[str]
    missing_inputs: list[str]
    discovery_summary: str
    adaptation_events: list[str]
    execution_response: AgentExecuteResponse
    execution_error: str | None
    execution_error_is_config: bool
    verification_passed: bool
    verification_issues: list[str]
    verification_warnings: list[str]
    recovery_attempts: int
    max_recovery_attempts: int
    recovery_action: Literal["complete", "retry_execute", "reverify", "fail"]
    recovery_feedback: str
