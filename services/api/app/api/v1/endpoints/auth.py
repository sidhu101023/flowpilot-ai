"""Authentication endpoints: register, login, logout, current user, password reset."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.security import (
    bearer_scheme,
    clear_auth_cookie,
    decode_access_token,
    extract_token_from_request,
    get_current_user,
    set_auth_cookie,
)
from app.db.session import get_db
from app.models.identity import User
from app.schemas.auth import (
    AuthSessionResponse,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    UserProfileResponse,
)
from app.schemas.workflow import ApiResponse
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=ApiResponse[AuthSessionResponse], status_code=201)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> ApiResponse[AuthSessionResponse]:
    """Create a new user account in Supabase PostgreSQL and start an authenticated session."""
    device_label = request.headers.get("user-agent", "Web Browser")
    ip_address = request.client.host if request.client else None

    session_resp, token, expires_at = auth_service.register_user(
        db,
        payload=payload,
        device_label=device_label,
        ip_address=ip_address,
    )
    set_auth_cookie(
        response,
        token=token,
        expires_at=expires_at,  # type: ignore[arg-type]
        remember_me=True,
    )
    return ApiResponse(data=session_resp)


@router.post("/login", response_model=ApiResponse[AuthSessionResponse])
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> ApiResponse[AuthSessionResponse]:
    """Verify credentials and issue a JWT + HttpOnly session cookie."""
    device_label = request.headers.get("user-agent", "Web Browser")
    ip_address = request.client.host if request.client else None

    session_resp, token, expires_at = auth_service.login_user(
        db,
        payload=payload,
        device_label=device_label,
        ip_address=ip_address,
    )
    set_auth_cookie(
        response,
        token=token,
        expires_at=expires_at,  # type: ignore[arg-type]
        remember_me=payload.rememberMe,
    )
    return ApiResponse(data=session_resp)


@router.post("/logout", response_model=ApiResponse[dict[str, str]])
def logout(
    request: Request,
    response: Response,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> ApiResponse[dict[str, str]]:
    """Revoke the active session token and clear the session cookie."""
    token = extract_token_from_request(request, credentials)
    jti: str | None = None
    user: User | None = None
    if token:
        try:
            claims = decode_access_token(token)
            raw_jti = claims.get("jti")
            jti = raw_jti if isinstance(raw_jti, str) else None
            user = get_current_user(request=request, credentials=credentials, db=db)
        except Exception:
            pass

    ip_address = request.client.host if request.client else None
    auth_service.logout_user(db, user=user, jti=jti, ip_address=ip_address)
    clear_auth_cookie(response)
    return ApiResponse(data={"message": "Signed out successfully."})


@router.get("/me", response_model=ApiResponse[UserProfileResponse])
def get_me(
    current_user: User = Depends(get_current_user),
) -> ApiResponse[UserProfileResponse]:
    """Return the currently authenticated user's profile."""
    return ApiResponse(data=auth_service.serialize_user_profile(current_user))


@router.post("/forgot-password", response_model=ApiResponse[dict[str, str]])
def forgot_password(
    payload: ForgotPasswordRequest,
) -> ApiResponse[dict[str, str]]:
    """Acknowledge password reset request without leaking whether an email exists."""
    return ApiResponse(
        data={
            "message": (
                f"If an account exists for {payload.email.strip().lower()}, "
                "password reset instructions will be sent once email delivery is configured."
            )
        }
    )
