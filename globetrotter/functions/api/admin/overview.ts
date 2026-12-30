import { getSessionUser, type PagesEnv, type UserRow } from "../_lib";

interface AdminUserRow extends UserRow {
  role?: string;
}

/**
 * GET /api/admin/overview — RBAC-protected (requires role = 'admin').
 * Returns strictly REAL database counts (zero fabricated revenue or analytics).
 */
export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = (await getSessionUser(context.request, db)) as AdminUserRow | null;
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });
  if (user.role !== "admin") return Response.json({ error: "Admin role required." }, { status: 403 });

  const [usersC, tripsC, bookingsC, auditC, flags] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS count FROM users").first<{ count: number }>(),
    db.prepare("SELECT COUNT(*) AS count FROM trips WHERE deleted_at IS NULL").first<{ count: number }>(),
    db.prepare("SELECT COUNT(*) AS count FROM bookings").first<{ count: number }>(),
    db.prepare("SELECT COUNT(*) AS count FROM audit_logs").first<{ count: number }>(),
    db.prepare("SELECT key, enabled, description FROM feature_flags ORDER BY key").all(),
  ]);

  return Response.json({
    ok: true,
    counts: {
      users: usersC?.count ?? 0,
      trips: tripsC?.count ?? 0,
      bookings: bookingsC?.count ?? 0,
      auditEvents: auditC?.count ?? 0,
    },
    featureFlags: flags.results,
    generatedAt: new Date().toISOString(),
  });
}
