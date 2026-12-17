"""Factory for resolving the configured LLM provider."""

from __future__ import annotations

from app.core.config import AgentSettings, get_agent_settings
from app.llm.base import BaseLLMProvider, LLMConfigurationError
from app.llm.gemini_provider import GeminiProvider


def get_llm_provider(settings: AgentSettings | None = None) -> BaseLLMProvider:
    """Instantiate the configured LLM provider based on LLM_PROVIDER."""
    cfg = settings or get_agent_settings()
    provider_key = cfg.llm_provider.strip().lower()

    if provider_key in ("gemini", "google_gemini"):
        return GeminiProvider(
            api_key=cfg.gemini_api_key,
            model=cfg.gemini_model,
            temperature=cfg.gemini_temperature,
        )

    raise LLMConfigurationError(
        f"Unsupported LLM_PROVIDER '{cfg.llm_provider}'. Supported providers: gemini."
    )
