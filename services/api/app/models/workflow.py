"""Workflow templates, user workflows, and immutable version snapshots."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utc_now


class WorkflowTemplate(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Admin-managed reusable workflow template."""

    __tablename__ = "workflow_templates"
    __table_args__ = (
        Index("ix_workflow_templates_status", "publication_status"),
        Index("ix_workflow_templates_category", "category"),
    )

    slug: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    summary: Mapped[str] = mapped_column(String(400), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    audience: Mapped[str] = mapped_column(String(32), nullable=False, default="all")
    category: Mapped[str] = mapped_column(String(100), nullable=False)
    permission_tier: Mapped[str] = mapped_column(
        String(32), nullable=False, default="approval-gated"
    )
    publication_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="draft"
    )
    disable_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    current_version: Mapped[str] = mapped_column(
        String(32), nullable=False, default="1.0.0"
    )
    estimated_time_saved: Mapped[str] = mapped_column(
        String(64), nullable=False, default=""
    )
    sample_instruction: Mapped[str] = mapped_column(Text, nullable=False, default="")
    tags: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    steps: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    permissions: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    input_schema: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    default_inputs: Mapped[dict[str, str]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    created_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    organization_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="SET NULL"),
        nullable=True,
    )
    installations_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0
    )


class Workflow(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """User-owned or organization-scoped workflow definition."""

    __tablename__ = "workflows"
    __table_args__ = (
        Index("ix_workflows_user_status", "user_id", "status"),
        Index("ix_workflows_org_id", "organization_id"),
        Index("ix_workflows_category", "category"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    organization_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="SET NULL"),
        nullable=True,
    )
    template_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("workflow_templates.id", ondelete="SET NULL"),
        nullable=True,
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    category: Mapped[str] = mapped_column(String(100), nullable=False)
    current_version: Mapped[str] = mapped_column(
        String(32), nullable=False, default="1.0.0"
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="active")
    source_type: Mapped[str] = mapped_column(
        String(24), nullable=False, default="custom"
    )
    natural_language_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    schedule_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    execution_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_executed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    steps: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    permissions: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    input_schema: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    default_inputs: Mapped[dict[str, str]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    adaptation_policy: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )

    versions: Mapped[list[WorkflowVersion]] = relationship(
        back_populates="workflow",
        cascade="all, delete-orphan",
    )


class WorkflowVersion(UUIDPrimaryKeyMixin, Base):
    """Immutable snapshot of a workflow at a specific version."""

    __tablename__ = "workflow_versions"
    __table_args__ = (
        UniqueConstraint(
            "workflow_id", "version", name="uq_workflow_versions_workflow_version"
        ),
    )

    workflow_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("workflows.id", ondelete="CASCADE"),
        nullable=False,
    )
    version: Mapped[str] = mapped_column(String(32), nullable=False)
    changelog: Mapped[str] = mapped_column(Text, nullable=False, default="")
    definition_snapshot: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    published_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        server_default=func.now(),
    )

    workflow: Mapped[Workflow] = relationship(back_populates="versions")
