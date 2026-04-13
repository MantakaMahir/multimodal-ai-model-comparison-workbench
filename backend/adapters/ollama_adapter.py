from __future__ import annotations

from typing import Any

import httpx

from backend.config.constants import OLLAMA_GENERATION_TIMEOUT_SECONDS
from backend.models.schemas import Attachment
from backend.services.settings import get_settings


class OllamaAdapter:
    """Ollama chat API integration."""

    def __init__(self) -> None:
        self.settings = get_settings()

    async def generate(
        self, model: str, prompt: str, attachments: list[Attachment]
    ) -> tuple[str, dict]:
        """Generate a completion using a locally running Ollama instance."""

        payload: dict = {
            "model": model,
            "stream": False,
            "messages": [{"role": "user", "content": prompt}],
        }
        image_payloads = [
            attachment.base64_data
            for attachment in attachments
            if attachment.kind == "image" and attachment.base64_data
        ]
        if image_payloads:
            payload["messages"][0]["images"] = image_payloads

        async with httpx.AsyncClient(
            timeout=OLLAMA_GENERATION_TIMEOUT_SECONDS
        ) as client:
            response = await client.post(
                f"{self.settings.ollama_base_url}/api/chat", json=payload
            )
            response.raise_for_status()
            data = response.json()
        return extract_ollama_content(data), data


def extract_ollama_content(data: dict[str, Any]) -> str:
    """Safely normalize Ollama output into a plain string."""

    content = data.get("message", {}).get("content", "")
    normalized = str(content).strip()
    return normalized or "No response returned by Ollama."
