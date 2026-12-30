import { getSessionUser, randomTokenHex, verifyCsrfOrigin, type PagesEnv } from "../_lib";

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Sign in to create server share links." }, { status: 401 });

  let body: { trip?: { id?: string }; mode?: "view" | "edit"; expiresInDays?: number };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body.trip?.id) return Response.json({ error: "Trip data is required." }, { status: 400 });

  const token = randomTokenHex(12);
  const mode = body.mode === "edit" ? "edit" : "view";
  const expiresAt =
    typeof body.expiresInDays === "number" && body.expiresInDays > 0
      ? new Date(Date.now() + Math.min(365, body.expiresInDays) * 86400_000).toISOString()
      : null;

  await db
    .prepare(
      `INSERT INTO share_links (token, trip_id, user_id, mode, payload_json, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(token, String(body.trip.id), user.id, mode, JSON.stringify(body.trip), expiresAt)
    .run();

  return Response.json({ token, mode, expiresAt }, { status: 201 });
}
