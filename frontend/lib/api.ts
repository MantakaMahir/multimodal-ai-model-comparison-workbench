import { BACKEND_BASE_URL } from "./app-config";
import type { UserApiKeys } from "./byok";
import { Attachment, ChatMessage, ModelSummary, Provider, ProviderResult, ThreadSummary } from "./types";

/** Build optional provider-key headers for strict BYOK requests. */
export function createProviderHeaders(apiKeys?: Partial<UserApiKeys>): HeadersInit {
  const headers: Record<string, string> = {};
  const openai = apiKeys?.openai?.trim();
  const gemini = apiKeys?.gemini?.trim();

  if (openai) {
    headers["X-OpenAI-API-Key"] = openai;
  }

  if (gemini) {
    headers["X-Gemini-API-Key"] = gemini;
  }

  return headers;
}

/** Fetch the unified model catalog using the current BYOK headers. */
export async function fetchModels(apiKeys?: Partial<UserApiKeys>): Promise<ModelSummary[]> {
  const response = await fetch(`${BACKEND_BASE_URL}/api/models/available`, {
    cache: "no-store",
    headers: createProviderHeaders(apiKeys),
  });
  if (!response.ok) {
    throw new Error("Failed to fetch models");
  }
  const data = await response.json();
  return data.models || [];
}

/** Fetch saved thread metadata for the sidebar thread list. */
export async function fetchThreads(): Promise<ThreadSummary[]> {
  const response = await fetch(`${BACKEND_BASE_URL}/api/threads`, { cache: "no-store" });
  if (!response.ok) {
    return [];
  }
  const data = await response.json();
  return data.threads || [];
}

/** Fetch all messages for a specific persisted thread. */
export async function fetchThreadMessages(threadId: string): Promise<ChatMessage[]> {
  const response = await fetch(`${BACKEND_BASE_URL}/api/threads/${threadId}`, { cache: "no-store" });
  if (!response.ok) {
    return [];
  }
  const data = await response.json();
  return data.messages || [];
}

/** Normalize file payloads before they are sent to the chat endpoint. */
export async function uploadFiles(files: Attachment[]): Promise<Attachment[]> {
  const response = await fetch(`${BACKEND_BASE_URL}/api/upload`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ files })
  });
  if (!response.ok) {
    throw new Error("File upload processing failed");
  }
  const data = await response.json();
  return data.files || [];
}

/** Execute compare mode with exactly two selected models. */
export async function runCompare(params: {
  threadId: string;
  models: string[];
  modelProviders: Record<string, Provider>;
  compareGroupId: string;
  message: string;
  attachments: Attachment[];
  apiKeys?: Partial<UserApiKeys>;
}): Promise<ProviderResult[]> {
  const response = await fetch(`${BACKEND_BASE_URL}/api/compare`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...createProviderHeaders(params.apiKeys),
    },
    body: JSON.stringify({
      thread_id: params.threadId,
      models: params.models,
      model_providers: params.modelProviders,
      compare_group_id: params.compareGroupId,
      message: params.message,
      attachments: params.attachments
    })
  });

  if (!response.ok) {
    throw new Error("Comparison request failed");
  }

  const data = await response.json();
  return data.results || [];
}

/** Delete a saved thread by identifier. */
export async function deleteThread(threadId: string): Promise<void> {
  const response = await fetch(`${BACKEND_BASE_URL}/api/threads/${threadId}`, { method: "DELETE" });
  if (!response.ok) {
    throw new Error("This chat could not be deleted.");
  }
}
