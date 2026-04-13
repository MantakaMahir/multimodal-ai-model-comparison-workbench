from __future__ import annotations

from fastapi import APIRouter

from backend.models.schemas import FileUploadRequest, FileUploadResponse
from backend.services.multimodal_processor import normalize_attachments


router = APIRouter(tags=["files"])


@router.post("/upload")
async def upload_files(request: FileUploadRequest) -> FileUploadResponse:
    """Normalize uploaded file payloads before they are sent to model providers."""

    files = normalize_attachments(request.files)
    return FileUploadResponse(files=files)
