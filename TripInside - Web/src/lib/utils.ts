import type { ActivityCategory, CurrencyCode, DistanceUnit, Trip } from "../types";

export const CURRENCY_RATES: Record<CurrencyCode, { rate: number; symbol: string; locale: string; label: string }> = {
  INR: { rate: 93.5, symbol: "₹", locale: "en-IN", label: "Indian Rupee (INR)" },
  USD: { rate: 1, symbol: "$", locale: "en-US", label: "US Dollar (USD)" },
  EUR: { rate: 0.9366, symbol: "€", locale: "en-IE", label: "Euro (EUR)" },
  GBP: { rate: 0.7824, symbol: "£", locale: "en-GB", label: "British Pound (GBP)" },
  JPY: { rate: 162.57, symbol: "¥", locale: "ja-JP", label: "Japanese Yen (JPY)" },
};

let fxMeta: { live: boolean; date: string } = { live: false, date: "2026-12-28" };

export function applyLiveFxRates(
  rates: Partial<Record<CurrencyCode, number>>,
  date: string
): void {
  (["INR", "EUR", "GBP", "JPY"] as CurrencyCode[]).forEach((code) => {
    const val = rates[code];
    if (typeof val === "number" && Number.isFinite(val) && val > 0) {
      CURRENCY_RATES[code].rate = val;
    }
  });
  fxMeta = { live: true, date };
}

export function getFxMeta(): { live: boolean; date: string } {
  return fxMeta;
}

export function formatMoney(amountUsd: number, currency: CurrencyCode): string {
  const cfg = CURRENCY_RATES[currency];
  const converted = amountUsd * cfg.rate;
  return new Intl.NumberFormat(cfg.locale, {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "JPY" || currency === "INR" ? 0 : 0,
  }).format(converted);
}

export function fromUsd(amountUsd: number, currency: CurrencyCode): number {
  return Math.round(amountUsd * CURRENCY_RATES[currency].rate);
}

export function toUsd(amountInCurrency: number, currency: CurrencyCode): number {
  return amountInCurrency / CURRENCY_RATES[currency].rate;
}

export const CATEGORY_META: Record<
  ActivityCategory,
  { label: string; color: string; bg: string; border: string }
> = {
  sightseeing: { label: "Sightseeing", color: "#0B6E99", bg: "#E6F3F8", border: "#B7DFEE" },
  food: { label: "Food & Dining", color: "#B45309", bg: "#FEF3C7", border: "#FDE68A" },
  transit: { label: "Transit", color: "#0F766E", bg: "#CCFBF1", border: "#99F6E4" },
  lodging: { label: "Lodging", color: "#4338CA", bg: "#E0E7FF", border: "#C7D2FE" },
  other: { label: "Experiences", color: "#475569", bg: "#F1F5F9", border: "#CBD5E1" },
};

export function daysBetween(startDate: string, endDate: string): number {
  const a = new Date(`${startDate}T00:00:00Z`).getTime();
  const b = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 1;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

export function addDays(dateStr: string, offset: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(km: number, units: DistanceUnit): string {
  if (units === "mi") return `${Math.round(km * 0.621371).toLocaleString()} mi`;
  return `${Math.round(km).toLocaleString()} km`;
}

export function getTripTotalSpentUsd(trip: Trip): number {
  return trip.activities.reduce((sum, a) => sum + a.costUsd, 0);
}

export function getTripRouteDistanceKm(trip: Trip): number {
  let total = 0;
  for (let i = 1; i < trip.cities.length; i++) {
    total += haversineKm(
      trip.cities[i - 1].lat,
      trip.cities[i - 1].lng,
      trip.cities[i].lat,
      trip.cities[i].lng
    );
  }
  return total;
}

export function uid(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function encodeShareTrip(trip: Trip): string {
  try {
    const json = JSON.stringify(trip);
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  } catch {
    return "";
  }
}

export function decodeShareTrip(encoded: string): Trip | null {
  try {
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((encoded.length + 3) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Trip;
    if (!parsed || !parsed.title || !Array.isArray(parsed.cities)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildTripIdempotencyNote(): string {
  return new Date().toISOString();
}

export function isReducedMotionPreferred(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Generates and downloads a standards-compliant .ics calendar file
 * so users can import their TripInside itinerary directly into Google/Apple/Outlook Calendar.
 */
export function downloadTripIcs(trip: Trip): void {
  const esc = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  const fmtDt = (dateStr: string, timeStr: string) => {
    const d = dateStr.replace(/-/g, "");
    const t = (timeStr || "09:00").replace(":", "").padEnd(4, "0");
    return `${d}T${t}00`;
  };

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TripInside//Travel Itinerary//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${esc(trip.title)}`,
  ];

  const cityMap = new Map(trip.cities.map((c) => [c.id, c]));
  trip.activities.forEach((act) => {
    const city = cityMap.get(act.cityId);
    if (!city) return;
    const dateStr = addDays(city.arrivalDate, Math.max(0, act.dayIndex - 1));
    lines.push(
      "BEGIN:VEVENT",
      `UID:${act.id}@tripinside.local`,
      `DTSTART:${fmtDt(dateStr, act.startTime)}`,
      `DTEND:${fmtDt(dateStr, act.endTime || act.startTime)}`,
      `SUMMARY:${esc(`${act.title} (${city.name})`)}`,
      `LOCATION:${esc(act.location || `${city.name}, ${city.country}`)}`,
      `DESCRIPTION:${esc(act.notes || CATEGORY_META[act.category].label)}`,
      "END:VEVENT"
    );
  });
  lines.push("END:VCALENDAR");

  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${trip.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
