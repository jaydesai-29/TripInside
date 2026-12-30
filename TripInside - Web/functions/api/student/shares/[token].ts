import type { PagesEnv } from "../../_lib";

export async function onRequestGet(context: {
  request: Request;
  env: PagesEnv;
  params: { token?: string };
}): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });

  const token = String(context.params.token || "").trim();
  if (!/^[a-f0-9]{16,40}$/.test(token)) {
    return Response.json({ error: "Invalid share link." }, { status: 400 });
  }

  const row = await db
    .prepare(
      `SELECT token, title, destination, payload_json, view_count, revoked, expires_at, created_at
       FROM student_batch_shares WHERE token = ?`
    )
    .bind(token)
    .first<{
      token: string;
      title: string;
      destination: string;
      payload_json: string;
      view_count: number;
      revoked: number;
      expires_at: string | null;
      created_at: string;
    }>();

  if (!row || row.revoked === 1) {
    return Response.json({ error: "Batch share link not found or revoked." }, { status: 404 });
  }
  if (row.expires_at && Date.parse(row.expires_at) < Date.now()) {
    return Response.json({ error: "Batch share link has expired." }, { status: 410 });
  }

  await db
    .prepare("UPDATE student_batch_shares SET view_count = view_count + 1 WHERE token = ?")
    .bind(token)
    .run();

  return Response.json({
    token: row.token,
    title: row.title,
    destination: row.destination,
    viewCount: row.view_count + 1,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    plan: JSON.parse(row.payload_json),
  });
}
