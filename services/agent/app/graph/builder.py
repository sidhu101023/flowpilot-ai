"""LangGraph builder and runner for AI workflow planning."""

from __future__ import annotations

from functools import partial

from langgraph.graph import END, START, StateGraph

from app.graph.nodes.plan import plan_workflow_with_llm
from app.graph.nodes.validate import validate_planning_input
from app.graph.state import PlanningGraphState
from app.llm.base import BaseLLMProvider
from app.schemas.planning import AiWorkflowPlanRequest, AiWorkflowPlanResponse


def build_planning_graph(llm_provider: BaseLLMProvider | None = None):
    """Compile the Validate -> Plan LangGraph workflow."""
    graph = StateGraph(PlanningGraphState)
    graph.add_node("validate", validate_planning_input)
    graph.add_node("plan", partial(plan_workflow_with_llm, llm_provider=llm_provider))

    graph.add_edge(START, "validate")
    graph.add_edge("validate", "plan")
    graph.add_edge("plan", END)
    return graph.compile()


def run_planning_graph(
    request: AiWorkflowPlanRequest,
    *,
    llm_provider: BaseLLMProvider | None = None,
) -> AiWorkflowPlanResponse:
    """Execute the planning graph and return the validated AiWorkflowPlanResponse."""
    app_graph = build_planning_graph(llm_provider=llm_provider)
    result = app_graph.invoke(
        {
            "prompt": request.prompt,
            "category": request.category,
            "selected_resource_paths": request.selectedResourcePaths,
        }
    )
    return result["plan_response"]
