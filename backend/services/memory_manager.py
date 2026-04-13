from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

from backend.config.constants import THREAD_TITLE_PREVIEW_CHAR_LIMIT
from backend.config.logging import get_logger
from backend.models.schemas import Message, ThreadSummary
from backend.services.settings import get_settings
from backend.utils.validation import sanitize_thread_id


logger = get_logger(__name__)


class MemoryManager:
    """Persist chat threads as local JSON files for development-friendly storage."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.base_dir = self.settings.data_dir / "threads"

    def _thread_path(self, thread_id: str) -> Path:
        """Return the on-disk path for a validated thread identifier."""

        safe_thread_id = sanitize_thread_id(thread_id)
        return self.base_dir / f"{safe_thread_id}.json"

    def load_messages(self, thread_id: str) -> list[Message]:
        """Load a thread from disk, returning an empty list when it does not exist."""

        path = self._thread_path(thread_id)
        if not path.exists():
            return []
        data = json.loads(path.read_text(encoding="utf-8"))
        return [Message.model_validate(item) for item in data]

    def save_messages(self, thread_id: str, messages: list[Message]) -> None:
        """Atomically persist a thread to disk."""

        path = self._thread_path(thread_id)
        temp_path = path.with_name(f"{path.name}.tmp")
        serialized = [message.model_dump(mode="json") for message in messages]
        temp_path.write_text(json.dumps(serialized, indent=2), encoding="utf-8")
        temp_path.replace(path)

    def append_message(self, thread_id: str, message: Message) -> list[Message]:
        """Append a message to an existing thread and return the updated message list."""

        messages = self.load_messages(thread_id)
        messages.append(message)
        self.save_messages(thread_id, messages)
        return messages

    def delete_thread(self, thread_id: str) -> bool:
        """Delete a persisted thread if it exists."""

        path = self._thread_path(thread_id)
        if not path.exists():
            return False
        path.unlink()
        return True

    def _thread_title(self, messages: list[dict[str, object]]) -> str:
        """Derive a sidebar title from the first meaningful user-facing message."""

        for message in messages:
            if message.get("role") == "user":
                content = str(message.get("content", "")).strip()
                if content:
                    return content[:THREAD_TITLE_PREVIEW_CHAR_LIMIT]

        if messages:
            content = str(messages[-1].get("content", "")).strip()
            if content:
                return content[:THREAD_TITLE_PREVIEW_CHAR_LIMIT]

        return "New thread"

    def _thread_updated_at(self, messages: list[dict[str, object]]) -> str:
        """Return the most recent timestamp for a persisted thread."""

        if messages:
            created_at = str(messages[-1].get("created_at", "")).strip()
            if created_at:
                return created_at
        return datetime.now(UTC).isoformat()

    def list_threads(self) -> list[ThreadSummary]:
        """Return saved threads ordered from most recently updated to least recent."""

        threads: list[ThreadSummary] = []
        for path in self.base_dir.glob("*.json"):
            try:
                messages = json.loads(path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                logger.warning("Skipping unreadable thread file path=%s", path)
                continue
            updated_at = self._thread_updated_at(messages)
            threads.append(
                ThreadSummary(
                    id=path.stem,
                    title=self._thread_title(messages),
                    message_count=len(messages),
                    updated_at=updated_at,
                )
            )

        threads.sort(
            key=lambda thread: datetime.fromisoformat(thread.updated_at),
            reverse=True,
        )
        return threads


memory_manager = MemoryManager()
