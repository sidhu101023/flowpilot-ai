"""Pydantic schemas for workflow planning synchronized with apps/web/src/types/workflow.ts."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

WorkflowPermissionScope = Literal[
    "fs:read",
    "fs:write",
    "fs:delete",
    "exec:command",
    "ai:reason",
    "net:fetch",
]

WorkflowStepActionType = Literal[
    "discover",
    "plan",
    "read",
    "transform",
    "write",
    "delete",
    "command",
    "verify",
]

RiskLevel = Literal["low", "medium", "high"]
InputFieldType = Literal["text", "textarea", "path", "select", "boolean"]


class WorkflowStepSchema(BaseModel):
    """Structured workflow step matching frontend WorkflowStepConfig."""

    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(description="Step identifier, e.g. 'ai-step-1'")
    order: int = Field(ge=1, description="1-based execution order")
    title: str = Field(min_length=2, max_length=160)
    description: str = Field(min_length=2, max_length=500)
    actionType: WorkflowStepActionType
    requiresApproval: bool = False
    isDestructive: bool = False
    estimatedDurationSec: int = Field(default=5, ge=1, le=3600)
    adaptationHint: str | None = None


class WorkflowPermissionSchema(BaseModel):
    """Structured permission declaration matching frontend WorkflowPermission."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    scope: WorkflowPermissionScope
    label: str
    description: str
    riskLevel: RiskLevel
    requiresApproval: bool = False
    targetPath: str | None = None


class WorkflowInputFieldSchema(BaseModel):
    """Structured runtime input field matching frontend WorkflowInputField."""

    model_config = ConfigDict(populate_by_name=True)

    name: str
    label: str
    type: InputFieldType = "text"
    required: bool = True
    defaultValue: str | None = None
    placeholder: str | None = None
    description: str | None = None
    options: list[str] | None = None


class LlmWorkflowPlanOutput(BaseModel):
    """Schema passed directly to Gemini `.with_structured_output(...)` (no open dicts)."""

    proposedName: str = Field(min_length=3, max_length=120)
    proposedDescription: str = Field(min_length=5, max_length=600)
    proposedCategory: str = Field(min_length=2, max_length=100)
    scheduleLabel: str | None = None
    steps: list[WorkflowStepSchema] = Field(min_length=1, max_length=12)
    permissions: list[WorkflowPermissionSchema] = Field(default_factory=list)
    inputSchema: list[WorkflowInputFieldSchema] = Field(default_factory=list)
    adaptationNotes: list[str] = Field(default_factory=list)


class AiWorkflowPlanRequest(BaseModel):
    """Incoming planning request matching frontend AiWorkflowPlanRequest."""

    prompt: str = Field(min_length=5, max_length=4000)
    category: str = Field(default="File & Folder Management", max_length=100)
    selectedResourcePaths: list[str] = Field(default_factory=list, max_length=25)


class AiWorkflowPlanResponse(LlmWorkflowPlanOutput):
    """Response returned to services/api and apps/web matching AiWorkflowPlanResponse."""

    defaultInputs: dict[str, str] = Field(default_factory=dict)
    isDemoFallback: bool = False
    providerLabel: str
