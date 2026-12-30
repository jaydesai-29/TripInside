import { getSessionUser, logAuditEvent, toPublicUser, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const [tripsRes, vaultRow, studentRow, studentSharesRes, auditRes] = await Promise.all([
    db.prepare("SELECT payload_json FROM trips WHERE user_id = ?").bind(user.id).all<{ payload_json: string }>(),
    db.prepare("SELECT payload_json, updated_at FROM user_vaults WHERE user_id = ?").bind(user.id).first<{ payload_json: string; updated_at: string }>(),
    db.prepare("SELECT payload_json, updated_at FROM student_hub_state WHERE user_id = ?").bind(user.id).first<{ payload_json: string; updated_at: string }>(),
    db.prepare("SELECT token, title, destination, view_count, revoked, expires_at, created_at FROM student_batch_shares WHERE user_id = ? ORDER BY created_at DESC LIMIT 50").bind(user.id).all(),
    db.prepare("SELECT event, detail, ip_hint, created_at FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50").bind(user.id).all(),
  ]);

  await logAuditEvent(db, user.id, "data_export", "Exported account JSON archive", context.request);

  return Response.json({
    exportedAt: new Date().toISOString(),
    profile: toPublicUser(user),
    trips: tripsRes.results.map((r) => JSON.parse(r.payload_json)),
    vault: vaultRow ? JSON.parse(vaultRow.payload_json) : null,
    studentHub: studentRow ? JSON.parse(studentRow.payload_json) : null,
    studentBatchShares: studentSharesRes.results,
    recentAuditLogs: auditRes.results,
  });
}
