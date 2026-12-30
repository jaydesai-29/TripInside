/**
 * Global Cloudflare Pages Functions security middleware.
 * Applies defense-in-depth HTTP headers to every API response and disables
 * caching on authenticated/private routes.
 */
const PRIVATE_PREFIXES = ["/api/auth/", "/api/sync/", "/api/student/", "/api/account/", "/api/admin/", "/api/payments/", "/api/bookings", "/api/notifications"];

export async function onRequest(context: {
  request: Request;
  next: () => Promise<Response>;
}): Promise<Response> {
  const response = await context.next();
  const headers = new Headers(response.headers);
  const url = new URL(context.request.url);

  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Permitted-Cross-Domain-Policies", "none");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=(self)");
  if (url.pathname.startsWith("/api/")) {
    headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    headers.set("Cross-Origin-Resource-Policy", "same-origin");
  }
  if (url.protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }
  if (PRIVATE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
    headers.set("Pragma", "no-cache");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
