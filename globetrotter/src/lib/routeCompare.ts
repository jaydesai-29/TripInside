import { DESTINATIONS } from "../data/destinations";
import { haversineKm } from "./utils";

export type TransitModeId = "flight" | "train" | "train_ur" | "bus" | "car";
export type RoutePriority = "balanced" | "cost" | "peace" | "speed";

export interface RouteCity {
  name: string;
  country: string;
  lat: number;
  lng: number;
}

export interface ModeLink {
  label: string;
  url: string;
}

export interface TransitModeOption {
  id: TransitModeId;
  label: string;
  bestClass: string;
  available: boolean;
  unavailableReason?: string;
  inTransitHours: number;
  doorToDoorHours: number;
  overheadMinutes: number;
  minCostUsd: number; // per person
  maxCostUsd: number; // per person
  avgCostUsd: number; // per person
  co2KgPerPerson: number;
  peaceScore: number; // 0-100
  moneyScore: number; // 0-100
  speedScore: number; // 0-100
  matchScore: number; // weighted 0-100
  verdict: string;
  pros: string[];
  cons: string[];
  links: ModeLink[];
}

export interface RouteComparisonResult {
  from: RouteCity;
  to: RouteCity;
  airKm: number;
  roadKm: number;
  isLiveRoad: boolean;
  isIndiaDomestic: boolean;
  isIntercontinental: boolean;
  modes: TransitModeOption[];
  bestOverall: TransitModeOption | null;
  bestMoney: TransitModeOption | null;
  bestPeace: TransitModeOption | null;
  bestSpeed: TransitModeOption | null;
  corridorHint?: string;
}

// Major Indian & global hub coordinates so popular routes like Ahmedabad -> Lucknow resolve instantly offline
const EXTRA_HUBS: RouteCity[] = [
  { name: "Ahmedabad", country: "India", lat: 23.0225, lng: 72.5714 },
  { name: "Lucknow", country: "India", lat: 26.8467, lng: 80.9462 },
  { name: "Mumbai", country: "India", lat: 19.076, lng: 72.8777 },
  { name: "Delhi", country: "India", lat: 28.6139, lng: 77.209 },
  { name: "Bengaluru", country: "India", lat: 12.9716, lng: 77.5946 },
  { name: "Kolkata", country: "India", lat: 22.5726, lng: 88.3639 },
  { name: "Chennai", country: "India", lat: 13.0827, lng: 80.2707 },
  { name: "Hyderabad", country: "India", lat: 17.385, lng: 78.4867 },
  { name: "Pune", country: "India", lat: 18.5204, lng: 73.8567 },
  { name: "Surat", country: "India", lat: 21.1702, lng: 72.8311 },
  { name: "Varanasi", country: "India", lat: 25.3176, lng: 82.9739 },
  { name: "Agra", country: "India", lat: 27.1767, lng: 78.0081 },
  { name: "Indore", country: "India", lat: 22.7196, lng: 75.8577 },
  { name: "Bhopal", country: "India", lat: 23.2599, lng: 77.4126 },
  { name: "Amritsar", country: "India", lat: 31.634, lng: 74.8723 },
  { name: "Chandigarh", country: "India", lat: 30.7333, lng: 76.7794 },
  { name: "Jodhpur", country: "India", lat: 26.2389, lng: 73.0243 },
  { name: "Kochi", country: "India", lat: 9.9312, lng: 76.2673 },
  { name: "Guwahati", country: "India", lat: 26.1445, lng: 91.7362 },
  { name: "Shimla", country: "India", lat: 31.1048, lng: 77.1734 },
  { name: "Manali", country: "India", lat: 32.2432, lng: 77.1892 },
  { name: "Rishikesh", country: "India", lat: 30.0869, lng: 78.2676 },
  { name: "Ayodhya", country: "India", lat: 26.7922, lng: 82.1998 },
  { name: "Vadodara", country: "India", lat: 22.3072, lng: 73.1812 },
  { name: "Rajkot", country: "India", lat: 22.3039, lng: 70.8022 },
  { name: "Zurich", country: "Switzerland", lat: 47.3769, lng: 8.5417 },
];

