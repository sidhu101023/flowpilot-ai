"""Centralized ORM model registry for SQLAlchemy and Alembic."""

from app.db.base import Base
from app.models.execution import (
    Approval,
    ExecutionLog,
    ExecutionStep,
    WorkflowExecution,
)
from app.models.identity import (
    Membership,
    Organization,
    Permission,
    Role,
    RolePermission,
    User,
    UserSession,
)
from app.models.system import (
    AuditLog,
    Integration,
    Notification,
    PlatformSettings,
    UserSettings,
)
from app.models.workflow import Workflow, WorkflowTemplate, WorkflowVersion
from app.models.workspace import DocumentExtraction, WorkspaceFile

__all__ = [
    "Base",
    "Role",
    "Permission",
    "RolePermission",
    "User",
    "Organization",
    "Membership",
    "UserSession",
    "WorkflowTemplate",
    "Workflow",
    "WorkflowVersion",
    "WorkflowExecution",
    "ExecutionStep",
    "ExecutionLog",
    "Approval",
    "WorkspaceFile",
    "DocumentExtraction",
    "AuditLog",
    "Integration",
    "Notification",
    "UserSettings",
    "PlatformSettings",
]
