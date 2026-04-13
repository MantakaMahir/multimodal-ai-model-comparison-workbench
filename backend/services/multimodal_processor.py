from __future__ import annotations

import base64
import io

from PIL import Image
from pypdf import PdfReader

from backend.config.constants import (
    MAX_IMAGE_EDGE_PX,
    MAX_PDF_PAGES,
)
from backend.config.logging import get_logger
from backend.models.schemas import Attachment


logger = get_logger(__name__)


def resize_image_base64(base64_data: str, max_size: int = MAX_IMAGE_EDGE_PX) -> str:
    """Resize base64-encoded images before sending them to model providers."""

    raw = base64.b64decode(base64_data)
    image = Image.open(io.BytesIO(raw))
    image.thumbnail((max_size, max_size))
    output = io.BytesIO()
    image.convert("RGB").save(output, format="JPEG", quality=88)
    return base64.b64encode(output.getvalue()).decode("utf-8")


def extract_pdf_text(base64_data: str) -> str:
    """Extract text from the first pages of a base64-encoded PDF."""

    reader = PdfReader(io.BytesIO(base64.b64decode(base64_data)))
    pages: list[str] = []
    for index, page in enumerate(reader.pages[:MAX_PDF_PAGES], start=1):
        text = (page.extract_text() or "").strip()
        if text:
            pages.append(f"Page {index}:\n{text}")
    return "\n\n".join(pages)


def normalize_attachments(attachments: list[Attachment]) -> list[Attachment]:
    """Normalize attachments while preserving the original payload on recoverable errors."""

    normalized: list[Attachment] = []
    for item in attachments:
        try:
            if item.kind == "image" and item.base64_data:
                normalized.append(
                    item.model_copy(
                        update={"base64_data": resize_image_base64(item.base64_data)}
                    )
                )
                continue
            if item.kind == "pdf" and item.base64_data and not item.text_content:
                text = extract_pdf_text(item.base64_data)
                normalized.append(item.model_copy(update={"text_content": text}))
                continue
        except Exception as exc:
            logger.warning(
                "Attachment normalization failed attachment_id=%s kind=%s error=%s",
                item.id,
                item.kind,
                exc,
            )
        normalized.append(item)
    return normalized
