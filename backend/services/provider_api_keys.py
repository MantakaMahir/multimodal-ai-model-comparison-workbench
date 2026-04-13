from __future__ import annotations

from fastapi import Request


def _clean(value: str | None) -> str | None:
    """Normalize optional API key headers."""

    if not value:
        return None
    normalized = value.strip()
    return normalized or None


def get_request_api_keys(request: Request) -> tuple[str | None, str | None]:
    """Read request-scoped provider keys from incoming headers."""

    return (
        _clean(request.headers.get("X-OpenAI-API-Key")),
        _clean(request.headers.get("X-Gemini-API-Key")),
    )
