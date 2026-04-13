from __future__ import annotations

from typing import Any

import httpx

from backend.config.constants import (
    MISSING_GEMINI_KEY_MESSAGE,
    PROVIDER_GENERATION_TIMEOUT_SECONDS,
)
from backend.models.schemas import Attachment


class GeminiAdapter:
    """Gemini generateContent integration."""

    async def generate(
        self,
        model: str,
        prompt: str,
        attachments: list[Attachment],
        api_key: str | None = None,
    ) -> tuple[str, dict]:
        """Generate a completion using the Gemini REST API."""

        if not api_key:
            return (
                MISSING_GEMINI_KEY_MESSAGE,
                {"provider": "gemini", "status": "missing_api_key"},
            )

        parts: list[dict] = [{"text": prompt}]
        for attachment in attachments:
            if attachment.base64_data and attachment.kind in {"image", "pdf"}:
                parts.append(
                    {
                        "inline_data": {
                            "mime_type": attachment.mime_type,
                            "data": attachment.base64_data,
                        }
                    }
                )
            elif attachment.text_content:
                parts.append(
                    {
                        "text": f"Attachment {attachment.name}:\n{attachment.text_content[:10000]}"
                    }
                )

        normalized_model = model.removeprefix("models/")
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{normalized_model}:generateContent"
        payload = {"contents": [{"role": "user", "parts": parts}]}
        async with httpx.AsyncClient(
            timeout=PROVIDER_GENERATION_TIMEOUT_SECONDS
        ) as client:
            response = await client.post(
                url,
                json=payload,
                headers={
                    "x-goog-api-key": api_key,
                    "Content-Type": "application/json",
                },
            )
            response.raise_for_status()
            data = response.json()

        return extract_gemini_content(data), data.get("usageMetadata", {})


def extract_gemini_content(data: dict[str, Any]) -> str:
    """Safely normalize Gemini candidate output into a plain string."""

    candidates = data.get("candidates") or []
    if not candidates:
        return "No response returned by Gemini."

    parts = candidates[0].get("content", {}).get("parts", [])
    text_parts = [part.get("text", "") for part in parts if isinstance(part, dict)]
    collapsed = "".join(str(item) for item in text_parts).strip()
    return collapsed or "No response returned by Gemini."
