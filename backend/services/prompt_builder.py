"""Prompt assembly helpers that keep prompt wording externalized from route handlers."""

from __future__ import annotations

from backend.config.constants import (
    ATTACHMENT_TEXT_CHAR_LIMIT,
    MAX_HISTORY_MESSAGES,
    PROMPT_TEMPLATE_ATTACHMENT_IMAGE,
    PROMPT_TEMPLATE_ATTACHMENT_PDF,
    PROMPT_TEMPLATE_ATTACHMENT_TEXT,
    PROMPT_TEMPLATE_PROVIDER_CONTEXT,
    PROMPT_TEMPLATE_RETRIEVED_CONTEXT,
)
from backend.models.schemas import Attachment, Message
from backend.services.prompt_loader import render_prompt_template


def format_attachment_context(attachments: list[Attachment]) -> str:
    """Convert uploaded attachments into prompt-safe context blocks."""

    lines: list[str] = []
    for attachment in attachments:
        if attachment.kind == "pdf":
            lines.append(
                render_prompt_template(
                    PROMPT_TEMPLATE_ATTACHMENT_PDF,
                    name=attachment.name,
                    text=(
                        attachment.text_content
                        or "PDF uploaded with no extracted text available."
                    )[:ATTACHMENT_TEXT_CHAR_LIMIT],
                )
            )
            continue

        if attachment.kind == "text":
            lines.append(
                render_prompt_template(
                    PROMPT_TEMPLATE_ATTACHMENT_TEXT,
                    name=attachment.name,
                    text=(attachment.text_content or "")[:ATTACHMENT_TEXT_CHAR_LIMIT],
                )
            )
            continue

        lines.append(
            render_prompt_template(
                PROMPT_TEMPLATE_ATTACHMENT_IMAGE,
                name=attachment.name,
            )
        )

    return "\n\n".join(lines) if lines else "No attachments."


def build_provider_context(
    messages: list[Message],
    user_message: str,
    attachments: list[Attachment],
) -> str:
    """Build the final provider prompt from thread history and attachments."""

    history_lines = [
        f"{message.role.upper()}: {message.content}"
        for message in messages[-MAX_HISTORY_MESSAGES:]
    ]
    return render_prompt_template(
        PROMPT_TEMPLATE_PROVIDER_CONTEXT,
        conversation_history=(
            "\n".join(history_lines) if history_lines else "No prior messages."
        ),
        user_request=user_message,
        attachment_context=format_attachment_context(attachments),
    )


def append_retrieved_context(prompt: str, retrieved_context: str) -> str:
    """Append RAG context using a dedicated prompt template."""

    if not retrieved_context:
        return prompt

    return "\n\n".join(
        [
            prompt,
            render_prompt_template(
                PROMPT_TEMPLATE_RETRIEVED_CONTEXT,
                retrieved_context=retrieved_context,
            ),
        ]
    )
