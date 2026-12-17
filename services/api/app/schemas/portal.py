"""Pydantic schemas for executions, approvals, audit logs, notifications, and user settings."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class ExecutionStepResponse(BaseModel):
    id: str
    order: int
    title: str
    description: str
    status: Literal[
        "pending",
        "running",
        "waiting_approval",
        "completed",
        "failed",
        "skipped",
    ]
    startedAt: str | None = None
    completedAt: str | None = None
    durationMs: int | None = None
    requiresApproval: bool
    isDestructive: bool = False
    errorMessage: str | None = None
    recoveryNote: str | None = None
    adaptationApplied: str | None = None
    outputSummary: str | None = None


class ExecutionLogResponse(BaseModel):
    id: str
    timestamp: str
    level: Literal["info", "warning", "error", "approval", "recovery"]
    stepId: str | None = None
    message: str
    details: str | None = None


class WorkflowExecutionResponse(BaseModel):
    id: str
    workflowId: str
    workflowName: str
    userId: str
    status: Literal[
        "queued",
        "running",
        "waiting_approval",
        "completed",
        "failed",
        "cancelled",
    ]
    startedAt: str
    endedAt: str | None = None
    durationMs: int | None = None
    progressPercent: int
    currentStepId: str | None = None
    triggerSource: Literal["manual", "scheduled"]
    inputs: dict[str, str]
    selectedResourceIds: list[str]
    steps: list[ExecutionStepResponse]
    logs: list[ExecutionLogResponse]
    outputSummary: str | None = None
    errorMessage: str | None = None
    generatedFiles: list[dict[str, Any]]
    pendingApprovalId: str | None = None
    adaptationEvents: list[str] = Field(default_factory=list)
    isMockExecution: bool = False


class StartExecutionRequest(BaseModel):
    workflowId: str
    inputs: dict[str, str] = Field(default_factory=dict)
    selectedResourceIds: list[str] = Field(default_factory=list)
    confirmedPermissions: bool = True


class ApprovalRequestResponse(BaseModel):
    id: str
    executionId: str
    workflowId: str
    workflowName: str
    stepId: str
    stepTitle: str
    userId: str
    actionSummary: str
    reason: str
    affectedPaths: list[str]
    permissionRequired: str
    riskLevel: Literal["medium", "high"]
    isDestructive: bool
    consequences: list[str]
    status: Literal["pending", "approved", "rejected"]
    requestedAt: str
    decidedAt: str | None = None
    decisionNote: str | None = None


class ApprovalDecisionRequest(BaseModel):
    decision: Literal["approved", "rejected"]
    note: str | None = None
    destructiveConfirmed: bool = False


class ApprovalDecisionResponse(BaseModel):
    approval: ApprovalRequestResponse
    execution: WorkflowExecutionResponse | None = None


class AuditLogResponse(BaseModel):
    id: str
    userId: str
    timestamp: str
    workflowId: str | None = None
    workflowName: str
    executionId: str | None = None
    action: str
    actionLabel: str
    description: str
    status: Literal["success", "warning", "failure", "blocked"]
    actor: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    immutable: Literal[True] = True


class PortalNotificationResponse(BaseModel):
    id: str
    userId: str
    type: str
    title: str
    message: str
    createdAt: str
    read: bool
    actionUrl: str | None = None
    executionId: str | None = None
    workflowId: str | None = None


class UserSettingsResponse(BaseModel):
    profile: dict[str, Any]
    preferences: dict[str, Any]
    aiSettings: dict[str, Any]
    notifications: dict[str, Any]
    security: dict[str, Any]
    integrations: list[dict[str, Any]]


class UpdateAiSettingsRequest(BaseModel):
    providerId: str
    model: str
    executionLocation: Literal["local", "cloud", "hybrid"] = "cloud"


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8)
