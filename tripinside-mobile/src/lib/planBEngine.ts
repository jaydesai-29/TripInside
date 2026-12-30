import DESTINATIONS_RAW from "../data/destinations.json";
import type { ActivityItem, Destination, Trip } from "../types";

const DESTINATIONS = DESTINATIONS_RAW as Destination[];
const DEST_BY_NAME = new Map(DESTINATIONS.map((d) => [d.name.toLowerCase(), d]));

export type PlanBScenario = "weather" | "delay" | "budget" | "fatigue";

export interface PlanBSwap {
  id: string;
  cityName: string;
  dayIndex: number;
  originalActivityId: string;
  originalTitle: string;
  originalTime: string;
  originalCostUsd: number;
  replacementTitle: string;
  replacementNotes: string;
  replacementTime?: string;
  savingsUsd: number;
  reason: string;
  action: "replace" | "shift" | "remove";
}

export interface BackupSpot {
  title: string;
  notes: string;
  costUsd: number;
}

export const SCENARIO_META: Record<PlanBScenario, { label: string; sub: string; color: string }> = {
  weather: { label: "Rain / Heat", sub: "Swap outdoor stops indoors", color: "#38BDF8" },
  delay: { label: "Delay", sub: "Shift Day 1 arrivals safely", color: "#F59E0B" },
  budget: { label: "Save 30%", sub: "Trim top-cost stops smartly", color: "#10B981" },
  fatigue: { label: "Low Energy", sub: "Keep 2 calm stops per day", color: "#A78BFA" },
};

const OUTDOOR_RE = /\b(fort|beach|hike|walk|boat|sunset|sunrise|terrace|garden|park|lake|mountain|pass|stupa|falls|stepwell|bazaar|market|street|river|ghat|temple|square|tower|trail|safari|reef|island|bay|fjord|valley|canyon|desert|glacier|harbor|harbour|promenade|ridge|viewpoint|pier)\b/i;

