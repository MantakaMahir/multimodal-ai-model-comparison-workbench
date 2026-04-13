"""Prompt template loading utilities."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path


PROMPTS_DIR = Path(__file__).resolve().parents[2] / "prompts"


@lru_cache(maxsize=None)
def load_prompt_template(template_name: str) -> str:
    """Load and cache a text prompt template from the repository prompt directory."""

    return (PROMPTS_DIR / template_name).read_text(encoding="utf-8").strip()


def render_prompt_template(template_name: str, **values: str) -> str:
    """Render a prompt template with named placeholders."""

    return load_prompt_template(template_name).format(**values)
