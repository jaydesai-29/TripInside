import type { DestinationTemplate, WeatherInfo } from "../types";
import { DESTINATIONS } from "../data/destinations";

const WMO_LABELS: Record<number, string> = {
  0: "Clear sky",
  1: "Mostly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Foggy",
  51: "Light drizzle",
  61: "Light rain",
  63: "Moderate rain",
  65: "Heavy rain",
  71: "Light snow",
  80: "Rain showers",
  95: "Thunderstorm",
};

const weatherCache = new Map<string, WeatherInfo>();

/**
 * Fetches live current weather from Open-Meteo (free, zero API key).
 * Fails silently and returns null if offline so UI remains completely resilient.
 */
export async function fetchCityWeather(lat: number, lng: number): Promise<WeatherInfo | null> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  if (weatherCache.has(key)) return weatherCache.get(key)!;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,wind_speed_10m`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number };
    };
    if (typeof json.current?.temperature_2m !== "number") return null;
    const code = json.current.weather_code ?? 0;
    const info: WeatherInfo = {
      tempC: Math.round(json.current.temperature_2m),
      windKmh: Math.round(json.current.wind_speed_10m ?? 0),
      label: WMO_LABELS[code] ?? "Variable",
      code,
    };
    weatherCache.set(key, info);
    return info;
  } catch {
    return null;
  }
}

/**
 * Fetches live current weather for ALL cities in a single bulk Open-Meteo request (free, zero API key).
 */
export async function fetchBulkCityWeather(
  cities: Array<{ id: string; lat: number; lng: number }>
): Promise<Record<string, WeatherInfo>> {
  const result: Record<string, WeatherInfo> = {};
  if (cities.length === 0) return result;
  const CHUNK_SIZE = 35;
  const chunks: Array<Array<{ id: string; lat: number; lng: number }>> = [];
  for (let i = 0; i < cities.length; i += CHUNK_SIZE) {
    chunks.push(cities.slice(i, i + CHUNK_SIZE));
  }
  await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const lats = chunk.map((c) => c.lat.toFixed(3)).join(",");
        const lngs = chunk.map((c) => c.lng.toFixed(3)).join(",");
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 8000);
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}&current=temperature_2m,weather_code,wind_speed_10m`;
        const res = await fetch(url, { signal: controller.signal });
        window.clearTimeout(timer);
        if (!res.ok) return;
        const raw = await res.json();
        const items = Array.isArray(raw) ? raw : [raw];
        chunk.forEach((city, idx) => {
          const cur = items[idx]?.current;
          if (typeof cur?.temperature_2m !== "number") return;
          const code = cur.weather_code ?? 0;
          const info: WeatherInfo = {
            tempC: Math.round(cur.temperature_2m),
            windKmh: Math.round(cur.wind_speed_10m ?? 0),
            label: WMO_LABELS[code] ?? "Variable",
            code,
          };
          weatherCache.set(`${city.lat.toFixed(2)},${city.lng.toFixed(2)}`, info);
          result[city.id] = info;
        });
      } catch {
        // graceful offline fallback per batch
      }
    })
  );
  return result;
}

const FX_CACHE_KEY = "tripinside_fx_cache_v1";

/**
 * Fetches real daily exchange rates (USD base -> INR, EUR, GBP, JPY) from Frankfurter (ECB data, free, zero key).
 * Cached for 6 hours in localStorage.
 */
export async function fetchLiveFxRates(): Promise<{
  rates: Partial<Record<"INR" | "EUR" | "GBP" | "JPY", number>>;
  date: string;
} | null> {
  try {
    const cachedRaw = localStorage.getItem(FX_CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw) as {
        ts: number;
        date: string;
        rates: Partial<Record<"INR" | "EUR" | "GBP" | "JPY", number>>;
      };
      if (Date.now() - cached.ts < 6 * 60 * 60 * 1000 && cached.rates?.INR) {
        return { rates: cached.rates, date: cached.date };
      }
    }
  } catch {
    // ignore cache errors
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      "https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR,EUR,GBP,JPY",
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      date?: string;
      rates?: Partial<Record<"INR" | "EUR" | "GBP" | "JPY", number>>;
    };
    if (!json.rates?.INR || !json.date) return null;
    try {
      localStorage.setItem(
        FX_CACHE_KEY,
        JSON.stringify({ ts: Date.now(), date: json.date, rates: json.rates })
      );
    } catch {
      // ignore quota errors
    }
    return { rates: json.rates, date: json.date };
  } catch {
    return null;
  }
}

