from __future__ import annotations

import re
import time
from html import unescape

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
import httpx

from backend.config.constants import (
    MODEL_DISCOVERY_TIMEOUT_SECONDS,
    OLLAMA_DISCOVERY_TIMEOUT_SECONDS,
    OLLAMA_LIBRARY_CACHE_MAX_ENTRIES,
    OLLAMA_LIBRARY_CACHE_TTL_SECONDS,
    OLLAMA_LIBRARY_MAX_LIMIT,
)
from backend.config.logging import get_logger
from backend.models.schemas import ModelListResponse, ModelSummary, OllamaModelRequest
from backend.services.settings import get_settings
from backend.utils.validation import sanitize_search_query


router = APIRouter(tags=["ollama"])
settings = get_settings()
logger = get_logger(__name__)

MODEL_BLOCK_RE = re.compile(
    r"<li\s+[^>]*x-test-model[^>]*>.*?</li>", re.IGNORECASE | re.DOTALL
)
MODEL_ID_RE = re.compile(r'href="/library/([^"?#]+)"', re.IGNORECASE)
MODEL_TITLE_RE = re.compile(r'x-test-model-title[^>]*title="([^"]+)"', re.IGNORECASE)
MODEL_DESC_RE = re.compile(
    r"<p[^>]*class=\"max-w-lg[^\"]*\"[^>]*>(.*?)</p>", re.IGNORECASE | re.DOTALL
)
MODEL_CAPABILITY_RE = re.compile(
    r"x-test-capability[^>]*>(.*?)</span>", re.IGNORECASE | re.DOTALL
)
_library_cache: dict[str, tuple[float, list[ModelSummary]]] = {}


def strip_html(value: str) -> str:
    """Collapse HTML fragments into plain text."""

    text = re.sub(r"<[^>]+>", " ", value)
    text = unescape(text)
    return " ".join(text.split())


def parse_library_models(markup: str, limit: int) -> list[ModelSummary]:
    """Parse Ollama search result markup into structured model summaries."""

    models: list[ModelSummary] = []
    seen: set[str] = set()

    for block in MODEL_BLOCK_RE.findall(markup):
        model_id_match = MODEL_ID_RE.search(block)
        if not model_id_match:
            continue

        model_id = unescape(model_id_match.group(1)).strip()
        if not model_id or model_id in seen:
            continue

        title_match = MODEL_TITLE_RE.search(block)
        desc_match = MODEL_DESC_RE.search(block)
        capabilities = [
            strip_html(item).lower() for item in MODEL_CAPABILITY_RE.findall(block)
        ]
        seen.add(model_id)

        models.append(
            ModelSummary(
                id=model_id,
                label=strip_html(title_match.group(1)) if title_match else model_id,
                provider="ollama",
                installed=False,
                supports_vision="vision" in capabilities,
                supports_documents=False,
                description=strip_html(desc_match.group(1)) if desc_match else None,
            )
        )

        if len(models) >= limit:
            break

    return models


@router.get("/ollama/models")
async def list_ollama_models() -> dict[str, object]:
    """Return locally installed Ollama models as surfaced by the Ollama API."""

    async with httpx.AsyncClient(timeout=MODEL_DISCOVERY_TIMEOUT_SECONDS) as client:
        response = await client.get(f"{settings.ollama_base_url}/api/tags")
        response.raise_for_status()
        return response.json()


@router.get("/ollama/library")
async def search_ollama_library(q: str = "", limit: int = 12) -> ModelListResponse:
    """Search the public Ollama model library and annotate installed state."""

    query = sanitize_search_query(q)
    if not query:
        return ModelListResponse(models=[])

    safe_limit = max(1, min(limit, OLLAMA_LIBRARY_MAX_LIMIT))
    cache_key = query.lower()
    now = time.time()

    cached = _library_cache.get(cache_key)
    if cached and (now - cached[0]) < OLLAMA_LIBRARY_CACHE_TTL_SECONDS:
        cached_models = cached[1][:safe_limit]
        return ModelListResponse(models=cached_models)

    async with httpx.AsyncClient(
        timeout=MODEL_DISCOVERY_TIMEOUT_SECONDS, follow_redirects=True
    ) as client:
        response = await client.get(
            "https://ollama.com/search",
            params={"q": query},
            headers={"User-Agent": "Mozilla/5.0"},
        )
        response.raise_for_status()
        discovered = parse_library_models(response.text, 50)

    installed_names: set[str] = set()
    try:
        async with httpx.AsyncClient(
            timeout=OLLAMA_DISCOVERY_TIMEOUT_SECONDS
        ) as client:
            tags_response = await client.get(f"{settings.ollama_base_url}/api/tags")
            tags_response.raise_for_status()
            installed_names = {
                item.get("name", "") for item in tags_response.json().get("models", [])
            }
    except Exception as exc:
        logger.warning("ollama_installed_state_lookup_failed error=%s", exc)
        installed_names = set()

    enriched = []
    for model in discovered:
        installed = any(
            name == model.id or name.startswith(f"{model.id}:")
            for name in installed_names
        )
        enriched.append(model.model_copy(update={"installed": installed}))

    _library_cache[cache_key] = (now, enriched)
    if len(_library_cache) > OLLAMA_LIBRARY_CACHE_MAX_ENTRIES:
        expired = [
            key
            for key, (stamp, _) in _library_cache.items()
            if (now - stamp) >= OLLAMA_LIBRARY_CACHE_TTL_SECONDS
        ]
        for key in expired:
            _library_cache.pop(key, None)
        if len(_library_cache) > OLLAMA_LIBRARY_CACHE_MAX_ENTRIES:
            oldest_key = min(_library_cache.items(), key=lambda item: item[1][0])[0]
            _library_cache.pop(oldest_key, None)

    return ModelListResponse(models=enriched[:safe_limit])


@router.post("/ollama/models/show")
async def show_ollama_model(payload: OllamaModelRequest) -> dict[str, object]:
    """Return detailed metadata for a local Ollama model."""

    async with httpx.AsyncClient(timeout=MODEL_DISCOVERY_TIMEOUT_SECONDS) as client:
        response = await client.post(
            f"{settings.ollama_base_url}/api/show", json=payload.model_dump(mode="json")
        )
        response.raise_for_status()
        return response.json()


@router.delete("/ollama/models/{model_name}")
async def delete_ollama_model(model_name: str) -> dict[str, str]:
    """Delete a locally installed Ollama model."""

    async with httpx.AsyncClient(timeout=MODEL_DISCOVERY_TIMEOUT_SECONDS) as client:
        response = await client.request(
            "DELETE",
            f"{settings.ollama_base_url}/api/delete",
            json={"model": model_name},
        )
        response.raise_for_status()
        return {"deleted": model_name}


@router.post("/ollama/pull")
async def pull_ollama_model(payload: OllamaModelRequest) -> StreamingResponse:
    """Stream a long-running Ollama model pull operation over SSE."""

    model_name = payload.model

    async def stream():
        async with httpx.AsyncClient(timeout=None) as client:
            async with client.stream(
                "POST",
                f"{settings.ollama_base_url}/api/pull",
                json={"model": model_name, "stream": True},
            ) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if line:
                        yield f"data: {line}\n\n"
        yield 'data: {"status":"done"}\n\n'

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
