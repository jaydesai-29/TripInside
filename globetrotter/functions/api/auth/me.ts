import { getSessionUser, toPublicUser, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ user: null, backend: "unconfigured" });
  const row = await getSessionUser(context.request, db);
  return Response.json({ user: row ? toPublicUser(row) : null, backend: "d1" });
}
