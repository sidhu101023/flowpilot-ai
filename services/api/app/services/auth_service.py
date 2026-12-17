"""Business logic for registration, login, session management, and onboarding."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.core.security import (
    create_access_token,
    hash_password,
    hash_token_jti,
    verify_password,
)
from app.db.base import utc_now
from app.models.identity import User
from app.repositories import user_repository
from app.schemas.auth import (
    AuthSessionResponse,
    LoginRequest,
    OnboardingPayload,
    RegisterRequest,
    UserProfileResponse,
)


def serialize_user_profile(user: User) -> UserProfileResponse:
    """Convert a SQLAlchemy User model into a safe UserProfileResponse."""
    return UserProfileResponse(
        id=str(user.id),
        fullName=user.full_name,
        email=user.email,
        avatarDataUrl=user.avatar_url,
        role="admin" if user.account_role == "admin" else "user",
        platformRoleId=user.platform_role.slug if user.platform_role else "member",
        platformRoleName=user.platform_role.name if user.platform_role else "Member",
        onboardingCompleted=user.onboarding_completed,
        createdAt=user.created_at.isoformat(),
    )


def _issue_session_response(
    db: Session,
    *,
    user: User,
    remember_me: bool,
    device_label: str,
    ip_address: str | None,
) -> tuple[AuthSessionResponse, str, object]:
    """Create JWT, persist session record, and build AuthSessionResponse."""
    token, jti, expires_at = create_access_token(
        user_id=user.id,
        role=user.account_role,
        remember_me=remember_me,
    )
    user_repository.create_user_session(
        db,
        user_id=user.id,
        token_jti_hash=hash_token_jti(jti),
        expires_at=expires_at,
        device_label=device_label,
        ip_address=ip_address,
    )
    user.last_active_at = utc_now()
    db.flush()

    session_resp = AuthSessionResponse(
        user=serialize_user_profile(user),
        isMockSession=False,
        rememberMe=remember_me,
        tokenType="Bearer",
        accessToken=token,
        expiresAt=expires_at.isoformat(),
    )
    return session_resp, token, expires_at


def register_user(
    db: Session,
    *,
    payload: RegisterRequest,
    device_label: str = "Web Browser",
    ip_address: str | None = None,
) -> tuple[AuthSessionResponse, str, object]:
    """Register a new user in PostgreSQL, enforce platform settings, and issue a session."""
    if not payload.acceptedTerms:
        raise AppError(
            code="TERMS_REQUIRED",
            message="You must accept the terms of service to create an account.",
            status_code=400,
        )

    platform_cfg = user_repository.get_platform_settings(db)
    users_cfg = platform_cfg.get("users", {})
    if users_cfg.get("registrationEnabled") is False:
        raise AppError(
            code="REGISTRATION_DISABLED",
            message="New user registrations are currently disabled by platform administrators.",
            status_code=403,
        )

    min_len = int(users_cfg.get("minPasswordLength", 8))
    if len(payload.password) < min_len:
        raise AppError(
            code="WEAK_PASSWORD",
            message=f"Password must be at least {min_len} characters long.",
            status_code=400,
        )

    existing = user_repository.get_user_by_email(db, payload.email)
    if existing is not None:
        raise AppError(
            code="EMAIL_ALREADY_EXISTS",
            message="An account with this email address already exists.",
            status_code=409,
        )

    default_role_slug = str(users_cfg.get("defaultRoleId") or "member")
    role = user_repository.get_role_by_slug(db, default_role_slug) or user_repository.get_role_by_slug(db, "member")
    if role is None:
        raise AppError(
            code="CONFIGURATION_ERROR",
            message="System roles are not initialized. Run database seed first.",
            status_code=500,
        )

    user = user_repository.create_user(
        db,
        email=payload.email,
        full_name=payload.fullName,
        password_hash=hash_password(payload.password),
        platform_role_id=role.id,
        account_role="admin" if role.grants_admin_portal else "user",
        onboarding_completed=False,
    )
    user = user_repository.get_user_by_id(db, user.id) or user

    user_repository.append_audit_log(
        db,
        actor=user,
        action="account_created",
        action_label="Account Created",
        resource_type="user",
        resource_id=str(user.id),
        resource_name=user.full_name,
        description=f"Registered new FlowPilot AI account ({user.email}).",
        ip_address=ip_address,
    )

    result = _issue_session_response(
        db,
        user=user,
        remember_me=True,
        device_label=device_label,
        ip_address=ip_address,
    )
    db.commit()
    return result


def login_user(
    db: Session,
    *,
    payload: LoginRequest,
    device_label: str = "Web Browser",
    ip_address: str | None = None,
) -> tuple[AuthSessionResponse, str, object]:
    """Authenticate credentials against PostgreSQL and issue a session."""
    user = user_repository.get_user_by_email(db, payload.email)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise AppError(
            code="INVALID_CREDENTIALS",
            message="Invalid email or password.",
            status_code=401,
        )

    if user.status == "suspended":
        raise AppError(
            code="ACCOUNT_SUSPENDED",
            message="This account has been suspended by an administrator.",
            status_code=403,
        )

    user_repository.append_audit_log(
        db,
        actor=user,
        action="user_login",
        action_label="User Sign In",
        resource_type="session",
        resource_id=str(user.id),
        resource_name=user.email,
        description="Signed in to FlowPilot AI.",
        ip_address=ip_address,
    )

    result = _issue_session_response(
        db,
        user=user,
        remember_me=payload.rememberMe,
        device_label=device_label,
        ip_address=ip_address,
    )
    db.commit()
    return result


def logout_user(
    db: Session,
    *,
    user: User | None,
    jti: str | None,
    ip_address: str | None = None,
) -> None:
    """Revoke the current session token and write a logout audit entry."""
    if jti:
        user_repository.revoke_session_by_jti_hash(db, hash_token_jti(jti))
    if user is not None:
        user_repository.append_audit_log(
            db,
            actor=user,
            action="user_logout",
            action_label="User Sign Out",
            resource_type="session",
            resource_id=str(user.id),
            resource_name=user.email,
            description="Signed out of active FlowPilot AI session.",
            ip_address=ip_address,
        )
    db.commit()


def complete_onboarding(
    db: Session,
    *,
    user: User,
    payload: OnboardingPayload,
) -> OnboardingPayload:
    """Save onboarding answers on the user record and mark onboarding complete."""
    user.full_name = payload.fullName.strip()
    if payload.avatarDataUrl:
        user.avatar_url = payload.avatarDataUrl
    user.onboarding_completed = True
    user.onboarding_profile = payload.model_dump()
    db.commit()
    return payload
