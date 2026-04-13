"""Application logging helpers."""

from __future__ import annotations

import logging
import os


def configure_logging() -> None:
    """Configure process-wide logging once for the backend."""

    root_logger = logging.getLogger()
    if root_logger.handlers:
        return

    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO").upper(),
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )


def get_logger(name: str) -> logging.Logger:
    """Return a named application logger."""

    configure_logging()
    return logging.getLogger(name)
