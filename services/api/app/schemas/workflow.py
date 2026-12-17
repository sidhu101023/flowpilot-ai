"""Workflow planning, CRUD, and API envelope schemas synchronized with apps/web."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Generic, Literal, TypeVar
from uuid import uuid4

from pydantic import BaseModel, Field

T = TypeVar("T")


class ApiMeta(BaseModel):
    """Standard metadata attached to API responses."""

    requestId: str = Field(default_factory=lambda: str(uuid4()))
    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class ApiResponse(BaseModel, Generic[T]):
    """Standard `{ data, meta }` response envelope."""

    data: T
    meta: ApiMeta = Field(default_factory=ApiMeta)


class AiWorkflowPlanRequest(BaseModel):
    """Request body for POST /api/v1/workflows/plan."""

    prompt: str = Field(min_length=5, max_length=4000)
    category: str = Field(default="File & Folder Management", max_length=100)
    selectedResourcePaths: list[str] = Field(default_factory=list, max_length=25)


class AiWorkflowPlanResponse(BaseModel):
    """Structured workflow plan returned by the AI Agent service."""

    isDemoFallback: bool
    providerLabel: str
    proposedName: str
    proposedDescription: str
    proposedCategory: str
    scheduleLabel: str | None = None
    steps: list[dict[str, Any]]
    permissions: list[dict[str, Any]]
    inputSchema: list[dict[str, Any]]
    defaultInputs: dict[str, str]
    adaptationNotes: list[str]


class WorkflowAdaptationPolicySchema(BaseModel):
    """Adaptation settings matching frontend WorkflowAdaptationPolicy."""

    handleMissingFiles: Literal["ask_user", "skip_with_warning", "fail"] = "ask_user"
    adaptFolderStructure: bool = True
    adaptInputFormats: bool = True
    autoRecoveryAttempts: int = Field(default=1, ge=0, le=5)


class CreateWorkflowRequest(BaseModel):
    """Payload for POST /api/v1/workflows matching CreateWorkflowPayload."""

    name: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=4000)
    category: str = Field(default="File & Folder Management", max_length=100)
    sourceType: Literal["template", "ai_generated", "custom"] = "custom"
    templateId: str | None = None
    naturalLanguagePrompt: str | None = None
    scheduleLabel: str | None = None
    isDemoPlan: bool | None = None
    steps: list[dict[str, Any]] = Field(default_factory=list)
    permissions: list[dict[str, Any]] = Field(default_factory=list)
    inputSchema: list[dict[str, Any]] = Field(default_factory=list)
    defaultInputs: dict[str, str] = Field(default_factory=dict)
    adaptationPolicy: WorkflowAdaptationPolicySchema = Field(
        default_factory=WorkflowAdaptationPolicySchema
    )


class UpdateWorkflowRequest(BaseModel):
    """Partial update payload for PATCH /api/v1/workflows/{workflowId}."""

    name: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    category: str | None = Field(default=None, max_length=100)
    status: Literal["active", "draft", "paused", "archived"] | None = None
    scheduleLabel: str | None = None
    isPinned: bool | None = None
    steps: list[dict[str, Any]] | None = None
    permissions: list[dict[str, Any]] | None = None
    inputSchema: list[dict[str, Any]] | None = None
    defaultInputs: dict[str, str] | None = None
    adaptationPolicy: WorkflowAdaptationPolicySchema | None = None


class UserWorkflowResponse(BaseModel):
    """Workflow representation matching apps/web UserWorkflow."""

    id: str
    userId: str
    name: str
    description: str
    category: str
    version: str
    status: Literal["active", "draft", "paused", "archived"]
    sourceType: Literal["template", "ai_generated", "custom"]
    templateId: str | None = None
    naturalLanguagePrompt: str | None = None
    createdAt: str
    updatedAt: str
    lastExecutedAt: str | None = None
    executionCount: int
    isPinned: bool = False
    scheduleLabel: str | None = None
    steps: list[dict[str, Any]]
    permissions: list[dict[str, Any]]
    inputSchema: list[dict[str, Any]]
    defaultInputs: dict[str, str]
    adaptationPolicy: dict[str, Any]


class MarketplaceTemplateResponse(BaseModel):
    """Published template representation matching apps/web MarketplaceTemplate."""

    id: str
    slug: str
    title: str
    summary: str
    description: str
    audience: Literal["student", "developer", "all"]
    category: str
    permissionTier: Literal["read-only", "approval-gated", "sandboxed"]
    stepsCount: int
    estimatedTimeSaved: str
    sampleInstruction: str
    version: str
    tags: list[str]
    steps: list[dict[str, Any]]
    permissions: list[dict[str, Any]]
    inputSchema: list[dict[str, Any]]
    defaultInputs: dict[str, str]


class WorkflowExportResponse(BaseModel):
    """Portable workflow JSON export response."""

    filename: str
    content: str
