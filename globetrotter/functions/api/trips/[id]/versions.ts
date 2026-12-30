import { getSessionUser, randomTokenHex, verifyCsrfOrigin, type PagesEnv } from "../../_lib";

export async function onRequestGet(context: {
  request: Request;
  params: { id?: string };
  env: PagesEnv;
}): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const tripId = String(context.params.id || "");
  const { results } = await db
    .prepare("SELECT id, version, title, payload_json, created_at FROM trip_versions WHERE trip_id = ? AND user_id = ? ORDER BY version DESC LIMIT 20")
    .bind(tripId, user.id)
    .all<{ id: string; version: number; title: string; payload_json: string; created_at: string }>();

  return Response.json({
    versions: results.map((r) => ({
      id: r.id,
      version: r.version,
      title: r.title,
      trip: JSON.parse(r.payload_json),
      createdAt: r.created_at,
    })),
  });
}

export async function onRequestPost(context: {
  request: Request;
  params: { id?: string };
  env: PagesEnv;
}): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) return Response.json({ error: "Cross-origin blocked." }, { status: 403 });
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const tripId = String(context.params.id || "");
  const body = (await context.request.json().catch(() => ({}))) as { trip?: { title?: string } };
  if (!body.trip) return Response.json({ error: "Trip payload required." }, { status: 400 });

  const latest = await db
    .prepare("SELECT COALESCE(MAX(version), 0) AS v FROM trip_versions WHERE trip_id = ? AND user_id = ?")
    .bind(tripId, user.id)
    .first<{ v: number }>();
  const nextVersion = (latest?.v ?? 0) + 1;
  const id = `ver_${randomTokenHex(8)}`;

  await db
    .prepare("INSERT INTO trip_versions (id, trip_id, user_id, version, title, payload_json) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, tripId, user.id, nextVersion, String(body.trip.title || "Snapshot").slice(0, 140), JSON.stringify(body.trip))
    .run();

  return Response.json({ ok: true, id, version: nextVersion }, { status: 201 });
}