const CURATED_INDOOR: Record<string, BackupSpot[]> = {
  jaipur: [
    { title: "Albert Hall Museum & Galleries", notes: "Covered Indo-Saracenic museum out of rain & midday heat.", costUsd: 5 },
    { title: "Artisan Block-Printing Studio", notes: "Hands-on indoor indigo & cotton craft workshop.", costUsd: 14 },
    { title: "Covered Rajasthani Thali Lounge", notes: "Slow heritage lunch with masala chai.", costUsd: 11 },
  ],
  udaipur: [
    { title: "City Palace Indoor Crystal Rooms", notes: "Shaded historic palace interiors & balconies.", costUsd: 10 },
    { title: "Bagore Ki Haveli Folk Museum", notes: "Indoor cultural gallery & evening hall.", costUsd: 6 },
    { title: "Lakeside Glasshouse Café", notes: "Rain-proof view over Lake Pichola.", costUsd: 9 },
  ],
  delhi: [
    { title: "National Museum New Delhi", notes: "Air-conditioned galleries covering 5,000 years of history.", costUsd: 4 },
    { title: "Crafts Museum & Courtyard Café", notes: "Sheltered textile, folk art & slow chai stop.", costUsd: 5 },
    { title: "Khan Market Specialty Coffee Tasting", notes: "Cozy covered café & independent bookstore crawl.", costUsd: 10 },
  ],
  mumbai: [
    { title: "Chhatrapati Shivaji Vastu Museum", notes: "Grand dome museum escaping monsoon or humidity.", costUsd: 6 },
    { title: "Kala Ghoda Art Galleries", notes: "Intimate air-conditioned contemporary exhibitions.", costUsd: 4 },
    { title: "Heritage Irani Café Break", notes: "Indoor bun maska & chai classic.", costUsd: 6 },
  ],
  goa: [
    { title: "Museum of Christian Art (Old Goa)", notes: "Calm shaded heritage gallery during downpours.", costUsd: 4 },
    { title: "Goan Spice & Cooking Masterclass", notes: "Covered home kitchen session with lunch.", costUsd: 18 },
    { title: "Fontainhas Pottery & Espresso Studio", notes: "Indoor creative workshop & coffee.", costUsd: 12 },
  ],
  kyoto: [
    { title: "Kyoto National Museum", notes: "Peaceful indoor ceramics, samurai & textile wing.", costUsd: 7 },
    { title: "Traditional Matcha Tea Ceremony", notes: "Intimate tatami-room experience out of the rain.", costUsd: 22 },
    { title: "Nishiki Covered Arcade Food Walk", notes: "Sheltered market roof with local tastings.", costUsd: 16 },
  ],
  tokyo: [
    { title: "teamLab Planets Digital Art Hall", notes: "Weather-proof immersive art installation.", costUsd: 26 },
    { title: "Mori Art Museum & Sky Deck", notes: "Indoor skyline panorama from Roppongi Hills.", costUsd: 15 },
    { title: "Kissaten Pour-Over Café", notes: "Calm vinyl & coffee lounge inside Shibuya.", costUsd: 9 },
  ],
  paris: [
    { title: "Musée d'Orsay Impressionist Wing", notes: "Iconic indoor glass-roofed rail station museum.", costUsd: 18 },
    { title: "Covered Passages & Pastry Tour", notes: "Historic 19th-century glass arcades.", costUsd: 14 },
    { title: "Left Bank Bookshop & Bistro Lunch", notes: "Slow rain-proof Parisian afternoon.", costUsd: 20 },
  ],
  london: [
    { title: "British Museum Great Court", notes: "Free world-class covered atrium & exhibits.", costUsd: 0 },
    { title: "Borough Covered Market Lunch", notes: "Rain-sheltered artisan food stalls.", costUsd: 15 },
    { title: "National Gallery Trafalgar Wing", notes: "Free masterpiece collection indoors.", costUsd: 0 },
  ],
  dubai: [
    { title: "Museum of the Future", notes: "Fully air-conditioned landmark exhibition.", costUsd: 38 },
    { title: "Etihad Museum & Coffee House", notes: "Cool architectural museum off the midday heat.", costUsd: 8 },
    { title: "Alserkal Indoor Art Galleries", notes: "Shaded warehouse district & specialty roasters.", costUsd: 10 },
  ],
  rome: [
    { title: "Galleria Borghese Interiors", notes: "Cool marble Renaissance rooms out of peak sun.", costUsd: 18 },
    { title: "Pantheon & Historic Espresso Bar", notes: "Dramatic indoor oculus + calm Roman break.", costUsd: 10 },
    { title: "Indoor Pasta-Making Class", notes: "Hands-on Roman kitchen workshop.", costUsd: 30 },
  ],
  bangkok: [
    { title: "MOCA Contemporary Art Museum", notes: "Air-conditioned gallery far from monsoon traffic.", costUsd: 8 },
    { title: "Thai Cooking Studio", notes: "Indoor wok class with fresh market ingredients.", costUsd: 22 },
    { title: "Traditional Herbal Spa Session", notes: "Calm indoor recovery between storms.", costUsd: 16 },
  ],
  singapore: [
    { title: "Cloud Forest & Flower Dome", notes: "Climate-controlled glass conservatories.", costUsd: 28 },
    { title: "National Gallery Singapore", notes: "Air-conditioned Southeast Asian art wing.", costUsd: 15 },
    { title: "Covered Hawker Heritage Tasting", notes: "Michelin-guide stalls under full shelter.", costUsd: 10 },
  ],
};

/**
 * Generates authentic, tailored indoor Plan B backups for ALL 110 curated destinations
 * (and smart regional backups for any custom city typed worldwide).
 */
