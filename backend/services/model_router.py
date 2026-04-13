from __future__ import annotations

import asyncio
import re
from typing import Iterable

import httpx

from backend.config.logging import get_logger
from backend.adapters.gemini_adapter import GeminiAdapter
from backend.adapters.ollama_adapter import OllamaAdapter
from backend.adapters.openai_adapter import OpenAIAdapter
from backend.models.schemas import Attachment, ProviderResult
from backend.services.metrics_tracker import Timer, estimate_cost, estimate_tokens


GOOGLE_MODEL_PREFIXES = (
    "gemini",
    "gemma",
    "learnlm",
    "lyria",
    "veo",
    "imagen",
    "nano-banana",
    "deep-research",
)

logger = get_logger(__name__)


def sanitize_provider_error(error: Exception) -> str:
    """Redact sensitive values from provider exceptions before logging or returning them."""

    return re.sub(r"([?&]key=)[^&\s]+", r"\1[REDACTED]", str(error))


def format_provider_error(provider: str, error: Exception) -> str:
    """Convert provider request failures into safe, user-facing messages."""

    if isinstance(error, httpx.TimeoutException):
        return f"{provider.title()} request timed out. Please try again."

    if isinstance(error, httpx.HTTPStatusError):
        status_code = error.response.status_code
        if status_code == 401:
            return (
                f"{provider.title()} rejected the API key. Check the key and try again."
            )
        if status_code == 403:
            return f"{provider.title()} denied access to this model or API key."
        if status_code == 404:
            return f"{provider.title()} could not find that model. Refresh the model list and try again."
        if status_code == 429:
            return f"{provider.title()} rate limit reached. Please retry shortly."
        if status_code >= 500:
            return (
                f"{provider.title()} is currently unavailable. Please try again later."
            )

    if isinstance(error, httpx.RequestError):
        return f"{provider.title()} is currently unreachable. Please try again."

    return f"{provider.title()} request failed: {sanitize_provider_error(error)}"


class ModelRouter:
    """Route normalized chat requests to the correct model provider."""

    def __init__(self) -> None:
        self.openai = OpenAIAdapter()
        self.gemini = GeminiAdapter()
        self.ollama = OllamaAdapter()

    def provider_for(self, model: str, provider_hint: str | None = None) -> str:
        """Infer the upstream provider for a model identifier."""

        normalized_model = model.removeprefix("models/")
        if provider_hint in {"openai", "gemini", "ollama"}:
            return provider_hint
        if (
            normalized_model.startswith("gpt")
            or normalized_model.startswith("o1")
            or normalized_model.startswith("o3")
        ):
            return "openai"
        if normalized_model.startswith(GOOGLE_MODEL_PREFIXES):
            return "gemini"
        return "ollama"

    async def complete(
        self,
        model: str,
        prompt: str,
        attachments: list[Attachment],
        provider_hint: str | None = None,
        openai_api_key: str | None = None,
        google_ai_api_key: str | None = None,
    ) -> ProviderResult:
        """Execute a single-model completion and attach normalized metrics."""

        provider = self.provider_for(model, provider_hint)
        timer = Timer()

        logger.info(
            "llm_request provider=%s model=%s attachments=%d",
            provider,
            model,
            len(attachments),
        )

        try:
            if provider == "openai":
                content, usage = await self.openai.generate(
                    model,
                    prompt,
                    attachments,
                    openai_api_key,
                )
            elif provider == "gemini":
                content, usage = await self.gemini.generate(
                    model,
                    prompt,
                    attachments,
                    google_ai_api_key,
                )
            else:
                content, usage = await self.ollama.generate(model, prompt, attachments)
        except Exception as exc:
            logger.warning(
                "llm_failure provider=%s model=%s error=%s",
                provider,
                model,
                sanitize_provider_error(exc),
            )
            content = format_provider_error(provider, exc)
            usage = {}

        input_tokens = int(
            usage.get("prompt_tokens")
            or usage.get("promptTokenCount")
            or estimate_tokens(prompt)
        )
        output_tokens = int(
            usage.get("completion_tokens")
            or usage.get("candidatesTokenCount")
            or estimate_tokens(content)
        )
        metrics = {
            "ttft_ms": min(timer.elapsed_ms(), 900),
            "total_latency_ms": timer.elapsed_ms(),
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "estimated_cost_usd": estimate_cost(model, input_tokens, output_tokens),
        }
        logger.info(
            "llm_response provider=%s model=%s latency_ms=%d input_tokens=%d output_tokens=%d",
            provider,
            model,
            metrics["total_latency_ms"],
            input_tokens,
            output_tokens,
        )
        return ProviderResult(
            model=model, provider=provider, content=content, metrics=metrics
        )

    async def compare(
        self,
        models: Iterable[str],
        prompt: str,
        attachments: list[Attachment],
        provider_hints: dict[str, str] | None = None,
        openai_api_key: str | None = None,
        google_ai_api_key: str | None = None,
    ) -> list[ProviderResult]:
        """Execute multiple model completions concurrently for compare mode."""

        tasks = [
            self.complete(
                model,
                prompt,
                attachments,
                provider_hints.get(model) if provider_hints else None,
                openai_api_key,
                google_ai_api_key,
            )
            for model in models
        ]
        return await asyncio.gather(*tasks)


model_router = ModelRouter()
