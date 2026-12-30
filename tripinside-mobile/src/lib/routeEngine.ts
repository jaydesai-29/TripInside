import DESTINATIONS_RAW from "../data/destinations.json";
import type { Destination } from "../types";

const DESTINATIONS = DESTINATIONS_RAW as Destination[];

export type TransitModeId = "flight" | "train" | "train_ur" | "bus" | "car";
export type RoutePriority = "balanced" | "cost" | "peace" | "speed";

export interface RouteCity {
  name: string;
  country: string;
  region?: string;
  lat: number;
  lng: number;
  source?: "atlas" | "global";
}

export interface LiveRoadRoute {
  roadKm: number;
  driveHours: number;
}

export interface TransitOption {
  id: TransitModeId;
  label: string;
  bestClass: string;
  available: boolean;
  unavailableReason?: string;
  doorToDoorHours: number;
  minUsd: number;
  maxUsd: number;
  avgUsd: number;
  co2Kg: number;
  peaceScore: number;
  moneyScore: number;
  speedScore: number;
  matchScore: number;
  verdict: string;
  highlights: string[];
  bookingLabel: string;
  bookingUrl: string;
}

export interface RouteResult {
  from: RouteCity;
  to: RouteCity;
  airKm: number;
  roadKm: number;
  isLiveRoad: boolean;
  isGlobalLookup: boolean;
  isIntercontinental: boolean;
  options: TransitOption[];
  bestOverall: TransitOption;
  bestMoney: TransitOption;
  bestPeace: TransitOption;
  bestSpeed: TransitOption;
}

const HUBS: RouteCity[] = (
  [
    { name: "Ahmedabad", country: "India", region: "Gujarat", lat: 23.0225, lng: 72.5714, source: "atlas" },
    { name: "Lucknow", country: "India", region: "Uttar Pradesh", lat: 26.8467, lng: 80.9462, source: "atlas" },
    { name: "Mumbai", country: "India", region: "Maharashtra", lat: 19.076, lng: 72.8777, source: "atlas" },
    { name: "Delhi", country: "India", region: "Delhi", lat: 28.6139, lng: 77.209, source: "atlas" },
    { name: "Bengaluru", country: "India", region: "Karnataka", lat: 12.9716, lng: 77.5946, source: "atlas" },
    { name: "Kolkata", country: "India", region: "West Bengal", lat: 22.5726, lng: 88.3639, source: "atlas" },
    { name: "Chennai", country: "India", region: "Tamil Nadu", lat: 13.0827, lng: 80.2707, source: "atlas" },
    { name: "Hyderabad", country: "India", region: "Telangana", lat: 17.385, lng: 78.4867, source: "atlas" },
    { name: "Pune", country: "India", region: "Maharashtra", lat: 18.5204, lng: 73.8567, source: "atlas" },
    { name: "Surat", country: "India", region: "Gujarat", lat: 21.1702, lng: 72.8311, source: "atlas" },
    { name: "Vadodara", country: "India", region: "Gujarat", lat: 22.3072, lng: 73.1812, source: "atlas" },
    { name: "Rajkot", country: "India", region: "Gujarat", lat: 22.3039, lng: 70.8022, source: "atlas" },
    { name: "Indore", country: "India", region: "Madhya Pradesh", lat: 22.7196, lng: 75.8577, source: "atlas" },
    { name: "Bhopal", country: "India", region: "Madhya Pradesh", lat: 23.2599, lng: 77.4126, source: "atlas" },
    ...DESTINATIONS.map((d) => ({
      name: d.name,
      country: d.country,
      region: d.region,
      lat: d.lat,
      lng: d.lng,
      source: "atlas" as const,
    })),
  ] as RouteCity[]
).filter((c, i, a) => a.findIndex((x) => x.name.toLowerCase() === c.name.toLowerCase()) === i);

export const POPULAR_CORRIDORS: Array<[string, string]> = [
  ["Ahmedabad", "Lucknow"],
  ["Rajkot", "Surat"],
  ["Jaipur", "Udaipur"],
  ["Mumbai", "Goa"],
  ["Tokyo", "Kyoto"],
  ["London", "New York"],
];

