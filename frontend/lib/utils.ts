import { Attachment } from "./types";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind and conditional class names safely. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Create a stable client-side thread identifier. */
export function createThreadId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Convert a browser `File` into the app's normalized attachment shape. */
export async function fileToAttachment(file: File): Promise<Attachment> {
  let kind: Attachment["kind"] = "text";
  if (file.type.startsWith("image/")) {
    kind = "image";
  } else if (file.type === "application/pdf") {
    kind = "pdf";
  }

  if (kind === "text") {
    return {
      id: createThreadId(),
      name: file.name,
      mime_type: file.type || "application/octet-stream",
      kind,
      text_content: await file.text(),
      size: file.size,
    };
  }

  const base64 = await fileToBase64(file);

  return {
    id: createThreadId(),
    name: file.name,
    mime_type: file.type || "application/octet-stream",
    kind,
    base64_data: base64,
    size: file.size
  };
}

/** Convert a `File` object to a base64 payload string. */
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const payload = result.includes(",") ? result.split(",")[1] : result;
      resolve(payload);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Export arbitrary data as a downloadable JSON file. */
export function exportAsJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  triggerDownload(filename, blob);
}

/** Export a markdown transcript as a downloadable file. */
export function exportAsMarkdown(filename: string, markdown: string): void {
  const blob = new Blob([markdown], { type: "text/markdown" });
  triggerDownload(filename, blob);
}

/** Trigger a browser download for a generated blob. */
function triggerDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Convert a transcript into simple markdown for export. */
export function toMarkdown(messages: { role: string; content: string; model?: string }[]): string {
  const lines: string[] = ["# Chat Export", ""];
  messages.forEach((message) => {
    lines.push(`## ${message.role.toUpperCase()}${message.model ? ` (${message.model})` : ""}`);
    lines.push("");
    lines.push(message.content);
    lines.push("");
  });
  return lines.join("\n");
}

/** Format timestamps for the thread list using relative time labels. */
export function formatRelativeTime(value: string): string {
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return "Just now";
  }

  const elapsedSeconds = Math.max(1, Math.round((Date.now() - timestamp) / 1000));
  if (elapsedSeconds < 60) {
    return `${elapsedSeconds}s ago`;
  }

  const elapsedMinutes = Math.round(elapsedSeconds / 60);
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}m ago`;
  }

  const elapsedHours = Math.round(elapsedMinutes / 60);
  if (elapsedHours < 24) {
    return `${elapsedHours}h ago`;
  }

  const elapsedDays = Math.round(elapsedHours / 24);
  return `${elapsedDays}d ago`;
}

/** Render bytes into a human-readable file-size string. */
export function formatFileSize(size?: number): string {
  if (!size || size < 1024) {
    return size ? `${size} B` : "";
  }

  const units = ["KB", "MB", "GB"];
  let value = size / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}
