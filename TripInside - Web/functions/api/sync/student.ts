import { getSessionUser, logAuditEvent, verifyCsrfOrigin, type PagesEnv } from "../_lib";
import { computeStudentEstimate, sanitizeStudentHubPayload } from "../student/_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const row = await db
    .prepare("SELECT payload_json, updated_at FROM student_hub_state WHERE user_id = ?")
    .bind(user.id)
    .first<{ payload_json: string; updated_at: string }>();

  if (!row) return Response.json({ studentHub: null, estimate: null, updatedAt: null });

  const parsed = sanitizeStudentHubPayload(JSON.parse(row.payload_json));
  return Response.json({
    studentHub: parsed,
    estimate: computeStudentEstimate(parsed.calc),
    updatedAt: row.updated_at,
  });
}

export async function onRequestPut(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  let body: { studentHub?: unknown };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const sanitized = sanitizeStudentHubPayload(body.studentHub ?? {});
  const serialized = JSON.stringify(sanitized);
  if (serialized.length > 200_000) {
    return Response.json({ error: "Student Hub payload too large." }, { status: 413 });
  }

  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO student_hub_state (user_id, payload_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`
    )
    .bind(user.id, serialized, now)
    .run();

  await logAuditEvent(
    db,
    user.id,
    "student_hub_sync",
    `Synced ${sanitized.journeys.length} journey(s) and ${sanitized.expenses.length} split expense(s)`,
    context.request
  );

  return Response.json({
    ok: true,
    updatedAt: now,
    estimate: computeStudentEstimate(sanitized.calc),
  });
}
