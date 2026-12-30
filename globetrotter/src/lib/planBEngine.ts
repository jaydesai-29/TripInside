import type { ActivityItem, Trip, WeatherInfo } from "../types";
import { uid } from "./utils";

export type PlanBScenario = "weather" | "delay" | "budget" | "fatigue";

export interface PlanBSwap {
  id: string;
  cityId: string;
  cityName: string;
  dayIndex: number;
  originalActivityId: string;
  action: "replace" | "shift" | "remove";
  reason: string;
  original: ActivityItem;
  replacement?: ActivityItem;
  savingsUsd: number;
}

export interface PlanBAnalysis {
  scenario: PlanBScenario;
  headline: string;
  summary: string;
  totalSavingsUsd: number;
  swaps: PlanBSwap[];
  liveWeatherTrigger?: string;
}

const OUTDOOR_RE =
  /\b(fort|beach|hike|walk|boat|sunset|sunrise|terrace|garden|park|lake|mountain|pass|stupa|falls|waterfall|island|safari|pyramid|desert|outdoor|trail|cliff|bridge|ferry|cable|gondola|kayak|snorkel|stepwell|viewpoint|bazaar|market|street)\b/i;

const INDOOR_SWAPS: Record<string, Array<{ title: string; notes: string; costUsd: number; category: ActivityItem["category"] }>> = {
  jaipur: [
    { title: "Albert Hall Museum & Indoor Galleries", notes: "Covered Indo-Saracenic museum with rare carpets & artwork.", costUsd: 5, category: "sightseeing" },
    { title: "Artisan Block-Printing Workshop", notes: "Indoor hands-on indigo & cotton printing studio.", costUsd: 14, category: "other" },
    { title: "Covered Rajasthani Thali & Chai Lounge", notes: "Slow indoor heritage lunch out of rain/heat.", costUsd: 12, category: "food" },
  ],
  udaipur: [
    { title: "City Palace Indoor Crystal & Armoury Rooms", notes: "Shaded historic palace interiors & lakeside balconies.", costUsd: 10, category: "sightseeing" },
    { title: "Bagore Ki Haveli Cultural Museum", notes: "Indoor folk gallery & evening puppet/dance hall.", costUsd: 6, category: "other" },
    { title: "Lakeside Glasshouse Café Afternoon", notes: "Covered panoramic view over Lake Pichola.", costUsd: 9, category: "food" },
  ],
  goa: [
    { title: "Houses of Goa & Reis Magos Gallery", notes: "Quiet indoor architectural museum & cultural center.", costUsd: 6, category: "sightseeing" },
    { title: "Goan Spice & Home-Cooking Class", notes: "Cook traditional fish curry & bebinca indoors.", costUsd: 22, category: "food" },
    { title: "Boutique Bakery & Roastery Afternoon", notes: "Rain-proof coffee, poee sandwiches & reading break.", costUsd: 8, category: "food" },
  ],
  tokyo: [
    { title: "teamLab / Mori Art Indoor Museum", notes: "Weather-proof immersive digital & modern art.", costUsd: 24, category: "sightseeing" },
    { title: "Depachika Food Hall Tasting Crawl", notes: "Underground gourmet department store halls.", costUsd: 16, category: "food" },
    { title: "Tokyo National Museum (Ueno)", notes: "Quiet indoor samurai & ceramics galleries.", costUsd: 8, category: "sightseeing" },
  ],
  kyoto: [
    { title: "Nishiki Covered Market Food Stroll", notes: "Arcade-roofed historic food hall for warm bites.", costUsd: 14, category: "food" },
    { title: "Indoor Matcha Tea Ceremony", notes: "Traditional quiet tatami room experience.", costUsd: 22, category: "other" },
    { title: "Kyoto Railway / Manga Museum", notes: "Fully indoor half-day backup near central rail.", costUsd: 10, category: "sightseeing" },
  ],
  paris: [
    { title: "Musée d'Orsay Covered Gallery", notes: "Impressionist masterpieces under the iconic glass roof.", costUsd: 18, category: "sightseeing" },
    { title: "Historic Covered Passages Walk", notes: "19th-century glass-roofed arcades & bookshops.", costUsd: 0, category: "sightseeing" },
    { title: "Classic Parisian Bistro Long Lunch", notes: "Unhurried indoor wine & French onion soup stop.", costUsd: 26, category: "food" },
  ],
  london: [
    { title: "British Museum / V&A (Free Entry)", notes: "World-class indoor galleries — zero ticket needed.", costUsd: 0, category: "sightseeing" },
    { title: "Covered Borough / Leadenhall Market", notes: "Sheltered Victorian food & craft halls.", costUsd: 15, category: "food" },
    { title: "Cozy Pub Sunday Roast / Tea House", notes: "Warm classic indoor London refuge.", costUsd: 20, category: "food" },
  ],
  dubai: [
    { title: "Museum of the Future / Louvre Indoor", notes: "Air-conditioned architectural icons.", costUsd: 35, category: "sightseeing" },
    { title: "Alserkal Indoor Art Galleries & Coffee", notes: "Contemporary creative district fully indoors.", costUsd: 8, category: "other" },
    { title: "Dubai Aquarium & Indoor Viewing", notes: "Cool escape during peak midday heat.", costUsd: 38, category: "sightseeing" },
  ],
  singapore: [
    { title: "Cloud Forest & Flower Dome (A/C)", notes: "Iconic cooled indoor conservatory domes.", costUsd: 24, category: "sightseeing" },
    { title: "National Gallery Singapore", notes: "Air-conditioned Southeast Asian art collection.", costUsd: 14, category: "sightseeing" },
    { title: "Covered Hawker Centre Food Crawl", notes: "Try Michelin-Bib dishes out of tropical rain.", costUsd: 9, category: "food" },
  ],
};

