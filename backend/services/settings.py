from functools import lru_cache
from pathlib import Path

import os

from dotenv import load_dotenv
from pydantic import BaseModel

from backend.config.constants import APP_TITLE


load_dotenv()


class Settings(BaseModel):
    """Runtime settings loaded from the local environment."""

    app_name: str = os.getenv("APP_NAME", APP_TITLE)
    data_dir: Path = Path(os.getenv("DATA_DIR", "backend/data"))
    ollama_base_url: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings and ensure local data directories exist."""

    settings = Settings()
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    (settings.data_dir / "threads").mkdir(parents=True, exist_ok=True)
    return settings
