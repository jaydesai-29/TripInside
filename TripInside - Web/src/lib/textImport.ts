import type { ActivityItem, Trip } from "../types";
import { addDays, uid } from "./utils";

/**
 * Parses pasted WhatsApp / ChatGPT / Notes itinerary text into a real TripInside Trip.
 * Understands lines like:
 *   "Day 1: Check-in at Hotel Taj"
 *   "Day 2: Amber Fort Sunrise 08:00"
 *   "City: Jaipur"
 */
export function parseTextToTrip(raw: string, titleInput: string, authorName: string): Trip | null {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;

  const startDate = addDays(new Date().toISOString().slice(0, 10), 14);
  const cityId = uid("city");
  let cityName = "Imported City";
  let maxDay = 1;
  const activities: ActivityItem[] = [];

  for (const line of lines) {
    const cityMatch = line.match(/^(?:city|destination|stop)\s*[:\-]\s*(.+)$/i);
    if (cityMatch) {
      cityName = cityMatch[1].trim().slice(0, 60);
      continue;
    }
    const dayMatch = line.match(/^(?:day\s*(\d+)\s*[:\-•]?\s*)(.+)$/i);
    const dayIndex = dayMatch ? Math.max(1, Math.min(30, Number(dayMatch[1]))) : 1;
    maxDay = Math.max(maxDay, dayIndex);
    const body = (dayMatch ? dayMatch[2] : line.replace(/^[-•*]\s*/, "")).trim();
    if (!body) continue;

    const timeMatch = body.match(/\b(\d{1,2}:\d{2})\b/);
    const startTime = timeMatch ? timeMatch[1].padStart(5, "0") : `${String(9 + (activities.length % 4) * 3).padStart(2, "0")}:00`;
    const title = body.replace(timeMatch?.[0] ?? "", "").trim().slice(0, 90) || body.slice(0, 90);
    const category: ActivityItem["category"] = /hotel|stay|check-?in|resort/i.test(title)
      ? "lodging"
      : /lunch|dinner|breakfast|food|cafe|café|chai|thali/i.test(title)
        ? "food"
        : /train|flight|bus|cab|taxi|airport|transfer/i.test(title)
          ? "transit"
          : "sightseeing";

    activities.push({
      id: uid("act"),
      cityId,
      dayIndex,
      title,
      category,
      startTime,
      endTime: `${String(Math.min(23, Number(startTime.slice(0, 2)) + 2)).padStart(2, "0")}:${startTime.slice(3, 5)}`,
      costUsd: 0,
      notes: "Imported from pasted text",
      votes: 1,
    });
  }

  if (activities.length === 0) return null;
  const endDate = addDays(startDate, Math.max(1, maxDay - 1));
  const now = new Date().toISOString();

  return {
    id: uid("trip"),
    title: titleInput.trim() || `${cityName} Imported Trip`,
    subtitle: `${cityName} • ${maxDay} day${maxDay === 1 ? "" : "s"}`,
    description: "Created via Paste-Text Trip Importer.",
    startDate,
    endDate,
    budgetUsd: Math.max(250, maxDay * 90),
    travelers: 2,
    style: "mixed",
    isPublic: false,
    authorName,
    likes: 0,
    coverGradient: "linear-gradient(135deg, #0F1D2B, #0B6E99)",
    coverLabel: cityName,
    cities: [
      {
        id: cityId,
        name: cityName,
        country: "Destination",
        lat: 26.9124,
        lng: 75.7873,
        arrivalDate: startDate,
        departureDate: endDate,
        notes: "",
        color: "#0B6E99",
        heroTone: "linear-gradient(135deg, #0B6E99, #0F766E)",
      },
    ],
    activities,
    comments: [],
    checklist: [],
    createdAt: now,
    updatedAt: now,
  };
}
