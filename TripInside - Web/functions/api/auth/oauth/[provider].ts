import {
  makeOAuthStateCookie,
  randomTokenHex,
  type PagesEnv,
} from "../../_lib";

export async function onRequestGet(context: {
  request: Request;
  params: { provider?: string };
  env: PagesEnv;
}): Promise<Response> {
  const provider = String(context.params.provider || "").toLowerCase();
  const reqUrl = new URL(context.request.url);
  const origin = reqUrl.origin;
  const isMobile = reqUrl.searchParams.get("client") === "mobile";
  const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;
  const state = isMobile ? `${randomTokenHex(24)}.mob` : randomTokenHex(24);
  const headers = new Headers({
    "Set-Cookie": makeOAuthStateCookie(state, context.request),
  });

  if (provider === "google") {
    if (!context.env.GOOGLE_CLIENT_ID || !context.env.GOOGLE_CLIENT_SECRET) {
      return Response.json(
        { error: "Google OAuth is not configured yet (set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET)." },
        { status: 503 }
      );
    }
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", context.env.GOOGLE_CLIENT_ID);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", state);
    url.searchParams.set("prompt", "select_account");
    headers.set("Location", url.toString());
    return new Response(null, { status: 302, headers });
  }

  if (provider === "meta") {
    if (!context.env.META_APP_ID || !context.env.META_APP_SECRET) {
      return Response.json(
        { error: "Meta Login is not configured yet (set META_APP_ID & META_APP_SECRET)." },
        { status: 503 }
      );
    }
    const url = new URL("https://www.facebook.com/v21.0/dialog/oauth");
    url.searchParams.set("client_id", context.env.META_APP_ID);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "public_profile,email");
    url.searchParams.set("state", state);
    headers.set("Location", url.toString());
    return new Response(null, { status: 302, headers });
  }

  if (provider === "apple") {
    if (!context.env.APPLE_CLIENT_ID || !context.env.APPLE_TEAM_ID || !context.env.APPLE_KEY_ID || !context.env.APPLE_PRIVATE_KEY) {
      return Response.json(
        { error: "Sign in with Apple is not configured yet (set APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID & APPLE_PRIVATE_KEY)." },
        { status: 503 }
      );
    }
    const url = new URL("https://appleid.apple.com/auth/authorize");
    url.searchParams.set("client_id", context.env.APPLE_CLIENT_ID);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("response_mode", "form_post");
    url.searchParams.set("scope", "name email");
    url.searchParams.set("state", state);
    headers.set("Location", url.toString());
    return new Response(null, { status: 302, headers });
  }

  if (provider === "microsoft") {
    if (!context.env.MICROSOFT_CLIENT_ID || !context.env.MICROSOFT_CLIENT_SECRET) {
      return Response.json(
        { error: "Microsoft Sign-In is not configured yet (set MICROSOFT_CLIENT_ID & MICROSOFT_CLIENT_SECRET)." },
        { status: 503 }
      );
    }
    const url = new URL("https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
    url.searchParams.set("client_id", context.env.MICROSOFT_CLIENT_ID);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile User.Read");
    url.searchParams.set("state", state);
    headers.set("Location", url.toString());
    return new Response(null, { status: 302, headers });
  }

  return Response.json({ error: "Unsupported OAuth provider." }, { status: 400 });
}
