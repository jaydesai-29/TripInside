import { getSessionUser, verifyCsrfOrigin, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const { results } = await db
    .prepare("SELECT payload_json FROM trips WHERE user_id = ? ORDER BY updated_at DESC")
    .bind(user.id)
    .all<{ payload_json: string }>();

  const trips = results
    .map((r) => {
      try {
        return JSON.parse(r.payload_json) as unknown;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  return Response.json({ trips, updatedAt: new Date().toISOString() });
}

export async function onRequestPut(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  let body: { trips?: Array<{ id?: string; title?: string; isPublic?: boolean }> };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!Array.isArray(body.trips) || body.trips.length > 100) {
    return Response.json({ error: "Invalid trips payload." }, { status: 400 });
  }

  const now = new Date().toISOString();
  for (const trip of body.trips) {
    const id = String(trip?.id || "").slice(0, 80);
    if (!id) continue;
    const title = String(trip.title || "Untitled Trip").slice(0, 140);
    const serialized = JSON.stringify(trip);
    if (serialized.length > 500_000) continue;
    await db
      .prepare(
        `INSERT INTO trips (id, user_id, title, payload_json, is_public, updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           payload_json = excluded.payload_json,
           is_public = excluded.is_public,
           updated_at = excluded.updated_at
         WHERE trips.user_id = excluded.user_id`
      )
      .bind(id, user.id, title, serialized, trip.isPublic ? 1 : 0, now, now)
      .run();
  }

  return Response.json({ ok: true, count: body.trips.length, updatedAt: now });
}
