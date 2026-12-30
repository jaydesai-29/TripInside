import { haversineKm } from "./utils";

export type NearbyCategory =
  | "hospital"
  | "pharmacy"
  | "police"
  | "embassy"
  | "fuel"
  | "ev"
  | "wifi";

export interface NearbyPlace {
  id: string;
  name: string;
  category: NearbyCategory;
  lat: number;
  lng: number;
  distanceKm: number;
  address?: string;
  phone?: string;
}

const OVERPASS_QUERY_TAG: Record<NearbyCategory, string> = {
  hospital: `nwr["amenity"="hospital"]`,
  pharmacy: `nwr["amenity"="pharmacy"]`,
  police: `nwr["amenity"="police"]`,
  embassy: `nwr["office"="diplomatic"]`,
  fuel: `nwr["amenity"="fuel"]`,
  ev: `nwr["amenity"="charging_station"]`,
  wifi: `nwr["internet_access"~"wlan|yes"]["amenity"~"cafe|library"]`,
};

const poiCache = new Map<string, NearbyPlace[]>();

/**
 * Live OpenStreetMap Overpass API nearby finder (100% free, zero API key required).
 */
export async function fetchNearbyPlaces(
  lat: number,
  lng: number,
  category: NearbyCategory,
  radiusMeters = 6000
): Promise<{ places: NearbyPlace[]; error?: string }> {
  const key = `${category}:${lat.toFixed(2)},${lng.toFixed(2)}:${radiusMeters}`;
  if (poiCache.has(key)) return { places: poiCache.get(key)! };

  const tag = OVERPASS_QUERY_TAG[category];
  const radius = category === "embassy" ? Math.max(radiusMeters, 20000) : radiusMeters;
  const query = `[out:json][timeout:10];(${tag}(around:${radius},${lat},${lng}););out center 18;`;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 11000);
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      return { places: [], error: "OpenStreetMap Overpass is busy right now — use the Google Maps button below." };
    }
    const json = (await res.json()) as {
      elements?: Array<{
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };
    const list: NearbyPlace[] = (json.elements ?? [])
      .map((el) => {
        const plat = el.lat ?? el.center?.lat;
        const plng = el.lon ?? el.center?.lon;
        if (typeof plat !== "number" || typeof plng !== "number") return null;
        const tags = el.tags ?? {};
        const name = tags.name || tags["name:en"] || tags.brand || "";
        if (!name) return null;
        return {
          id: `${category}_${el.id}`,
          name,
          category,
          lat: plat,
          lng: plng,
          distanceKm: Math.round(haversineKm(lat, lng, plat, plng) * 10) / 10,
          address: [tags["addr:street"], tags["addr:city"]].filter(Boolean).join(", ") || undefined,
          phone: tags.phone || tags["contact:phone"] || undefined,
        } as NearbyPlace;
      })
      .filter((x): x is NearbyPlace => Boolean(x))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 12);

    poiCache.set(key, list);
    return { places: list };
  } catch {
    return { places: [], error: "Network timeout reaching OpenStreetMap Overpass. Use the direct Google Maps link below." };
  }
}

export interface DailyForecast {
  date: string;
  minC: number;
  maxC: number;
  rainProb: number;
  windMaxKmh: number;
  code: number;
  clothing: string;
  alert?: string;
}

const FORECAST_CACHE = new Map<string, DailyForecast[]>();

