# Multimodal AI Model Comparison Workbench

Compare OpenAI, Gemini, and Ollama models side by side with multimodal inputs, strict BYOK security, and streaming developer observability.

## TL;DR

- Full-stack AI workbench for single-model chat, two-model compare mode, and multimodal file inputs.
- Built with FastAPI, Next.js App Router, SSE streaming, and strict bring-your-own-key cloud access.
- Current local verification: home route builds at `44.7 kB` with `150 kB` first-load JS, and sampled Gemini/Gemma replies surface ~`900 ms` TTFT in the UI.

## Architecture Overview

```mermaid
flowchart LR
    U["User Browser"] --> N["Next.js Frontend"]
    N -->|SSE proxy| C["Next.js API Route /api/chat"]
    N -->|REST| B["FastAPI Backend"]
    C --> B

    B --> PB["Prompt Builder"]
    B --> MM["Multimodal Processor"]
    B --> RAG["Attachment Context Retriever"]
    B --> TM["Thread Memory Manager"]

    B --> OAI["OpenAI Adapter"]
    B --> GEM["Gemini Adapter"]
    B --> OLL["Ollama Adapter"]

    OAI --> OpenAI[("OpenAI API")]
    GEM --> Gemini[("Gemini API")]
    OLL --> Ollama[("Local Ollama")]

    TM --> FS[("JSON Thread Store")]
    PB --> P["prompts/*.txt"]
```

## Technical Stack

| Component | Technology | Why This Choice |
|---|---|---|
| Frontend UI | Next.js 15 App Router + React 18 + TypeScript | Good server/client split, typed UI state, simple local deployment story |
| Backend API | FastAPI + Pydantic v2 | Strong request validation, concise typed endpoints, good async ergonomics |
| Provider HTTP Layer | httpx | Async-friendly, explicit timeout handling, easy provider-specific adapters |
| Local Model Runtime | Ollama | Demonstrates hybrid local + hosted model orchestration |
| Multimodal Processing | Pillow + pypdf | Lightweight image normalization and PDF text extraction without heavy dependencies |
| Persistence | Local JSON thread store | Zero-infra local development, easy debugging, inspectable artifacts |
| Streaming Transport | SSE | Lower complexity than WebSockets for one-way token delivery |

## Key Technical Decisions

### 1. Strict BYOK instead of server-side provider secrets
OpenAI and Gemini models only appear when the browser provides request-scoped keys. This keeps the public repo safer, makes the trust boundary explicit, and avoids hidden “works on my machine” credential fallbacks.

### 2. Externalized prompt scaffolding
Prompt assembly moved into `/prompts` plus `backend/services/prompt_builder.py`. That keeps prompt wording reviewable and separate from transport logic, which is a more production-minded pattern than burying prompt strings inside route handlers.

### 3. Provider adapters behind a router layer
Provider-specific request formatting lives in dedicated adapters, while `model_router.py` owns routing, latency tracking, token estimation, and user-safe error shaping. That keeps provider churn isolated and makes compare mode easier to extend.

### 4. Server-bootstrapped initial thread load
The frontend preloads the first thread and its messages on the server so the initial screen does not wait on an extra client fetch after hydration. It is a small but meaningful waterfall elimination for a chat-first UX.

### 5. Local file persistence for the portfolio stage
Thread history uses atomic JSON writes with validated thread IDs. This is intentionally simple: enough to show engineering hygiene without pretending the project already solves multi-tenant production storage.

## Setup & Installation

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd "Multimodal AI Chatbot"
```

### 2. Create local environment config

```bash
copy .env.example .env
```

`.env.example` only contains non-secret runtime configuration. Cloud provider keys are **not** loaded from `.env` at runtime.

### 3. Start the backend

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```

### 4. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

### 5. Open the app

- Frontend: `http://localhost:3000`
- Backend health: `http://localhost:8000/health`

### 6. Add provider keys in the UI

Use the lower-left sidebar BYOK section:

- OpenAI API key
- Gemini API key

Keys are stored in `sessionStorage` only for the active browser tab session.

## Usage

### Primary workflow

1. Open the app.
2. Add an OpenAI or Gemini key in the sidebar if you want hosted models.
3. Optionally pull an Ollama model locally.
4. Ask a question or attach an image, PDF, or text file.
5. Toggle compare mode to evaluate two models side by side.

### Example backend usage

```bash
curl -N http://localhost:8000/api/chat \
  -H "Content-Type: application/json" \
  -H "X-Gemini-API-Key: <your-gemini-key>" \
  -d "{\"thread_id\":\"demo-thread\",\"model\":\"gemma-3-1b-it\",\"provider\":\"gemini\",\"message\":\"Summarize the attached document in 3 bullets.\",\"attachments\":[]}"
```

## Results & Metrics

These are current engineering metrics from local verification, not benchmark claims:

- Frontend bundle: `/` route builds at `44.7 kB`, with `150 kB` first-load JS.
- Streaming telemetry: sampled local Gemini/Gemma requests surface around `900 ms` TTFT and about `1.7 s` total latency in the transcript metrics UI.
- Security posture: without BYOK headers, `/api/models/available` returns only Ollama models, meaning `0` hosted-provider models are exposed by default.
- UX optimization: initial page bootstrapping removes one extra client fetch for the first thread load.

## Limitations & Future Work

- Compare mode is intentionally capped at exactly two models for clarity and layout quality.
- Thread persistence is file-based, so it is not intended for multi-user production deployment.
- Ollama library search currently relies on lightweight HTML parsing of the public Ollama site.
- File-size policy is not yet enforced server-side.
  `[TODO: Needs Review]` This should be introduced alongside explicit product limits so it does not silently change current upload behavior.
- A full move to a monorepo-wide `src/` layout was intentionally deferred.
  `[TODO: Needs Review]` The current Next.js + FastAPI import graph is stable; a large path rewrite would add churn without improving runtime quality.

## Project Structure

```text
.
|-- ADR.md
|-- README.md
|-- prompts/
|   |-- attachment_image.txt
|   |-- attachment_pdf.txt
|   |-- attachment_text.txt
|   |-- provider_context.txt
|   `-- retrieved_context.txt
|-- backend/
|   |-- adapters/
|   |-- config/
|   |-- data/
|   |-- models/
|   |-- routers/
|   |-- services/
|   `-- utils/
|-- frontend/
|   |-- app/
|   |-- components/
|   `-- lib/
|-- nginx/
`-- tests/
```
