from __future__ import annotations

from backend.config.constants import (
    RAG_QUERY_TERM_LIMIT,
    RETRIEVED_CONTEXT_SCAN_CHAR_LIMIT,
    RETRIEVED_CONTEXT_SNIPPET_CHAR_LIMIT,
)
from backend.models.schemas import Attachment


def retrieve_context(query: str, attachments: list[Attachment]) -> str:
    """Return lightweight attachment snippets that overlap with the active query."""

    snippets: list[str] = []
    lowered_query = query.lower()
    for attachment in attachments:
        text = (attachment.text_content or "")[:RETRIEVED_CONTEXT_SCAN_CHAR_LIMIT]
        if text and any(
            term in text.lower()
            for term in lowered_query.split()[:RAG_QUERY_TERM_LIMIT]
        ):
            snippets.append(
                f"Relevant content from {attachment.name}:\n"
                f"{text[:RETRIEVED_CONTEXT_SNIPPET_CHAR_LIMIT]}"
            )
    return "\n\n".join(snippets)
