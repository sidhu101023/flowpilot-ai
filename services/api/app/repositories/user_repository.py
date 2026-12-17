"""Data-access layer for users, roles, sessions, and audit logs."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.db.base import utc_now
from app.models.identity import Role, User, UserSession
from app.models.system import AuditLog, PlatformSettings, UserSettings


def get_user_by_email(db: Session, email: str) -> User | None:
    """Fetch user by normalized email with platform role preloaded."""
    return db.scalar(
        select(User)
        .options(joinedload(User.platform_role))
        .where(User.email == email.strip().lower())
    )


def get_user_by_id(db: Session, user_id: UUID) -> User | None:
    """Fetch user by ID with platform role preloaded."""
    return db.scalar(
        select(User)
        .options(joinedload(User.platform_role))
        .where(User.id == user_id)
    )


def get_role_by_slug(db: Session, slug: str) -> Role | None:
    """Fetch a platform role by slug (e.g. 'member', 'super_admin')."""
    return db.scalar(select(Role).where(Role.slug == slug))


def get_platform_settings(db: Session) -> dict[str, Any]:
    """Return global platform settings JSON, falling back to empty dict."""
    row = db.get(PlatformSettings, "global")
    return dict(row.settings) if row else {}


def create_user(
    db: Session,
    *,
    email: str,
    full_name: str,
    password_hash: str,
    platform_role_id: UUID,
    account_role: str = "user",
    onboarding_completed: bool = False,
) -> User:
    """Persist a new user and initialize default user_settings."""
    user = User(
        email=email.strip().lower(),
        full_name=full_name.strip(),
        password_hash=password_hash,
        account_role=account_role,
        platform_role_id=platform_role_id,
        status="active",
        email_verified=False,
        onboarding_completed=onboarding_completed,
        onboarding_profile={},
    )
    db.add(user)
    db.flush()

    db.add(
        UserSettings(
            user_id=user.id,
            role_label="Member" if account_role == "user" else "Administrator",
            preferences={
                "theme": "light",
                "language": "en",
                "compactMode": False,
                "defaultWorkflowView": "grid",
                "previewPlanBeforeRun": True,
                "requireApprovalForSensitiveActions": True,
            },
            ai_settings={
                "selectedProvider": "google_gemini",
                "selectedModel": "gemini-2.5-flash",
                "executionLocation": "cloud",
            },
            notification_preferences={
                "workflowCompletion": True,
                "executionFailure": True,
                "approvalRequired": True,
                "securityAlerts": True,
                "desktopNotifications": False,
            },
        )
    )
    db.flush()
    return user


def create_user_session(
    db: Session,
    *,
    user_id: UUID,
    token_jti_hash: str,
    expires_at: datetime,
    device_label: str = "Web Browser",
    ip_address: str | None = None,
) -> UserSession:
    """Record an issued JWT session for revocation support."""
    session = UserSession(
        user_id=user_id,
        token_jti_hash=token_jti_hash,
        device_label=device_label[:255],
        ip_address=ip_address,
        expires_at=expires_at,
    )
    db.add(session)
    db.flush()
    return session


def revoke_session_by_jti_hash(db: Session, token_jti_hash: str) -> None:
    """Mark an active session as revoked."""
    session = db.scalar(
        select(UserSession).where(UserSession.token_jti_hash == token_jti_hash)
    )
    if session is not None and session.revoked_at is None:
        session.revoked_at = utc_now()
        db.flush()


def append_audit_log(
    db: Session,
    *,
    actor: User,
    action: str,
    action_label: str,
    resource_type: str,
    resource_name: str,
    description: str,
    result: str = "success",
    resource_id: str | None = None,
    workflow_id: UUID | None = None,
    execution_id: UUID | None = None,
    ip_address: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> AuditLog:
    """Append an immutable audit log entry."""
    entry = AuditLog(
        actor_user_id=actor.id,
        actor_name=actor.full_name,
        actor_email=actor.email,
        workflow_id=workflow_id,
        execution_id=execution_id,
        action=action,
        action_label=action_label,
        resource_type=resource_type,
        resource_id=resource_id,
        resource_name=resource_name,
        result=result,
        description=description,
        ip_address=ip_address,
        event_metadata=metadata or {},
    )
    db.add(entry)
    db.flush()
    return entry
