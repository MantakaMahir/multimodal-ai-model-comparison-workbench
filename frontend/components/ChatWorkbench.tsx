"use client";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import ChatInput from "@/components/ChatInput";
import ChatThread from "@/components/ChatThread";
import { APP_DESCRIPTION, BACKEND_BASE_URL, WORKBENCH_TITLE } from "@/lib/app-config";
import { createProviderHeaders, deleteThread, fetchModels, fetchThreadMessages, runCompare, uploadFiles } from "@/lib/api";
import { loadSessionApiKeys, persistSessionApiKeys, UserApiKeys } from "@/lib/byok";
import { Attachment, ChatMessage, MessageMetrics, ModelSummary, Provider, StreamDebugInfo, ThreadSummary } from "@/lib/types";
import { createThreadId, exportAsJson, exportAsMarkdown, formatRelativeTime, toMarkdown } from "@/lib/utils";

interface Props {
  initialModels: ModelSummary[];
  initialThreads: ThreadSummary[];
  initialThreadId: string;
  initialMessages: ChatMessage[];
}

interface Notice {
  kind: "error" | "info";
  text: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function isRunnableModel(model: ModelSummary) {
  return model.provider !== "ollama" || model.installed;
}

function getDefaultCompareModels(models: ModelSummary[]) {
  const runnableModels = models.filter(isRunnableModel);
  const defaults = runnableModels
    .map((model) => model.id)
    .filter((modelId) => modelId === "gpt-4o" || modelId === "gemini-2.5-flash");

  return defaults.length >= 2
    ? defaults.slice(0, 2)
    : runnableModels.slice(0, 2).map((model) => model.id);
}

function toThreadTitle(message: string) {
  const firstLine = message.split("\n")[0]?.trim() || "Untitled chat";
  return firstLine.slice(0, 42);
}

function safeNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeMetrics(raw: unknown): MessageMetrics | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  const source = raw as Record<string, unknown>;
  return {
    ttft_ms: safeNumber(source.ttft_ms),
    total_latency_ms: safeNumber(source.total_latency_ms),
    input_tokens: safeNumber(source.input_tokens),
    output_tokens: safeNumber(source.output_tokens),
    estimated_cost_usd: safeNumber(source.estimated_cost_usd),
  };
}

function toErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

async function readEventStream(stream: ReadableStream<Uint8Array>, onData: (payload: string) => void) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: !done });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? "";

      for (const event of events) {
        for (const line of event.split(/\r?\n/)) {
          if (!line.startsWith("data:")) {
            continue;
          }
          const payload = line.slice(5).trim();
          if (payload) {
            onData(payload);
          }
        }
      }
    }

    if (done) {
      break;
    }
  }

  if (buffer.trim()) {
    for (const line of buffer.split(/\r?\n/)) {
      if (!line.startsWith("data:")) {
        continue;
      }
      const payload = line.slice(5).trim();
      if (payload) {
        onData(payload);
      }
    }
  }
}

