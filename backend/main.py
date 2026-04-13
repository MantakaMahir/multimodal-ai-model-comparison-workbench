from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.config.constants import (
    DEFAULT_CORS_ORIGIN_REGEX,
    DEFAULT_LOCAL_CORS_ORIGINS,
)
from backend.config.logging import configure_logging
from backend.routers import chat, compare, files, models, ollama_manager
from backend.services.settings import get_settings


configure_logging()
settings = get_settings()

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(DEFAULT_LOCAL_CORS_ORIGINS),
    allow_origin_regex=DEFAULT_CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat.router, prefix="/api")
app.include_router(compare.router, prefix="/api")
app.include_router(files.router, prefix="/api")
app.include_router(models.router, prefix="/api")
app.include_router(ollama_manager.router, prefix="/api")


@app.get("/health")
async def health() -> dict[str, str]:
    """Return a lightweight health response for local orchestration."""

    return {"status": "ok"}
