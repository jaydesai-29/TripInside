import { DESTINATIONS } from "../data/destinations";
import { getCountryGuide } from "../data/countryGuides";
import { getPlaceInsight } from "../data/placeInsights";
import { auditTrip } from "./tripDoctor";
import { compareTransitModes } from "./routeCompare";
import { fetchCityWeather } from "./services";
import type { AppRoute, CurrencyCode, DestinationTemplate, Trip, TripStyle } from "../types";
import { daysBetween, formatMoney, getTripRouteDistanceKm, getTripTotalSpentUsd } from "./utils";

export interface LocalAiReply {
  text: string;
  modelLabel: string;
  action?: { label: string; route: AppRoute };
  followUps?: string[];
  rememberedCity?: string;
}

function findMentionedDestinations(text: string): DestinationTemplate[] {
  const s = text.toLowerCase();
  const hits: Array<{ dest: DestinationTemplate; pos: number; len: number }> = [];

  for (const d of DESTINATIONS) {
    const candidates = [d.name.toLowerCase(), d.id.toLowerCase()];
    // Also match first part of composite names like "Leh-Ladakh" -> "ladakh"/"leh", "Cairo & Giza" -> "cairo"/"giza"
    for (const part of d.name.toLowerCase().split(/[\s&,-]+/)) {
      if (part.length >= 4 && !["city", "coast", "island", "islands", "falls", "lake", "backwaters"].includes(part)) {
        candidates.push(part);
      }
    }
    if (d.id === "newyork") candidates.push("nyc");
    if (d.id === "delhi") candidates.push("delhi");
    if (d.id === "pondicherry") candidates.push("pondicherry", "pondy");
    if (d.id === "mysuru") candidates.push("mysore");
    if (d.id === "bengaluru") candidates.push("bangalore");

    for (const c of candidates) {
      const idx = s.indexOf(c);
      if (idx !== -1) {
        hits.push({ dest: d, pos: idx, len: c.length });
        break;
      }
    }
  }

  return hits
    .sort((a, b) => a.pos - b.pos || b.len - a.len)
    .filter((item, i, arr) => arr.findIndex((x) => x.dest.id === item.dest.id) === i)
    .map((h) => h.dest);
}

