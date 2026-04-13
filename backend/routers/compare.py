from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from fastapi import APIRouter, Request

from backend.config.logging import get_logger
from backend.models.schemas import CompareRequest, CompareResponse, Message
from backend.services.memory_manager import memory_manager
from backend.services.model_router import model_router
from backend.services.multimodal_processor import normalize_attachments
from backend.services.prompt_builder import (
    append_retrieved_context,
    build_provider_context,
)
from backend.services.provider_api_keys import get_request_api_keys
from backend.services.rag_pipeline import retrieve_context


router = APIRouter(tags=["compare"])
logger = get_logger(__name__)


@router.post("/compare")
async def compare(request: Request, payload: CompareRequest) -> CompareResponse:
    """Run two models against the same prompt and persist both responses."""

    openai_api_key, google_ai_api_key = get_request_api_keys(request)
    attachments = normalize_attachments(payload.attachments)
    history = memory_manager.load_messages(payload.thread_id)
    compare_group_id = payload.compare_group_id or str(uuid4())
    user_message = Message(
        id=str(uuid4()),
        role="user",
        content=payload.message,
        created_at=datetime.now(UTC).isoformat(),
        attachments=attachments,
    )
    memory_manager.append_message(payload.thread_id, user_message)

    prompt = build_provider_context(history, payload.message, attachments)
    rag_context = retrieve_context(payload.message, attachments)
    prompt = append_retrieved_context(prompt, rag_context)

    logger.info(
        "compare_request thread_id=%s models=%s attachments=%d",
        payload.thread_id,
        ",".join(payload.models),
        len(attachments),
    )

    results = await model_router.compare(
        payload.models,
        prompt,
        attachments,
        payload.model_providers,
        openai_api_key,
        google_ai_api_key,
    )
    for result in results:
        memory_manager.append_message(
            payload.thread_id,
            Message(
                id=str(uuid4()),
                role="assistant",
                content=result.content,
                created_at=datetime.now(UTC).isoformat(),
                model=result.model,
                compare_group_id=compare_group_id,
            ),
        )

    logger.info(
        "compare_response_saved thread_id=%s models=%s",
        payload.thread_id,
        ",".join(result.model for result in results),
    )
    return CompareResponse(results=results)
