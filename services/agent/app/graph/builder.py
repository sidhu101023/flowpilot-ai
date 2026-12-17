"""LangGraph builders and runners for AI workflow planning and execution."""

from __future__ import annotations

from functools import partial

from langgraph.graph import END, START, StateGraph

from app.graph.nodes.discover import (
    discover_execution_resources,
    discover_planning_context,
)
from app.graph.nodes.execute import execute_workflow_node
from app.graph.nodes.plan import plan_workflow_with_llm
from app.graph.nodes.recover import recover_execution_output
from app.graph.nodes.validate import validate_planning_input
from app.graph.nodes.verify import verify_execution_output
from app.graph.state import ExecutionGraphState, PlanningGraphState
from app.llm.base import BaseLLMProvider, LLMConfigurationError
from app.schemas.execution import AdaptationPolicySchema, AgentExecuteRequest, AgentExecuteResponse
from app.schemas.planning import AiWorkflowPlanRequest, AiWorkflowPlanResponse


def build_planning_graph(llm_provider: BaseLLMProvider | None = None):
    """Compile the Validate -> Discover -> Plan LangGraph workflow."""
    graph = StateGraph(PlanningGraphState)
    graph.add_node("validate", validate_planning_input)
    graph.add_node("discover", discover_planning_context)
    graph.add_node("plan", partial(plan_workflow_with_llm, llm_provider=llm_provider))

    graph.add_edge(START, "validate")
    graph.add_edge("validate", "discover")
    graph.add_edge("discover", "plan")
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


def _route_after_verify(state: ExecutionGraphState) -> str:
    """Route to END when verification passes (unless ask_user prompt is needed), else recover."""
    if state.get("verification_passed"):
        policy = state["request"].adaptationPolicy or AdaptationPolicySchema()
        if (
            policy.handleMissingFiles == "ask_user"
            and state.get("verification_warnings")
            and "Added user clarification prompt" not in " ".join(
                state["execution_response"].stepNotes
            )
        ):
            return "recover"
        return "complete"
    return "recover"


def _route_after_recover(state: ExecutionGraphState) -> str:
    """Route from recover back to execute, reverify, or exit."""
    action = state.get("recovery_action", "complete")
    if action in ("retry_execute", "reverify", "complete", "fail"):
        return action
    return "complete"


def build_execution_graph(llm_provider: BaseLLMProvider | None = None):
    """Compile the Discover -> Execute -> Verify -> Recover LangGraph execution workflow."""
    graph = StateGraph(ExecutionGraphState)
    graph.add_node("discover", discover_execution_resources)
    graph.add_node("execute", partial(execute_workflow_node, llm_provider=llm_provider))
    graph.add_node("verify", verify_execution_output)
    graph.add_node("recover", recover_execution_output)

    graph.add_edge(START, "discover")
    graph.add_edge("discover", "execute")
    graph.add_edge("execute", "verify")
    graph.add_conditional_edges(
        "verify",
        _route_after_verify,
        {
            "complete": END,
            "recover": "recover",
        },
    )
    graph.add_conditional_edges(
        "recover",
        _route_after_recover,
        {
            "retry_execute": "execute",
            "reverify": "verify",
            "complete": END,
            "fail": END,
        },
    )
    return graph.compile()


def run_execution_graph(
    request: AgentExecuteRequest,
    *,
    llm_provider: BaseLLMProvider | None = None,
) -> AgentExecuteResponse:
    """Execute the full Discover -> Execute -> Verify -> Recover LangGraph pipeline."""
    app_graph = build_execution_graph(llm_provider=llm_provider)
    result = app_graph.invoke(
        {"request": request},
        config={"recursion_limit": 15},
    )

    if result.get("execution_error_is_config"):
        raise LLMConfigurationError(
            result.get("execution_error") or "LLM provider is not configured."
        )

    if result.get("recovery_action") == "fail" or result.get("execution_response") is None:
        issues = result.get("verification_issues") or [
            result.get("execution_error") or "Workflow execution failed verification."
        ]
        raise ValueError(" ".join(issues))

    return result["execution_response"]
