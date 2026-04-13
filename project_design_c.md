# 🤖 Multimodal AI Chatbot — Project Design Document

> **Stack:** Python · OpenAI API · Gemini API · LangChain · Next.js · Docker  
> **Version:** 1.0 | **Status:** Planning  
> **Author:** Mantaka Mahir

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture Overview](#2-architecture-overview)
3. [Tech Stack & Rationale](#3-tech-stack--rationale)
4. [Model Benchmark Table](#4-model-benchmark-table)
5. [Feature Set](#5-feature-set)
6. [System Components](#6-system-components)
7. [API Integration Guide](#7-api-integration-guide)
8. [LangChain Memory & RAG Pipeline](#8-langchain-memory--rag-pipeline)
9. [Model Switcher & Comparison Mode](#9-model-switcher--comparison-mode)
10. [Streaming Architecture](#10-streaming-architecture)
11. [Docker & Deployment](#11-docker--deployment)
12. [Folder Structure](#12-folder-structure)
13. [Environment Variables](#13-environment-variables)
14. [Best Practices & Gotchas](#14-best-practices--gotchas)
15. [Reference Documentation](#15-reference-documentation)

---

## 1. Project Overview

A **production-grade multimodal AI chatbot** that handles text, images, and PDF documents simultaneously inside a single chat thread. It integrates multiple vision-capable LLMs (GPT-4o, Gemini Flash, local Llama) and exposes a model-switcher + side-by-side comparison mode to benchmark model outputs in real time.

### Core Capabilities

| Capability | Details |
|---|---|
| **Text input** | Conversational Q&A with persistent memory |
| **Image input** | Base64 or URL-referenced images analyzed inline |
| **PDF/Document input** | Multi-page PDFs processed natively (up to 1000 pages on Gemini) |
| **Mixed-content threads** | Single conversation can contain all three types simultaneously |
| **Model switching** | Hot-swap between GPT-4o, Gemini 2.5 Flash, local Llama |
| **Comparison mode** | Side-by-side output from 2+ models for the same prompt |
| **Streaming** | Server-Sent Events (SSE) for real-time token streaming |
| **Persistent memory** | LangChain + Redis/PostgreSQL-backed conversation history |

---

## 2. Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                     Next.js Frontend                     │
│  ┌──────────┐  ┌───────────────┐  ┌──────────────────┐  │
│  │ Chat UI  │  │ File Uploader │  │ Model Switcher / │  │
│  │(Streaming│  │ (PDF, Images) │  │ Compare Mode     │  │
│  │ via SSE) │  │               │  │                  │  │
│  └──────────┘  └───────────────┘  └──────────────────┘  │
└──────────────────────┬──────────────────────────────────┘
                       │ REST / SSE (API Routes)
┌──────────────────────▼──────────────────────────────────┐
│               Python FastAPI Backend                     │
│                                                         │
│  ┌─────────────┐   ┌──────────────┐   ┌─────────────┐  │
│  │  LangChain  │   │  Multimodal  │   │   Model     │  │
│  │  Pipelines  │   │  Processor   │   │   Router    │  │
│  │ (RAG/Memory)│   │(PDF, Images) │   │ (switcher)  │  │
│  └──────┬──────┘   └──────┬───────┘   └──────┬──────┘  │
└─────────┼────────────────┼──────────────────┼──────────┘
          │                │                  │
    ┌─────▼──────┐  ┌──────▼──────┐   ┌──────▼──────┐
    │  Vector DB  │  │  File Store │   │  LLM APIs   │
    │ (ChromaDB / │  │  (MinIO /   │   │ ┌─────────┐ │
    │  Pinecone)  │  │   Local)    │   │ │ OpenAI  │ │
    └─────┬───────┘  └─────────────┘   │ │GPT-4o   │ │
          │                            │ └─────────┘ │
    ┌─────▼───────┐                    │ ┌─────────┐ │
    │  Redis /    │                    │ │ Google  │ │
    │  PostgreSQL │                    │ │ Gemini  │ │
    │ (Conversation                    │ └─────────┘ │
    │   History)  │                    │ ┌─────────┐ │
    └─────────────┘                    │ │ Ollama  │ │
                                       │ │ (Llama) │ │
                                       │ └─────────┘ │
                                       └─────────────┘
```

---

## 3. Tech Stack & Rationale

| Layer | Technology | Why |
|---|---|---|
| **Frontend** | Next.js 14+ (App Router) | SSE support, React Server Components, file upload |
| **UI** | shadcn/ui + Tailwind CSS | Accessible, composable, zero overhead |
| **Backend** | Python FastAPI | Async streaming, easy LangChain integration |
| **AI Orchestration** | LangChain + LangGraph | Memory, RAG, tool use, multi-agent pipelines |
| **Vision LLM 1** | OpenAI GPT-4o | Best-in-class vision + reasoning |
| **Vision LLM 2** | Google Gemini 2.5 Flash | 1M token context, native PDF vision, faster/cheaper |
| **Local LLM** | Ollama + Llama 3.2 Vision | Privacy-first, no API cost, offline capable |
| **PDF Processing** | PyMuPDF (`pymupdf4llm`) + `pdfplumber` | Page-level text/image extraction |
| **Vector Store** | ChromaDB (dev) / Pinecone (prod) | Semantic search for RAG |
| **Memory Store** | Redis (session) + PostgreSQL (persistent) | Fast retrieval, durable history |
| **Embeddings** | OpenAI `text-embedding-3-small` | Cost-efficient, high quality |
| **Containerization** | Docker + Docker Compose | Reproducible environments, multi-service orchestration |

---

## 4. Model Benchmark Table

> Metrics sourced from Artificial Analysis, DocsBot AI, and LLM Stats (April 2025–April 2026).

### Intelligence & Multimodal Benchmarks

| Benchmark | GPT-4o (Mar 2025) | Gemini 2.5 Flash | Llama 3.2 Vision 90B |
|---|---|---|---|
| **MMLU-Pro** | 80.3% | 89.0% | ~75% |
| **GPQA** | 65.5% | 89.8% | ~55% |
| **MMMU (Vision)** | 69.1% | 72.0% | 60.3% |
| **Context Window** | 128K tokens | 1M tokens | 128K tokens |
| **Max Output** | 16,384 tokens | 8,192 tokens | 8,192 tokens |

### Speed & Cost (API)

| Metric | GPT-4o | Gemini 2.5 Flash | Llama 3.2 (Ollama local) |
|---|---|---|---|
| **Throughput** | ~80 tok/s | ~174 tok/s | 20–60 tok/s (hardware-dependent) |
| **TTFT (avg)** | ~800ms | ~600ms | ~300ms (local, no network) |
| **Input cost** | $2.50 / 1M tokens | $0.15 / 1M tokens | $0 (self-hosted) |
| **Output cost** | $10.00 / 1M tokens | $0.60 / 1M tokens | $0 (self-hosted) |
| **PDF native vision** | ❌ (convert to images) | ✅ (up to 1000 pages) | ❌ |
| **Image input** | ✅ | ✅ | ✅ |

### Task-Specific Quality (Qualitative)

| Task | Best Model | Notes |
|---|---|---|
| Complex reasoning | GPT-4o | More nuanced CoT |
| Long document (PDF) | Gemini 2.5 Flash | 1M ctx window handles 1000+ pages natively |
| Speed-critical | Gemini 2.5 Flash | ~2x faster throughput than GPT-4o |
| Cost-sensitive | Gemini 2.5 Flash | ~16x cheaper input tokens |
| Privacy/offline | Llama 3.2 (Ollama) | No data leaves your machine |
| Code generation | GPT-4o | More reliable across edge cases |

> 💡 **Recommendation for this project:** Default to Gemini 2.5 Flash for PDF-heavy tasks; GPT-4o for nuanced reasoning; expose Llama for dev/testing. All switchable at runtime.

---

## 5. Feature Set

### Tier 1 — Core (MVP)

- [x] Text + image + PDF input in a single message
- [x] Persistent conversation memory (thread-based)
- [x] Streaming responses via SSE
- [x] Model switcher: GPT-4o / Gemini Flash / Llama
- [x] File upload with preview (images, PDFs)

### Tier 2 — Advanced

- [x] **Side-by-side comparison mode** — submit same prompt to 2+ models simultaneously, view outputs in split panels with latency and token count per model
- [x] **Multimodal RAG** — index uploaded documents in ChromaDB, retrieve relevant chunks before answering
- [x] **Conversation threads** — multiple named sessions with history
- [x] **Export chat** — download as Markdown or JSON

### Tier 3 — Optional / Stretch

- [ ] Voice input (Whisper API)
- [ ] Image generation (DALL·E 3 / Imagen)
- [ ] LangSmith tracing integration
- [ ] Fine-tuning evaluation dashboard

---

## 6. System Components

### 6.1 Multimodal Input Processor

Handles incoming files before passing to LLMs:

```
Input → Detect MIME type
  ├── image/* → resize to 2048px max, encode base64
  ├── application/pdf → extract pages with PyMuPDF
  │     ├── text → markdown per page
  │     └── images → base64 per page (for vision models)
  └── text/plain → pass through
```

**Key libraries:**
- `pymupdf4llm` — converts PDF pages to clean Markdown preserving tables and layout
- `pdfplumber` — fallback for extracting tables as structured data
- `Pillow` — image resizing and format normalization
- `python-magic` — MIME type detection

**Reference:** [Gemini Document Understanding](https://ai.google.dev/gemini-api/docs/document-processing) | [PyMuPDF docs](https://pymupdf.readthedocs.io/)

### 6.2 Model Router

Routes requests to the correct provider based on the active model selection:

```python
# Pseudo-code — not final implementation
class ModelRouter:
    MODELS = {
        "gpt-4o": OpenAIAdapter,
        "gemini-2.5-flash": GeminiAdapter,
        "llama-3.2-vision": OllamaAdapter,
    }
    def route(self, model_id: str, messages: list, stream: bool):
        return self.MODELS[model_id](messages, stream=stream)
```

### 6.3 Comparison Engine

When comparison mode is active:
1. Clone the incoming request
2. Dispatch to N selected models **concurrently** (`asyncio.gather`)
3. Stream each model's response independently via separate SSE channels
4. Collect latency (TTFT, total time) and token counts per model
5. Return structured JSON with metrics for the frontend to render

---

## 7. API Integration Guide

### 7.1 OpenAI GPT-4o — Multimodal

**Official Docs:**
- Vision: https://platform.openai.com/docs/guides/vision
- Chat Completions: https://platform.openai.com/docs/api-reference/chat
- Streaming: https://platform.openai.com/docs/api-reference/streaming
- File Uploads: https://platform.openai.com/docs/api-reference/files

**Message format for mixed content:**
```json
{
  "model": "gpt-4o",
  "messages": [
    {
      "role": "user",
      "content": [
        { "type": "text", "text": "What is shown in this chart?" },
        {
          "type": "image_url",
          "image_url": {
            "url": "data:image/jpeg;base64,{base64_string}",
            "detail": "high"
          }
        }
      ]
    }
  ],
  "stream": true
}
```

**Image detail levels:**
- `"detail": "low"` — 85 tokens, fast, coarse analysis
- `"detail": "high"` — up to 1105 tokens, reads fine text
- `"detail": "auto"` — model decides based on image size

**PDF handling for GPT-4o:** Convert each page to an image first (PyMuPDF `page.get_pixmap()`), then pass as base64 image array. There is no native PDF input; this is the workaround.

### 7.2 Google Gemini 2.5 Flash — Multimodal

**Official Docs:**
- Gemini API Overview: https://ai.google.dev/gemini-api/docs
- Image Understanding: https://ai.google.dev/gemini-api/docs/image-understanding
- Document Processing (native PDF): https://ai.google.dev/gemini-api/docs/document-processing
- File API (upload >20MB): https://ai.google.dev/gemini-api/docs/files
- Streaming: https://ai.google.dev/gemini-api/docs/text-generation#streaming

**Key Gemini advantage — native PDF vision:**
```python
# Pass PDF bytes directly — no conversion needed
import google.generativeai as genai

model = genai.GenerativeModel("gemini-2.5-flash")
pdf_part = {
    "inline_data": {
        "mime_type": "application/pdf",
        "data": base64.b64encode(pdf_bytes).decode()
    }
}
response = model.generate_content([pdf_part, "Summarize this document"])
```

**For PDFs > 20MB:** Use Gemini File API to upload first, then reference by URI.

**`media_resolution` parameter (Gemini 3+):**
- Controls tokens per image frame
- Higher resolution → better OCR, more tokens/latency
- Reference: https://ai.google.dev/gemini-api/docs/image-understanding#media-resolution

### 7.3 Ollama — Local Llama

**Official Docs:**
- Ollama API: https://github.com/ollama/ollama/blob/main/docs/api.md
- LangChain Ollama Integration: https://python.langchain.com/docs/integrations/llms/ollama

**Docker-based setup:**
```yaml
# In docker-compose.yml
ollama:
  image: ollama/ollama
  ports:
    - "11434:11434"
  volumes:
    - ollama_data:/root/.ollama
  deploy:
    resources:
      reservations:
        devices:
          - driver: nvidia
            count: 1
            capabilities: [gpu]
```

**Pull vision model:**
```bash
docker exec -it ollama ollama pull llama3.2-vision
```

---

## 8. LangChain Memory & RAG Pipeline

### 8.1 Conversation Memory

**Official Docs:**
- LangChain Memory: https://python.langchain.com/docs/concepts/memory/
- LangGraph Checkpointer (recommended): https://langchain-ai.github.io/langgraph/concepts/persistence/
- Redis Chat History: https://python.langchain.com/docs/integrations/memory/redis_chat_message_history/

**Recommended approach (LangGraph):**

Use `MemorySaver` or `RedisCheckpointer` with LangGraph — this is the production-recommended pattern over `ConversationBufferMemory` (deprecated in newer LangChain).

```python
# Pseudo-code
from langgraph.checkpoint.redis import RedisSaver

checkpointer = RedisSaver(redis_url=REDIS_URL)
graph = compiled_graph.with_config({"configurable": {"thread_id": session_id}})
```

**Thread ID strategy:** Each user session gets a UUID `thread_id`. All messages in that thread are stored and retrieved automatically by LangGraph.

### 8.2 Multimodal RAG Pipeline

**Flow:**
```
Upload PDF/Image
    │
    ▼
Extract content (PyMuPDF / pdfplumber)
    │
    ├── Text chunks → Embed with text-embedding-3-small
    └── Images → Summarize with vision model → Embed summary text
                                                    │
                                                    ▼
                                            ChromaDB / Pinecone
                                                    │
                              User Query ──────────▼
                                         Semantic search (top-k)
                                                    │
                                                    ▼
                                        Retrieved context + original query
                                                    │
                                                    ▼
                                            LLM generates answer
```

**Reference implementations:**
- LangChain Multimodal RAG Tutorial: https://langchain-opentutorial.gitbook.io/langchain-opentutorial/19-cookbook/06-multimodal/10-geminimultimodalrag
- Multi-Vector Retriever (LangChain blog): https://blog.langchain.com/semi-structured-multi-modal-rag/
- DataCamp Multimodal RAG Guide: https://www.datacamp.com/tutorial/multimodal-rag

**Key libraries:**
```
pymupdf4llm        # PDF → clean Markdown
unstructured[pdf]  # Advanced PDF parsing (tables, images)
chromadb           # Local vector store
langchain-chroma   # LangChain ChromaDB integration
langchain-openai   # OpenAI embeddings + LLM
langchain-google-genai  # Gemini integration
```

### 8.3 Context Window Strategy

- **Gemini Flash:** 1M tokens — can send entire PDFs directly inline
- **GPT-4o:** 128K tokens — use RAG chunking for long documents
- **Llama local:** 128K tokens — same as GPT-4o, use RAG

**Adaptive strategy pseudocode:**
```python
def should_use_rag(document_tokens: int, model: str) -> bool:
    limits = {"gpt-4o": 100_000, "gemini-2.5-flash": 900_000, "llama": 100_000}
    return document_tokens > limits[model]
```

---

## 9. Model Switcher & Comparison Mode

### 9.1 Model Switcher (Single Output)

UI: Dropdown in chat header with model icons.

```typescript
// Frontend state (pseudo-code)
const [activeModel, setActiveModel] = useState<"gpt-4o" | "gemini-2.5-flash" | "llama">("gpt-4o")

// Sent in every API call:
body: JSON.stringify({ model: activeModel, messages, files })
```

Backend dynamically routes via `ModelRouter` class (see Section 6.2).

### 9.2 Comparison Mode (Multi-Model Output)

**UI Layout:**
```
┌──────────────────────────────────────────────────────────┐
│  Comparison Mode: [GPT-4o] vs [Gemini 2.5 Flash]  [+ Add]│
├────────────────────────┬─────────────────────────────────┤
│  GPT-4o                │  Gemini 2.5 Flash               │
│  ─────────────         │  ──────────────────             │
│  Response text...      │  Response text...               │
│  [streaming]           │  [streaming]                    │
│                        │                                  │
│  ⏱ TTFT: 780ms        │  ⏱ TTFT: 590ms                 │
│  📊 Tokens: 342        │  📊 Tokens: 289                 │
│  💰 Cost: $0.0034      │  💰 Cost: $0.0002               │
└────────────────────────┴─────────────────────────────────┘
```

**Backend implementation:**
```python
# Parallel streaming — pseudo-code
async def compare_models(request: CompareRequest):
    tasks = [
        stream_model(model_id, request.messages, request.files)
        for model_id in request.selected_models
    ]
    results = await asyncio.gather(*tasks, return_exceptions=True)
    return results
```

**Metrics tracked per model:**
- `ttft_ms` — time to first token (milliseconds)
- `total_latency_ms` — full response time
- `input_tokens` — tokens in the prompt
- `output_tokens` — tokens generated
- `estimated_cost_usd` — calculated from published pricing

---

## 10. Streaming Architecture

**Reference:**
- OpenAI Streaming: https://platform.openai.com/docs/api-reference/streaming
- Gemini Streaming: https://ai.google.dev/gemini-api/docs/text-generation#streaming
- Next.js Streaming (App Router): https://nextjs.org/docs/app/building-your-application/routing/loading-ui-and-streaming
- LangChain Streaming: https://python.langchain.com/docs/concepts/streaming/

**Flow:**
```
User submits message
     │
     ▼
Next.js API Route (POST /api/chat)
     │
     ▼
FastAPI backend — SSE response
     │
  For each token:
     ├── Write SSE chunk: "data: {token}\n\n"
     └── Flush immediately
     │
     ▼
Next.js uses ReadableStream / useStream hook
     │
     ▼
React state updates per token → UI renders live
```

**SSE format:**
```
data: {"token": "Hello", "model": "gpt-4o", "ttft": 780}

data: {"token": " world", "model": "gpt-4o"}

data: [DONE]
```

**Important:** Use `X-Accel-Buffering: no` header on nginx to disable response buffering for SSE.

---

## 11. Docker & Deployment

### 11.1 Services

```yaml
# docker-compose.yml services overview

services:
  frontend:        # Next.js (port 3000)
  backend:         # FastAPI (port 8000)
  redis:           # Redis 7 — session memory (port 6379)
  postgres:        # PostgreSQL 16 — persistent history (port 5432)
  chromadb:        # ChromaDB — vector store (port 8001)
  ollama:          # Ollama — local Llama (port 11434)
  minio:           # MinIO — file storage (port 9000)
  nginx:           # Reverse proxy (port 80/443)
```

### 11.2 Key Docker Configs

**FastAPI Dockerfile:**
```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
```

**Next.js Dockerfile:**
```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json .
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/.next/standalone .
COPY --from=builder /app/.next/static .next/static
EXPOSE 3000
CMD ["node", "server.js"]
```

**Reference:** Docker Compose docs: https://docs.docker.com/compose/

### 11.3 Health Checks

Each service should define a `healthcheck` in `docker-compose.yml`:
```yaml
healthcheck:
  test: ["CMD", "curl", "-f", "http://localhost:8000/health"]
  interval: 30s
  timeout: 10s
  retries: 3
```

---

## 12. Folder Structure

```
multimodal-chatbot/
├── frontend/                          # Next.js App
│   ├── app/
│   │   ├── api/
│   │   │   └── chat/route.ts          # SSE proxy to FastAPI
│   │   ├── page.tsx                   # Main chat UI
│   │   └── layout.tsx
│   ├── components/
│   │   ├── ChatThread.tsx             # Message list
│   │   ├── ChatInput.tsx              # Text + file upload
│   │   ├── ModelSwitcher.tsx          # Dropdown for model selection
│   │   ├── ComparePanel.tsx           # Side-by-side comparison layout
│   │   ├── FilePreview.tsx            # Image/PDF preview chips
│   │   └── MetricsBadge.tsx           # TTFT, tokens, cost display
│   ├── Dockerfile
│   └── package.json
│
├── backend/                           # Python FastAPI
│   ├── main.py                        # App entrypoint + routes
│   ├── routers/
│   │   ├── chat.py                    # /chat SSE endpoint
│   │   ├── compare.py                 # /compare parallel endpoint
│   │   └── files.py                   # /upload endpoint
│   ├── services/
│   │   ├── model_router.py            # Routes to correct LLM adapter
│   │   ├── multimodal_processor.py    # PDF/image preprocessing
│   │   ├── memory_manager.py          # LangGraph + Redis memory
│   │   ├── rag_pipeline.py            # ChromaDB RAG chain
│   │   └── metrics_tracker.py         # TTFT, tokens, cost
│   ├── adapters/
│   │   ├── openai_adapter.py          # GPT-4o wrapper
│   │   ├── gemini_adapter.py          # Gemini wrapper
│   │   └── ollama_adapter.py          # Llama wrapper
│   ├── Dockerfile
│   └── requirements.txt
│
├── docker-compose.yml
├── docker-compose.dev.yml
├── .env.example
├── nginx/
│   └── nginx.conf                     # Reverse proxy + SSE config
└── README.md                          # Includes benchmark table
```

---

## 13. Environment Variables

```bash
# .env.example

# AI APIs
OPENAI_API_KEY=sk-...
GOOGLE_AI_API_KEY=AIza...
OLLAMA_BASE_URL=http://ollama:11434

# Database
REDIS_URL=redis://redis:6379/0
DATABASE_URL=postgresql://user:pass@postgres:5432/chatbot

# Vector Store
CHROMA_HOST=chromadb
CHROMA_PORT=8001

# File Storage
MINIO_ENDPOINT=minio:9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=uploads

# App Config
NEXT_PUBLIC_API_URL=http://localhost:8000
SECRET_KEY=your-secret-key-here
MAX_FILE_SIZE_MB=50
MAX_PDF_PAGES=100
DEFAULT_MODEL=gemini-2.5-flash
```

---

## 14. Best Practices & Gotchas

### Multimodal Input Best Practices

- **Image quality:** Verify images are correctly rotated and not blurry before sending to vision APIs. Use clear, non-blurry images for best results. [Reference](https://ai.google.dev/gemini-api/docs/image-understanding)
- **Image placement in prompt:** For single-image+text requests, place the text prompt **after** the image in the content array — improves accuracy
- **PDF page count:** For GPT-4o, converting >20 pages of PDF to images will quickly exceed context limits; use RAG chunking instead. Gemini 2.5 Flash can handle 1000+ pages natively
- **Base64 vs URL:** Prefer base64 for user-uploaded files. Use URLs only for publicly accessible images
- **Resize before encoding:** Cap images at 2048×2048 before base64 encoding to reduce token costs; most models downsample anyway

### Streaming Best Practices

- Always set `Transfer-Encoding: chunked` or use SSE — never buffer streaming responses in nginx
- Handle `[DONE]` token from OpenAI and `finish_reason: STOP` from Gemini to signal stream end
- Implement reconnect logic on the frontend (`EventSource` auto-reconnects, but fetch-based streams need manual retry)
- Track `ttft_ms` by recording `Date.now()` at the first received token chunk

### Memory & RAG Best Practices

- Use LangGraph's `MemorySaver` or `RedisCheckpointer` — `ConversationBufferMemory` is deprecated in LangChain v0.3+
- Limit conversation history tokens: summarize old messages after ~20 turns to avoid context overflow
- For RAG: chunk PDFs at 1000 tokens with 200-token overlap; use `RecursiveCharacterTextSplitter`
- Store image summaries (from vision model) as text in the vector store — you cannot embed raw images
- Reference: [LangChain RAG Best Practices](https://python.langchain.com/docs/concepts/rag/)

### Model-Specific Gotchas

| Model | Gotcha | Fix |
|---|---|---|
| GPT-4o | No native PDF input | Convert PDF pages to images via PyMuPDF |
| Gemini Flash | 8K max output tokens | Stream and paginate for long responses |
| Gemini Flash | File API needed for >20MB files | Upload via File API, use `file_uri` |
| Ollama/Llama | Slow on CPU | Require GPU (NVIDIA) or use quantized models (Q4_K_M) |
| All models | Rate limits | Implement exponential backoff + request queue |

### Cost Control

- Log `usage.prompt_tokens` and `usage.completion_tokens` from every API response
- Set `max_tokens` limits per request (e.g., 2048 for chat, 4096 for document summary)
- Cache embeddings in ChromaDB — don't re-embed the same document twice
- Use `gemini-2.5-flash` for most tasks (16x cheaper input than GPT-4o); escalate to GPT-4o only for complex reasoning

### Security

- Validate file MIME types server-side (`python-magic`), not just by extension
- Scan uploaded files for malware (ClamAV integration recommended)
- Rate-limit per user session (FastAPI + Redis)
- Never log full base64 image payloads — store by reference only
- Sanitize LLM outputs before rendering in the UI (prevent prompt injection via uploaded docs)

---

## 15. Reference Documentation

### Official API Docs

| Service | URL |
|---|---|
| OpenAI Platform | https://platform.openai.com/docs |
| OpenAI Vision Guide | https://platform.openai.com/docs/guides/vision |
| OpenAI Streaming | https://platform.openai.com/docs/api-reference/streaming |
| OpenAI Files API | https://platform.openai.com/docs/api-reference/files |
| Gemini API Overview | https://ai.google.dev/gemini-api/docs |
| Gemini Image Understanding | https://ai.google.dev/gemini-api/docs/image-understanding |
| Gemini Document Processing | https://ai.google.dev/gemini-api/docs/document-processing |
| Gemini File API | https://ai.google.dev/gemini-api/docs/files |
| Gemini Streaming | https://ai.google.dev/gemini-api/docs/text-generation#streaming |
| Ollama API | https://github.com/ollama/ollama/blob/main/docs/api.md |

### LangChain & LangGraph

| Topic | URL |
|---|---|
| LangChain Docs | https://python.langchain.com/docs/introduction/ |
| LangChain Streaming | https://python.langchain.com/docs/concepts/streaming/ |
| LangChain Memory (Concepts) | https://python.langchain.com/docs/concepts/memory/ |
| LangGraph Persistence | https://langchain-ai.github.io/langgraph/concepts/persistence/ |
| LangChain RAG | https://python.langchain.com/docs/concepts/rag/ |
| Multimodal RAG Tutorial | https://langchain-opentutorial.gitbook.io/langchain-opentutorial/19-cookbook/06-multimodal/10-geminimultimodalrag |
| Multi-Vector Retriever | https://blog.langchain.com/semi-structured-multi-modal-rag/ |
| LangChain Ollama | https://python.langchain.com/docs/integrations/llms/ollama |
| LangChain Google Generative AI | https://python.langchain.com/docs/integrations/chat/google_generative_ai/ |

### Frontend / Streaming

| Topic | URL |
|---|---|
| Next.js App Router | https://nextjs.org/docs/app |
| Next.js Route Handlers | https://nextjs.org/docs/app/building-your-application/routing/route-handlers |
| Next.js Streaming | https://nextjs.org/docs/app/building-your-application/routing/loading-ui-and-streaming |
| Vercel AI SDK (optional) | https://sdk.vercel.ai/docs |
| LangChain + Next.js (useStream) | https://github.com/christian-bromann/langchain-nextjs |
| shadcn/ui Components | https://ui.shadcn.com |

### Libraries

| Library | URL |
|---|---|
| FastAPI | https://fastapi.tiangolo.com |
| PyMuPDF / pymupdf4llm | https://pymupdf.readthedocs.io |
| pdfplumber | https://github.com/jsvine/pdfplumber |
| ChromaDB | https://docs.trychroma.com |
| Pinecone (prod vector store) | https://docs.pinecone.io |
| Unstructured (advanced parsing) | https://docs.unstructured.io |
| Ollama Python SDK | https://github.com/ollama/ollama-python |
| Redis-py | https://redis-py.readthedocs.io |
| MinIO Python SDK | https://min.io/docs/minio/linux/developers/python/API.html |

### Benchmarks & Model Comparisons

| Source | URL |
|---|---|
| Artificial Analysis | https://artificialanalysis.ai |
| DocsBot Model Comparisons | https://docsbot.ai/models/compare/gpt-4o/gemini-2-5-flash |
| LLM Stats | https://llm-stats.com |
| LLM Base Comparison | https://llmbase.ai |

### Video References

| Topic | URL |
|---|---|
| Multimodal RAG with LangChain (PDF+Images) | https://www.youtube.com/watch?v=uLrReyH5cu0 |
| Streaming LangChain Agent in Next.js | https://www.youtube.com/watch?v=piK5WTXAEAQ |
| Multimodal Gemini API Tutorial | https://www.youtube.com/watch?v=PZA-NCQ4uoY |
| Step-by-Step Multimodal RAG (LangChain) | https://www.youtube.com/watch?v=BV0YUeam4y8 |

### Deployment & DevOps

| Topic | URL |
|---|---|
| Docker Compose | https://docs.docker.com/compose/ |
| Ollama Docker Image | https://hub.docker.com/r/ollama/ollama |
| ChromaDB Docker | https://docs.trychroma.com/deployment/docker |
| nginx SSE Config | https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_buffering |

---

## Appendix: Recommended Python Packages

```txt
# requirements.txt (key packages)

# Core
fastapi>=0.111.0
uvicorn[standard]>=0.30.0
python-multipart>=0.0.9   # File uploads

# AI / LLM
langchain>=0.3.0
langchain-openai>=0.2.0
langchain-google-genai>=2.0.0
langchain-community>=0.3.0
langgraph>=0.2.0
openai>=1.50.0
google-generativeai>=0.8.0
ollama>=0.3.0

# Document Processing
pymupdf>=1.24.0
pymupdf4llm>=0.0.17
pdfplumber>=0.11.0
unstructured[pdf]>=0.15.0
Pillow>=10.4.0
python-magic>=0.4.27

# Vector Store & Embeddings
chromadb>=0.5.0
langchain-chroma>=0.1.4

# Memory / DB
redis>=5.0.0
psycopg2-binary>=2.9.9
sqlalchemy>=2.0.0

# Utilities
python-dotenv>=1.0.0
pydantic>=2.8.0
httpx>=0.27.0
```

---

## Appendix: npm Packages (Frontend)

```json
{
  "dependencies": {
    "next": "^14.2.0",
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "ai": "^3.3.0",
    "@ai-sdk/openai": "latest",
    "shadcn-ui": "latest",
    "@radix-ui/react-select": "latest",
    "tailwindcss": "^3.4.0",
    "lucide-react": "latest",
    "react-markdown": "^9.0.0",
    "remark-gfm": "^4.0.0",
    "react-syntax-highlighter": "^15.5.0",
    "react-dropzone": "^14.2.0",
    "swr": "^2.2.0",
    "zustand": "^4.5.0"
  }
}
```

---

*Document last updated: April 2026*  
*Next review: Before implementation kickoff*

---

## 16. Ollama Model Manager (In-App Download & Testing Hub)

> **Goal:** Let users browse the Ollama library, download any open-source model on demand, track progress live, and test it directly in the chat — all without touching the terminal.

---

### 16.1 Ollama REST API Endpoints Used

| Endpoint | Method | Purpose |
|---|---|---|
| `GET /api/tags` | GET | List all **locally installed** models with size + modified date |
| `POST /api/pull` | POST | **Download** a model from Ollama registry (streaming progress) |
| `DELETE /api/delete` | DELETE | Remove a locally installed model to free disk space |
| `POST /api/show` | POST | Get detailed model info (parameters, template, license) |
| `GET /api/ps` | GET | List models **currently running** in memory |

**Reference:** https://docs.ollama.com/api/pull | https://docs.ollama.com/api/tags | https://github.com/ollama/ollama/blob/main/docs/api.md

---

### 16.2 UI: Model Manager Page

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  🦙 Ollama Model Manager                                    [Ollama: Online]│
├────────────────────────────┬────────────────────────────────────────────────┤
│  📦 Available Models       │  💾 Installed Models                           │
│  ────────────────────────  │  ─────────────────────────────────────────     │
│  [Search models...]        │  llama3.2-vision:11b    ██████  6.2 GB  [Test] [🗑] │
│                            │  mistral:7b             ██████  4.1 GB  [Test] [🗑] │
│  🔥 Popular                │  deepseek-r1:8b         ██████  4.9 GB  [Test] [🗑] │
│  ┌─────────────────────┐   │                                                │
│  │ llama3.2-vision:11b │   │  📊 Disk Usage: 15.2 GB / 50 GB               │
│  │ Vision + Text · 6GB │   │  [████████░░░░░░░░░] 30%                       │
│  │ ⬇ 21.1K pulls       │   │                                                │
│  │          [Download] │   │  Currently Running:                            │
│  └─────────────────────┘   │  🟢 llama3.2-vision:11b  (in memory)          │
│  ┌─────────────────────┐   │                                                │
│  │ qwen2.5:7b          │   │                                                │
│  │ Text · 4.7GB        │   │                                                │
│  │ ⬇ 180K pulls        │   │                                                │
│  │          [Download] │   │                                                │
│  └─────────────────────┘   │                                                │
│  [+ Custom model name...]  │                                                │
│          [Pull Custom]     │                                                │
└────────────────────────────┴────────────────────────────────────────────────┘

  ⏬ Downloading: gemma3:4b
  ██████████████████░░░░░░░░  72%  |  2.3 GB / 3.1 GB  |  45 MB/s  |  ~18s left
  [Cancel]
```

---

### 16.3 Curated Model Library (Frontend Hardcoded + Live Status)

Since Ollama has no official "list all library models" API endpoint [web:41], use a **curated frontend list** of the most popular models, enriched with live install status from `GET /api/tags`.

```typescript
// frontend/data/ollama-models.ts
export const OLLAMA_LIBRARY: OllamaModelEntry[] = [
  // Vision Models (relevant to this multimodal project)
  { id: "llama3.2-vision:11b",  name: "Llama 3.2 Vision 11B", tags: ["vision","text"], sizeGB: 6.2,  pulls: "21K",  supportsVision: true  },
  { id: "llama3.2-vision:90b",  name: "Llama 3.2 Vision 90B", tags: ["vision","text"], sizeGB: 55.0, pulls: "5K",   supportsVision: true  },
  { id: "llava:7b",             name: "LLaVA 7B",              tags: ["vision","text"], sizeGB: 4.5,  pulls: "95K",  supportsVision: true  },
  { id: "llava:13b",            name: "LLaVA 13B",             tags: ["vision","text"], sizeGB: 8.0,  pulls: "40K",  supportsVision: true  },
  { id: "minicpm-v:8b",        name: "MiniCPM-V 8B",          tags: ["vision","text"], sizeGB: 5.5,  pulls: "12K",  supportsVision: true  },

  // General Text Models
  { id: "llama3.1:8b",         name: "Llama 3.1 8B",          tags: ["text"],          sizeGB: 4.7,  pulls: "2.1M", supportsVision: false },
  { id: "mistral:7b",          name: "Mistral 7B",             tags: ["text"],          sizeGB: 4.1,  pulls: "1.8M", supportsVision: false },
  { id: "qwen2.5:7b",          name: "Qwen 2.5 7B",            tags: ["text","code"],   sizeGB: 4.7,  pulls: "180K", supportsVision: false },
  { id: "deepseek-r1:8b",      name: "DeepSeek R1 8B",         tags: ["text","reason"], sizeGB: 4.9,  pulls: "320K", supportsVision: false },
  { id: "gemma3:4b",           name: "Gemma 3 4B",             tags: ["text"],          sizeGB: 3.1,  pulls: "510K", supportsVision: false },
  { id: "phi4:14b",            name: "Phi-4 14B",              tags: ["text","reason"], sizeGB: 9.1,  pulls: "88K",  supportsVision: false },

  // Code Models
  { id: "codellama:7b",        name: "CodeLlama 7B",           tags: ["code"],          sizeGB: 3.8,  pulls: "440K", supportsVision: false },
  { id: "qwen2.5-coder:7b",    name: "Qwen 2.5 Coder 7B",      tags: ["code"],          sizeGB: 4.7,  pulls: "75K",  supportsVision: false },
  { id: "devstral:24b",        name: "Devstral 24B",           tags: ["code"],          sizeGB: 14.0, pulls: "25K",  supportsVision: false },

  // Embedding Models (for RAG)
  { id: "nomic-embed-text",    name: "Nomic Embed Text",        tags: ["embed"],         sizeGB: 0.27, pulls: "900K", supportsVision: false },
  { id: "mxbai-embed-large",   name: "MxBAI Embed Large",       tags: ["embed"],         sizeGB: 0.67, pulls: "320K", supportsVision: false },
]
```

**Also support custom model input:** A text field where users type any valid Ollama model name (e.g., `smollm2:135m`, `solar:10.7b`) and click **Pull Custom**.

---

### 16.4 Backend: Model Pull Endpoint (Streaming Progress)

```python
# backend/routers/ollama_manager.py (pseudo-code)

@router.post("/ollama/pull")
async def pull_model(model_name: str):
    """Stream download progress as SSE"""
    async def generate():
        async with httpx.AsyncClient(timeout=None) as client:
            async with client.stream(
                "POST",
                f"{OLLAMA_BASE_URL}/api/pull",
                json={"model": model_name, "stream": True}
            ) as response:
                async for line in response.aiter_lines():
                    if line:
                        data = json.loads(line)
                        # data has: status, completed, total, digest
                        yield f"data: {json.dumps(data)}\n\n"
        yield "data: {\"status\": \"done\"}\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream")
```

**Pull response stream format (from Ollama):**
```json
{"status": "pulling manifest"}
{"status": "pulling", "digest": "sha256:...", "total": 3825819519, "completed": 1024000}
{"status": "pulling", "digest": "sha256:...", "total": 3825819519, "completed": 2048000}
{"status": "verifying sha256 digest"}
{"status": "writing manifest"}
{"status": "success"}
```

**Parse `completed / total` to show real-time percentage + speed + ETA** in the frontend.

---

### 16.5 Backend: List, Delete, Show

```python
# List locally installed models
@router.get("/ollama/models")
async def list_models():
    resp = await httpx.AsyncClient().get(f"{OLLAMA_BASE_URL}/api/tags")
    return resp.json()  # { models: [{ name, size, modified_at, ... }] }

# Delete a model
@router.delete("/ollama/models/{model_name}")
async def delete_model(model_name: str):
    resp = await httpx.AsyncClient().delete(
        f"{OLLAMA_BASE_URL}/api/delete",
        json={"model": model_name}
    )
    return {"deleted": model_name, "status": resp.status_code}

# Show model details (context window, params, license)
@router.post("/ollama/models/show")
async def show_model(model_name: str):
    resp = await httpx.AsyncClient().post(
        f"{OLLAMA_BASE_URL}/api/show",
        json={"model": model_name}
    )
    return resp.json()
```

---

### 16.6 Model Switcher Integration

Once a model is downloaded via Model Manager, it **automatically appears** in the model switcher dropdown:

```typescript
// Merge curated list + installed status
const modelOptions = useMemo(() => {
  const installed = new Set(installedModels.map(m => m.name))

  return [
    // Cloud models (always available)
    { id: "gpt-4o",           label: "GPT-4o",           provider: "openai",  installed: true  },
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", provider: "google",  installed: true  },

    // Ollama models — only show if installed
    ...OLLAMA_LIBRARY
      .filter(m => installed.has(m.id))
      .map(m => ({
        id: m.id,
        label: m.name,
        provider: "ollama",
        installed: true,
        supportsVision: m.supportsVision
      }))
  ]
}, [installedModels])
```

**Vision badge:** Show a 👁 icon next to models that support image input. Disable image upload in the chat input if the active model doesn't support vision.

---

### 16.7 Comparison Mode — Mix Cloud + Local

With the Model Manager integrated, users can now compare:
- `GPT-4o` vs `gemini-2.5-flash` vs `llama3.2-vision:11b` — all in the same side-by-side comparison panel

This is the key power feature: **compare a $10/1M token cloud model against a free local model** for the exact same input and see quality/speed trade-offs instantly.

---

### 16.8 Hardware Warning System

Warn users before pulling large models based on system resources:

```typescript
const HardwareWarning = ({ model }: { model: OllamaModelEntry }) => {
  const ramRequiredGB = model.sizeGB * 1.2  // ~20% overhead

  if (model.sizeGB > 30) return (
    <Alert variant="warning">
      ⚠️ {model.name} requires ~{ramRequiredGB.toFixed(0)}GB RAM/VRAM.
      Recommended: GPU with 32GB+ VRAM or 64GB+ system RAM.
    </Alert>
  )
  if (model.sizeGB > 8) return (
    <Alert variant="info">
      ℹ️ {model.name} runs best with a dedicated GPU (8GB+ VRAM).
      CPU inference will be slow (~2–5 tok/s).
    </Alert>
  )
  return null
}
```

**Rule of thumb for users:**
| Model Size | Min RAM | Expected Speed |
|---|---|---|
| < 4 GB (e.g., gemma3:4b) | 8 GB RAM | 15–30 tok/s (CPU) |
| 4–8 GB (e.g., llama3.1:8b) | 16 GB RAM | 8–20 tok/s (CPU) |
| 8–30 GB (e.g., phi4:14b) | 32 GB RAM | 3–10 tok/s (CPU) |
| > 30 GB (e.g., llama3.2-vision:90b) | GPU required | 20–80 tok/s (GPU) |

---

### 16.9 Docker Volume for Model Persistence

Ensure downloaded Ollama models persist between container restarts:

```yaml
# docker-compose.yml
services:
  ollama:
    image: ollama/ollama:latest
    ports:
      - "11434:11434"
    volumes:
      - ollama_models:/root/.ollama   # ← persists downloaded models
    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: 1
              capabilities: [gpu]

volumes:
  ollama_models:     # Named volume — survives `docker compose down`
```

**Without this volume,** every `docker compose up` starts fresh and all downloaded models are lost.

---

### 16.10 Reference: Ollama API Docs

| Resource | URL |
|---|---|
| Ollama API Introduction | https://docs.ollama.com/api/introduction |
| Pull Model (`POST /api/pull`) | https://docs.ollama.com/api/pull |
| List Local Models (`GET /api/tags`) | https://docs.ollama.com/api/tags |
| Full API Docs (GitHub) | https://github.com/ollama/ollama/blob/main/docs/api.md |
| Ollama Model Library (browse) | https://ollama.com/library |
| Ollama Docker Hub | https://hub.docker.com/r/ollama/ollama |
| Ollama Python SDK | https://github.com/ollama/ollama-python |
| LangChain Ollama Integration | https://python.langchain.com/docs/integrations/llms/ollama |

---

*Section 16 added: April 2026 — Ollama Model Manager with in-app download, progress streaming, and comparison mode integration*

---

## 17. Universal Model Browser & Live API Discovery

> **Goal:** Fetch ALL available models live from OpenAI API, Gemini API, and Ollama library simultaneously. Users browse, filter, and select from a single unified panel — cloud models are instantly usable, Ollama models show a **[Download]** button if not yet installed.

---

### 17.1 Provider APIs for Model Discovery

#### ✅ OpenAI — Official List Models API

```
GET https://api.openai.com/v1/models
Authorization: Bearer {OPENAI_API_KEY}
```

Returns every model your API key can access. [Reference](https://developers.openai.com/api/reference/resources/models/methods/list/) [web:48]

**Response shape:**
```json
{
  "object": "list",
  "data": [
    { "id": "gpt-4o",           "object": "model", "created": 1715367049, "owned_by": "openai" },
    { "id": "gpt-4o-mini",      "object": "model", "created": 1721172717, "owned_by": "openai" },
    { "id": "gpt-4-turbo",      "object": "model", "created": 1712361441, "owned_by": "openai" },
    { "id": "o1-preview",       "object": "model", "created": 1725648897, "owned_by": "openai" },
    { "id": "o3-mini",          "object": "model", "created": 1740685200, "owned_by": "openai" }
  ]
}
```

**Python SDK:**
```python
from openai import OpenAI
client = OpenAI(api_key=OPENAI_API_KEY)
models = client.models.list()
chat_models = [m for m in models if "gpt" in m.id or "o1" in m.id or "o3" in m.id]
```

**Filter strategy:** The `/v1/models` endpoint returns ALL models (including deprecated, fine-tuned, embedding, TTS). Filter to only `chat.completions`-capable models by checking that the ID contains known prefixes: `gpt-`, `o1`, `o3`, `chatgpt-`. [web:57]

---

#### ✅ Gemini — Official List Models API

```
GET https://generativelanguage.googleapis.com/v1beta/models?key={GEMINI_API_KEY}
```

Returns all Gemini models with full metadata: context window, output limit, supported actions. [Reference](https://ai.google.dev/api/models) [web:51]

**Response shape:**
```json
{
  "models": [
    {
      "name": "models/gemini-2.5-flash",
      "displayName": "Gemini 2.5 Flash",
      "description": "Fast and versatile multimodal model",
      "inputTokenLimit": 1048576,
      "outputTokenLimit": 8192,
      "supportedGenerationMethods": ["generateContent", "countTokens"],
      "version": "2.5"
    },
    {
      "name": "models/gemini-2.5-pro",
      "displayName": "Gemini 2.5 Pro",
      "inputTokenLimit": 2097152,
      "outputTokenLimit": 8192,
      "supportedGenerationMethods": ["generateContent", "countTokens"]
    }
  ]
}
```

**Python SDK:**
```python
import google.generativeai as genai
genai.configure(api_key=GEMINI_API_KEY)

# List all models that support chat generation
models = [
    m for m in genai.list_models()
    if "generateContent" in m.supported_generation_methods
]
```

**Key metadata available per model:** `inputTokenLimit`, `outputTokenLimit`, `supportedGenerationMethods` (use to detect vision support), `description`, `version`. [web:56]

---

#### ⚠️ Ollama — Two-Level Discovery

Ollama has **no official API to browse the full registry**. Use a two-level approach: [web:41]

**Level 1 — Locally installed models** (`GET /api/tags` — official):
```
GET http://ollama:11434/api/tags
```
```json
{
  "models": [
    {
      "name": "llama3.2-vision:11b",
      "size": 6654861312,
      "modified_at": "2025-04-10T10:23:11Z",
      "details": { "parameter_size": "11B", "quantization_level": "Q4_K_M" }
    }
  ]
}
```

**Level 2 — Available to download** (scrape `ollama.com/library` or use curated static list):
- **Option A (recommended):** Backend scrapes `https://ollama.com/library` on startup and caches the model list with a 24h TTL in Redis
- **Option B (simpler):** Maintain a curated `ollama-catalog.json` in the repo, update it periodically
- **Option C (community):** Use the unofficial search: `https://ollama.com/search?q={query}` — HTML scrape

```python
# Backend scrape approach (Option A)
import httpx
from bs4 import BeautifulSoup

async def scrape_ollama_library() -> list[dict]:
    resp = await httpx.AsyncClient().get("https://ollama.com/library")
    soup = BeautifulSoup(resp.text, "html.parser")
    models = []
    for link in soup.select('a[href^="/library/"]'):
        name = link["href"].split("/library/")[1].split('"')[0]
        models.append({"id": name, "source": "ollama"})
    return models
```

**For each Ollama model's tags/variants:** `https://ollama.com/library/{model_name}/tags`

---

### 17.2 Backend: Unified Model Discovery Endpoint

One endpoint that fetches from all three providers concurrently and returns a normalized list:

```python
# backend/routers/models.py (pseudo-code)

@router.get("/models/available")
async def get_all_available_models():
    """Fetch live model lists from all providers concurrently"""

    openai_task  = fetch_openai_models()   # GET /v1/models
    gemini_task  = fetch_gemini_models()   # GET /v1beta/models
    ollama_installed = fetch_ollama_installed()  # GET /api/tags
    ollama_catalog   = get_ollama_catalog()      # Redis cache or static list

    openai_models, gemini_models, installed, catalog = await asyncio.gather(
        openai_task, gemini_task, ollama_installed, ollama_catalog,
        return_exceptions=True
    )

    return {
        "openai":  normalize_openai(openai_models),
        "gemini":  normalize_gemini(gemini_models),
        "ollama": {
            "installed": installed,
            "available":  merge_with_install_status(catalog, installed)
        },
        "fetched_at": datetime.utcnow().isoformat()
    }
```

**Normalized model schema (shared across all providers):**
```typescript
interface UnifiedModel {
  id: string               // "gpt-4o" | "models/gemini-2.5-flash" | "llama3.2-vision:11b"
  displayName: string      // Human-readable name
  provider: "openai" | "gemini" | "ollama"
  supportsVision: boolean  // Can process images?
  supportsPDF: boolean     // Native PDF input?
  contextWindow: number    // Max input tokens
  maxOutput: number        // Max output tokens
  sizeGB?: number          // Ollama only — disk size
  installed?: boolean      // Ollama only — already on machine?
  isDeprecated?: boolean   // Hide old/deprecated models
  tags: string[]           // ["fast", "vision", "reasoning", "code", "embed"]
}
```

**Vision detection logic:**
```python
def detect_vision_support(model_id: str, provider: str) -> bool:
    if provider == "openai":
        VISION_MODELS = {"gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "o1", "o3"}
        return any(v in model_id for v in VISION_MODELS)
    if provider == "gemini":
        # All generateContent Gemini models support vision
        return True
    if provider == "ollama":
        VISION_KEYWORDS = {"vision", "llava", "minicpm-v", "moondream", "bakllava"}
        return any(k in model_id.lower() for k in VISION_KEYWORDS)
    return False
```

---

### 17.3 UI: Universal Model Browser

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  🧠 All Available Models                               [↻ Refresh]          │
│                                                                             │
│  [All ▾]  [🔍 Search models...]  [👁 Vision only]  [⚡ Fast]  [🆓 Free]    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ──────────── 🟢 OpenAI  (fetched live via API) ────────────               │
│                                                                             │
│  ┌────────────────────────────┐  ┌────────────────────────────┐            │
│  │ GPT-4o           👁 Vision │  │ GPT-4o mini      👁 Vision │            │
│  │ 128K ctx · 16K out         │  │ 128K ctx · 16K out         │            │
│  │ Best reasoning             │  │ Fast & affordable          │            │
│  │              [Use Model ✓] │  │              [Use Model ✓] │            │
│  └────────────────────────────┘  └────────────────────────────┘            │
│  ┌────────────────────────────┐  ┌────────────────────────────┐            │
│  │ o3-mini         🧠 Reason  │  │ gpt-4-turbo      👁 Vision │            │
│  │ 200K ctx                   │  │ 128K ctx                   │            │
│  │              [Use Model ✓] │  │              [Use Model ✓] │            │
│  └────────────────────────────┘  └────────────────────────────┘            │
│                                                                             │
│  ──────────── 🔵 Google Gemini  (fetched live via API) ─────────           │
│                                                                             │
│  ┌────────────────────────────┐  ┌────────────────────────────┐            │
│  │ Gemini 2.5 Flash  👁 📄   │  │ Gemini 2.5 Pro    👁 📄   │            │
│  │ 1M ctx · 8K out            │  │ 2M ctx · 8K out            │            │
│  │ Fast · PDF native          │  │ Best quality               │            │
│  │              [Use Model ✓] │  │              [Use Model ✓] │            │
│  └────────────────────────────┘  └────────────────────────────┘            │
│                                                                             │
│  ──────────── 🦙 Ollama  (open-source, runs locally) ───────────           │
│                                                                             │
│  ┌────────────────────────────┐  ┌────────────────────────────┐            │
│  │ llama3.2-vision  👁 ✅     │  │ mistral:7b        📝 ✅    │            │
│  │ 11B · 6.2 GB               │  │ 7B · 4.1 GB                │            │
│  │ Installed                  │  │ Installed                  │            │
│  │           [Use Model ✓]    │  │           [Use Model ✓]    │            │
│  └────────────────────────────┘  └────────────────────────────┘            │
│  ┌────────────────────────────┐  ┌────────────────────────────┐            │
│  │ gemma3:4b          📝 ⬇   │  │ llava:13b        👁 ⬇     │            │
│  │ 4B · 3.1 GB                │  │ 13B · 8.0 GB               │            │
│  │ Not installed              │  │ Not installed              │            │
│  │           [⬇ Download]     │  │           [⬇ Download]     │            │
│  └────────────────────────────┘  └────────────────────────────┘            │
│                                                                             │
│  [+ Enter any Ollama model name...]             [⬇ Pull Custom Model]      │
└─────────────────────────────────────────────────────────────────────────────┘

  Legend:  👁 Vision  📄 Native PDF  🧠 Reasoning  📝 Text  ✅ Installed  ⬇ Available
```

---

### 17.4 Model Card Design

Each model card shows the right info for its provider:

```typescript
// Pseudo-code component logic
const ModelCard = ({ model }: { model: UnifiedModel }) => (
  <div className="model-card">
    <div className="model-header">
      <ProviderLogo provider={model.provider} />
      <span className="model-name">{model.displayName}</span>
      {model.supportsVision && <Badge icon="👁" label="Vision" />}
      {model.supportsPDF    && <Badge icon="📄" label="PDF"    />}
      {model.installed      && <Badge icon="✅" label="Local"  color="green" />}
    </div>

    <div className="model-meta">
      <span>Context: {formatTokens(model.contextWindow)}</span>
      {model.sizeGB && <span>Size: {model.sizeGB} GB</span>}
    </div>

    {/* Action button — depends on provider + install state */}
    {model.provider !== "ollama" && (
      <Button onClick={() => setActiveModel(model.id)}>Use Model ✓</Button>
    )}
    {model.provider === "ollama" && model.installed && (
      <Button onClick={() => setActiveModel(model.id)}>Use Model ✓</Button>
    )}
    {model.provider === "ollama" && !model.installed && (
      <Button onClick={() => startDownload(model.id)} variant="download">
        ⬇ Download ({model.sizeGB} GB)
      </Button>
    )}
  </div>
)
```

---

### 17.5 Caching Strategy

Fetching models from APIs on every page load is wasteful. Cache aggressively:

| Source | Cache TTL | Storage | Reason |
|---|---|---|---|
| OpenAI `/v1/models` | 1 hour | Redis | Models rarely added mid-day |
| Gemini `/v1beta/models` | 1 hour | Redis | Same |
| Ollama installed (`/api/tags`) | 30 seconds | In-memory | Changes when user installs/deletes |
| Ollama library catalog | 24 hours | Redis | Only scrape once per day |

```python
# backend/services/model_cache.py (pseudo-code)
async def get_openai_models() -> list:
    cached = await redis.get("openai:models")
    if cached:
        return json.loads(cached)

    models = await fetch_openai_models_live()
    await redis.setex("openai:models", 3600, json.dumps(models))  # 1hr TTL
    return models
```

---

### 17.6 Model Switcher (Updated with Live Models)

The chat header dropdown is now populated from the live model list:

```
Active Model: [Gemini 2.5 Flash ▾]
               ─────────────────
               🟢 OpenAI
               ○ GPT-4o
               ○ GPT-4o mini
               ○ o3-mini
               ─────────────────
               🔵 Gemini
               ● Gemini 2.5 Flash  ← active
               ○ Gemini 2.5 Pro
               ○ Gemini 1.5 Flash
               ─────────────────
               🦙 Local (Ollama)
               ○ llama3.2-vision:11b  ✅
               ○ mistral:7b           ✅
               + Browse & Download More...
```

Clicking **"Browse & Download More..."** opens the full Model Browser panel (Section 17.3).

---

### 17.7 Comparison Mode — Select from Full Live List

In comparison mode, both model selectors are now dropdowns of the full unified model list (not hardcoded):

```
Compare: [GPT-4o ▾] vs [Gemini 2.5 Flash ▾]  [+ Add 3rd Model]
```

Users can compare any combination: `o3-mini` vs `gemini-2.5-pro` vs `llama3.2-vision:11b` — all from the same dynamic list.

---

### 17.8 Reference Docs (Model Discovery APIs)

| Resource | URL |
|---|---|
| OpenAI List Models API | https://developers.openai.com/api/reference/resources/models/methods/list/ |
| OpenAI All Models | https://developers.openai.com/api/docs/models/all |
| Gemini Models API | https://ai.google.dev/api/models |
| Gemini Model List Guide | https://ai.google.dev/gemini-api/docs/models |
| Ollama `/api/tags` (local list) | https://docs.ollama.com/api/tags |
| Ollama Library (browse) | https://ollama.com/library |
| Ollama GitHub Issue: list all models | https://github.com/ollama/ollama/issues/7751 |
| google-generativeai Python SDK | https://pypi.org/project/google-generativeai/ |

---

*Section 17 added: April 2026 — Universal live model discovery from all three providers*
