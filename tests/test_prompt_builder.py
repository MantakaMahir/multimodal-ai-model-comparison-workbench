"""Tests for prompt template rendering and prompt assembly helpers."""

from __future__ import annotations

import unittest

from backend.models.schemas import Attachment, Message
from backend.services.prompt_builder import (
    append_retrieved_context,
    build_provider_context,
)


class PromptBuilderTests(unittest.TestCase):
    """Verify prompt assembly remains stable and externally templated."""

    def test_build_provider_context_includes_history_request_and_attachments(
        self,
    ) -> None:
        """Provider context should contain the key sections expected by the adapters."""

        messages = [
            Message(
                id="1",
                role="user",
                content="Summarize the file.",
                created_at="2026-01-01T00:00:00+00:00",
            )
        ]
        attachments = [
            Attachment(
                id="a1",
                name="notes.txt",
                mime_type="text/plain",
                kind="text",
                text_content="Important project notes.",
            )
        ]

        prompt = build_provider_context(messages, "What changed?", attachments)

        self.assertIn("Conversation history:", prompt)
        self.assertIn("USER: Summarize the file.", prompt)
        self.assertIn("Current user request:", prompt)
        self.assertIn("What changed?", prompt)
        self.assertIn("Text file notes.txt:", prompt)

    def test_append_retrieved_context_is_noop_when_empty(self) -> None:
        """Empty retrieval results should not mutate the provider prompt."""

        base_prompt = "Base prompt"
        self.assertEqual(base_prompt, append_retrieved_context(base_prompt, ""))


if __name__ == "__main__":
    unittest.main()
