import DESTINATIONS_RAW from "../data/destinations.json";
import GUIDES_RAW from "../data/countryGuides.json";
import { compareTransit } from "./routeEngine";
import { money, fmtHours } from "./format";
import type { CountryGuide, CurrencyCode, Destination } from "../types";

const DESTINATIONS = DESTINATIONS_RAW as Destination[];
const GUIDES = GUIDES_RAW as Record<string, CountryGuide>;

export function replyLocalAi(
  prompt: string,
  currency: CurrencyCode,
  lastCity?: string
): { reply: string; cityMentioned?: string } {
  const q = prompt.trim().toLowerCase();
  const matched = DESTINATIONS.find(
    (d) => q.includes(d.name.toLowerCase()) || q.includes(d.id.toLowerCase())
  );
  const city =
    matched ??
    (lastCity ? DESTINATIONS.find((d) => d.name.toLowerCase() === lastCity.toLowerCase()) : undefined);

  // Route comparison question (e.g. "Ahmedabad to Lucknow")
  const arrow = q.match(/([a-z\s]{3,20})\s+(?:to|->|→)\s+([a-z\s]{3,20})/i);
  if (arrow) {
    const res = compareTransit(arrow[1].trim(), arrow[2].trim(), "balanced");
    if (res) {
      return {
        reply: [
          `Route Intel: ${res.from.name} → ${res.to.name} (~${res.roadKm} km)`,
          "",
          `• Best Overall: ${res.bestOverall.label} (${res.bestOverall.matchScore}/100)`,
          `• Cheapest: ${res.bestMoney.label} (~${money(res.bestMoney.avgUsd, currency)}/person)`,
          `• Most Peaceful: ${res.bestPeace.label} (Peace ${res.bestPeace.peaceScore}/100)`,
          `• Fastest: ${res.bestSpeed.label} (${fmtHours(res.bestSpeed.doorToDoorHours)} door-to-door)`,
          "",
          "Open the Routes tab to compare CO₂ & official booking links.",
        ].join("\n"),
      };
    }
  }

  // Emergency / safety / visa
  if (city && /(safe|sos|police|visa|water|plug|scam|emergency)/.test(q)) {
    const g = GUIDES[city.country];
    if (g) {
      return {
        cityMentioned: city.name,
        reply: [
          `${city.country} Safety & Essentials (${city.name})`,
          "",
          `• Police: ${g.emergency.police}  ·  Medical: ${g.emergency.ambulance}${g.emergency.tourist ? `  ·  Tourist: ${g.emergency.tourist}` : ""}`,
          `• Tap water: ${g.tapWater}  ·  Plug: ${g.plugType}`,
          `• Visa (IN passport): ${g.visa.IN?.status ?? "Check embassy"} (${g.visa.IN?.days ?? "varies"})`,
          `• Scam watch: ${g.scams[0] ?? "Use official ticket counters."}`,
        ].join("\n"),
      };
    }
  }

  // Destination itinerary / overview
  if (city) {
    const lines = city.highlights.slice(0, 3).map(
      (h) => `• ${h.startTime} — ${h.title} (${money(h.costUsd, currency)})`
    );
    return {
      cityMentioned: city.name,
      reply: [
        `${city.name}, ${city.country} · ${city.rating}★`,
        city.tagline,
        "",
        `Ideal stay: ${city.suggestedDays} days  ·  Best season: ${city.bestSeason}`,
        `Est. daily budget: ${money(city.avgDailyUsd, currency)} / person`,
        "",
        "Top highlights:",
        ...lines,
        "",
        "Ask me about safety/visa, or type e.g. 'Ahmedabad to Lucknow'.",
      ].join("\n"),
    };
  }

  return {
    reply: [
      "I'm TripInside AI (offline-ready local engine covering all 110 real destinations).",
      "",
      "Try asking:",
      "• \"Plan Kyoto\"",
      "• \"Ahmedabad to Lucknow\"",
      "• \"Japan safety & visa\"",
      "• \"Tell me about Fiji\"",
    ].join("\n"),
  };
}
