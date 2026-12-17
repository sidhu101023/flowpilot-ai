"""User profile, onboarding, and settings endpoints."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.core.security import (
    decode_access_token,
    extract_token_from_request,
    get_current_user,
    hash_password,
    hash_token_jti,
    verify_password,
)
from app.db.base import utc_now
from app.db.session import get_db
from app.models.identity import User, UserSession
from app.models.system import Integration, UserSettings
from app.repositories import user_repository
from app.schemas.auth import OnboardingPayload
from app.schemas.portal import (
    ChangePasswordRequest,
    UpdateAiSettingsRequest,
    UserSettingsResponse,
)
from app.schemas.workflow import ApiResponse
from app.services import auth_service

router = APIRouter(prefix="/users", tags=["users"])


def _get_or_create_settings(db: Session, user: User) -> UserSettings:
    row = db.get(UserSettings, user.id)
    if row is None:
        row = UserSettings(
            user_id=user.id,
            role_label="Member" if user.account_role == "user" else "Administrator",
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
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def _build_settings_response(
    db: Session,
    *,
    user: User,
    settings_row: UserSettings,
    current_jti_hash: str | None = None,
) -> UserSettingsResponse:
    sessions = list(
        db.scalars(
            select(UserSession)
            .where(
                UserSession.user_id == user.id,
                UserSession.revoked_at.is_(None),
                UserSession.expires_at > datetime.now(timezone.utc),
            )
            .order_by(UserSession.last_active_at.desc())
        ).all()
    )
    integrations = list(db.scalars(select(Integration)).all())
    gemini_row = next((i for i in integrations if i.slug == "google_gemini"), None)
    gemini_model = (gemini_row.model_name if gemini_row else None) or "gemini-2.5-flash"

    ai_cfg = dict(settings_row.ai_settings or {})
    selected_provider = str(ai_cfg.get("selectedProvider") or "google_gemini")
    selected_model = str(ai_cfg.get("selectedModel") or gemini_model)
    execution_location = str(ai_cfg.get("executionLocation") or "cloud")

    providers = [
        {
            "id": "google_gemini",
            "name": "Google Gemini",
            "description": "Primary LLM provider powering FlowPilot AI planning and reasoning.",
            "executionMode": "cloud",
            "models": ["gemini-2.5-flash", "gemini-2.5-pro"],
            "selectedModel": selected_model if selected_provider == "google_gemini" else gemini_model,
            "status": "connected",
            "requiresApiKey": True,
            "hasKeyConfigured": True,
        },
        {
            "id": "ollama_local",
            "name": "Ollama (Local)",
            "description": "Optional local model runtime when configured.",
            "executionMode": "local",
            "models": ["llama3.1", "qwen2.5"],
            "selectedModel": "llama3.1",
            "status": "not_configured",
            "requiresApiKey": False,
            "hasKeyConfigured": False,
        },
    ]

    return UserSettingsResponse(
        profile={
            "fullName": user.full_name,
            "email": user.email,
            "avatarDataUrl": user.avatar_url,
            "roleLabel": settings_row.role_label,
            "bio": settings_row.bio or "",
        },
        preferences={
            "theme": "light",
            "language": "en",
            "compactMode": False,
            "defaultWorkflowView": "grid",
            "previewPlanBeforeRun": True,
            "requireApprovalForSensitiveActions": True,
            **(settings_row.preferences or {}),
        },
        aiSettings={
            "selectedProvider": selected_provider,
            "selectedModel": selected_model,
            "executionLocation": execution_location,
            "providers": providers,
        },
        notifications={
            "workflowCompletion": True,
            "executionFailure": True,
            "approvalRequired": True,
            "securityAlerts": True,
            "desktopNotifications": False,
            **(settings_row.notification_preferences or {}),
        },
        security={
            "lastPasswordChangeAt": (
                user.password_changed_at.isoformat() if user.password_changed_at else None
            ),
            "activeSessions": [
                {
                    "id": str(s.id),
                    "device": s.device_label,
                    "location": s.ip_address or "Local Session",
                    "lastActiveAt": s.last_active_at.isoformat(),
                    "isCurrent": bool(current_jti_hash and s.token_jti_hash == current_jti_hash),
                }
                for s in sessions
            ],
        },
        integrations=[
            {
                "id": str(intg.slug),
                "name": intg.name,
                "category": intg.category,
                "description": intg.description,
                "status": "connected" if intg.enabled else "available",
            }
            for intg in integrations
        ],
    )


def _current_jti_hash(request: Request) -> str | None:
    auth_header = request.headers.get("authorization", "")
    token = None
    if auth_header.lower().startswith("bearer "):
        token = auth_header.split(" ", 1)[1].strip()
    else:
        token = extract_token_from_request(request, None)
    if not token:
        return None
    try:
        jti = decode_access_token(token).get("jti")
        return hash_token_jti(jti) if isinstance(jti, str) else None
    except Exception:
        return None


@router.put("/me/onboarding", response_model=ApiResponse[OnboardingPayload])
def submit_onboarding(
    payload: OnboardingPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[OnboardingPayload]:
    saved = auth_service.complete_onboarding(db, user=current_user, payload=payload)
    return ApiResponse(data=saved)


@router.get("/me/settings", response_model=ApiResponse[UserSettingsResponse])
def get_my_settings(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserSettingsResponse]:
    row = _get_or_create_settings(db, current_user)
    return ApiResponse(
        data=_build_settings_response(
            db,
            user=current_user,
            settings_row=row,
            current_jti_hash=_current_jti_hash(request),
        )
    )


@router.patch("/me/profile", response_model=ApiResponse[UserSettingsResponse])
def update_my_profile(
    patch: dict[str, Any],
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserSettingsResponse]:
    row = _get_or_create_settings(db, current_user)
    if "fullName" in patch and isinstance(patch["fullName"], str) and patch["fullName"].strip():
        current_user.full_name = patch["fullName"].strip()
    if "avatarDataUrl" in patch:
        current_user.avatar_url = patch["avatarDataUrl"]
    if "roleLabel" in patch and isinstance(patch["roleLabel"], str):
        row.role_label = patch["roleLabel"].strip()
    if "bio" in patch and isinstance(patch["bio"], str):
        row.bio = patch["bio"]
    db.commit()
    return ApiResponse(
        data=_build_settings_response(
            db,
            user=current_user,
            settings_row=row,
            current_jti_hash=_current_jti_hash(request),
        )
    )


@router.patch("/me/preferences", response_model=ApiResponse[UserSettingsResponse])
def update_my_preferences(
    patch: dict[str, Any],
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserSettingsResponse]:
    row = _get_or_create_settings(db, current_user)
    row.preferences = {**(row.preferences or {}), **patch}
    db.commit()
    return ApiResponse(
        data=_build_settings_response(
            db,
            user=current_user,
            settings_row=row,
            current_jti_hash=_current_jti_hash(request),
        )
    )


@router.patch("/me/notifications", response_model=ApiResponse[UserSettingsResponse])
def update_my_notifications(
    patch: dict[str, Any],
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserSettingsResponse]:
    row = _get_or_create_settings(db, current_user)
    row.notification_preferences = {**(row.notification_preferences or {}), **patch}
    db.commit()
    return ApiResponse(
        data=_build_settings_response(
            db,
            user=current_user,
            settings_row=row,
            current_jti_hash=_current_jti_hash(request),
        )
    )


@router.patch("/me/ai-settings", response_model=ApiResponse[UserSettingsResponse])
def update_my_ai_settings(
    payload: UpdateAiSettingsRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserSettingsResponse]:
    row = _get_or_create_settings(db, current_user)
    row.ai_settings = {
        **(row.ai_settings or {}),
        "selectedProvider": payload.providerId,
        "selectedModel": payload.model,
        "executionLocation": payload.executionLocation,
    }
    db.commit()
    return ApiResponse(
        data=_build_settings_response(
            db,
            user=current_user,
            settings_row=row,
            current_jti_hash=_current_jti_hash(request),
        )
    )


@router.post("/me/password", response_model=ApiResponse[dict[str, str]])
def change_my_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[dict[str, str]]:
    if not verify_password(payload.current_password, current_user.password_hash):
        raise AppError(
            code="INVALID_PASSWORD",
            message="Current password is incorrect.",
            status_code=400,
        )
    current_user.password_hash = hash_password(payload.new_password)
    current_user.password_changed_at = utc_now()
    user_repository.append_audit_log(
        db,
        actor=current_user,
        action="security_event",
        action_label="Password Changed",
        resource_type="user",
        resource_id=str(current_user.id),
        resource_name=current_user.email,
        description="Updated account password.",
    )
    db.commit()
    return ApiResponse(data={"message": "Password updated successfully."})


@router.post("/me/sessions/revoke-others", response_model=ApiResponse[UserSettingsResponse])
def revoke_other_sessions(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[UserSettingsResponse]:
    current_hash = _current_jti_hash(request)
    stmt = (
        update(UserSession)
        .where(
            UserSession.user_id == current_user.id,
            UserSession.revoked_at.is_(None),
        )
        .values(revoked_at=utc_now())
    )
    if current_hash:
        stmt = stmt.where(UserSession.token_jti_hash != current_hash)
    db.execute(stmt)
    db.commit()
    row = _get_or_create_settings(db, current_user)
    return ApiResponse(
        data=_build_settings_response(
            db,
            user=current_user,
            settings_row=row,
            current_jti_hash=current_hash,
        )
    )
