export const dynamic = "force-dynamic";

import { BACKEND_BASE_URL } from "@/lib/app-config";

/** Proxy chat requests through the Next.js app to preserve streamed SSE responses. */
export async function POST(request: Request) {
  const body = await request.text();
  const headers: HeadersInit = { "Content-Type": "application/json" };
  const openaiApiKey = request.headers.get("x-openai-api-key");
  const geminiApiKey = request.headers.get("x-gemini-api-key");

  if (openaiApiKey) {
    headers["X-OpenAI-API-Key"] = openaiApiKey;
  }

  if (geminiApiKey) {
    headers["X-Gemini-API-Key"] = geminiApiKey;
  }

  const response = await fetch(`${BACKEND_BASE_URL}/api/chat`, {
    method: "POST",
    headers,
    body
  });

  return new Response(response.body, {
    status: response.status,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    }
  });
}