export const ALL_ROUTE_HUBS: RouteCity[] = [
  ...EXTRA_HUBS,
  ...DESTINATIONS.map((d) => ({ name: d.name, country: d.country, lat: d.lat, lng: d.lng })),
].filter(
  (city, idx, arr) =>
    arr.findIndex((c) => c.name.toLowerCase() === city.name.toLowerCase()) === idx
);

export function findKnownCity(name: string): RouteCity | null {
  const q = name.trim().toLowerCase();
  if (!q) return null;
  return (
    ALL_ROUTE_HUBS.find((c) => c.name.toLowerCase() === q) ??
    ALL_ROUTE_HUBS.find((c) => c.name.toLowerCase().includes(q)) ??
    null
  );
}

const CORRIDOR_HINTS: Record<string, string> = {
  "ahmedabad|lucknow":
    "Popular rail/air corridor (~1,150–1,200 km road/rail). Direct overnight trains (2AC/3AC) offer strong value and restful sleep, while non-stop flights save ~16+ hours door-to-door. Buses typically require ~22–26 hrs.",
  "jaipur|udaipur":
    "Easy Rajasthan corridor (~395 km road/rail). Inter-city trains and Vande Bharat/express routes win on comfort and cost — flying rarely saves meaningful door-to-door time.",
  "mumbai|goa":
    "Scenic Western Ghats corridor. Trains (Vande Bharat / Jan Shatabdi / overnight sleeper) are widely favored for calm views, while short flights are quickest if booked early.",
  "delhi|jaipur":
    "Short Golden Triangle hop (~270 km). Trains and highway buses/cars beat flights door-to-door once airport security and transfers are included.",
  "ahmedabad|mumbai":
    "High-frequency corridor (~525 km). Express/Vande Bharat trains are usually the most peaceful and reliable door-to-door choice vs highway traffic.",
};

function getCorridorHint(a: string, b: string): string | undefined {
  const k1 = `${a.toLowerCase()}|${b.toLowerCase()}`;
  const k2 = `${b.toLowerCase()}|${a.toLowerCase()}`;
  return CORRIDOR_HINTS[k1] ?? CORRIDOR_HINTS[k2];
}

function clampScore(n: number): number {
  return Math.max(8, Math.min(100, Math.round(n)));
}