const geoCache = new Map<string, RouteCity[]>();
const roadCache = new Map<string, LiveRoadRoute | null>();

export function searchCities(q: string): RouteCity[] {
  const s = q.trim().toLowerCase();
  if (!s) return HUBS.slice(0, 12);
  return HUBS.filter(
    (c) => c.name.toLowerCase().includes(s) || c.country.toLowerCase().includes(s)
  ).slice(0, 8);
}

/**
 * Exact match against local Atlas hubs (never hijacks "Paris, Texas" -> "Paris, France").
 */
export function findExactLocalCity(query: string): RouteCity | null {
  const q = query.trim().toLowerCase();
  if (!q || q.includes(",")) return null;
  return HUBS.find((c) => c.name.toLowerCase() === q) ?? null;
}

/**
 * Universal worldwide geocoding: instant Atlas matches + live Open-Meteo Geocoding
 * with OpenStreetMap Nominatim fallback (free, zero API key required).
 */
export async function searchUniversalCities(query: string): Promise<RouteCity[]> {
  const clean = query.trim();
  const q = clean.toLowerCase();
  if (!q) return HUBS.slice(0, 10);

  const localHits = searchCities(clean).slice(0, 4);
  if (q.length < 2) return localHits;
  if (geoCache.has(q)) return geoCache.get(q)!;

  let globalHits: RouteCity[] = [];

  // 1) Primary: Open-Meteo Geocoding (fast, CDN-backed, zero key)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=6&language=en&format=json`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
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
      globalHits = (json.results ?? [])
        .filter((r) => typeof r.latitude === "number" && typeof r.longitude === "number" && Boolean(r.name))
        .map((r) => ({
          name: r.name!,
          country: r.country || "",
          region: r.admin1,
          lat: r.latitude!,
          lng: r.longitude!,
          source: "global" as const,
        }));
    }
  } catch {
    // fall through to Nominatim
  }

  // 2) Fallback: OpenStreetMap Nominatim (great for landmarks, districts, compound "City, State")
  if (globalHits.length === 0 && clean.length >= 3) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(clean)}`,
        { signal: controller.signal, headers: { Accept: "application/json" } }
      );
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as Array<{
          name?: string;
          display_name?: string;
          lat: string;
          lon: string;
          address?: { city?: string; town?: string; village?: string; state?: string; country?: string };
        }>;
        globalHits = data
          .map((item) => ({
            name:
              item.address?.city ||
              item.address?.town ||
              item.address?.village ||
              item.name ||
              item.display_name?.split(",")[0] ||
              "Place",
            country: item.address?.country || "",
            region: item.address?.state,
            lat: Number(item.lat),
            lng: Number(item.lon),
            source: "global" as const,
          }))
          .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
      }
    } catch {
      // stay resilient offline
    }
  }

  const merged: RouteCity[] = [];
  const seen = new Set<string>();
  const addUnique = (c: RouteCity) => {
    const key = `${c.name.toLowerCase()}|${(c.region || "").toLowerCase()}|${c.country.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    merged.push(c);
  };

  // Prioritize exact global matches if user specified "City, State"
  if (clean.includes(",")) {
    globalHits.forEach(addUnique);
    localHits.forEach(addUnique);
  } else {
    localHits.forEach(addUnique);
    globalHits.forEach(addUnique);
  }

  const out = merged.slice(0, 8);
  geoCache.set(q, out);
  return out;
}

export async function resolveUniversalCity(query: string): Promise<RouteCity | null> {
  const exactLocal = findExactLocalCity(query);
  if (exactLocal) return exactLocal;
  const hits = await searchUniversalCities(query);
  return hits[0] ?? null;
}

/**
 * Real highway driving distance & duration via OSRM public router (free, zero key).
 */
