import { getOAuthAvailability, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { env: PagesEnv }): Promise<Response> {
  const providers = await getOAuthAvailability(context.env);
  return Response.json({ providers });
}
