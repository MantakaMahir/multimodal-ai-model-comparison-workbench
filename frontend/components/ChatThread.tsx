import { ChatMessage } from "@/lib/types";
import MetricsBadge from "@/components/MetricsBadge";
import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import { formatFileSize } from "@/lib/utils";

const AUTO_STICK_THRESHOLD = 120;

const QUICK_START_GUIDES = [
  "Compare 2 models",
  "Attach files",
  "Use Ollama",
];

function formatMessageTime(value: string) {
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return "";
  }

  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(timestamp);
}

const ChatMessageItem = memo(function ChatMessageItem({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  return (
    <article className={`message-card ${isUser ? "user" : "assistant"}`}>
      <header className="message-head">
        <div className="message-title-wrap">
          <strong>{isUser ? "You" : (message.model || "Assistant")}</strong>
          {!isUser && <small className="message-role-tag">assistant</small>}
        </div>
        <small className="message-time">{formatMessageTime(message.created_at)}</small>
      </header>

      {message.role === "assistant" && message.is_streaming && !message.content ? (
        <div className="typing-row" aria-label="Model is thinking">
          <span className="typing-dot" />
          <span className="typing-dot" />
          <span className="typing-dot" />
        </div>
      ) : (
        <p className="message-content">{message.content}</p>
      )}

      {message.role === "assistant" && message.is_streaming && message.content && (
        <span className="streaming-cursor" aria-hidden="true" />
      )}

      {!!message.attachments?.length && (
        <div className="message-attachments">
          {message.attachments.map((attachment) => (
            <span key={attachment.id} className="message-attachment-chip">
              {attachment.kind.toUpperCase()} {attachment.name}
              {attachment.size ? ` · ${formatFileSize(attachment.size)}` : ""}
            </span>
          ))}
        </div>
      )}

      {message.metrics && <MetricsBadge metrics={message.metrics} />}

      {message.role === "assistant" && message.stream_debug && (
        <details className="debug-panel">
          <summary>Stream details</summary>
          <div className="debug-grid">
            <span>Chunks: {message.stream_debug.chunk_count ?? 0}</span>
            <span>Chars: {message.stream_debug.characters ?? message.content.length}</span>
            <span>First token: {message.stream_debug.first_token_at_ms ?? 0} ms</span>
            <span>Started: {message.stream_debug.started_at || "-"}</span>
            <span>Completed: {message.stream_debug.completed_at || "-"}</span>
          </div>
        </details>
      )}
    </article>
  );
});

type ChatRow =
  | { kind: "message"; message: ChatMessage }
  | { kind: "compare"; id: string; messages: ChatMessage[] };

const ChatThread = memo(function ChatThread({ messages, hasModels }: { messages: ChatMessage[]; hasModels: boolean }) {
  const showEmpty = messages.length === 0;
  const scrollRef = useRef<HTMLElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const previousCountRef = useRef(messages.length);
  const rows = useMemo<ChatRow[]>(() => {
    const nextRows: ChatRow[] = [];

    for (let index = 0; index < messages.length; index += 1) {
      const message = messages[index];
      if (message.role === "assistant" && message.compare_group_id) {
        const groupId = message.compare_group_id;
        const grouped: ChatMessage[] = [message];

        while (
          index + 1 < messages.length
          && messages[index + 1]?.role === "assistant"
          && messages[index + 1]?.compare_group_id === groupId
        ) {
          grouped.push(messages[index + 1]);
          index += 1;
        }

        nextRows.push({ kind: "compare", id: groupId, messages: grouped });
        continue;
      }

      nextRows.push({ kind: "message", message });
    }

    return nextRows;
  }, [messages]);

  const updateStickToBottom = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return;

    const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    stickToBottomRef.current = distanceToBottom < AUTO_STICK_THRESHOLD;
  }, []);

  useEffect(() => {
    updateStickToBottom();
  }, [updateStickToBottom]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    if (!stickToBottomRef.current) {
      previousCountRef.current = messages.length;
      return;
    }

    const isNewMessage = messages.length !== previousCountRef.current;
    previousCountRef.current = messages.length;

    if (isNewMessage) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      return;
    }

    container.scrollTop = container.scrollHeight;
  }, [messages]);

  return (
    <section className="chat-surface" aria-live="polite" ref={scrollRef} onScroll={updateStickToBottom}>
      {showEmpty && (
        <div className="empty-chat">
          <div className="empty-chat-card">
            <p className="empty-chat-eyebrow">Multimodal workspace</p>
            <h2>Ask, compare, or drop files.</h2>
            <p className="empty-chat-copy">
              Pick a model and send one clear prompt.
            </p>
            {!hasModels && (
              <p className="empty-chat-warning">
                Add a key or start Ollama to begin.
              </p>
            )}
            <div className="empty-chat-grid">
              {QUICK_START_GUIDES.map((guide) => (
                <span key={guide} className="empty-chat-tip">{guide}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="chat-message-list">
        {rows.map((row) => {
          if (row.kind === "compare") {
            return (
              <div key={row.id} className="compare-message-grid">
                {row.messages.map((message) => (
                  <ChatMessageItem key={message.id} message={message} />
                ))}
              </div>
            );
          }

          return <ChatMessageItem key={row.message.id} message={row.message} />;
        })}
        <div ref={endRef} className="chat-end-anchor" />
      </div>
    </section>
  );
});

ChatThread.displayName = "ChatThread";

export default ChatThread;
