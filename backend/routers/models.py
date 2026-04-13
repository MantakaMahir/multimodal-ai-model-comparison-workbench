from __future__ import annotations

import httpx
from fastapi import APIRouter, Request

from backend.config.constants import (
    MODEL_DISCOVERY_TIMEOUT_SECONDS,
    OLLAMA_CATALOG_CONFIG,
    OLLAMA_DISCOVERY_TIMEOUT_SECONDS,
)
from backend.config.logging import get_logger
from backend.models.schemas import ModelListResponse, ModelSummary
from backend.services.provider_api_keys import get_request_api_keys
from backend.services.settings import get_settings


router = APIRouter(tags=["models"])
settings = get_settings()
logger = get_logger(__name__)


@router.get("/models/available")
async def available_models(request: Request) -> ModelListResponse:
    """Discover runnable models from the currently available providers."""

    models: list[ModelSummary] = []
    openai_api_key, google_ai_api_key = get_request_api_keys(request)

    if openai_api_key:
        try:
            async with httpx.AsyncClient(
                timeout=MODEL_DISCOVERY_TIMEOUT_SECONDS
            ) as client:
                response = await client.get(
                    "https://api.openai.com/v1/models",
                    headers={"Authorization": f"Bearer {openai_api_key}"},
                )
                response.raise_for_status()
                for item in response.json().get("data", []):
                    model_id = item.get("id", "")
                    if model_id.startswith(("gpt", "o1", "o3")) and all(
                        model.id != model_id for model in models
                    ):
                        models.append(
                            ModelSummary(
                                id=model_id,
                                label=model_id,
                                provider="openai",
                                supports_vision="gpt-4o" in model_id,
                            )
                        )
        except Exception as exc:
            logger.warning("openai_model_discovery_failed error=%s", exc)

    if google_ai_api_key:
        try:
            async with httpx.AsyncClient(
                timeout=MODEL_DISCOVERY_TIMEOUT_SECONDS
            ) as client:
                response = await client.get(
                    "https://generativelanguage.googleapis.com/v1beta/models",
                    headers={"x-goog-api-key": google_ai_api_key},
                )
                response.raise_for_status()
                for item in response.json().get("models", []):
                    if "generateContent" not in item.get(
                        "supportedGenerationMethods", []
                    ):
                        continue
                    model_id = item.get("name", "").removeprefix("models/")
                    if model_id and all(model.id != model_id for model in models):
                        models.append(
                            ModelSummary(
                                id=model_id,
                                label=item.get("displayName") or model_id,
                                provider="gemini",
                                supports_vision=True,
                                supports_documents=True,
                            )
                        )
        except Exception as exc:
            logger.warning("gemini_model_discovery_failed error=%s", exc)

    installed_names: set[str] = set()
    try:
        async with httpx.AsyncClient(
            timeout=OLLAMA_DISCOVERY_TIMEOUT_SECONDS
        ) as client:
            response = await client.get(f"{settings.ollama_base_url}/api/tags")
            response.raise_for_status()
            for item in response.json().get("models", []):
                name = item.get("name", "")
                installed_names.add(name)
                models.append(
                    ModelSummary(
                        id=name,
                        label=name,
                        provider="ollama",
                        installed=True,
                        supports_vision="vision" in name or "llava" in name,
                    )
                )
    except Exception as exc:
        logger.warning("ollama_model_discovery_failed error=%s", exc)

    for model_config in OLLAMA_CATALOG_CONFIG:
        model = ModelSummary(
            id=model_config["id"],
            label=model_config["label"],
            provider="ollama",
            installed=False,
            supports_vision=model_config["supports_vision"],
            supports_documents=False,
        )
        if all(existing.id != model.id for existing in models):
            models.append(
                model.model_copy(update={"installed": model.id in installed_names})
            )

    return ModelListResponse(models=models)
