import type { PagesEnv } from "../_lib";

/**
 * GET /api/events/stream — Lightweight Server-Sent Events (SSE) endpoint.
 * Emits initial status event plus heartbeat metadata (Cloudflare Workers compatible).
 */
export async function onRequestGet(context: { env: PagesEnv }): Promise<Response> {
  const enc = new TextEncoder();
  const payload = JSON.stringify({
    service: "tripinside",
    database: context.env.DB ? "connected" : "unconfigured",
    timestamp: new Date().toISOString(),
  });

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(enc.encode(`event: status\ndata: ${payload}\n\n`));
      controller.enqueue(enc.encode(`event: heartbeat\ndata: {"ok":true}\n\n`));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
