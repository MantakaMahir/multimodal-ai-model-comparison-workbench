"""Validation helpers used by request handlers and persistence services."""

from __future__ import annotations

import re

from backend.config.constants import THREAD_ID_PATTERN


THREAD_ID_RE = re.compile(THREAD_ID_PATTERN)


def sanitize_thread_id(thread_id: str) -> str:
    """Validate and normalize a thread identifier used on disk."""

    normalized = thread_id.strip()
    if not THREAD_ID_RE.fullmatch(normalized):
        raise ValueError("Invalid thread_id format.")
    return normalized


def sanitize_search_query(query: str) -> str:
    """Normalize user-entered library search queries."""

    return " ".join(query.split())
