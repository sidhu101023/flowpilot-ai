"""Structured LangGraph state for workflow planning."""

from __future__ import annotations

from typing import TypedDict

from app.schemas.planning import AiWorkflowPlanResponse


class PlanningGraphState(TypedDict, total=False):
    """State passed across LangGraph planning nodes."""

    prompt: str
    category: str
    selected_resource_paths: list[str]
    sanitized_resource_paths: list[str]
    validation_errors: list[str]
    plan_response: AiWorkflowPlanResponse
