"""Workflow planning node powered by the configured LLM provider (Gemini)."""

from __future__ import annotations

import re

from app.core.config import get_agent_settings
from app.graph.state import PlanningGraphState
from app.llm.base import BaseLLMProvider, LLMConfigurationError
from app.llm.factory import get_llm_provider
from app.schemas.planning import (
    AiWorkflowPlanResponse,
    LlmWorkflowPlanOutput,
    WorkflowInputFieldSchema,
    WorkflowPermissionSchema,
    WorkflowStepSchema,
)

PLANNER_SYSTEM_PROMPT = """You are the FlowPilot AI Workflow Architect.
Convert the user's request and selected workspace paths into a safe, structured workflow plan.

Rules you MUST follow:
1. Keep steps practical, clear, and between 3 and 8 steps.
2. Always begin with a 'discover' or 'read' step and end with a 'verify' step.
3. Never suggest unrestricted host shell execution or paths outside '/workspace'.
4. Any step with actionType 'delete' or 'command' MUST have requiresApproval=true and isDestructive=true.
5. Any step with actionType 'write' should have requiresApproval=true unless purely temporary.
6. Declare accurate permissions using only: fs:read, fs:write, fs:delete, exec:command, ai:reason, net:fetch.
7. Include helpful inputSchema fields (with sensible defaultValue strings) so the user can parameterize the workflow.
8. Add concise adaptationNotes describing how the workflow handles missing files or varied folder layouts.
"""


def _enforce_safety_policies(plan: LlmWorkflowPlanOutput) -> LlmWorkflowPlanOutput:
    """Enforce deterministic safety rules regardless of LLM output."""
    safe_steps: list[WorkflowStepSchema] = []
    for idx, step in enumerate(plan.steps, start=1):
        is_destructive = step.isDestructive or step.actionType in ("delete", "command")
        requires_approval = (
            step.requiresApproval
            or is_destructive
            or step.actionType == "write"
        )
        safe_steps.append(
            step.model_copy(
                update={
                    "id": step.id or f"ai-step-{idx}",
                    "order": idx,
                    "isDestructive": is_destructive,
                    "requiresApproval": requires_approval,
                }
            )
        )

    safe_permissions: list[WorkflowPermissionSchema] = []
    for idx, perm in enumerate(plan.permissions, start=1):
        high_risk = perm.scope in ("fs:delete", "exec:command")
        risk_level = "high" if high_risk else perm.riskLevel
        requires_approval = perm.requiresApproval or high_risk or perm.scope == "fs:write"
        safe_permissions.append(
            perm.model_copy(
                update={
                    "id": perm.id or f"perm-{idx}",
                    "riskLevel": risk_level,
                    "requiresApproval": requires_approval,
                }
            )
        )

    return plan.model_copy(update={"steps": safe_steps, "permissions": safe_permissions})


def _build_default_inputs(input_schema: list[WorkflowInputFieldSchema]) -> dict[str, str]:
    """Derive defaultInputs dictionary from inputSchema fields."""
    return {
        field.name: field.defaultValue or ""
        for field in input_schema
    }