export function getIndoorBackupsForCity(cityName: string, country = ""): BackupSpot[] {
  const key = cityName.trim().toLowerCase();
  if (CURATED_INDOOR[key]) return CURATED_INDOOR[key];

  const dest = DEST_BY_NAME.get(key);
  if (dest) {
    const indoorHighlights = dest.highlights
      .filter((h) => !OUTDOOR_RE.test(h.title))
      .slice(0, 2)
      .map((h) => ({
        title: `${h.title} (Indoor Pick)`,
        notes: h.notes || `Weather-proof highlight in ${dest.name}.`,
        costUsd: Math.max(0, Math.round(h.costUsd * 0.85)),
      }));

    const baseCost = Math.max(4, Math.min(24, Math.round(dest.avgDailyUsd * 0.14)));
    const regionalPool: BackupSpot[] =
      dest.region === "India"
        ? [
            { title: `${dest.name} Heritage Museum & Archive`, notes: `Air-conditioned cultural galleries out of rain or peak sun in ${dest.name}.`, costUsd: Math.min(8, baseCost) },
            { title: `Regional Thali & Chai Tasting (${dest.name})`, notes: "Unhurried indoor meal at a beloved local heritage dining room.", costUsd: Math.min(12, baseCost) },
            { title: `Handicraft & Textile Studio (${dest.name})`, notes: "Hands-on covered workshop supporting local artisans.", costUsd: baseCost },
          ]
        : dest.tags.includes("food")
          ? [
              { title: `${dest.name} Covered Food Hall & Roastery`, notes: `Taste signature ${dest.country} dishes completely sheltered from weather.`, costUsd: baseCost },
              { title: `${dest.name} Local Cooking Class`, notes: "Hands-on indoor kitchen session with lunch included.", costUsd: Math.round(baseCost * 1.4) },
              { title: `${dest.name} City History Museum`, notes: "Calm indoor galleries showcasing local architecture & culture.", costUsd: Math.max(5, Math.round(baseCost * 0.7)) },
            ]
          : dest.region === "Europe"
            ? [
                { title: `${dest.name} Fine Arts & History Museum`, notes: `Classic European museum wing — calm and dry in ${dest.name}.`, costUsd: Math.round(baseCost * 0.85) },
                { title: `Historic Bakery & Espresso Salon (${dest.name})`, notes: "Slow indoor afternoon with regional pastries & coffee.", costUsd: Math.round(baseCost * 0.65) },
                { title: `Covered Artisan Gallery & Bookshop`, notes: `Explore indie design, prints & gifts around central ${dest.name}.`, costUsd: Math.max(0, Math.round(baseCost * 0.4)) },
              ]
            : dest.region === "Oceania" || dest.tags.includes("relaxed")
              ? [
                  { title: `${dest.name} Cultural Centre & Craft Hall`, notes: `Discover ${dest.country} heritage and weaving indoors.`, costUsd: Math.max(5, Math.round(baseCost * 0.6)) },
                  { title: `${dest.name} Ocean-View Spa & Wellness`, notes: "Turn a rainy afternoon into calm indoor recovery.", costUsd: Math.round(baseCost * 1.3) },
                  { title: `Local Roastery & Artisan Tasting Room`, notes: "Covered regional coffee, tea, or chocolate flight.", costUsd: Math.round(baseCost * 0.75) },
                ]
              : [
                  { title: `${dest.name} National / City Museum`, notes: `Sheltered landmark gallery telling ${dest.country}'s story.`, costUsd: Math.round(baseCost * 0.75) },
                  { title: `${dest.name} Indoor Artisan Workshop`, notes: "Weather-proof cultural class with local hosts.", costUsd: baseCost },
                  { title: `Signature Tea & Dining Lounge (${dest.name})`, notes: "Slow indoor break with authentic regional flavors.", costUsd: Math.round(baseCost * 0.8) },
                ];

    return [...indoorHighlights, ...regionalPool].slice(0, 3);
  }

  const label = cityName.trim() || "Local";
  const cLabel = country ? ` (${country})` : "";
  return [
    { title: `${label} City Museum & Cultural Hall`, notes: `Sheltered museum stop out of rain & midday heat${cLabel}.`, costUsd: 8 },
    { title: `Covered Café & Local Food Tasting`, notes: `Cozy indoor meal featuring signature ${label} dishes.`, costUsd: 10 },
    { title: `Indoor Craft / Cooking Workshop`, notes: `Hands-on weather-proof experience in ${label}.`, costUsd: 15 },
  ];
}

