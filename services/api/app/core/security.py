"""Password hashing, JWT helpers, cookie management, and auth dependencies."""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import Depends, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.db.session import get_db
from app.models.identity import User, UserSession

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password with bcrypt."""
    return pwd_context.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    return pwd_context.verify(plain_password, password_hash)


def hash_token_jti(jti: str) -> str:
    """Hash a JWT ID (jti) before persisting to user_sessions."""
    return hashlib.sha256(jti.encode("utf-8")).hexdigest()


def create_access_token(
    *,
    user_id: UUID,
    role: str,
    remember_me: bool = False,
) -> tuple[str, str, datetime]:
    """Create a signed JWT and return (token, jti, expires_at)."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expires_delta = (
        timedelta(days=settings.remember_me_expire_days)
        if remember_me
        else timedelta(minutes=settings.access_token_expire_minutes)
    )
    expires_at = now + expires_delta
    jti = str(uuid4())

    payload = {
        "sub": str(user_id),
        "role": role,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    token = jwt.encode(
        payload,
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    return token, jti, expires_at


def decode_access_token(token: str) -> dict[str, object]:
    """Decode and validate a JWT access token."""
    settings = get_settings()
    try:
        return jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
    except JWTError as exc:
        raise AppError(
            code="INVALID_TOKEN",
            message="Your session is invalid or has expired. Please sign in again.",
            status_code=401,
        ) from exc


def set_auth_cookie(
    response: Response,
    *,
    token: str,
    expires_at: datetime,
    remember_me: bool,
) -> None:
    """Attach an HttpOnly session cookie so browser requests authenticate automatically."""
    settings = get_settings()
    max_age = (
        int((expires_at - datetime.now(timezone.utc)).total_seconds())
        if remember_me
        else None
    )
    response.set_cookie(
        key=settings.auth_cookie_name,
        value=token,
        httponly=True,
        secure=settings.auth_cookie_secure,
        samesite="lax",
        max_age=max_age,
        path="/",
    )


def clear_auth_cookie(response: Response) -> None:
    """Clear the HttpOnly auth cookie on sign out."""
    settings = get_settings()
    response.delete_cookie(key=settings.auth_cookie_name, path="/")


def extract_token_from_request(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None,
) -> str | None:
    """Read JWT from Bearer Authorization header or HttpOnly session cookie."""
    if credentials and credentials.credentials:
        return credentials.credentials
    settings = get_settings()
    return request.cookies.get(settings.auth_cookie_name)


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve and validate the authenticated user from JWT + active session state."""
    token = extract_token_from_request(request, credentials)
    if not token:
        raise AppError(
            code="UNAUTHORIZED",
            message="Authentication required. Please sign in.",
            status_code=401,
        )

    payload = decode_access_token(token)
    sub = payload.get("sub")
    jti = payload.get("jti")
    if not isinstance(sub, str) or not isinstance(jti, str):
        raise AppError(
            code="INVALID_TOKEN",
            message="Invalid authentication token.",
            status_code=401,
        )

    try:
        user_uuid = UUID(sub)
    except ValueError as exc:
        raise AppError(
            code="INVALID_TOKEN",
            message="Invalid user identifier in token.",
            status_code=401,
        ) from exc

    session_row = db.scalar(
        select(UserSession).where(UserSession.token_jti_hash == hash_token_jti(jti))
    )
    if (
        session_row is None
        or session_row.revoked_at is not None
        or session_row.expires_at < datetime.now(timezone.utc)
    ):
        raise AppError(
            code="SESSION_REVOKED",
            message="Your session has expired or been signed out.",
            status_code=401,
        )

    user = db.scalar(
        select(User)
        .options(joinedload(User.platform_role))
        .where(User.id == user_uuid)
    )
    if user is None:
        raise AppError(
            code="UNAUTHORIZED",
            message="User account not found.",
            status_code=401,
        )
    if user.status == "suspended":
        raise AppError(
            code="ACCOUNT_SUSPENDED",
            message="This account has been suspended by an administrator.",
            status_code=403,
        )

    return user


def get_current_admin_user(current_user: User = Depends(get_current_user)) -> User:
    """Ensure the authenticated user holds admin portal privileges."""
    has_admin = current_user.account_role == "admin" or bool(
        current_user.platform_role and current_user.platform_role.grants_admin_portal
    )
    if not has_admin:
        raise AppError(
            code="FORBIDDEN",
            message="Administrator privileges are required for this action.",
            status_code=403,
        )
    return current_user
