from __future__ import annotations

from typing import Any

import httpx

from backend.config.constants import (
    MISSING_OPENAI_KEY_MESSAGE,
    PROVIDER_GENERATION_TIMEOUT_SECONDS,
)
from backend.models.schemas import Attachment


class OpenAIAdapter:
    """OpenAI chat-completions integration."""

    async def generate(
        self,
        model: str,
        prompt: str,
        attachments: list[Attachment],
        api_key: str | None = None,
    ) -> tuple[str, dict]:
        """Generate a completion using OpenAI's chat completions API."""

        if not api_key:
            return (
                MISSING_OPENAI_KEY_MESSAGE,
                {"provider": "openai", "status": "missing_api_key"},
            )

        content: list[dict] = [{"type": "text", "text": prompt}]
        for attachment in attachments:
            if attachment.kind == "image" and attachment.base64_data:
                content.append(
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:{attachment.mime_type};base64,{attachment.base64_data}",
                            "detail": "auto",
                        },
                    }
                )

        async with httpx.AsyncClient(
            timeout=PROVIDER_GENERATION_TIMEOUT_SECONDS
        ) as client:
            response = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": content}],
                    "temperature": 0.4,
                },
            )
            response.raise_for_status()
            data = response.json()

        return extract_openai_content(data), data.get("usage", {})


def extract_openai_content(data: dict[str, Any]) -> str:
    """Safely normalize OpenAI response content into a plain string."""

    choices = data.get("choices") or []
    if not choices:
        return "No response returned by OpenAI."

    content = choices[0].get("message", {}).get("content", "")
    if isinstance(content, str):
        return content

    if isinstance(content, list):
        text_parts = [
            str(item.get("text", ""))
            for item in content
            if isinstance(item, dict) and item.get("type") == "text"
        ]
        collapsed = "".join(text_parts).strip()
        return collapsed or "No response returned by OpenAI."

    normalized = str(content).strip()
    return normalized or "No response returned by OpenAI."