export async function fetchLiveRoadRoute(
  from: RouteCity,
  to: RouteCity
): Promise<LiveRoadRoute | null> {
  const key = `${from.lat.toFixed(2)},${from.lng.toFixed(2)}>${to.lat.toFixed(2)},${to.lng.toFixed(2)}`;
  if (roadCache.has(key)) return roadCache.get(key) ?? null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      code?: string;
      routes?: Array<{ distance?: number; duration?: number }>;
    };
    const r = json.routes?.[0];
    if (json.code !== "Ok" || !r?.distance || !r?.duration) {
      roadCache.set(key, null);
      return null;
    }
    const out: LiveRoadRoute = {
      roadKm: Math.round(r.distance / 1000),
      driveHours: r.duration / 3600,
    };
    roadCache.set(key, out);
    return out;
  } catch {
    return null;
  }
}

export function haversineKm(a: RouteCity, b: RouteCity): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function compareTransitCoords(
  from: RouteCity,
  to: RouteCity,
  priority: RoutePriority,
  liveRoad?: LiveRoadRoute | null
): RouteResult | null {
  if (Math.abs(from.lat - to.lat) < 0.01 && Math.abs(from.lng - to.lng) < 0.01) {
    return null;
  }

  const airKm = Math.max(10, Math.round(haversineKm(from, to)));
  const isLiveRoad = Boolean(liveRoad && liveRoad.roadKm > 0);
  const roadKm = isLiveRoad ? liveRoad!.roadKm : Math.round(airKm * 1.25);
  const india =
    from.country.toLowerCase() === "india" && to.country.toLowerCase() === "india";
  const sameCountry =
    Boolean(from.country) && from.country.toLowerCase() === to.country.toLowerCase();
  const isIntercontinental = airKm > 2600 || (!sameCountry && airKm > 1600);
  const landFeasible = !isIntercontinental && airKm <= 2200;

  const f = encodeURIComponent(from.name);
  const t = encodeURIComponent(to.name);
  const mapsDriveUrl = `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=driving`;
  const mapsTransitUrl = `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=transit`;

  const weights =
    priority === "cost"
      ? { cost: 0.6, peace: 0.25, speed: 0.15 }
      : priority === "peace"
        ? { cost: 0.15, peace: 0.7, speed: 0.15 }
        : priority === "speed"
          ? { cost: 0.15, peace: 0.15, speed: 0.7 }
          : { cost: 0.35, peace: 0.4, speed: 0.25 };

  const flightH = Math.max(1, airKm / 760) + (isIntercontinental ? 3.5 : 2.25);
  const trainH = roadKm / (india ? 62 : 112) + 0.4;
  const busH = roadKm / (india ? 48 : 65) + 0.4;
  const carH = isLiveRoad ? liveRoad!.driveHours + Math.floor(roadKm / 300) * 0.4 : roadKm / (india ? 54 : 80);

  const raw: Array<Omit<TransitOption, "moneyScore" | "speedScore" | "matchScore">> = [
    {
      id: "flight",
      label: "Flight",
      bestClass: isIntercontinental ? "Economy Non-Stop" : "Economy Saver",
      available: airKm >= 180,
      unavailableReason: airKm < 180 ? "Too short — airport security takes longer than driving or rail." : undefined,
      doorToDoorHours: Number(flightH.toFixed(2)),
      minUsd: Math.round(india ? Math.max(32, 26 + airKm * 0.032) : isIntercontinental ? 180 + airKm * 0.07 : 62 + airKm * 0.055),
      maxUsd: Math.round(india ? Math.max(60, 52 + airKm * 0.068) : isIntercontinental ? 320 + airKm * 0.13 : 125 + airKm * 0.11),
      avgUsd: Math.round(india ? Math.max(46, 39 + airKm * 0.05) : isIntercontinental ? 250 + airKm * 0.1 : 94 + airKm * 0.082),
      co2Kg: Math.round(airKm * 0.155),
      peaceScore: isIntercontinental ? 80 : airKm > 600 ? 70 : 54,
      verdict: "Fastest across long corridors — saves a full day.",
      highlights: ["Ideal for distances > 500 km", "Includes airport security buffer"],
      bookingLabel: "Google Flights",
      bookingUrl: `https://www.google.com/travel/flights?q=Flights+from+${f}+to+${t}`,
    },
    {
      id: "train",
      label: "Train",
      bestClass: india ? (roadKm <= 550 ? "Vande Bharat / 3AC" : "2AC / 3AC Overnight") : "High-Speed / Regional Rail",
      available: landFeasible,
      unavailableReason: !landFeasible ? "No practical direct rail link across this international/ocean span." : undefined,
      doorToDoorHours: Number(trainH.toFixed(2)),
      minUsd: Math.round(india ? Math.max(4, 3 + roadKm * 0.008) : 16 + roadKm * 0.06),
      maxUsd: Math.round(india ? Math.max(14, 9 + roadKm * 0.022) : 40 + roadKm * 0.11),
      avgUsd: Math.round(india ? Math.max(9, 6 + roadKm * 0.015) : 28 + roadKm * 0.085),
      co2Kg: Math.round(roadKm * 0.028),
      peaceScore: !landFeasible ? 0 : roadKm < 1500 ? 86 : 74,
      verdict: "Most peaceful & lowest-carbon way with full legroom.",
      highlights: ["Station-to-city-center arrival", "Walk around & sleep horizontally"],
      bookingLabel: india ? "IRCTC Official" : "Rome2rio Rail",
      bookingUrl: india ? "https://www.irctc.co.in/nget/train-search" : mapsTransitUrl,
    },
    {
      id: "train_ur",
      label: "Train (Unreserved / UR)",
      bestClass: india ? "General / GS / II (UTS)" : "Regional Unreserved",
      available: landFeasible && roadKm <= 1650,
      unavailableReason: !landFeasible
        ? "No practical unreserved rail route across this ocean/international span."
        : roadKm > 1650
          ? "Over 26+ hrs unreserved — use SL/3AC reserved train instead."
          : undefined,
      doorToDoorHours: Number((roadKm / (india ? 54 : 85) + 0.75).toFixed(2)),
      minUsd: Math.max(1, Math.round(india ? 0.35 + roadKm * 0.0026 : 5 + roadKm * 0.038)),
      maxUsd: Math.max(2, Math.round(india ? 0.9 + roadKm * 0.0044 : 10 + roadKm * 0.06)),
      avgUsd: Math.max(1, Math.round(india ? 0.6 + roadKm * 0.0035 : 8 + roadKm * 0.049)),
      co2Kg: Math.round(roadKm * 0.022),
      peaceScore: !landFeasible ? 0 : roadKm <= 220 ? 52 : roadKm <= 550 ? 32 : 18,
      verdict: roadKm <= 260 ? "Cheapest student/budget pick via UTS paperless ticket." : "Lowest fare, expect crowding & no guaranteed seat.",
      highlights: india
        ? ["Book QR ticket via UTS app outside station", "Queue 35–45m early near GS/UR coach markers"]
        : ["Walk-on flexible local rail pass"],
      bookingLabel: india ? "UTS Official" : "Live Rail Map",
      bookingUrl: india ? "https://www.utsonmobile.indianrail.gov.in/" : mapsTransitUrl,
    },
    {
      id: "bus",
      label: "Bus",
      bestClass: india ? "AC Sleeper / Volvo" : "Intercity Coach",
      available: landFeasible && roadKm <= 1650,
      unavailableReason: !landFeasible
        ? "Overland bus isn't feasible across this international/ocean distance."
        : roadKm > 1650
          ? "Over 30+ hrs on highway — flight or train recommended."
          : undefined,
      doorToDoorHours: Number(busH.toFixed(2)),
      minUsd: Math.round(india ? Math.max(5, 3 + roadKm * 0.011) : 12 + roadKm * 0.03),
      maxUsd: Math.round(india ? Math.max(12, 7 + roadKm * 0.024) : 28 + roadKm * 0.055),
      avgUsd: Math.round(india ? Math.max(8, 5 + roadKm * 0.017) : 20 + roadKm * 0.042),
      co2Kg: Math.round(roadKm * 0.048),
      peaceScore: !landFeasible ? 0 : roadKm < 400 ? 64 : 34,
      verdict: "Strong last-minute backup, tiring on long highway stretches.",
      highlights: ["Frequent neighborhood pickups", "Seats available when rail sells out"],
      bookingLabel: india ? "redBus" : "Rome2rio Coach",
      bookingUrl: india ? "https://www.redbus.in/" : `https://www.rome2rio.com/map/${f}/${t}`,
    },
    {
      id: "car",
      label: "Drive / Cab",
      bestClass: "Hatchback / SUV (2 sharing)",
      available: landFeasible && roadKm <= 1400,
      unavailableReason: !landFeasible
        ? "Not reachable by continuous road route."
        : roadKm > 1400
          ? "Multi-day highway drive — split into overnight stops."
          : undefined,
      doorToDoorHours: Number(carH.toFixed(2)),
      minUsd: Math.round((roadKm * (india ? 0.075 : 0.14)) / 2),
      maxUsd: Math.round((roadKm * (india ? 0.115 : 0.22)) / 2),
      avgUsd: Math.round((roadKm * (india ? 0.095 : 0.18)) / 2),
      co2Kg: Math.round((roadKm * 0.145) / 2),
      peaceScore: !landFeasible ? 0 : roadKm < 320 ? 78 : 44,
      verdict: "Total freedom for photo stops, best split across 3–4 travelers.",
      highlights: ["Door-to-door control", "Zero luggage restrictions"],
      bookingLabel: "Google Maps Route",
      bookingUrl: mapsDriveUrl,
    },
  ];

  const avail = raw.filter((r) => r.available);
  const pool = avail.length > 0 ? avail : raw;
  const minAvg = Math.min(...pool.map((r) => r.avgUsd));
  const maxAvg = Math.max(...pool.map((r) => r.avgUsd));
  const minH = Math.min(...pool.map((r) => r.doorToDoorHours));
  const maxH = Math.max(...pool.map((r) => r.doorToDoorHours));

  const options: TransitOption[] = raw.map((r) => {
    if (!r.available) {
      return { ...r, moneyScore: 0, speedScore: 0, matchScore: 0 };
    }
    const moneyScore = maxAvg === minAvg ? 80 : Math.round(100 - ((r.avgUsd - minAvg) / (maxAvg - minAvg)) * 78);
    const speedScore = maxH === minH ? 80 : Math.round(100 - ((r.doorToDoorHours - minH) / (maxH - minH)) * 80);
    const matchScore = Math.round(
      weights.cost * moneyScore + weights.peace * r.peaceScore + weights.speed * speedScore
    );
    return { ...r, moneyScore, speedScore, matchScore };
  });

  const availScored = options.filter((o) => o.available);
  const bestPool = availScored.length > 0 ? availScored : options;
  const bestOverall = [...bestPool].sort((a, b) => b.matchScore - a.matchScore)[0];
  const bestMoney = [...bestPool].sort((a, b) => a.avgUsd - b.avgUsd)[0];
  const bestPeace = [...bestPool].sort((a, b) => b.peaceScore - a.peaceScore)[0];
  const bestSpeed = [...bestPool].sort((a, b) => a.doorToDoorHours - b.doorToDoorHours)[0];

  return {
    from,
    to,
    airKm,
    roadKm,
    isLiveRoad,
    isGlobalLookup: from.source === "global" || to.source === "global",
    isIntercontinental,
    options,
    bestOverall,
    bestMoney,
    bestPeace,
    bestSpeed,
  };
}

/**
 * Synchronous wrapper retained for offline AI Assistant & instant local hub checks.
 */
export function compareTransit(
  fromName: string,
  toName: string,
  priority: RoutePriority
): RouteResult | null {
  const from = findExactLocalCity(fromName);
  const to = findExactLocalCity(toName);
  if (!from || !to) return null;
  return compareTransitCoords(from, to, priority, null);
}
