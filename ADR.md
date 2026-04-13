# Architectural Decision Record

## Project
Multimodal AI Model Comparison Workbench

## Status
Accepted

## Context
This portfolio project needs to demonstrate strong AI engineering judgment in three areas:

1. Safe public-repo handling of third-party model providers.
2. Clear separation between provider interaction, prompt assembly, and UI orchestration.
3. Fast local iteration without introducing unnecessary infrastructure for a demo-ready system.

## Decision 1: Strict BYOK For Cloud Providers

### Decision
OpenAI and Gemini requests are strictly request-scoped. The server does not use provider keys from environment variables at runtime.

### Why
- Public portfolio repos should not encourage server-held personal API keys.
- Strict BYOK makes the trust boundary obvious to reviewers.
- It prevents accidental fallback to hidden credentials during demos.

### Tradeoffs
- Users must paste keys before cloud models appear.
- Session refresh clears keys by design.

## Decision 2: FastAPI Backend + Next.js App Router Frontend

### Decision
Use FastAPI for provider orchestration and Next.js App Router for the interactive workbench UI.

### Why
- FastAPI keeps typed request/response handling simple for provider fan-out.
- Next.js App Router makes initial server bootstrapping straightforward.
- The split mirrors common production full-stack AI application boundaries.

### Tradeoffs
- Cross-runtime coordination is more complex than a single-process app.
- Streaming behavior requires a proxy route in the frontend.

## Decision 3: SSE Streaming Instead Of Polling

### Decision
Single-model responses stream over server-sent events from FastAPI through a Next.js proxy route.

### Why
- SSE is lightweight for one-way token delivery.
- It keeps the client implementation simpler than WebSockets.
- It surfaces time-to-first-token and total latency directly in the transcript UI.

### Tradeoffs
- Error handling must preserve open streams carefully.
- Compare mode currently returns batched results rather than token-streaming both providers.

## Decision 4: File-Based Thread Persistence For Local Development

### Decision
Persist threads as JSON files under `backend/data/threads/`.

### Why
- Zero external infra for local setup.
- Easy to inspect during demos and debugging.
- Good enough for a portfolio workbench focused on model orchestration, not production tenancy.

### Tradeoffs
- Not suitable for concurrent multi-user production workloads.
- Requires explicit thread-id validation and atomic writes.

## Decision 5: Externalized Prompt Templates

### Decision
Keep prompt scaffolding in `/prompts` and render it through a prompt builder service.

### Why
- Reduces hidden prompt drift across routes.
- Makes prompt review visible in the repository.
- Better reflects production prompt-management discipline.

### Tradeoffs
- Adds a small amount of file-loading infrastructure.
- Prompt changes are no longer colocated with route handlers.

## Deferred Items

- [TODO: Needs Review] Full move into a monorepo-wide `src/` layout.
  Reason: Next.js App Router and FastAPI import paths are currently stable; a physical move would create broad path churn without improving runtime quality.
- [TODO: Needs Review] Replace JSON thread storage with a real database.
  Reason: Valuable for multi-user scale, but unnecessary for the portfolio use case this repo targets today.