/**
 * Generates an instant preview Trip from ANY of the 110 curated destinations
 * (or any custom place) so Plan B works for every city on Earth, not just the active trip.
 */
export function buildPreviewTripForDestination(dest: Destination): Trip {
  const cityId = `prev_${dest.id}`;
  const acts: ActivityItem[] = dest.highlights.slice(0, 5).map((h, idx) => ({
    id: `prev_act_${dest.id}_${idx}`,
    cityId,
    dayIndex: idx < 3 ? 1 : 2,
    title: h.title,
    category: h.category,
    startTime: h.startTime || (idx < 3 ? `${String(9 + idx * 3).padStart(2, "0")}:30` : `${String(10 + (idx - 3) * 3).padStart(2, "0")}:00`),
    endTime: h.endTime || "18:00",
    costUsd: h.costUsd,
    notes: h.notes,
  }));

  return {
    id: `preview_${dest.id}`,
    title: `${dest.name} Escape`,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 86_400_000 * Math.max(1, dest.suggestedDays - 1)).toISOString().slice(0, 10),
    travelers: 2,
    budgetUsd: dest.avgDailyUsd * dest.suggestedDays * 2,
    cities: [{ id: cityId, name: dest.name, country: dest.country, days: dest.suggestedDays }],
    activities: acts,
  };
}

