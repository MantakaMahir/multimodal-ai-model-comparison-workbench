export type Provider = "openai" | "gemini" | "ollama";

export type AttachmentKind = "image" | "pdf" | "text";

export interface MessageMetrics {
  ttft_ms: number;
  total_latency_ms: number;
  input_tokens: number;
  output_tokens: number;
  estimated_cost_usd: number;
}

export interface StreamDebugInfo {
  started_at?: string;
  completed_at?: string;
  first_token_at_ms?: number;
  chunk_count?: number;
  characters?: number;
}

export interface Attachment {
  id: string;
  name: string;
  mime_type: string;
  kind: AttachmentKind;
  base64_data?: string;
  text_content?: string;
  size?: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  created_at: string;
  model?: string;
  compare_group_id?: string;
  attachments?: Attachment[];
  metrics?: MessageMetrics;
  stream_debug?: StreamDebugInfo;
  is_streaming?: boolean;
}

export interface ModelSummary {
  id: string;
  label: string;
  provider: Provider;
  installed: boolean;
  supports_vision?: boolean;
  supports_documents?: boolean;
  description?: string;
}

export interface ProviderResult {
  model: string;
  provider: Provider;
  content: string;
  metrics: MessageMetrics;
  warning?: string;
}

export interface ThreadSummary {
  id: string;
  title: string;
  message_count: number;
  updated_at: string;
}