/** Main client-side chat workspace coordinating threads, compare mode, and BYOK state. */
export default function ChatWorkbench({ initialModels, initialThreads, initialThreadId, initialMessages }: Props) {
  const [models, setModels] = useState<ModelSummary[]>(initialModels);
  const [threads, setThreads] = useState<ThreadSummary[]>(initialThreads);
  const [threadId, setThreadId] = useState<string>(initialThreadId || initialThreads[0]?.id || "");
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [activeModel, setActiveModel] = useState<string>(initialModels.find(isRunnableModel)?.id || "");
  const [compareMode, setCompareMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [ollamaQuery, setOllamaQuery] = useState("");
  const [ollamaLibraryResults, setOllamaLibraryResults] = useState<ModelSummary[]>([]);
  const [ollamaSearching, setOllamaSearching] = useState(false);
  const [pullingModel, setPullingModel] = useState("");
  const [pullStatus, setPullStatus] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [compareSelectedModels, setCompareSelectedModels] = useState<string[]>(() => getDefaultCompareModels(initialModels));
  const [apiKeys, setApiKeys] = useState<UserApiKeys>({ openai: "", gemini: "" });
  const threadLoadRequestRef = useRef(0);

  const activeModelDetails = useMemo(() => models.find((model) => model.id === activeModel), [models, activeModel]);
  const activeModelProvider = activeModelDetails?.provider;
  const supportsVision = !!activeModelDetails?.supports_vision;
  const selectableModels = useMemo(() => models.filter(isRunnableModel), [models]);
  const selectableModelIds = useMemo(() => new Set(selectableModels.map((model) => model.id)), [selectableModels]);
  const selectableModelProviders = useMemo(
    () => new Map(selectableModels.map((model) => [model.id, model.provider] as const)),
    [selectableModels],
  );
  const compareModels = useMemo(
    () => compareSelectedModels.filter((modelId) => selectableModelIds.has(modelId)),
    [compareSelectedModels, selectableModelIds],
  );
  const hasMessages = messages.length > 0;

  const ensureThreadId = useCallback(() => {
    if (threadId) {
      return threadId;
    }

    const id = createThreadId();
    setThreadId(id);
    return id;
  }, [threadId]);

  const refreshModels = useCallback(async (overrideApiKeys?: Partial<UserApiKeys>) => {
    const latest = await fetchModels(overrideApiKeys ?? apiKeys).catch(() => []);
    if (Array.isArray(latest)) {
      setModels(latest);
    }
  }, [apiKeys]);

  useEffect(() => {
    const storedKeys = loadSessionApiKeys();
    setApiKeys(storedKeys);

    if (storedKeys.openai || storedKeys.gemini) {
      void fetchModels(storedKeys)
        .then((latest) => {
          setModels(latest);
        })
        .catch(() => {
          // Ignore hydration-time key refresh errors.
        });
    }
  }, []);

  const moveThreadToTop = useCallback((targetThreadId: string, message: string, delta: number, updatedAt: string) => {
    setThreads((previous) => {
      const existing = previous.find((thread) => thread.id === targetThreadId);
      const nextThread: ThreadSummary = existing
        ? {
            ...existing,
            message_count: existing.message_count + delta,
            updated_at: updatedAt,
          }
        : {
            id: targetThreadId,
            title: toThreadTitle(message),
            message_count: delta,
            updated_at: updatedAt,
          };

      return [nextThread, ...previous.filter((thread) => thread.id !== targetThreadId)];
    });
  }, []);

  const loadThread = useCallback(async (targetThreadId: string) => {
    setThreadId(targetThreadId);
    setNotice(null);
    const requestId = threadLoadRequestRef.current + 1;
    threadLoadRequestRef.current = requestId;

    try {
      const loaded = await fetchThreadMessages(targetThreadId);
      if (threadLoadRequestRef.current === requestId) {
        startTransition(() => {
          setMessages(loaded);
        });
      }
    } catch {
      if (threadLoadRequestRef.current === requestId) {
        setNotice({ kind: "error", text: "This chat could not be loaded right now." });
      }
    }
  }, []);

  useEffect(() => {
    const query = ollamaQuery.trim();
    if (!query) {
      setOllamaLibraryResults([]);
      setOllamaSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setOllamaSearching(true);
      try {
        const response = await fetch(`${BACKEND_BASE_URL}/api/ollama/library?q=${encodeURIComponent(query)}&limit=12`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error("Library search failed");
        }
        const data = await response.json();
        setOllamaLibraryResults(data.models || []);
      } catch {
        if (!controller.signal.aborted) {
          setOllamaLibraryResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setOllamaSearching(false);
        }
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ollamaQuery]);

  useEffect(() => {
    if (activeModel && selectableModelIds.has(activeModel)) {
      return;
    }
    const fallback = selectableModels[0]?.id;
    if (fallback) {
      setActiveModel(fallback);
    }
  }, [activeModel, selectableModelIds, selectableModels]);

  useEffect(() => {
    setCompareSelectedModels((previous) => {
      const kept = previous.filter((id) => selectableModelIds.has(id));
      if (kept.length >= 2) {
        return kept.slice(0, 2);
      }

      const next = [...kept];
      if (activeModel && selectableModelIds.has(activeModel) && !next.includes(activeModel)) {
        next.push(activeModel);
      }

      for (const model of selectableModels) {
        if (next.length >= 2) {
          break;
        }
        if (!next.includes(model.id)) {
          next.push(model.id);
        }
      }

      if (next.length) {
        return next.slice(0, 2);
      }

      return [];
    });
  }, [activeModel, selectableModelIds, selectableModels]);

  useEffect(() => {
    if (!sidebarOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSidebarOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sidebarOpen]);

  const submitSingle = useCallback(async (message: string, attachments: Attachment[]) => {
    setBusy(true);
    setNotice(null);
    threadLoadRequestRef.current += 1;

    let optimisticAssistantId = "";
    let aggregated = "";
    let firstTokenAtMs: number | undefined;
    let chunkCount = 0;
    let metrics: MessageMetrics | undefined;
    const startedAt = nowIso();
    const streamStart = Date.now();

    try {
      const currentThreadId = ensureThreadId();
      const normalized = await uploadFiles(attachments);
      const optimisticUserId = createThreadId();
      optimisticAssistantId = createThreadId();
      const optimisticUser: ChatMessage = {
        id: optimisticUserId,
        role: "user",
        content: message,
        created_at: startedAt,
        attachments: normalized,
      };
      const optimisticAssistant: ChatMessage = {
        id: optimisticAssistantId,
        role: "assistant",
        content: "",
        created_at: startedAt,
        model: activeModel,
        is_streaming: true,
        stream_debug: {
          started_at: startedAt,
          chunk_count: 0,
          characters: 0,
        },
      };

      setMessages((previous) => [...previous, optimisticUser, optimisticAssistant]);

      const response = await fetch(`/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...createProviderHeaders(apiKeys),
        },
        body: JSON.stringify({
          thread_id: currentThreadId,
          model: activeModel,
          provider: activeModelProvider,
          message,
          attachments: normalized,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error("The response stream did not start. Please try again.");
      }

      let framePending = false;
      const flushAssistant = () => {
        framePending = false;
        startTransition(() => {
          setMessages((previous) => previous.map((item) => {
            if (item.id !== optimisticAssistantId || item.content === aggregated) {
              return item;
            }

            return {
              ...item,
              content: aggregated,
              stream_debug: {
                ...item.stream_debug,
                chunk_count: chunkCount,
                characters: aggregated.length,
                first_token_at_ms: firstTokenAtMs,
              },
            };
          }));
        });
      };

      const scheduleFlush = () => {
        if (framePending) {
          return;
        }
        framePending = true;
        if (typeof window !== "undefined" && "requestAnimationFrame" in window) {
          window.requestAnimationFrame(flushAssistant);
          return;
        }
        setTimeout(flushAssistant, 16);
      };

      await readEventStream(response.body, (payload) => {
        if (payload === "[DONE]") {
          return;
        }

        try {
          const parsed = JSON.parse(payload);
          if (typeof parsed.token === "string") {
            chunkCount += 1;
            if (firstTokenAtMs === undefined) {
              firstTokenAtMs = Date.now() - streamStart;
            }
            aggregated += parsed.token;
            scheduleFlush();
          }

          const maybeMetrics = normalizeMetrics(parsed.metrics);
          if (maybeMetrics) {
            metrics = maybeMetrics;
          }
        } catch {
          // Ignore malformed chunks.
        }
      });

      if (framePending) {
        flushAssistant();
      }

      const completedAt = nowIso();
      const debug: StreamDebugInfo = {
        started_at: startedAt,
        completed_at: completedAt,
        first_token_at_ms: firstTokenAtMs,
        chunk_count: chunkCount,
        characters: aggregated.length,
      };

      startTransition(() => {
        setMessages((previous) => previous.map((item) => {
          if (item.id !== optimisticAssistantId) {
            return item;
          }

          return {
            ...item,
            content: aggregated,
            metrics,
            is_streaming: false,
            stream_debug: {
              ...item.stream_debug,
              ...debug,
            },
            created_at: completedAt,
          };
        }));
      });

      moveThreadToTop(currentThreadId, message, 2, completedAt);
    } catch (error) {
      const errorMessage = toErrorMessage(error, "The reply could not be completed. Please try again.");
      setNotice({ kind: "error", text: errorMessage });

      if (optimisticAssistantId) {
        const completedAt = nowIso();
        startTransition(() => {
          setMessages((previous) => previous.map((item) => {
            if (item.id !== optimisticAssistantId) {
              return item;
            }

            return {
              ...item,
              content: aggregated || errorMessage,
              is_streaming: false,
              created_at: completedAt,
              stream_debug: {
                ...item.stream_debug,
                completed_at: completedAt,
                first_token_at_ms: firstTokenAtMs,
                chunk_count: chunkCount,
                characters: aggregated.length,
              },
            };
          }));
        });
      }
    } finally {
      setBusy(false);
    }
  }, [activeModel, activeModelProvider, apiKeys, ensureThreadId, moveThreadToTop]);

  const submitCompare = useCallback(async (message: string, attachments: Attachment[]) => {
    setBusy(true);
    setNotice(null);
    threadLoadRequestRef.current += 1;
    const startedAt = nowIso();
    const pendingAssistantIds = new Map<string, string>();

    try {
      const currentThreadId = ensureThreadId();
      const targetModels = compareModels.length ? compareModels : [activeModel].filter(Boolean);
      if (targetModels.length !== 2) {
        setNotice({ kind: "error", text: "Select exactly 2 models to compare." });
        return;
      }

      const compareGroupId = createThreadId();
      const modelProviders = targetModels.reduce<Record<string, Provider>>((accumulator, modelId) => {
        const provider = selectableModelProviders.get(modelId);
        if (provider) {
          accumulator[modelId] = provider;
        }
        return accumulator;
      }, {});
      const normalized = await uploadFiles(attachments);

      for (const modelId of targetModels) {
        pendingAssistantIds.set(modelId, createThreadId());
      }

      setMessages((previous) => [
        ...previous,
        {
          id: createThreadId(),
          role: "user",
          content: message,
          created_at: startedAt,
          attachments: normalized,
        },
        ...targetModels.map((modelId) => ({
          id: pendingAssistantIds.get(modelId) || createThreadId(),
          role: "assistant" as const,
          content: "",
          model: modelId,
          compare_group_id: compareGroupId,
          created_at: startedAt,
          is_streaming: true,
          stream_debug: {
            started_at: startedAt,
            chunk_count: 0,
            characters: 0,
          },
        })),
      ]);

      const results = await runCompare({
        threadId: currentThreadId,
        models: targetModels,
        modelProviders,
        compareGroupId,
        message,
        attachments: normalized,
        apiKeys,
      });
      const completedAt = nowIso();

      startTransition(() => {
        setMessages((previous) => previous.map((item) => {
          if (item.role !== "assistant" || item.compare_group_id !== compareGroupId || !item.model) {
            return item;
          }

          const result = results.find((entry) => entry.model === item.model);
          if (!result) {
            return {
              ...item,
              content: "No response returned.",
              created_at: completedAt,
              is_streaming: false,
            };
          }

          return {
            ...item,
            content: result.content,
            created_at: completedAt,
            metrics: result.metrics,
            is_streaming: false,
            stream_debug: {
              ...item.stream_debug,
              completed_at: completedAt,
              characters: result.content.length,
            },
          };
        }));
      });

      moveThreadToTop(currentThreadId, message, 1 + results.length, completedAt);
    } catch (error) {
      const errorMessage = toErrorMessage(error, "The comparison request failed. Please try again.");
      const pendingIds = new Set(pendingAssistantIds.values());
      setNotice({ kind: "error", text: errorMessage });
      setMessages((previous) => [
        ...previous.filter((item) => !pendingIds.has(item.id)),
        {
          id: createThreadId(),
          role: "assistant",
          content: errorMessage,
          created_at: nowIso(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  }, [activeModel, apiKeys, compareModels, ensureThreadId, moveThreadToTop, selectableModelProviders]);

  const handleSubmit = useCallback(async (message: string, attachments: Attachment[]) => {
    if (compareMode) {
      await submitCompare(message, attachments);
      return;
    }

    await submitSingle(message, attachments);
  }, [compareMode, submitCompare, submitSingle]);

  async function pullOllamaModel(modelId: string) {
    setPullingModel(modelId);
    setPullStatus(`Pulling ${modelId}...`);

    try {
      const response = await fetch(`${BACKEND_BASE_URL}/api/ollama/pull`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: modelId }),
      });

      if (!response.ok || !response.body) {
        throw new Error("Failed to start pull");
      }

      await readEventStream(response.body, (payload) => {
        try {
          const parsed = JSON.parse(payload);
          const status = typeof parsed.status === "string" ? parsed.status : "working";
          if (status === "done") {
            setPullStatus(`Installed ${modelId}`);
            return;
          }
          setPullStatus(`${modelId}: ${status}`);
        } catch {
          setPullStatus(payload);
        }
      });

      await refreshModels();
    } catch {
      setPullStatus(`Pull failed for ${modelId}`);
    } finally {
      setPullingModel("");
    }
  }

  const toggleCompareModel = useCallback((modelId: string) => {
    setCompareSelectedModels((previous) => {
      if (previous.includes(modelId)) {
        if (previous.length <= 2) {
          return previous;
        }
        return previous.filter((id) => id !== modelId);
      }

      if (previous.length < 2) {
        return [...previous, modelId];
      }

      return [previous[1], modelId];
    });
  }, []);

  const createNewThread = useCallback(() => {
    threadLoadRequestRef.current += 1;
    const id = createThreadId();
    setThreadId(id);
    setMessages([]);
    setNotice(null);
    setSidebarOpen(false);
  }, []);

  const deleteSavedThread = useCallback(async (targetThreadId: string) => {
    const targetThread = threads.find((thread) => thread.id === targetThreadId);
    const threadLabel = targetThread?.title || "this chat";

    if (typeof window !== "undefined" && !window.confirm(`Delete \"${threadLabel}\"?`)) {
      return;
    }

    try {
      await deleteThread(targetThreadId);

      const remainingThreads = threads.filter((thread) => thread.id !== targetThreadId);
      setThreads(remainingThreads);

      if (threadId !== targetThreadId) {
        return;
      }

      threadLoadRequestRef.current += 1;
      const nextThread = remainingThreads[0];
      if (!nextThread) {
        const draftId = createThreadId();
        setThreadId(draftId);
        setMessages([]);
        setNotice(null);
        return;
      }

      setMessages([]);
      setNotice(null);
      await loadThread(nextThread.id);
    } catch (error) {
      setNotice({ kind: "error", text: toErrorMessage(error, "This chat could not be deleted.") });
    }
  }, [loadThread, threadId, threads]);

  const toggleCompareMode = useCallback(() => {
    setCompareMode((previous) => !previous);
  }, []);

  const exportJson = useCallback(() => {
    exportAsJson(`thread-${threadId || "draft"}.json`, messages);
  }, [threadId, messages]);

  const exportMarkdown = useCallback(() => {
    exportAsMarkdown(`thread-${threadId || "draft"}.md`, toMarkdown(messages));
  }, [threadId, messages]);

  const saveUserApiKeys = useCallback(async () => {
    const nextKeys = {
      openai: apiKeys.openai.trim(),
      gemini: apiKeys.gemini.trim(),
    };

    setApiKeys(nextKeys);
    persistSessionApiKeys(nextKeys);
    await refreshModels(nextKeys);
    setNotice({ kind: "info", text: "API keys saved for this browser tab session." });
  }, [apiKeys, refreshModels]);

  const clearUserApiKeys = useCallback(async () => {
    const nextKeys = { openai: "", gemini: "" };
    setApiKeys(nextKeys);
    persistSessionApiKeys(nextKeys);
    await refreshModels(nextKeys);
    setNotice({ kind: "info", text: "Stored API keys cleared for this browser tab session." });
  }, [refreshModels]);

  return (
    <div className={`chatgpt-shell ${sidebarOpen ? "sidebar-open" : ""}`}>
      <aside className="chatgpt-sidebar">
        <div className="sidebar-head">
          <button className="sidebar-new-chat" onClick={createNewThread}>+ New chat</button>
          <button className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close chat list">
            x
          </button>
        </div>

        <div className="sidebar-section-head">Chats {threads.length ? `(${threads.length})` : ""}</div>
        <div className="sidebar-thread-list">
          {threads.map((thread) => (
            <div
              key={thread.id}
              className={`sidebar-thread-card ${thread.id === threadId ? "active" : ""}`}
            >
              <button
                type="button"
                className="sidebar-thread-btn"
                onClick={() => {
                  void loadThread(thread.id);
                  setSidebarOpen(false);
                }}
                aria-current={thread.id === threadId ? "page" : undefined}
              >
                <span className="sidebar-thread-title">{thread.title || "Untitled chat"}</span>
                <span className="sidebar-thread-meta">
                  {thread.message_count} message{thread.message_count === 1 ? "" : "s"} · {formatRelativeTime(thread.updated_at)}
                </span>
              </button>
              <button
                type="button"
                className="sidebar-thread-delete"
                aria-label={`Delete ${thread.title || "chat"}`}
                title="Delete chat"
                onClick={() => void deleteSavedThread(thread.id)}
              >
                x
              </button>
            </div>
          ))}
          {!threads.length && <p className="sidebar-empty">No chats yet</p>}
        </div>

        <div className="sidebar-ollama-block">
          <p className="sidebar-section-head">Ollama Library</p>
          <input
            className="sidebar-search-input"
            type="text"
            placeholder="Search open-source models"
            value={ollamaQuery}
            onChange={(event) => setOllamaQuery(event.target.value)}
          />
          <a className="sidebar-link" href="https://ollama.com/library" target="_blank" rel="noreferrer">
            Browse full global list
          </a>
          {ollamaSearching && <p className="sidebar-search-meta">Searching...</p>}
          {!!ollamaLibraryResults.length && (
            <div className="sidebar-ollama-results">
              {ollamaLibraryResults.map((model) => (
                <div key={model.id} className="sidebar-ollama-row">
                  <div className="sidebar-ollama-text">
                    <span className="sidebar-ollama-title">{model.label || model.id}</span>
                    <small>{model.id}</small>
                  </div>
                  <button
                    className="sidebar-mini-btn"
                    disabled={!!pullingModel || !!model.installed}
                    onClick={() => void pullOllamaModel(model.id)}
                  >
                    {model.installed ? "Installed" : pullingModel === model.id ? "Pulling..." : "Pull"}
                  </button>
                </div>
              ))}
            </div>
          )}
          {pullStatus && <p className="sidebar-search-meta">{pullStatus}</p>}
        </div>

        <div className="sidebar-key-block">
          <p className="sidebar-section-head">Bring Your Own Keys</p>
          <input
            className="sidebar-key-input"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="OpenAI API key"
            value={apiKeys.openai}
            onChange={(event) => setApiKeys((previous) => ({ ...previous, openai: event.target.value }))}
          />
          <input
            className="sidebar-key-input"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="Gemini API key"
            value={apiKeys.gemini}
            onChange={(event) => setApiKeys((previous) => ({ ...previous, gemini: event.target.value }))}
          />
          <p className="sidebar-key-note">Saved only for this tab session. No server-side fallback keys are used.</p>
          <div className="sidebar-key-actions">
            <button className="sidebar-mini-btn" type="button" onClick={() => void saveUserApiKeys()}>
              Use keys
            </button>
            <button
              className="sidebar-mini-btn"
              type="button"
              onClick={() => void clearUserApiKeys()}
              disabled={!apiKeys.openai && !apiKeys.gemini}
            >
              Clear
            </button>
          </div>
        </div>

        <div className="sidebar-actions">
          <button className="sidebar-action-btn" onClick={exportJson} disabled={!hasMessages}>
            Export JSON
          </button>
          <button className="sidebar-action-btn" onClick={exportMarkdown} disabled={!hasMessages}>
            Export Markdown
          </button>
        </div>
      </aside>

      <main className="chatgpt-main">
        <header className="chatgpt-topbar">
          <div className="topbar-left">
            <button className="sidebar-toggle" onClick={() => setSidebarOpen(true)} aria-label="Open chat list">
              Chats
            </button>
            <div className="topbar-copy">
              <h1>{WORKBENCH_TITLE}</h1>
              <p>{selectableModels.length ? `${selectableModels.length} models ready` : APP_DESCRIPTION}</p>
            </div>
          </div>
          <div className="topbar-pill">{compareMode ? `Compare mode · ${compareModels.length}` : (activeModelDetails?.label || activeModel)}</div>
        </header>

        {notice && (
          <div className={`notice-banner ${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>
            <span>{notice.text}</span>
            <button type="button" className="notice-close" onClick={() => setNotice(null)} aria-label="Dismiss notice">
              Close
            </button>
          </div>
        )}

        <ChatThread messages={messages} hasModels={selectableModels.length > 0} />

        <div className="chatgpt-composer-wrap">
          <ChatInput
            disabled={busy || selectableModels.length === 0}
            supportsVision={supportsVision}
            activeModel={activeModel}
            compareMode={compareMode}
            compareSelectedModels={compareModels}
            modelOptions={selectableModels}
            onModelSelect={setActiveModel}
            onToggleCompareModel={toggleCompareModel}
            onToggleCompareMode={toggleCompareMode}
            onSubmit={handleSubmit}
          />
        </div>
      </main>

      <button className="sidebar-backdrop" aria-label="Close chat list overlay" onClick={() => setSidebarOpen(false)} />
    </div>
  );
}