export interface LiveRoadRoute {
  roadKm: number;
  driveHours: number;
}

const roadRouteCache = new Map<string, LiveRoadRoute>();

/**
 * Fetches exact real highway driving distance & duration from OSRM (OpenStreetMap routing, free, zero key).
 */
export async function fetchRoadRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): Promise<LiveRoadRoute | null> {
  const key = `${from.lat.toFixed(2)},${from.lng.toFixed(2)}>${to.lat.toFixed(2)},${to.lng.toFixed(2)}`;
  if (roadRouteCache.has(key)) return roadRouteCache.get(key)!;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      code?: string;
      routes?: Array<{ distance?: number; duration?: number }>;
    };
    const route = json.routes?.[0];
    if (json.code !== "Ok" || !route?.distance || !route?.duration) return null;
    const info: LiveRoadRoute = {
      roadKm: Math.round(route.distance / 1000),
      driveHours: route.duration / 3600,
    };
    roadRouteCache.set(key, info);
    return info;
  } catch {
    return null;
  }
}

export function wikivoyageUrl(cityName: string): string {
  return `https://en.wikivoyage.org/wiki/${encodeURIComponent(cityName.replace(/\s+/g, "_"))}`;
}

export interface GeoResult {
  name: string;
  country: string;
  region?: string;
  lat: number;
  lng: number;
  source: "catalog" | "osm";
}

const geoSearchCache = new Map<string, GeoResult[]>();

/**
 * Universal worldwide city search: instant built-in catalog hits plus live
 * Open-Meteo Geocoding (fast, CDN-backed, zero key) with OSM Nominatim fallback.
 */
export async function searchCities(query: string): Promise<GeoResult[]> {
  const clean = query.trim();
  const q = clean.toLowerCase();
  const catalogHits: GeoResult[] = DESTINATIONS.filter(
    (d: DestinationTemplate) =>
      !q || d.name.toLowerCase().includes(q) || d.country.toLowerCase().includes(q)
  )
    .slice(0, 5)
    .map((d) => ({
      name: d.name,
      country: d.country,
      region: d.region,
      lat: d.lat,
      lng: d.lng,
      source: "catalog",
    }));

  if (q.length < 2) return catalogHits;
  if (geoSearchCache.has(q)) return geoSearchCache.get(q)!;

  let liveHits: GeoResult[] = [];

  // 1) Primary: Open-Meteo Geocoding (fast, CORS-friendly, no rate throttle)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=6&language=en&format=json`,
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{
          name?: string;
          country?: string;
          admin1?: string;
          latitude?: number;
          longitude?: number;
        }>;
      };
      liveHits = (json.results ?? [])
        .filter((r) => typeof r.latitude === "number" && typeof r.longitude === "number" && Boolean(r.name))
        .map((r) => ({
          name: r.name!,
          country: r.country || "",
          region: r.admin1,
          lat: r.latitude!,
          lng: r.longitude!,
          source: "osm" as const,
        }));
    }
  } catch {
    // fallback to Nominatim below
  }

  // 2) Fallback: OpenStreetMap Nominatim (great for "City, State" / landmarks)
  if (liveHits.length === 0 && clean.length >= 3) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 4500);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(clean)}`,
        { signal: controller.signal, headers: { Accept: "application/json" } }
      );
      window.clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as Array<{
          name?: string;
          display_name?: string;
          lat: string;
          lon: string;
          address?: { city?: string; town?: string; village?: string; state?: string; country?: string };
        }>;
        liveHits = data
          .map((item) => ({
            name:
              item.address?.city ||
              item.address?.town ||
              item.address?.village ||
              item.name ||
              item.display_name?.split(",")[0] ||
              "City",
            country: item.address?.country || "",
            region: item.address?.state,
            lat: Number(item.lat),
            lng: Number(item.lon),
            source: "osm" as const,
          }))
          .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
      }
    } catch {
      // offline fallback
    }
  }

  const merged: GeoResult[] = [];
  const seen = new Set<string>();
  const add = (r: GeoResult) => {
    const k = `${r.name.toLowerCase()}|${(r.region || "").toLowerCase()}|${r.country.toLowerCase()}`;
    if (seen.has(k)) return;
    seen.add(k);
    merged.push(r);
  };

  if (clean.includes(",")) {
    liveHits.forEach(add);
    catalogHits.forEach(add);
  } else {
    catalogHits.forEach(add);
    liveHits.forEach(add);
  }

  const out = merged.slice(0, 8);
  geoSearchCache.set(q, out);
  return out;
}
