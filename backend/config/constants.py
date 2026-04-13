"""Shared backend constants used across routers, services, and adapters."""

from __future__ import annotations

APP_TITLE = "Multimodal AI Model Comparison Workbench"

DEFAULT_LOCAL_CORS_ORIGINS = (
    "http://localhost:3000",
    "http://127.0.0.1:3000",
)
DEFAULT_CORS_ORIGIN_REGEX = r"https?://(localhost|127\.0\.0\.1):\d+$"

THREAD_ID_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$"

SSE_CHUNK_SIZE = 28
MAX_HISTORY_MESSAGES = 8
MAX_IMAGE_EDGE_PX = 1600
MAX_PDF_PAGES = 20
ATTACHMENT_TEXT_CHAR_LIMIT = 8_000
RETRIEVED_CONTEXT_SCAN_CHAR_LIMIT = 4_000
RETRIEVED_CONTEXT_SNIPPET_CHAR_LIMIT = 1_200
RAG_QUERY_TERM_LIMIT = 6
THREAD_TITLE_PREVIEW_CHAR_LIMIT = 48

MODEL_DISCOVERY_TIMEOUT_SECONDS = 30.0
OLLAMA_DISCOVERY_TIMEOUT_SECONDS = 15.0
OLLAMA_GENERATION_TIMEOUT_SECONDS = 120.0
PROVIDER_GENERATION_TIMEOUT_SECONDS = 90.0

OLLAMA_LIBRARY_CACHE_TTL_SECONDS = 180
OLLAMA_LIBRARY_SEARCH_LIMIT = 12
OLLAMA_LIBRARY_MAX_LIMIT = 50
OLLAMA_LIBRARY_CACHE_MAX_ENTRIES = 120

PROMPT_TEMPLATE_PROVIDER_CONTEXT = "provider_context.txt"
PROMPT_TEMPLATE_RETRIEVED_CONTEXT = "retrieved_context.txt"
PROMPT_TEMPLATE_ATTACHMENT_IMAGE = "attachment_image.txt"
PROMPT_TEMPLATE_ATTACHMENT_PDF = "attachment_pdf.txt"
PROMPT_TEMPLATE_ATTACHMENT_TEXT = "attachment_text.txt"

MISSING_OPENAI_KEY_MESSAGE = (
    "OpenAI API key is missing. Add your key in the sidebar to use OpenAI models."
)
MISSING_GEMINI_KEY_MESSAGE = (
    "Google AI API key is missing. Add your key in the sidebar to use Gemini models."
)

OLLAMA_CATALOG_CONFIG = [
    {
        "id": "llama3.2-vision:11b",
        "label": "Llama 3.2 Vision 11B",
        "supports_vision": True,
    },
    {
        "id": "llava:7b",
        "label": "LLaVA 7B",
        "supports_vision": True,
    },
    {
        "id": "qwen2.5:7b",
        "label": "Qwen 2.5 7B",
        "supports_vision": False,
    },
    {
        "id": "deepseek-r1:8b",
        "label": "DeepSeek R1 8B",
        "supports_vision": False,
    },
]
