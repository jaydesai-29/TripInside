import { DESTINATIONS } from "../../../src/data/destinations";

/**
 * GET /api/v1/destinations — Versioned public destination intelligence API.
 * Query params: ?q=&region=&maxDailyUsd=&limit=&offset=
 */
export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const url = new URL(context.request.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const region = (url.searchParams.get("region") || "").trim();
  const maxDailyUsd = Number(url.searchParams.get("maxDailyUsd") || "0");
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") || "24")));
  const offset = Math.max(0, Number(url.searchParams.get("offset") || "0"));

  const filtered = DESTINATIONS.filter((d) => {
    if (q && !d.name.toLowerCase().includes(q) && !d.country.toLowerCase().includes(q)) return false;
    if (region && region.toLowerCase() !== "all" && d.region.toLowerCase() !== region.toLowerCase()) return false;
    if (Number.isFinite(maxDailyUsd) && maxDailyUsd > 0 && d.avgDailyUsd > maxDailyUsd) return false;
    return true;
  });

  const page = filtered.slice(offset, offset + limit).map((d) => ({
    id: d.id,
    name: d.name,
    country: d.country,
    region: d.region,
    lat: d.lat,
    lng: d.lng,
    avgDailyUsd: d.avgDailyUsd,
    suggestedDays: d.suggestedDays,
    bestSeason: d.bestSeason,
    rating: d.rating,
    tags: d.tags,
  }));

  return Response.json(
    { apiVersion: "v1", total: filtered.length, offset, limit, items: page },
    { headers: { "Cache-Control": "public, max-age=3600" } }
  );
}