export async function fetch7DayForecast(lat: number, lng: number): Promise<DailyForecast[]> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  if (FORECAST_CACHE.has(key)) return FORECAST_CACHE.get(key)!;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=auto&forecast_days=7`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return [];
    const json = (await res.json()) as {
      daily?: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        precipitation_probability_max: number[];
        wind_speed_10m_max: number[];
      };
    };
    const d = json.daily;
    if (!d?.time?.length) return [];
    const out: DailyForecast[] = d.time.map((date, i) => {
      const minC = Math.round(d.temperature_2m_min[i] ?? 0);
      const maxC = Math.round(d.temperature_2m_max[i] ?? 0);
      const rainProb = Math.round(d.precipitation_probability_max[i] ?? 0);
      const windMaxKmh = Math.round(d.wind_speed_10m_max[i] ?? 0);
      const code = d.weather_code[i] ?? 0;

      const clothing =
        maxC >= 35
          ? "Light cotton, cap, sunglasses & electrolyte bottle"
          : maxC <= 12
            ? "Thermal base layer, warm jacket, scarf & closed shoes"
            : rainProb >= 50
              ? "Packable rain shell, quick-dry trousers & umbrella"
              : "Breathable layers + light evening pullover";

      const alert =
        code >= 95
          ? "Thunderstorm risk"
          : maxC >= 39
            ? "Extreme heat warning"
            : rainProb >= 75
              ? "Heavy rain likely"
              : windMaxKmh >= 42
                ? "High wind advisory"
                : undefined;

      return { date, minC, maxC, rainProb, windMaxKmh, code, clothing, alert };
    });
    FORECAST_CACHE.set(key, out);
    return out;
  } catch {
    return [];
  }
}

export function streetViewUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
}

export function googleMapsNearbyUrl(query: string, lat: number, lng: number): string {
  return `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${lat},${lng},13z`;
}

/**
 * Deterministic natural-language expense parser:
 * Examples:
 *  - "dinner 1200 paid by Raj"
 *  - "Uber to airport 450 Priya"
 *  - "coffee 180"
 */
export function parseNaturalExpense(
  input: string,
  participants: string[]
): { title: string; amount: number; paidBy: string } | null {
  const clean = input.trim();
  if (!clean) return null;
  const amountMatch = clean.match(/(?:₹|rs\.?|inr|\$|€|£|¥)?\s*(\d+(?:\.\d{1,2})?)/i);
  if (!amountMatch) return null;
  const amount = Number(amountMatch[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  let paidBy = participants[0] ?? "You";
  const paidMatch = clean.match(/\b(?:paid\s+by|by|from)\s+([a-zA-Z0-9_]+)\b/i);
  if (paidMatch) {
    const target = paidMatch[1].toLowerCase();
    const matched = participants.find((p) => p.toLowerCase().includes(target));
    paidBy = matched ?? paidMatch[1];
  } else {
    const inline = participants.find((p) => p.length >= 2 && new RegExp(`\\b${p}\\b`, "i").test(clean));
    if (inline) paidBy = inline;
  }

  let title = clean
    .replace(amountMatch[0], "")
    .replace(/\b(?:paid\s+by|by|from)\s+[a-zA-Z0-9_]+\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[-,•\s]+|[-,•\s]+$/g, "")
    .trim();
  if (!title) title = "Group expense";
  return { title: title.charAt(0).toUpperCase() + title.slice(1), amount, paidBy };
}

/**
 * Browser-native Web Speech API helper (free, zero API key).
 */
export function startVoiceCapture(
  onTranscript: (text: string) => void,
  onError: (msg: string) => void
): (() => void) | null {
  const win = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: (ev: { error?: string }) => void;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: (ev: { error?: string }) => void;
      start: () => void;
      stop: () => void;
    };
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) {
    onError("Voice input requires Chrome, Edge, or Safari with Speech Recognition enabled.");
    return null;
  }
  const rec = new Ctor();
  rec.lang = "en-IN";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onresult = (ev) => {
    const text = ev.results?.[0]?.[0]?.transcript?.trim();
    if (text) onTranscript(text);
  };
  rec.onerror = (ev) => {
    onError(ev.error === "not-allowed" ? "Microphone permission denied." : "Could not capture speech. Try again.");
  };
  try {
    rec.start();
    return () => rec.stop();
  } catch {
    onError("Microphone could not start.");
    return null;
  }
}

export const WORLD_TIMEZONES: Array<{ label: string; tz: string }> = [
  { label: "India (IST)", tz: "Asia/Kolkata" },
  { label: "Dubai (GST)", tz: "Asia/Dubai" },
  { label: "Bangkok (ICT)", tz: "Asia/Bangkok" },
  { label: "Singapore (SGT)", tz: "Asia/Singapore" },
  { label: "Bali (WITA)", tz: "Asia/Makassar" },
  { label: "Tokyo / Kyoto (JST)", tz: "Asia/Tokyo" },
  { label: "London (GMT/BST)", tz: "Europe/London" },
  { label: "Paris / Rome / Zurich (CET)", tz: "Europe/Paris" },
  { label: "New York (EST/EDT)", tz: "America/New_York" },
  { label: "Sydney (AEST/AEDT)", tz: "Australia/Sydney" },
  { label: "Reykjavik (GMT)", tz: "Atlantic/Reykjavik" },
];