export function buildIndoorMapsUrl(cityName: string, country = ""): string {
  const q = `indoor museums cafes attractions near ${cityName}${country ? ` ${country}` : ""}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function shiftTime(hhmm: string, addH: number): string {
  const [h, m] = (hhmm || "09:00").split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const wrapped = Math.min(22, Math.max(6, h + addH));
  return `${String(wrapped).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function buildPlanB(
  trip: Trip,
  scenario: PlanBScenario,
  delayHours = 4
): PlanBSwap[] {
  const swaps: PlanBSwap[] = [];
  const cityById = new Map(trip.cities.map((c) => [c.id, c]));
  const minDay = trip.activities.length > 0 ? Math.min(...trip.activities.map((a) => a.dayIndex)) : 1;
  const dayLabel = (d: number) => (minDay === 0 ? d + 1 : d);

  if (scenario === "weather") {
    let idx = 0;
    for (const act of trip.activities) {
      if (!OUTDOOR_RE.test(act.title)) continue;
      const cityObj = cityById.get(act.cityId);
      const city = cityObj?.name || "Local";
      const pool = getIndoorBackupsForCity(city, cityObj?.country);
      const pick = pool[idx % pool.length];
      idx++;
      swaps.push({
        id: `pb_${act.id}`,
        cityName: city,
        dayIndex: dayLabel(act.dayIndex),
        originalActivityId: act.id,
        originalTitle: act.title,
        originalTime: act.startTime,
        originalCostUsd: act.costUsd,
        replacementTitle: pick.title,
        replacementNotes: pick.notes,
        savingsUsd: Math.max(0, act.costUsd - pick.costUsd),
        reason: "Outdoor exposure if rain/heat hits",
        action: "replace",
      });
    }
  } else if (scenario === "delay") {
    for (const act of trip.activities.filter((a) => a.dayIndex === minDay)) {
      const city = cityById.get(act.cityId)?.name || "Local";
      const nextTime = shiftTime(act.startTime, delayHours);
      const overflowDay = (Number((act.startTime || "09:00").split(":")[0]) + delayHours) >= 22;
      swaps.push({
        id: `pb_${act.id}`,
        cityName: city,
        dayIndex: dayLabel(act.dayIndex),
        originalActivityId: act.id,
        originalTitle: act.title,
        originalTime: act.startTime,
        originalCostUsd: act.costUsd,
        replacementTitle: overflowDay
          ? `${act.title} (Day ${dayLabel(act.dayIndex) + 1} · 09:30)`
          : `${act.title} (${nextTime})`,
        replacementNotes: overflowDay
          ? `Too late after +${delayHours}h delay — shifted safely to next morning.`
          : `Shifted +${delayHours}h to absorb late flight or train arrival.`,
        replacementTime: overflowDay ? "09:30" : nextTime,
        savingsUsd: 0,
        reason: overflowDay ? `Overflows past 22:00 after +${delayHours}h delay` : `+${delayHours}h arrival buffer on Day 1`,
        action: "shift",
      });
    }
  } else if (scenario === "budget") {
    const pricey = [...trip.activities]
      .filter((a) => a.costUsd > 0)
      .sort((a, b) => b.costUsd - a.costUsd)
      .slice(0, 4);
    for (const act of pricey) {
      const city = cityById.get(act.cityId)?.name || "Local";
      const save = Math.round(act.costUsd * 0.72);
      swaps.push({
        id: `pb_${act.id}`,
        cityName: city,
        dayIndex: dayLabel(act.dayIndex),
        originalActivityId: act.id,
        originalTitle: act.title,
        originalTime: act.startTime,
        originalCostUsd: act.costUsd,
        replacementTitle: `Free Self-Guided ${city} Alternative`,
        replacementNotes: "Cuts ticket/premium dining markup cleanly while keeping the neighborhood vibe.",
        savingsUsd: save,
        reason: `High-cost stop ($${act.costUsd}) trimmed smartly`,
        action: "replace",
      });
    }
  } else {
    const countPerDay = new Map<string, number>();
    for (const act of trip.activities) {
      const key = `${act.cityId}_${act.dayIndex}`;
      const c = (countPerDay.get(key) ?? 0) + 1;
      countPerDay.set(key, c);
      if (c > 2) {
        swaps.push({
          id: `pb_${act.id}`,
          cityName: cityById.get(act.cityId)?.name || "Local",
          dayIndex: dayLabel(act.dayIndex),
          originalActivityId: act.id,
          originalTitle: act.title,
          originalTime: act.startTime,
          originalCostUsd: act.costUsd,
          replacementTitle: "Rest & slow café break",
          replacementNotes: "Capped at 2 calm highlights per day to prevent burnout.",
          savingsUsd: act.costUsd,
          reason: "Pacing trim for low-energy recovery day",
          action: "remove",
        });
      }
    }
  }
  return swaps;
}

export function applyPlanBSwaps(trip: Trip, swaps: PlanBSwap[], delayHours = 4): Trip {
  const byId = new Map(swaps.map((s) => [s.originalActivityId, s]));
  const next: ActivityItem[] = [];
  for (const act of trip.activities) {
    const sw = byId.get(act.id);
    if (!sw) {
      next.push(act);
      continue;
    }
    if (sw.action === "remove") continue;
    if (sw.action === "shift") {
      const overflowDay = (Number((act.startTime || "09:00").split(":")[0]) + delayHours) >= 22;
      next.push({
        ...act,
        dayIndex: overflowDay ? act.dayIndex + 1 : act.dayIndex,
        startTime: sw.replacementTime ?? shiftTime(act.startTime, delayHours),
        notes: sw.replacementNotes,
      });
      continue;
    }
    next.push({
      ...act,
      title: sw.replacementTitle,
      notes: sw.replacementNotes,
      costUsd: Math.max(0, act.costUsd - sw.savingsUsd),
    });
  }
  return { ...trip, activities: next };
}