function genericIndoorFor(cityName: string, idx: number) {
  const pool = [
    { title: `${cityName} City Heritage Museum`, notes: "Sheltered local history & art galleries.", costUsd: 8, category: "sightseeing" as const },
    { title: `Local Cooking / Craft Workshop (${cityName})`, notes: "Hands-on indoor cultural backup.", costUsd: 18, category: "other" as const },
    { title: `Slow Café & Covered Market Stop (${cityName})`, notes: "Relaxed weather-proof neighborhood break.", costUsd: 9, category: "food" as const },
  ];
  return pool[idx % pool.length];
}

function shiftTime(hhmm: string, addHours: number): string {
  const [h, m] = (hhmm || "09:00").split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const next = Math.min(22, Math.max(6, h + addHours));
  return `${String(next).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function detectWeatherTrigger(
  trip: Trip,
  weatherMap: Record<string, WeatherInfo>
): string | undefined {
  for (const city of trip.cities) {
    const w = weatherMap[city.id];
    if (!w) continue;
    if (w.code >= 95) return `Thunderstorm reported in ${city.name} (${w.label}, ${w.tempC}°C)`;
    if (w.code >= 51) return `Rain/snow detected in ${city.name} (${w.label}, ${w.tempC}°C)`;
    if (w.tempC >= 36) return `Extreme heat in ${city.name} (${w.tempC}°C) — indoor midday swaps suggested`;
    if (w.windKmh >= 35) return `Strong wind in ${city.name} (${w.windKmh} km/h) — skip boats/cableways`;
  }
  return undefined;
}

/**
 * Generates actionable, reversible Plan B swaps tailored to the user's real itinerary.
 */
export function buildPlanB(
  trip: Trip,
  scenario: PlanBScenario,
  weatherMap: Record<string, WeatherInfo> = {}
): PlanBAnalysis {
  const cityMap = new Map(trip.cities.map((c) => [c.id, c]));
  const swaps: PlanBSwap[] = [];
  const liveWeatherTrigger = detectWeatherTrigger(trip, weatherMap);

  if (scenario === "weather") {
    const cursorByCity = new Map<string, number>();
    trip.activities.forEach((act) => {
      if (act.category === "lodging" || act.category === "transit") return;
      if (!OUTDOOR_RE.test(`${act.title} ${act.notes}`)) return;
      const city = cityMap.get(act.cityId);
      if (!city) return;
      const key = city.name.toLowerCase();
      const idx = cursorByCity.get(key) ?? 0;
      cursorByCity.set(key, idx + 1);
      const curated = INDOOR_SWAPS[key];
      const pick = curated ? curated[idx % curated.length] : genericIndoorFor(city.name, idx);
      const replacement: ActivityItem = {
        ...act,
        id: uid("act"),
        title: pick.title,
        notes: `${pick.notes} (Plan B indoor swap)`,
        category: pick.category,
        costUsd: pick.costUsd * Math.max(1, trip.travelers),
      };
      swaps.push({
        id: uid("pb"),
        cityId: city.id,
        cityName: city.name,
        dayIndex: act.dayIndex,
        originalActivityId: act.id,
        action: "replace",
        reason: liveWeatherTrigger ? "Live weather risk on outdoor stop" : "Outdoor exposure if rain/heat hits",
        original: act,
        replacement,
        savingsUsd: act.costUsd - replacement.costUsd,
      });
    });

    return {
      scenario,
      headline: "Rain / Heatproof Indoor Plan B",
      summary:
        swaps.length > 0
          ? `Found ${swaps.length} outdoor stop(s) with ready indoor alternatives across your itinerary.`
          : "Your itinerary already looks mostly indoor-friendly — zero outdoor swaps needed!",
      totalSavingsUsd: swaps.reduce((s, x) => s + x.savingsUsd, 0),
      swaps,
      liveWeatherTrigger,
    };
  }

  if (scenario === "delay") {
    const firstCity = trip.cities[0];
    if (firstCity) {
      const day1 = trip.activities
        .filter(
          (a) =>
            a.cityId === firstCity.id &&
            a.dayIndex === 1 &&
            a.category !== "lodging"
        )
        .sort((a, b) => a.startTime.localeCompare(b.startTime));

      day1.forEach((act) => {
        if (act.category === "transit") {
          const shifted: ActivityItem = {
            ...act,
            startTime: shiftTime(act.startTime, 4),
            endTime: shiftTime(act.endTime, 4),
            notes: `${act.notes} (Shifted +4h for delay buffer)`,
          };
          swaps.push({
            id: uid("pb"),
            cityId: firstCity.id,
            cityName: firstCity.name,
            dayIndex: 1,
            originalActivityId: act.id,
            action: "shift",
            reason: "Shift arrival leg +4 hrs forward",
            original: act,
            replacement: shifted,
            savingsUsd: 0,
          });
        } else if (act.startTime < "13:30") {
          swaps.push({
            id: uid("pb"),
            cityId: firstCity.id,
            cityName: firstCity.name,
            dayIndex: 1,
            originalActivityId: act.id,
            action: "remove",
            reason: "Conflicts with +4h late arrival window",
            original: act,
            savingsUsd: act.costUsd,
          });
        } else {
          const shifted: ActivityItem = {
            ...act,
            startTime: shiftTime(act.startTime, 2),
            endTime: shiftTime(act.endTime, 2),
            notes: `${act.notes} (Pushed slightly later after arrival)`,
          };
          swaps.push({
            id: uid("pb"),
            cityId: firstCity.id,
            cityName: firstCity.name,
            dayIndex: 1,
            originalActivityId: act.id,
            action: "shift",
            reason: "Adds calm check-in buffer after late landing",
            original: act,
            replacement: shifted,
            savingsUsd: 0,
          });
        }
      });
    }

    return {
      scenario,
      headline: "Delayed Arrival (+4 Hours) Recovery Plan",
      summary:
        swaps.length > 0
          ? "Protects your check-in and evening anchor by trimming morning clashes and shifting Day 1."
          : "No Day 1 conflicts found to adjust.",
      totalSavingsUsd: swaps.reduce((s, x) => s + x.savingsUsd, 0),
      swaps,
    };
  }

  if (scenario === "budget") {
    const candidates = trip.activities
      .filter((a) => a.costUsd > 0 && a.category !== "transit")
      .sort((a, b) => b.costUsd - a.costUsd)
      .slice(0, 4);

    candidates.forEach((act) => {
      const city = cityMap.get(act.cityId);
      if (!city) return;
      const isLodging = act.category === "lodging";
      const factor = isLodging ? 0.65 : 0.4;
      const nextCost = Math.round(act.costUsd * factor);
      const replacement: ActivityItem = {
        ...act,
        title: isLodging
          ? `${act.title} (Value / Guesthouse Alt.)`
          : `${act.title.split("&")[0].trim()} (Self-Guided / Local Alt.)`,
        costUsd: nextCost,
        notes: isLodging
          ? "Swap to well-rated guesthouse, hostel private room, or neighborhood just outside main square."
          : "Self-guided visit or authentic local eatery instead of tourist-priced ticket/venue.",
      };
      swaps.push({
        id: uid("pb"),
        cityId: city.id,
        cityName: city.name,
        dayIndex: act.dayIndex,
        originalActivityId: act.id,
        action: "replace",
        reason: isLodging ? "Biggest single cost lever (−35%)" : "Discretionary spend trim (−60%)",
        original: act,
        replacement,
        savingsUsd: act.costUsd - nextCost,
      });
    });

    return {
      scenario,
      headline: "Budget Saver Mode (−30% Target)",
      summary:
        swaps.length > 0
          ? "Cuts high-cost items while keeping the soul and route of your trip intact."
          : "Your itinerary is already ultra-frugal!",
      totalSavingsUsd: swaps.reduce((s, x) => s + x.savingsUsd, 0),
      swaps,
    };
  }

  // scenario === "fatigue"
  const grouped = new Map<string, ActivityItem[]>();
  trip.activities.forEach((act) => {
    if (act.category === "lodging" || act.category === "transit") return;
    const k = `${act.cityId}::${act.dayIndex}`;
    const arr = grouped.get(k) ?? [];
    arr.push(act);
    grouped.set(k, arr);
  });

  grouped.forEach((items, key) => {
    if (items.length <= 2) return;
    const [cityId] = key.split("::");
    const city = cityMap.get(cityId);
    if (!city) return;
    const sorted = [...items].sort((a, b) => a.startTime.localeCompare(b.startTime));
    sorted.slice(2).forEach((extra) => {
      swaps.push({
        id: uid("pb"),
        cityId,
        cityName: city.name,
        dayIndex: extra.dayIndex,
        originalActivityId: extra.id,
        action: "remove",
        reason: "Trim day down to 2 relaxed highlights (no burnout)",
        original: extra,
        savingsUsd: extra.costUsd,
      });
    });
  });

  return {
    scenario,
    headline: "Low-Energy / Calm Recovery Mode",
    summary:
      swaps.length > 0
        ? `Removes ${swaps.length} extra stop(s) so every day stays at a restful max of 2 highlights.`
        : "Your trip is already calmly paced at 2 or fewer highlights per day!",
    totalSavingsUsd: swaps.reduce((s, x) => s + x.savingsUsd, 0),
    swaps,
  };
}

export function applyPlanBSwaps(trip: Trip, swaps: PlanBSwap[]): Trip {
  const replaceMap = new Map<string, ActivityItem>();
  const removeSet = new Set<string>();

  swaps.forEach((sw) => {
    if (sw.action === "remove") {
      removeSet.add(sw.originalActivityId);
    } else if (sw.replacement) {
      replaceMap.set(sw.originalActivityId, sw.replacement);
    }
  });

  const nextActivities = trip.activities
    .filter((a) => !removeSet.has(a.id))
    .map((a) => replaceMap.get(a.id) ?? a);

  return {
    ...trip,
    activities: nextActivities,
    updatedAt: new Date().toISOString(),
  };
}
