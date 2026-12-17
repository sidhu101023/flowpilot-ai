"""Application settings loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from urllib.parse import parse_qsl, quote, urlencode, urlparse, urlunparse

from pydantic_settings import BaseSettings, SettingsConfigDict

API_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = Path(__file__).resolve().parents[4]


def normalize_postgres_url(raw_url: str) -> str:
    """Normalize Postgres/Supabase URIs for psycopg3, safely encoding password chars."""
    raw = raw_url.strip()
    if "[YOUR-PASSWORD]" in raw:
        raise ValueError(
            "Database URL still contains '[YOUR-PASSWORD]'. "
            "Replace [YOUR-PASSWORD] (including brackets) with your Supabase database password in .env."
        )

    if raw.startswith("postgres://"):
        raw = "postgresql+psycopg://" + raw[len("postgres://") :]
    elif raw.startswith("postgresql://"):
        raw = "postgresql+psycopg://" + raw[len("postgresql://") :]

    # Handle unescaped special characters (e.g. '@') in passwords before urlparse runs.
    if "://" in raw:
        scheme, rest = raw.split("://", 1)
        if "/" in rest:
            authority, path_and_query = rest.split("/", 1)
            path_part = "/" + path_and_query
        else:
            authority, path_part = rest, ""

        if "@" in authority:
            userinfo, hostport = authority.rsplit("@", 1)
            if ":" in userinfo:
                username, password = userinfo.split(":", 1)
                encoded_password = quote(password, safe="%-._~")
                authority = f"{username}:{encoded_password}@{hostport}"
        raw = f"{scheme}://{authority}{path_part}"

    parsed = urlparse(raw)
    query_params = dict(parse_qsl(parsed.query, keep_blank_values=True))
    query_params.pop("pgbouncer", None)

    hostname = (parsed.hostname or "").lower()
    if "supabase." in hostname:
        query_params.setdefault("sslmode", "require")

    parsed = parsed._replace(query=urlencode(query_params))
    return urlunparse(parsed)


class Settings(BaseSettings):
    """Typed runtime configuration for the FlowPilot FastAPI service."""

    app_name: str = "FlowPilot AI API"
    app_env: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/flowpilot"
    direct_url: str | None = None
    db_pool_size: int = 5
    db_max_overflow: int = 10
    db_echo: bool = False

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    jwt_secret_key: str = "change-me-in-local-env"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    remember_me_expire_days: int = 14
    auth_cookie_name: str = "flowpilot_access_token"
    auth_cookie_secure: bool = False
    agent_service_url: str = "http://localhost:8001"
    workspace_storage_dir: str = str(API_DIR / "storage")
    max_upload_size_mb: int = 25
    workspace_storage_dir: str = str(API_DIR / "storage")
    max_upload_size_mb: int = 25

    model_config = SettingsConfigDict(
        env_file=(ROOT_DIR / ".env", API_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def sqlalchemy_database_url(self) -> str:
        """Return normalized runtime database URL (prefers Session Pooler direct_url if set)."""
        target = self.direct_url or self.database_url
        return normalize_postgres_url(target)

    @property
    def alembic_database_url(self) -> str:
        """Return normalized DDL/migration URL (prefers direct_url over transaction pooler)."""
        target = self.direct_url or self.database_url
        return normalize_postgres_url(target)

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