def _build_demo_fallback_plan(
    prompt: str,
    category: str,
    resource_paths: list[str],
    reason: str,
) -> AiWorkflowPlanResponse:
    """Deterministic fallback plan used ONLY when GEMINI_API_KEY is not configured."""
    prompt_lower = prompt.lower()
    has_delete = bool(re.search(r"\b(delete|remove|clean|purge|wipe)\b", prompt_lower))
    has_report = bool(re.search(r"\b(report|summary|digest|pdf|markdown|document)\b", prompt_lower))
    primary_resource = resource_paths[0] if resource_paths else "/workspace/Inbox"

    steps = [
        WorkflowStepSchema(
            id="ai-step-1",
            order=1,
            title="Discover & Index Selected Resources",
            description=f"Scan {primary_resource} and inspect file metadata.",
            actionType="discover",
            requiresApproval=False,
            estimatedDurationSec=4,
            adaptationHint="Adapts automatically if folder nesting differs from expected layout.",
        ),
        WorkflowStepSchema(
            id="ai-step-2",
            order=2,
            title="Synthesize Structured Output",
            description=(
                "Compile collected items into a formatted summary report."
                if has_report
                else "Process workspace context and prepare requested workflow output."
            ),
            actionType="transform",
            requiresApproval=False,
            estimatedDurationSec=6,
        ),
    ]

    if has_delete:
        steps.append(
            WorkflowStepSchema(
                id="ai-step-3",
                order=3,
                title="Delete Flagged Files (Safeguarded)",
                description="Remove flagged files only after explicit human approval.",
                actionType="delete",
                requiresApproval=True,
                isDestructive=True,
                estimatedDurationSec=3,
            )
        )
    else:
        steps.append(
            WorkflowStepSchema(
                id="ai-step-3",
                order=3,
                title="Write Output Artifact",
                description="Save generated output inside /workspace/Reports.",
                actionType="write",
                requiresApproval=True,
                estimatedDurationSec=3,
            )
        )

    steps.append(
        WorkflowStepSchema(
            id="ai-step-4",
            order=4,
            title="Verify Output & Record Audit Log",
            description="Confirm output integrity and write execution summary to audit history.",
            actionType="verify",
            requiresApproval=False,
            estimatedDurationSec=2,
        )
    )

    permissions = [
        WorkflowPermissionSchema(
            id="perm-1",
            scope="fs:read",
            label="Read Authorized Workspace Files",
            description=f"Read files inside {primary_resource}.",
            riskLevel="low",
            requiresApproval=False,
            targetPath=primary_resource,
        ),
        WorkflowPermissionSchema(
            id="perm-2",
            scope="ai:reason",
            label="AI Reasoning & Planning",
            description="Analyze extracted context and synthesize structured results.",
            riskLevel="low",
            requiresApproval=False,
        ),
    ]
    if has_delete:
        permissions.append(
            WorkflowPermissionSchema(
                id="perm-3",
                scope="fs:delete",
                label="Delete Workspace Files",
                description="Requires explicit human approval before removing any file.",
                riskLevel="high",
                requiresApproval=True,
                targetPath=primary_resource,
            )
        )
    else:
        permissions.append(
            WorkflowPermissionSchema(
                id="perm-3",
                scope="fs:write",
                label="Write Output Artifact",
                description="Create output files inside authorized workspace folders.",
                riskLevel="medium",
                requiresApproval=True,
                targetPath="/workspace/Reports",
            )
        )

    input_schema = [
        WorkflowInputFieldSchema(
            name="sourcePath",
            label="Source Workspace Path",
            type="path",
            required=True,
            defaultValue=primary_resource,
            description="Target folder or file inside your authorized workspace.",
        )
    ]

    return AiWorkflowPlanResponse(
        isDemoFallback=True,
        providerLabel=f"Demo Fallback ({reason})",
        proposedName="AI Automated Workspace Workflow",
        proposedDescription=prompt[:240],
        proposedCategory=category,
        steps=steps,
        permissions=permissions,
        inputSchema=input_schema,
        defaultInputs=_build_default_inputs(input_schema),
        adaptationNotes=[
            "Configure GEMINI_API_KEY in .env to enable live Google Gemini planning.",
        ],
    )


def plan_workflow_with_llm(
    state: PlanningGraphState,
    *,
    llm_provider: BaseLLMProvider | None = None,
) -> PlanningGraphState:
    """Generate a structured workflow plan using the configured LLM provider."""
    settings = get_agent_settings()
    provider = llm_provider or get_llm_provider(settings)

    prompt = state["prompt"]
    category = state.get("category") or "File & Folder Management"
    resources = state.get("sanitized_resource_paths") or []

    if not provider.is_configured():
        if settings.allow_demo_fallback:
            return {
                "plan_response": _build_demo_fallback_plan(
                    prompt=prompt,
                    category=category,
                    resource_paths=resources,
                    reason="GEMINI_API_KEY not configured",
                )
            }
        raise LLMConfigurationError(
            "GEMINI_API_KEY is not configured and ALLOW_DEMO_FALLBACK is false."
        )

    resource_text = ", ".join(resources) if resources else "/workspace (not specified)"
    user_prompt = (
        f"Category: {category}\n"
        f"Selected Workspace Resources: {resource_text}\n"
        f"User Goal:\n{prompt}"
    )

    raw_plan = provider.generate_structured(
        system_prompt=PLANNER_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        schema=LlmWorkflowPlanOutput,
    )
    safe_plan = _enforce_safety_policies(raw_plan)

    response = AiWorkflowPlanResponse(
        **safe_plan.model_dump(),
        defaultInputs=_build_default_inputs(safe_plan.inputSchema),
        isDemoFallback=False,
        providerLabel=provider.provider_label,
    )
    return {"plan_response": response}
