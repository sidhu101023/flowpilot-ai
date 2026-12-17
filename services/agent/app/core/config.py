"""Typed configuration for the FlowPilot AI Agent service."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

AGENT_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = Path(__file__).resolve().parents[4]


class AgentSettings(BaseSettings):
    """Runtime settings loaded from root `.env` and `services/agent/.env`."""

    app_name: str = "FlowPilot AI Agent"
    app_env: str = "development"
    debug: bool = False

    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-flash-lite-latest"
    gemini_temperature: float = 0.2
    allow_demo_fallback: bool = True

    textract_provider: str = "mock"
    aws_region: str = "us-east-1"
    textract_max_file_size_mb: int = 10
    textract_max_retries: int = 2

    model_config = SettingsConfigDict(
        env_file=(ROOT_DIR / ".env", AGENT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def has_gemini_key(self) -> bool:
        key = self.gemini_api_key.strip()
        return bool(key) and not key.startswith("your-")


@lru_cache
def get_agent_settings() -> AgentSettings:
    """Return a cached AgentSettings instance."""
    return AgentSettings()