export function formatDuration(hours: number): string {
  const totalMins = Math.round(hours * 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function weightsFor(priority: RoutePriority) {
  if (priority === "cost") return { money: 0.7, peace: 0.15, speed: 0.15 };
  if (priority === "peace") return { money: 0.2, peace: 0.65, speed: 0.15 };
  if (priority === "speed") return { money: 0.15, peace: 0.2, speed: 0.65 };
  return { money: 0.38, peace: 0.37, speed: 0.25 };
}

/**
 * Compares Flight, Train, Bus & Self-Drive options between any two cities using
 * honest great-circle distance modeling and real live booking/schedule links.
 * Never fabricates live train numbers, departure times, or seat availability.
 */
export function compareTransitModes(
  from: RouteCity,
  to: RouteCity,
  date: string,
  priority: RoutePriority = "balanced",
  liveRoad?: { roadKm: number; driveHours: number } | null
): RouteComparisonResult {
  const airKm = Math.max(15, Math.round(haversineKm(from.lat, from.lng, to.lat, to.lng)));
  const isLiveRoad = Boolean(liveRoad && liveRoad.roadKm > 0);
  const roadKm = isLiveRoad ? liveRoad!.roadKm : Math.round(airKm * 1.25);
  const isIndiaDomestic =
    from.country.toLowerCase() === "india" && to.country.toLowerCase() === "india";
  const sameCountry =
    from.country.toLowerCase() === to.country.toLowerCase() && Boolean(from.country);
  const isIntercontinental = airKm > 2600 || (!sameCountry && airKm > 1500);
  const landFeasible = !isIntercontinental && airKm <= 2200;

  const fromEnc = encodeURIComponent(from.name);
  const toEnc = encodeURIComponent(to.name);
  const gMapsDriveUrl = `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=driving`;
  const gMapsTransitUrl = `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=transit`;

  // --- Realistic Distance-Based Cost Estimates (Canonical USD, per person) ---
  // Note: INR factor is 84.5 -> e.g. $50 ≈ ₹4,225, $22 ≈ ₹1,859
  const flightMinUsd = isIndiaDomestic
    ? Math.max(32, Math.round(24 + airKm * 0.032))
    : isIntercontinental
      ? Math.max(220, Math.round(140 + airKm * 0.072))
      : Math.max(60, Math.round(40 + airKm * 0.068));
  const flightMaxUsd = Math.round(flightMinUsd * (isIndiaDomestic ? 1.85 : 1.7));

  const trainMinUsd = isIndiaDomestic
    ? Math.max(4, Math.round(2 + roadKm * 0.008)) // SL / 3AC starting band
    : Math.max(18, Math.round(10 + roadKm * 0.075));
  const trainMaxUsd = isIndiaDomestic
    ? Math.max(14, Math.round(8 + roadKm * 0.024)) // 2AC / Vande Bharat band
    : Math.round(trainMinUsd * 2.1);

  const busMinUsd = isIndiaDomestic
    ? Math.max(5, Math.round(2.5 + roadKm * 0.011))
    : Math.max(14, Math.round(7 + roadKm * 0.048));
  const busMaxUsd = isIndiaDomestic
    ? Math.max(12, Math.round(6 + roadKm * 0.024))
    : Math.round(busMinUsd * 1.9);

  // Car total fuel + toll rough estimate (per traveler assuming 2 sharing)
  const carMinUsd = Math.round((roadKm * (isIndiaDomestic ? 0.075 : 0.14)) / 2);
  const carMaxUsd = Math.round((roadKm * (isIndiaDomestic ? 0.115 : 0.22)) / 2);

  // Unreserved / General (UR / GS / II) rail slab — ultra-low student/budget fare
  const trainUrMinUsd = isIndiaDomestic
    ? Math.max(0.6, Number((0.35 + roadKm * 0.0026).toFixed(1)))
    : Math.max(8, Math.round(5 + roadKm * 0.038));
  const trainUrMaxUsd = isIndiaDomestic
    ? Math.max(1.8, Number((0.9 + roadKm * 0.0044).toFixed(1)))
    : Math.round(trainUrMinUsd * 1.55);

  // --- Honest Door-to-Door Hours ---
  const flightInTransit = Math.max(0.9, airKm / 720 + 0.35);
  const flightOverheadMins = isIntercontinental ? 210 : 135; // check-in + security + airport transfer
  const flightDoor = flightInTransit + flightOverheadMins / 60;

  const trainInTransit = roadKm / (isIndiaDomestic ? (roadKm < 550 ? 68 : 62) : 115);
  const trainOverheadMins = 25;
  const trainDoor = trainInTransit + trainOverheadMins / 60;

  const busInTransit = roadKm / (isIndiaDomestic ? 48 : 65);
  const busOverheadMins = 25;
  const busDoor = busInTransit + busOverheadMins / 60;

  const carStopsHours = Math.floor(roadKm / 300) * 0.45;
  const carInTransit = isLiveRoad
    ? liveRoad!.driveHours + carStopsHours
    : roadKm / (isIndiaDomestic ? 56 : 82) + carStopsHours;
  const carDoor = carInTransit;

  // --- Comfort / Peace Scores (0-100) ---
  // Train shines for peaceful legroom & sleep under ~1,400 km; Flight wins peace on very long hauls (>1,400 km)
  const flightPeace = airKm < 380 ? 54 : airKm > 1100 ? 78 : 68;
  const trainPeace =
    !landFeasible
      ? 0
      : roadKm <= 650
        ? 92
        : roadKm <= 1450
          ? 86
          : 70;
  const busPeace =
    !landFeasible
      ? 0
      : roadKm <= 350
        ? 68
        : roadKm <= 750
          ? 52
          : 34;
  const carPeace =
    !landFeasible
      ? 0
      : roadKm <= 300
        ? 82
        : roadKm <= 650
          ? 66
          : 44;

  const rawModes: Omit<TransitModeOption, "moneyScore" | "speedScore" | "matchScore">[] = [
    {
      id: "flight",
      label: "Flight",
      bestClass: isIntercontinental ? "Economy Non-Stop" : "Economy Saver",
      available: airKm >= 180,
      unavailableReason:
        airKm < 180 ? "Too short — airport security takes longer than driving or rail." : undefined,
      inTransitHours: flightInTransit,
      doorToDoorHours: flightDoor,
      overheadMinutes: flightOverheadMins,
      minCostUsd: flightMinUsd,
      maxCostUsd: flightMaxUsd,
      avgCostUsd: Math.round((flightMinUsd + flightMaxUsd) / 2),
      co2KgPerPerson: Math.round(airKm * 0.155),
      peaceScore: flightPeace,
      verdict:
        airKm > 900
          ? "Fastest way across long distances — saves a full day."
          : "Quickest in the air, but factor in 2h+ airport check-in.",
      pros: [
        `Fastest door-to-door on routes > 500 km`,
        "Ideal when vacation days are limited",
        "Zero overnight highway fatigue",
      ],
      cons: [
        `+${Math.round(flightOverheadMins / 60)}h airport transfer & security overhead`,
        "Dynamic fares jump sharply close to travel date",
        "Higher carbon footprint & strict baggage limits",
      ],
      links: [
        {
          label: "Google Flights",
          url: `https://www.google.com/travel/flights?q=Flights+from+${fromEnc}+to+${toEnc}${date ? `+on+${date}` : ""}`,
        },
        {
          label: "MakeMyTrip",
          url: `https://www.makemytrip.com/flights/?q=${fromEnc}+to+${toEnc}`,
        },
        {
          label: "Skyscanner",
          url: `https://www.skyscanner.co.in/transport/flights-from/?q=${fromEnc}+to+${toEnc}`,
        },
      ],
    },
    {
      id: "train",
      label: "Train",
      bestClass: isIndiaDomestic
        ? roadKm <= 550
          ? "Vande Bharat / CC / 3AC"
          : "2AC / 3AC Overnight"
        : "Standard / High-Speed Rail",
      available: landFeasible,
      unavailableReason: !landFeasible
        ? "No practical direct rail link across this international/ocean distance."
        : undefined,
      inTransitHours: trainInTransit,
      doorToDoorHours: trainDoor,
      overheadMinutes: trainOverheadMins,
      minCostUsd: trainMinUsd,
      maxCostUsd: trainMaxUsd,
      avgCostUsd: Math.round((trainMinUsd + trainMaxUsd) / 2),
      co2KgPerPerson: Math.round(roadKm * 0.028),
      peaceScore: trainPeace,
      verdict:
        roadKm <= 1450
          ? "Most peaceful & eco-friendly journey with generous legroom."
          : "Comfortable sleeper journey, though takes over a full day.",
      pros: [
        "Walk around, stretch, enjoy scenic views & sleep horizontally",
        "Station-to-city-center arrival (minimal security hassle)",
        "Lowest CO₂ emissions per passenger",
      ],
      cons: [
        isIndiaDomestic
          ? "Popular AC berths sell out weeks ahead on IRCTC"
          : "Book early for lowest advance rail fares",
        roadKm > 1000 ? "Longer total duration than flying" : "Possible minor delays on busy lines",
      ],
      links: isIndiaDomestic
        ? [
            { label: "IRCTC Official", url: "https://www.irctc.co.in/nget/train-search" },
            { label: "ConfirmTkt", url: `https://www.confirmtkt.com/trains/${from.name.toLowerCase().replace(/\s+/g, "-")}-to-${to.name.toLowerCase().replace(/\s+/g, "-")}-train-tickets` },
            { label: "Google Maps Transit", url: gMapsTransitUrl },
          ]
        : [
            { label: "Rome2Rio Rail", url: `https://www.rome2rio.com/s/${fromEnc}/${toEnc}` },
            { label: "Trainline", url: "https://www.thetrainline.com/" },
            { label: "Google Maps Transit", url: gMapsTransitUrl },
          ],
    },
    {
      id: "train_ur",
      label: "Train (Unreserved / UR)",
      bestClass: isIndiaDomestic ? "General / GS / II (UTS Ticket)" : "Regional Unreserved Rail",
      available: landFeasible && roadKm <= 1650,
      unavailableReason: !landFeasible
        ? "No practical unreserved rail route across this international/ocean span."
        : roadKm > 1650
          ? "Too strenuous unreserved (>26 hrs) — consider SL/3AC reserved train."
          : undefined,
      inTransitHours: roadKm / (isIndiaDomestic ? 54 : 85),
      doorToDoorHours: roadKm / (isIndiaDomestic ? 54 : 85) + 0.75,
      overheadMinutes: 45,
      minCostUsd: Math.max(1, Math.round(trainUrMinUsd)),
      maxCostUsd: Math.max(2, Math.round(trainUrMaxUsd)),
      avgCostUsd: Math.max(1, Math.round((trainUrMinUsd + trainUrMaxUsd) / 2)),
      co2KgPerPerson: Math.round(roadKm * 0.022),
      peaceScore: !landFeasible ? 0 : roadKm <= 220 ? 52 : roadKm <= 550 ? 32 : 18,
      verdict:
        roadKm <= 260
          ? "Best ultra-budget pick for students & daily travelers via UTS paperless ticket."
          : "Lowest fare possible, though expect crowding & unguaranteed seats.",
      pros: [
        "3×–5× cheaper than reserved AC / bus tickets (no reservation wait)",
        isIndiaDomestic
          ? "Book instantly via UTS on Mobile QR (skip station counter queues)"
          : "Walk-on flexibility without advance seat booking",
        "Lowest CO₂ footprint per traveler",
      ],
      cons: [
        "No guaranteed seat — reach platform 35–45 min early near GS/UR markers",
        "Not recommended for overnight comfort or heavy luggage (>250 km)",
        "Upgrade option: check 2S (Second Sitting) for cheap reserved seating",
      ],
      links: isIndiaDomestic
        ? [
            { label: "UTS on Mobile (Official)", url: "https://www.utsonmobile.indianrail.gov.in/" },
            { label: "NTES Live Train Status", url: "https://enquiry.indianrail.gov.in/" },
            { label: "Google Maps Transit", url: gMapsTransitUrl },
          ]
        : [
            { label: "Rome2Rio Rail", url: `https://www.rome2rio.com/s/${fromEnc}/${toEnc}` },
            { label: "Google Maps Transit", url: gMapsTransitUrl },
          ],
    } as Omit<TransitModeOption, "moneyScore" | "speedScore" | "matchScore">,
    {
      id: "bus",
      label: "Bus",
      bestClass: isIndiaDomestic ? "AC Sleeper / Volvo Multi-Axle" : "Intercity Coach",
      available: landFeasible && roadKm <= 1650,
      unavailableReason: !landFeasible
        ? "Overland bus isn't practical for this international/ocean distance."
        : roadKm > 1650
          ? `Very tiring (${Math.round(busDoor)}+ hrs) — train or flight strongly preferred.`
          : undefined,
      inTransitHours: busInTransit,
      doorToDoorHours: busDoor,
      overheadMinutes: busOverheadMins,
      minCostUsd: busMinUsd,
      maxCostUsd: busMaxUsd,
      avgCostUsd: Math.round((busMinUsd + busMaxUsd) / 2),
      co2KgPerPerson: Math.round(roadKm * 0.048),
      peaceScore: busPeace,
      verdict:
        roadKm <= 500
          ? "Practical budget option with multiple daily departures."
          : "Good last-minute backup, but tiring on long highway stretches.",
      pros: [
        "Frequent boarding points near city neighborhoods",
        "Last-minute seats often easier to find than trains",
        "Budget-friendly on short/medium routes",
      ],
      cons: [
        "Road traffic & night braking interrupt sleep",
        "Tighter legroom & limited washroom breaks on long routes",
      ],
      links: isIndiaDomestic
        ? [
            { label: "RedBus", url: `https://www.redbus.in/bus-tickets/${from.name.toLowerCase().replace(/\s+/g, "-")}-to-${to.name.toLowerCase().replace(/\s+/g, "-")}` },
            { label: "AbhiBus", url: "https://www.abhibus.com/" },
            { label: "Rome2Rio", url: `https://www.rome2rio.com/s/${fromEnc}/${toEnc}` },
          ]
        : [
            { label: "Rome2Rio Bus", url: `https://www.rome2rio.com/s/${fromEnc}/${toEnc}` },
            { label: "FlixBus", url: "https://www.flixbus.com/" },
            { label: "Google Maps Transit", url: gMapsTransitUrl },
          ],
    },
    {
      id: "car",
      label: "Self-Drive / Cab",
      bestClass: "Hatchback / SUV (est. 2 sharing)",
      available: landFeasible && roadKm <= 1300,
      unavailableReason: !landFeasible
        ? "Not reachable by practical continuous road trip."
        : roadKm > 1300
          ? "Multi-day highway drive (>22 hrs) — best split into overnight stops."
          : undefined,
      inTransitHours: carInTransit,
      doorToDoorHours: carDoor,
      overheadMinutes: 0,
      minCostUsd: carMinUsd,
      maxCostUsd: carMaxUsd,
      avgCostUsd: Math.round((carMinUsd + carMaxUsd) / 2),
      co2KgPerPerson: Math.round((roadKm * 0.145) / 2),
      peaceScore: carPeace,
      verdict:
        roadKm <= 350
          ? "Maximum freedom for scenic stops & door-to-door privacy."
          : "Flexible for groups/families, though tiring for a single driver.",
      pros: [
        "Complete control over departure time & food/photo stops",
        "Privacy & no luggage restrictions",
        "Cost drops nicely with 3–4 travelers sharing",
      ],
      cons: [
        "Driver fatigue & highway toll expenses",
        "City parking & traffic stress on arrival",
      ],
      links: [
        { label: "Google Maps Route", url: gMapsDriveUrl },
        { label: "Rome2Rio", url: `https://www.rome2rio.com/s/${fromEnc}/${toEnc}` },
      ],
    },
  ];

  const available = rawModes.filter((m) => m.available);
  const minPrice = Math.min(...available.map((m) => m.avgCostUsd), 1);
  const maxPrice = Math.max(...available.map((m) => m.avgCostUsd), minPrice + 1);
  const minHrs = Math.min(...available.map((m) => m.doorToDoorHours), 0.5);
  const maxHrs = Math.max(...available.map((m) => m.doorToDoorHours), minHrs + 0.5);

  const w = weightsFor(priority);
  const modes: TransitModeOption[] = rawModes.map((m) => {
    if (!m.available) {
      return { ...m, moneyScore: 0, speedScore: 0, matchScore: 0 };
    }
    const moneyScore = clampScore(
      100 - ((m.avgCostUsd - minPrice) / Math.max(1, maxPrice - minPrice)) * 78
    );
    const speedScore = clampScore(
      100 - ((m.doorToDoorHours - minHrs) / Math.max(0.5, maxHrs - minHrs)) * 78
    );
    const matchScore = Math.round(
      moneyScore * w.money + m.peaceScore * w.peace + speedScore * w.speed
    );
    return { ...m, moneyScore, speedScore, matchScore };
  });

  const availScored = modes.filter((m) => m.available);
  const bestOverall = [...availScored].sort((a, b) => b.matchScore - a.matchScore)[0] ?? null;
  const bestMoney = [...availScored].sort((a, b) => a.avgCostUsd - b.avgCostUsd)[0] ?? null;
  const bestPeace = [...availScored].sort((a, b) => b.peaceScore - a.peaceScore)[0] ?? null;
  const bestSpeed = [...availScored].sort((a, b) => a.doorToDoorHours - b.doorToDoorHours)[0] ?? null;

  return {
    from,
    to,
    airKm,
    roadKm,
    isLiveRoad,
    isIndiaDomestic,
    isIntercontinental,
    modes,
    bestOverall,
    bestMoney,
    bestPeace,
    bestSpeed,
    corridorHint: getCorridorHint(from.name, to.name),
  };
}