function parseDays(text: string): number | null {
  const m = text.match(/\b(\d{1,2})\s*(?:day|days|d|night|nights)\b/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 21 ? n : null;
}

function parseBudget(text: string, currency: CurrencyCode): number | null {
  const kMatch = text.match(/(?:under|budget|within|max|around)?\s*(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)?\s*(\d+(?:\.\d+)?)\s*(k)\b/i);
  if (kMatch) {
    const val = Number(kMatch[1]) * 1000;
    return currency === "INR" ? val / 84 : val;
  }
  const nMatch = text.match(/(?:under|budget|within|max)\s*(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)?\s*(\d[\d,]{2,})/i);
  if (nMatch) {
    const val = Number(nMatch[1].replace(/,/g, ""));
    if (!Number.isFinite(val)) return null;
    if (/\$|usd/i.test(text)) return val;
    if (/₹|rs|inr/i.test(text) || currency === "INR") return val / 84;
    return val;
  }
  return null;
}

function detectStyle(text: string): TripStyle | null {
  const s = text.toLowerCase();
  if (/\b(food|eat|street food|cafe|café|culinary|biryani|ramen)\b/.test(s)) return "food";
  if (/\b(relax|chill|beach|spa|peaceful|honeymoon|slow|calm|quiet)\b/.test(s)) return "relaxed";
  if (/\b(adventure|trek|hike|mountain|rafting|thrill|pass|bike)\b/.test(s)) return "adventure";
  if (/\b(nature|lake|forest|scenic|valley|waterfall|island|safari)\b/.test(s)) return "nature";
  if (/\b(history|heritage|fort|temple|museum|culture|cultural|palace)\b/.test(s)) return "cultural";
  return null;
}

function detectRegion(text: string): DestinationTemplate["region"] | null {
  const s = text.toLowerCase();
  if (/\bindia\b|\bindian\b|\bdomestic\b/.test(s)) return "India";
  if (/\beurope\b|\bschengen\b/.test(s)) return "Europe";
  if (/\basia\b|\bsoutheast asia\b/.test(s)) return "Asia";
  if (/\bmiddle east\b|\bgulf\b/.test(s)) return "Middle East";
  if (/\bafrica\b/.test(s)) return "Africa";
  if (/\bamerica|\busa\b|\bcanada\b|\bsouth america\b/.test(s)) return "Americas";
  if (/\boceania\b|\baustralia\b|\bnew zealand\b|\bpacific\b/.test(s)) return "Oceania";
  return null;
}

/**
 * Intelligent zero-cost local travel copilot grounded in all 110 curated destinations,
 * active trips, live Open-Meteo weather, Trip Doctor audits, route comparison & visa guides.
 * Supports multi-turn memory via `lastCity`.
 */
export async function runLocalAssistant(
  query: string,
  trips: Trip[],
  currency: CurrencyCode,
  homeCity: string,
  lastCity?: string
): Promise<LocalAiReply> {
  const s = query.toLowerCase().trim();
  const active = trips[0];
  let mentioned = findMentionedDestinations(query);
  const usesPronoun = /\b(there|it|that city|that place|this place)\b/.test(s);
  if (mentioned.length === 0 && lastCity && (usesPronoun || /\b(weather|visa|cost|budget|plan|itinerary|best time|season|safety|sos|route|days)\b/.test(s))) {
    const prev = findMentionedDestinations(lastCity);
    if (prev.length > 0) mentioned = prev;
  }

  // 1. Greeting
  if (/^(hi|hello|hey|namaste|yo|good\s+(morning|afternoon|evening))\b/.test(s) && s.length < 36) {
    return {
      modelLabel: "TripInside Local AI · 110 Places",
      text: `Hey! I'm **TripInside AI** — connected to **${DESTINATIONS.length} real destinations**, live weather, route comparisons, and your **${trips.length} active trip(s)**.\n\nTry asking me to:\n- **Plan a trip:** *"Plan 4 days in Kyoto"*\n- **Compare two cities:** *"Compare Jaipur vs Udaipur"*\n- **Check live weather:** *"Weather in Leh-Ladakh"*\n- **Recommend places:** *"Best relaxed places in India under 30k"*`,
      followUps: ["Plan 4 days in Goa", "Compare Jaipur vs Udaipur", "Audit my active trip", "Best places in Europe"],
    };
  }

  // 2. Compare two cities side-by-side
  if (/\b(vs|versus|compare|difference|better between)\b/.test(s) && mentioned.length >= 2) {
    const [a, b] = mentioned;
    const guideA = getCountryGuide(a.country);
    const guideB = getCountryGuide(b.country);
    const [wa, wb] = await Promise.all([fetchCityWeather(a.lat, a.lng), fetchCityWeather(b.lat, b.lng)]);
    return {
      modelLabel: "TripInside Local AI · Live Weather",
      rememberedCity: a.name,
      text: `### ${a.name} vs ${b.name}\n\n- **Daily Budget:** ${a.name} **${formatMoney(a.avgDailyUsd, currency)}/day** vs ${b.name} **${formatMoney(b.avgDailyUsd, currency)}/day**\n- **Ideal Stay:** ${a.suggestedDays}d vs ${b.suggestedDays}d\n- **Best Season:** ${a.bestSeason} vs ${b.bestSeason}\n- **Live Weather:** ${wa ? `${wa.tempC}°C (${wa.label})` : "—"} vs ${wb ? `${wb.tempC}°C (${wb.label})` : "—"}\n- **Rating & Vibe:** ${a.rating.toFixed(1)}★ (${a.tags.join(", ")}) vs ${b.rating.toFixed(1)}★ (${b.tags.join(", ")})\n- **Visa (IN):** ${guideA.visa.IN.status} vs ${guideB.visa.IN.status}\n\n**Quick verdict:** Pick **${a.avgDailyUsd <= b.avgDailyUsd ? a.name : b.name}** for better value, or **${a.rating >= b.rating ? a.name : b.name}** for the higher traveler rating.`,
      action: { label: "Open Side-by-Side Compare", route: { view: "discover", tab: "compare" } },
      followUps: [`Plan ${a.suggestedDays} days in ${a.name}`, `Plan ${b.suggestedDays} days in ${b.name}`, `Weather in ${b.name}`],
    };
  }

  // 3. Live weather check for a mentioned city
  if (/\b(weather|temp|temperature|rain|climate|forecast|cold|hot)\b/.test(s) && mentioned.length >= 1) {
    const city = mentioned[0];
    const w = await fetchCityWeather(city.lat, city.lng);
    if (w) {
      const tip =
        w.code >= 51
          ? "Pack a compact umbrella/rain shell and keep indoor Plan B stops handy."
          : w.tempC >= 33
            ? "Schedule outdoor forts/walks before 10:30 AM and stay hydrated."
            : w.tempC <= 10
              ? "Carry warm layers and check sunrise/fog visibility for viewpoints."
              : "Great walking weather — ideal for outdoor sightseeing all day.";
      return {
        modelLabel: "TripInside Local AI · Open-Meteo Live",
        rememberedCity: city.name,
        text: `### Live Weather — ${city.name}, ${city.country}\n\n- **Now:** **${w.tempC}°C** · ${w.label}\n- **Wind:** ${w.windKmh} km/h\n- **Best Season:** ${city.bestSeason}\n\n**Packing tip:** ${tip}`,
        action: { label: "Inspect on 3D Atlas", route: { view: "discover", tab: "globe" } },
        followUps: [`Plan ${city.suggestedDays} days in ${city.name}`, `Visa & safety for ${city.name}`, `Compare ${city.name} vs Goa`],
      };
    }
  }

  // 4. Plan / itinerary generator for ANY of the 110 real destinations
  if (/\b(plan|itinerary|days?|schedule|trip to|visit|guide|things to do|highlights)\b/.test(s) && mentioned.length >= 1) {
    const city = mentioned[0];
    const reqDays = parseDays(s) ?? city.suggestedDays;
    const estTotal = city.avgDailyUsd * reqDays;
    const insight = getPlaceInsight(city.id);
    const guide = getCountryGuide(city.country);
    const dayLines = Array.from({ length: Math.min(reqDays, 5) }, (_, idx) => {
      const h = city.highlights[idx % city.highlights.length];
      if (idx === 0) return `- **Day 1 — Arrival & Signature Sight:** ${h.title} (${h.startTime}–${h.endTime}, ~${h.costUsd === 0 ? "Free" : formatMoney(h.costUsd, currency)}). ${h.notes}`;
      if (idx === 1 && city.highlights[1]) return `- **Day 2 — Local Flavor:** ${city.highlights[1].title} + neighborhood walk. *Tip: ${insight?.bestWay || "Use early morning slots."}*`;
      if (idx === 2 && city.highlights[2]) return `- **Day 3 — Golden Hour & Hidden Gems:** ${city.highlights[2].title} (${city.highlights[2].startTime}).`;
      return `- **Day ${idx + 1} — Slow Explore:** ${h.title} or optional day-trip / market crawl around ${city.name}.`;
    }).join("\n");

    return {
      modelLabel: "TripInside Local AI · 110 Places",
      rememberedCity: city.name,
      text: `### ${reqDays}-Day Blueprint: ${city.name}, ${city.country}\n*${city.tagline}*\n\n- **Est. Total (1 person):** **${formatMoney(estTotal, currency)}** (${formatMoney(city.avgDailyUsd, currency)}/day)\n- **Best Season:** ${city.bestSeason} · **Visa (IN):** ${guide.visa.IN.status}\n\n${dayLines}\n\n*(Estimates are planning guides — check official live portals before booking.)*`,
      action: { label: "Build in Blueprint Studio", route: { view: "planner" } },
      followUps: [`Weather in ${city.name}`, `Route from ${homeCity} to ${city.name}`, `SOS numbers in ${city.country}`],
    };
  }

  // 5. Route comparison (Flight / Train / Bus / Drive) using real routeCompare engine
  if (/\b(route|train|flight|bus|drive|how to reach|how to go|travel from|distance|to )\b/.test(s) && (mentioned.length >= 2 || /\bfrom\b/.test(s))) {
    const fromCity = mentioned.length >= 2 ? mentioned[0].name : homeCity || "Ahmedabad";
    const toCity = mentioned.length >= 2 ? mentioned[1].name : mentioned[0]?.name;
    if (toCity) {
      const fromObj = findMentionedDestinations(fromCity)[0] ?? { name: fromCity, country: "India", lat: 23.0225, lng: 72.5714 };
      const toObj = findMentionedDestinations(toCity)[0];
      if (toObj) {
        const cmp = compareTransitModes(
          { name: fromObj.name, country: fromObj.country, lat: fromObj.lat, lng: fromObj.lng },
          { name: toObj.name, country: toObj.country, lat: toObj.lat, lng: toObj.lng },
          new Date().toISOString().slice(0, 10),
          "balanced"
        );
        const lines = cmp.modes
          .filter((m) => m.available)
          .map((m) => `- **${m.label}** (${m.bestClass}): ${formatMoney(m.minCostUsd, currency)}–${formatMoney(m.maxCostUsd, currency)} · ${m.doorToDoorHours.toFixed(1)}h door-to-door · Peace **${m.peaceScore}/100**`)
          .join("\n");
        return {
          modelLabel: "TripInside Local AI · Route Engine",
          rememberedCity: toObj.name,
          text: `### Routes: ${fromObj.name} → ${toObj.name} (~${Math.round(cmp.roadKm)} km)\n\n${lines}\n\n- **Best Money:** ${cmp.bestMoney?.label ?? "—"} · **Most Peaceful:** ${cmp.bestPeace?.label ?? "—"} · **Fastest:** ${cmp.bestSpeed?.label ?? "—"}`,
          action: { label: "Open Live Route Compare", route: { view: "inside" } },
          followUps: [`Plan 4 days in ${toObj.name}`, `Weather in ${toObj.name}`],
        };
      }
    }
  }

  // 6. Active Trip Budget Analysis
  if (/\b(budget|cost|spend|spent|money|expensive|cheap|remaining|left)\b/.test(s) && !detectRegion(s) && !detectStyle(s)) {
    if (!active) {
      return {
        modelLabel: "TripInside Local AI",
        text: "You don't have an active trip yet! Open the **Blueprint Studio** to spin up a trip with live cost breakdowns, or ask me *\"Best budget places in India\"*.",
        action: { label: "Create Trip", route: { view: "planner" } },
        followUps: ["Best budget places in India", "Best places in Asia"],
      };
    }
    const spent = getTripTotalSpentUsd(active);
    const diff = active.budgetUsd - spent;
    const days = Math.max(1, daysBetween(active.startDate, active.endDate));
    return {
      modelLabel: "TripInside Local AI · Live Trip Data",
      text: `### Budget Check: ${active.title}\n\n- **Planned Spend:** **${formatMoney(spent, currency)}**\n- **Target Budget:** ${formatMoney(active.budgetUsd, currency)}\n- **Status:** ${diff >= 0 ? `**${formatMoney(diff, currency)} remaining**` : `**${formatMoney(Math.abs(diff), currency)} over budget**`}\n- **Avg / Day (${days}d):** ${formatMoney(spent / days, currency)}\n\nTip: Switch on **Plan B · Save 30%** inside Tools to trim top-spend stops instantly.`,
      action: { label: "Open Budget Breakdown", route: { view: "budget", tripId: active.id } },
      followUps: ["Audit my active trip", "Plan B save 30%", "Compare routes"],
    };
  }

  // 7. Trip Doctor / Audit
  if (/\b(health|doctor|overlap|conflict|check|audit|review|issue|problem)\b/.test(s) && active) {
    const a = auditTrip(active);
    const topFindings = a.findings.slice(0, 3).map((f) => `- **${f.title}:** ${f.detail}`).join("\n");
    return {
      modelLabel: "TripInside Local AI · Trip Doctor",
      text: `### Trip Doctor Report: ${active.title}\n\n- **Health Score:** **${a.score}/100** (${a.label})\n- **Overlaps:** ${a.stats.overlaps} · **Overpacked Days:** ${a.stats.overpackedDays} · **Total Distance:** ${Math.round(getTripRouteDistanceKm(active))} km\n\n${topFindings || "Everything looks balanced with zero clashes!"}`,
      action: { label: "Fix in Trip Doctor", route: { view: "inside" } },
      followUps: ["Budget check", "Plan B for rain"],
    };
  }

  // 8. Plan B / disruptions
  if (/\b(plan\s*b|rain|heat|delay|backup|cancel|reschedule|indoor)\b/.test(s)) {
    return {
      modelLabel: "TripInside Local AI · Plan B Engine",
      text: "### Plan B Contingency Options\n\nInside **Tools → Plan B**, you can flip any trip in one click:\n- **Rain / Heatwave:** Swaps outdoor sights for museums, cafés & indoor crafts.\n- **Delay +4h:** Shifts Day 1 timings forward cleanly.\n- **Save 30%:** Cuts top-cost optional activities.\n- **1-Click Undo:** Restore Plan A anytime.",
      action: { label: "Open Plan B Engine", route: { view: "inside" } },
      followUps: ["Audit my active trip", "Budget check"],
    };
  }

  // 9. Safety / SOS / Embassy / Scams
  if (/\b(sos|emergency|hospital|police|safe|safety|scam|embassy|ambulance|lost passport)\b/.test(s)) {
    const country = mentioned[0]?.country ?? active?.cities[0]?.country ?? "India";
    const g = getCountryGuide(country);
    return {
      modelLabel: "TripInside Local AI · Safety Guide",
      rememberedCity: mentioned[0]?.name,
      text: `### Safety & SOS — ${country}\n\n- **Police:** \`${g.emergency.police}\` · **Ambulance:** \`${g.emergency.ambulance}\`${g.emergency.tourist ? ` · **Tourist:** \`${g.emergency.tourist}\`` : ""}\n- **Local Watchout:** ${g.scams[0] || "Use metered rides and verify official ticket counters."}\n\nUse **Safety Radar** to scan real OpenStreetMap hospitals, pharmacies, police stations & embassies near your GPS.`,
      action: { label: "Open Live Safety Radar", route: { view: "inside" } },
      followUps: [`Visa info for ${country}`, "Plan B for rain"],
    };
  }

  // 10. Visa / Passport / Packing / Plugs
  if (/\b(passport|visa|luggage|bag|pack|packing|plug|voltage|currency|timezone|clock|tipping)\b/.test(s)) {
    const country = mentioned[0]?.country ?? active?.cities[0]?.country ?? "Japan";
    const g = getCountryGuide(country);
    return {
      modelLabel: "TripInside Local AI · Travel Essentials",
      text: `### Essentials — ${country}\n\n- **Visa (Indian Passport):** **${g.visa.IN.status}** (${g.visa.IN.days}${g.visa.IN.feeUsd > 0 ? `, ~${formatMoney(g.visa.IN.feeUsd, currency)}` : ", Free"})\n- **Power Plug / Voltage:** ${g.plugType}\n- **Tipping:** ${g.tipping}\n- **Tap Water:** ${g.tapWater}\n- **Getting Around:** ${g.transportApp}`,
      action: { label: "Open Visa & Utilities", route: { view: "inside" } },
      followUps: [`SOS numbers in ${country}`, "Plan B for rain"],
    };
  }

  // 11. 3D Globe / Atlas / Discover
  if (/\b(globe|3d|earth|satellite|atlas|map|quiz|postcard)\b/.test(s)) {
    return {
      modelLabel: "TripInside Local AI",
      text: "The **Real-World 3D Atlas** uses live Esri satellite imagery, country borders, OpenStreetMap streets & OpenTopoMap terrain — with **110 curated destinations** plus search for *any* city or landmark on Earth.",
      action: { label: "Launch 3D Earth", route: { view: "discover", tab: "globe" } },
      followUps: ["Best places in Europe", "Compare Tokyo vs Kyoto"],
    };
  }

  // 12. Smart Destination Recommender (filter all 110 places by region, style, budget!)
  const region = detectRegion(s);
  const style = detectStyle(s);
  const maxUsd = parseBudget(s, currency);
  const reqDays = parseDays(s) ?? 4;

  if (region || style || maxUsd || /\b(best|top|recommend|suggest|where should|places|destination|trip ideas|ideas)\b/.test(s)) {
    let matches = [...DESTINATIONS];
    if (region) matches = matches.filter((d) => d.region === region);
    if (style) matches = matches.filter((d) => d.tags.includes(style));
    if (maxUsd) matches = matches.filter((d) => d.avgDailyUsd * reqDays <= maxUsd * 1.15);
    matches.sort((a, b) => b.rating - a.rating || a.avgDailyUsd - b.avgDailyUsd);
    const top = matches.slice(0, 5);
    if (top.length > 0) {
      const list = top
        .map((d) => `- **${d.name}, ${d.country}** (${d.rating.toFixed(1)}★ · **${formatMoney(d.avgDailyUsd, currency)}/day** · ${d.bestSeason}) — ${d.tagline}`)
        .join("\n");
      return {
        modelLabel: "TripInside Local AI · 110 Places",
        rememberedCity: top[0].name,
        text: `### Top Matches${region ? ` in ${region}` : ""}${style ? ` · ${style}` : ""}\n\n${list}`,
        action: { label: "Explore All 110 Places", route: { view: "discover", tab: "explore" } },
        followUps: [`Plan ${top[0].suggestedDays} days in ${top[0].name}`, `Compare ${top[0].name} vs ${top[1]?.name ?? "Goa"}`, `Weather in ${top[0].name}`],
      };
    }
  }

  // 13. Fallback for a single city mentioned casually (e.g. just "Santorini" or "Dubai?")
  if (mentioned.length === 1) {
    const city = mentioned[0];
    const w = await fetchCityWeather(city.lat, city.lng);
    return {
      modelLabel: "TripInside Local AI · 110 Places",
      rememberedCity: city.name,
      text: `### ${city.name}, ${city.country}\n${city.tagline}\n\n- **Rating:** ${city.rating.toFixed(1)}★ · **Best Season:** ${city.bestSeason}\n- **Est. Daily Budget:** **${formatMoney(city.avgDailyUsd, currency)}/day** · **Ideal Stay:** ${city.suggestedDays} days\n${w ? `- **Live Weather:** **${w.tempC}°C** (${w.label})\n` : ""}- **Top Highlights:** ${city.highlights.map((h) => h.title).join(" · ")}`,
      action: { label: "View on 3D Atlas", route: { view: "discover", tab: "globe" } },
      followUps: [`Plan ${city.suggestedDays} days in ${city.name}`, `Visa & safety for ${city.name}`, `Route from ${homeCity} to ${city.name}`],
    };
  }

  // 14. Helpful default with live context
  return {
    modelLabel: "TripInside Local AI · 110 Places",
    text: `I didn't match a specific city for that yet, and **no cloud LLM key** is connected (add \`GEMINI_API_KEY\` or \`GROQ_API_KEY\` in \`.dev.vars\` for open-ended GPT/Gemini/Llama chat).\n\nRight now I can still answer smartly from **${DESTINATIONS.length} real destinations** & live APIs:\n- *"Plan 4 days in Bali"*\n- *"Compare Tokyo vs Kyoto"*\n- *"Weather in Interlaken"*\n- *"Best relaxed places in India under 30k"*\n- *"Audit my trip"* or *"Budget check"*`,
    action: { label: "Explore 110 Places", route: { view: "discover", tab: "explore" } },
    followUps: ["Best places in India", "Compare Jaipur vs Udaipur", "Plan 4 days in Tokyo", "Audit my active trip"],
  };
}
