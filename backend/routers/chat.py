from __future__ import annotations

import asyncio
import json
import re
from datetime import UTC, datetime
from typing import Mapping
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from backend.config.constants import SSE_CHUNK_SIZE
from backend.config.logging import get_logger
from backend.models.schemas import (
    ChatRequest,
    DeleteThreadResponse,
    Message,
    ThreadListResponse,
    ThreadMessagesResponse,
)
from backend.services.memory_manager import memory_manager
from backend.services.model_router import model_router
from backend.services.multimodal_processor import normalize_attachments
from backend.services.prompt_builder import (
    append_retrieved_context,
    build_provider_context,
)
from backend.services.provider_api_keys import get_request_api_keys
from backend.services.rag_pipeline import retrieve_context
from backend.utils.validation import sanitize_thread_id


router = APIRouter(tags=["chat"])
logger = get_logger(__name__)


def sse_payload(payload: Mapping[str, object]) -> str:
    """Encode a server-sent event payload."""

    return f"data: {json.dumps(payload)}\n\n"


def stream_chunks(content: str, chunk_size: int = SSE_CHUNK_SIZE) -> list[str]:
    """Split provider output into small SSE-friendly chunks."""

    if not content:
        return []

    if "\n" not in content and len(content) <= chunk_size:
        return [content]

    segments = re.findall(r"\S+\s*|\s+", content)
    chunks: list[str] = []
    current = ""

    for segment in segments:
        if len(current) + len(segment) > chunk_size and current:
            chunks.append(current)
            current = segment
            continue
        current += segment

    if current:
        chunks.append(current)

    return chunks


@router.post("/chat")
async def chat(request: Request, chat_request: ChatRequest) -> StreamingResponse:
    """Handle a single-model chat request and stream the assistant response."""

    openai_api_key, google_ai_api_key = get_request_api_keys(request)
    attachments = normalize_attachments(chat_request.attachments)
    history = memory_manager.load_messages(chat_request.thread_id)

    user_message = Message(
        id=str(uuid4()),
        role="user",
        content=chat_request.message,
        created_at=datetime.now(UTC).isoformat(),
        attachments=attachments,
    )
    memory_manager.append_message(chat_request.thread_id, user_message)

    rag_context = retrieve_context(chat_request.message, attachments)
    prompt = build_provider_context(history, chat_request.message, attachments)
    prompt = append_retrieved_context(prompt, rag_context)

    logger.info(
        "chat_request thread_id=%s model=%s attachments=%d",
        chat_request.thread_id,
        chat_request.model,
        len(attachments),
    )

    async def event_stream():
        result = await model_router.complete(
            chat_request.model,
            prompt,
            attachments,
            chat_request.provider,
            openai_api_key,
            google_ai_api_key,
        )
        content = result.content
        chunks = stream_chunks(content)
        metrics_sent = False

        for chunk in chunks:
            event_payload = {"token": chunk, "model": result.model}
            if not metrics_sent:
                event_payload["metrics"] = result.metrics
                metrics_sent = True
            yield sse_payload(event_payload)
            await asyncio.sleep(0)

        if not metrics_sent:
            yield sse_payload({"model": result.model, "metrics": result.metrics})

        assistant_message = Message(
            id=str(uuid4()),
            role="assistant",
            content=content,
            created_at=datetime.now(UTC).isoformat(),
            model=result.model,
        )
        memory_manager.append_message(chat_request.thread_id, assistant_message)
        logger.info(
            "chat_response_saved thread_id=%s model=%s",
            chat_request.thread_id,
            result.model,
        )
        yield sse_payload(
            {
                "done": True,
                "model": result.model,
                "message": assistant_message.model_dump(mode="json"),
            }
        )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/threads")
async def list_threads() -> ThreadListResponse:
    """Return saved thread metadata for the sidebar thread list."""

    return ThreadListResponse(threads=memory_manager.list_threads())


@router.get("/threads/{thread_id}")
async def get_thread(thread_id: str) -> ThreadMessagesResponse:
    """Return all persisted messages for a specific thread."""

    try:
        safe_thread_id = sanitize_thread_id(thread_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return ThreadMessagesResponse(messages=memory_manager.load_messages(safe_thread_id))


@router.delete("/threads/{thread_id}")
async def delete_thread(thread_id: str) -> DeleteThreadResponse:
    """Delete a persisted thread by identifier."""

    try:
        safe_thread_id = sanitize_thread_id(thread_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not memory_manager.delete_thread(safe_thread_id):
        raise HTTPException(status_code=404, detail="Thread not found")

    logger.info("thread_deleted thread_id=%s", safe_thread_id)
    return DeleteThreadResponse(ok=True)
