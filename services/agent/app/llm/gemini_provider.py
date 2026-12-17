"""Google Gemini implementation of BaseLLMProvider via LangChain."""

from __future__ import annotations

from typing import TypeVar

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import BaseModel

from app.llm.base import BaseLLMProvider, LLMConfigurationError

T = TypeVar("T", bound=BaseModel)


class GeminiProvider(BaseLLMProvider):
    """Google Gemini provider supporting structured Pydantic output."""

    def __init__(
        self,
        *,
        api_key: str,
        model: str = "gemini-2.5-flash",
        temperature: float = 0.2,
    ) -> None:
        self._api_key = api_key.strip()
        self._model = model
        self._temperature = temperature
        self._client: ChatGoogleGenerativeAI | None = None

    @property
    def provider_name(self) -> str:
        return "gemini"

    @property
    def model_name(self) -> str:
        return self._model

    @property
    def provider_label(self) -> str:
        return f"Google Gemini ({self._model})"

    def is_configured(self) -> bool:
        return bool(self._api_key) and not self._api_key.startswith("your-")

    def _get_client(self) -> ChatGoogleGenerativeAI:
        if not self.is_configured():
            raise LLMConfigurationError(
                "GEMINI_API_KEY is not configured. Set it in .env to enable live Gemini planning."
            )
        if self._client is None:
            self._client = ChatGoogleGenerativeAI(
                model=self._model,
                google_api_key=self._api_key,
                temperature=self._temperature,
                timeout=30,
                max_retries=1,
            )
        return self._client

    def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type[T],
    ) -> T:
        client = self._get_client()
        structured_llm = client.with_structured_output(schema)
        result = structured_llm.invoke(
            [
                SystemMessage(content=system_prompt),
                HumanMessage(content=user_prompt),
            ]
        )
        if isinstance(result, schema):
            return result
        return schema.model_validate(result)
