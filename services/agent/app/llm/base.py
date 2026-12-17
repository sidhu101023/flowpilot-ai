"""Abstract base interface for FlowPilot AI LLM providers."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class LLMConfigurationError(RuntimeError):
    """Raised when an LLM provider is missing required configuration or credentials."""


class BaseLLMProvider(ABC):
    """Vendor-neutral interface so LangGraph nodes never hardcode a specific LLM SDK."""

    @property
    @abstractmethod
    def provider_name(self) -> str:
        """Canonical provider identifier (e.g. 'gemini')."""

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Configured model identifier."""

    @property
    def provider_label(self) -> str:
        """Human-friendly label returned in workflow planning responses."""
        return f"{self.provider_name.title()} ({self.model_name})"

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True if credentials/config needed for live calls are present."""

    @abstractmethod
    def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type[T],
    ) -> T:
        """Invoke the LLM and return a validated Pydantic model instance."""
