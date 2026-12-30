export interface RailStation {
  code: string;
  name: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  majorHub?: boolean;
}

export const MAJOR_STATIONS: RailStation[] = [
  { code: "NDLS", name: "New Delhi", city: "Delhi", state: "DL", lat: 28.6429, lng: 77.2191, majorHub: true },
  { code: "ADI", name: "Ahmedabad Jn", city: "Ahmedabad", state: "GJ", lat: 23.0268, lng: 72.6011, majorHub: true },
  { code: "MMCT", name: "Mumbai Central", city: "Mumbai", state: "MH", lat: 18.9696, lng: 72.8194, majorHub: true },
  { code: "CSMT", name: "Chhatrapati Shivaji Maharaj T", city: "Mumbai", state: "MH", lat: 18.9398, lng: 72.8355, majorHub: true },
  { code: "BDTS", name: "Bandra Terminus", city: "Mumbai", state: "MH", lat: 19.0626, lng: 72.8404 },
  { code: "LKO", name: "Lucknow Charbagh", city: "Lucknow", state: "UP", lat: 26.8318, lng: 80.9191, majorHub: true },
  { code: "JP", name: "Jaipur Jn", city: "Jaipur", state: "RJ", lat: 26.9196, lng: 75.7878, majorHub: true },
  { code: "UDZ", name: "Udaipur City", city: "Udaipur", state: "RJ", lat: 24.5712, lng: 73.6997 },
  { code: "ABR", name: "Abu Road", city: "Mount Abu", state: "RJ", lat: 24.4791, lng: 72.7819 },
  { code: "PNQ", name: "Pune Jn", city: "Pune", state: "MH", lat: 18.5289, lng: 73.8744, majorHub: true },
  { code: "SBC", name: "KSR Bengaluru", city: "Bengaluru", state: "KA", lat: 12.9781, lng: 77.5695, majorHub: true },
  { code: "MAS", name: "MGR Chennai Central", city: "Chennai", state: "TN", lat: 13.0827, lng: 80.2757, majorHub: true },
  { code: "SC", name: "Secunderabad Jn", city: "Hyderabad", state: "TS", lat: 17.4344, lng: 78.5013, majorHub: true },
  { code: "HWH", name: "Howrah Jn", city: "Kolkata", state: "WB", lat: 22.5839, lng: 88.3426, majorHub: true },
  { code: "SDAH", name: "Sealdah", city: "Kolkata", state: "WB", lat: 22.5673, lng: 88.3712 },
  { code: "PNBE", name: "Patna Jn", city: "Patna", state: "BR", lat: 25.6033, lng: 85.1376, majorHub: true },
  { code: "CNB", name: "Kanpur Central", city: "Kanpur", state: "UP", lat: 26.4539, lng: 80.3511, majorHub: true },
  { code: "BSB", name: "Varanasi Jn", city: "Varanasi", state: "UP", lat: 25.3268, lng: 82.9866, majorHub: true },
  { code: "PRYJ", name: "Prayagraj Jn", city: "Prayagraj", state: "UP", lat: 25.4461, lng: 81.8294 },
  { code: "BPL", name: "Bhopal Jn", city: "Bhopal", state: "MP", lat: 23.2683, lng: 77.4126, majorHub: true },
  { code: "INDB", name: "Indore Jn", city: "Indore", state: "MP", lat: 22.7177, lng: 75.8691 },
  { code: "ST", name: "Surat", city: "Surat", state: "GJ", lat: 21.2049, lng: 72.8408 },
  { code: "BRC", name: "Vadodara Jn", city: "Vadodara", state: "GJ", lat: 22.3106, lng: 73.1806 },
  { code: "RJT", name: "Rajkot Jn", city: "Rajkot", state: "GJ", lat: 22.3119, lng: 70.8022 },
  { code: "JU", name: "Jodhpur Jn", city: "Jodhpur", state: "RJ", lat: 26.2837, lng: 73.0226 },
  { code: "NGP", name: "Nagpur Jn", city: "Nagpur", state: "MH", lat: 21.1528, lng: 79.0882, majorHub: true },
  { code: "VSKP", name: "Visakhapatnam", city: "Visakhapatnam", state: "AP", lat: 17.7215, lng: 83.2896 },
  { code: "ERS", name: "Ernakulam Jn", city: "Kochi", state: "KL", lat: 9.9698, lng: 76.2906 },
  { code: "TVC", name: "Thiruvananthapuram", city: "Trivandrum", state: "KL", lat: 8.4875, lng: 76.9525 },
  { code: "GHY", name: "Guwahati", city: "Guwahati", state: "AS", lat: 26.1818, lng: 91.7509 },
  { code: "CDG", name: "Chandigarh", city: "Chandigarh", state: "CH", lat: 30.7016, lng: 76.8226 },
  { code: "ASR", name: "Amritsar Jn", city: "Amritsar", state: "PB", lat: 31.6331, lng: 74.8673 },
  { code: "DDN", name: "Dehradun", city: "Dehradun", state: "UK", lat: 30.3144, lng: 78.0332 },
  { code: "HW", name: "Haridwar Jn", city: "Haridwar", state: "UK", lat: 29.9477, lng: 78.1558 },
  { code: "MAO", name: "Madgaon Jn", city: "Goa", state: "GA", lat: 15.2689, lng: 73.9702 },
  { code: "AGC", name: "Agra Cantt", city: "Agra", state: "UP", lat: 27.1578, lng: 77.9901 },
  { code: "MYS", name: "Mysuru Jn", city: "Mysuru", state: "KA", lat: 12.3156, lng: 76.6458 },
  { code: "KOTA", name: "Kota Jn", city: "Kota", state: "RJ", lat: 25.2233, lng: 75.8824 },
  { code: "ROK", name: "Roorkee / IITR", city: "Roorkee", state: "UK", lat: 29.8588, lng: 77.8825 },
  { code: "KGP", name: "Kharagpur Jn", city: "Kharagpur", state: "WB", lat: 22.3396, lng: 87.3251 },
];

export function searchStations(query: string): RailStation[] {
  const q = query.trim().toLowerCase();
  if (!q) return MAJOR_STATIONS.slice(0, 12);
  return MAJOR_STATIONS.filter(
    (s) =>
      s.code.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.city.toLowerCase().includes(q) ||
      s.state.toLowerCase().includes(q)
  ).slice(0, 12);
}

export type CoachClassId = "SL" | "3A" | "2A" | "2S" | "CC";

export interface BerthInfo {
  seat: number;
  coachClass: CoachClassId;
  maxSeats: number;
  bay: number;
  code: "LB" | "MB" | "UB" | "SL" | "SU" | "WS" | "MS" | "AS";
  label: string;
  side: "Main bay" | "Side aisle" | "Window side" | "Center";
  tip: string;
  baySeats: Array<{ seat: number; code: string; isTarget: boolean; isSide: boolean }>;
}

export const COACH_CLASSES: Array<{ id: CoachClassId; label: string; maxSeats: number }> = [
  { id: "SL", label: "Sleeper (SL)", maxSeats: 72 },
  { id: "3A", label: "AC 3-Tier (3A)", maxSeats: 72 },
  { id: "2A", label: "AC 2-Tier (2A)", maxSeats: 54 },
  { id: "2S", label: "2S Sitting", maxSeats: 108 },
  { id: "CC", label: "Chair Car (CC)", maxSeats: 78 },
];

export function lookupBerth(coachClass: CoachClassId, rawSeat: number): BerthInfo {
  const meta = COACH_CLASSES.find((c) => c.id === coachClass) ?? COACH_CLASSES[0];
  const seat = Math.max(1, Math.min(meta.maxSeats, Math.round(rawSeat) || 1));

  if (coachClass === "SL" || coachClass === "3A") {
    const bay = Math.floor((seat - 1) / 8) + 1;
    const base = (bay - 1) * 8;
    const labels: Array<{ code: BerthInfo["code"]; label: string; side: BerthInfo["side"]; tip: string }> = [
      { code: "LB", label: "Lower Berth", side: "Main bay", tip: "Easy access & daytime seating. Great for heavy bags under seat." },
      { code: "MB", label: "Middle Berth", side: "Main bay", tip: "Folds flat at night (10 PM–6 AM). Share lower seat during day." },
      { code: "UB", label: "Upper Berth", side: "Main bay", tip: "Quiet & private all day — sleep anytime without disturbing bay." },
      { code: "LB", label: "Lower Berth", side: "Main bay", tip: "Window-side lower seat with direct leg space and bag storage." },
      { code: "MB", label: "Middle Berth", side: "Main bay", tip: "Best for overnight legs; pack light so climbing is easy." },
      { code: "UB", label: "Upper Berth", side: "Main bay", tip: "Safe spot for solo students — keep charger & phone on top shelf." },
      { code: "SL", label: "Side Lower", side: "Side aisle", tip: "Full window view! Splits into 2 seats during the day." },
      { code: "SU", label: "Side Upper", side: "Side aisle", tip: "Private aisle berth — mind your feet if tall (>5'10\")." },
    ];
    const mod = (seat - 1) % 8;
    const info = labels[mod];
    return {
      seat,
      coachClass,
      maxSeats: meta.maxSeats,
      bay,
      ...info,
      baySeats: labels.map((l, idx) => ({
        seat: base + idx + 1,
        code: l.code,
        isTarget: base + idx + 1 === seat,
        isSide: idx >= 6,
      })),
    };
  }

  if (coachClass === "2A") {
    const bay = Math.floor((seat - 1) / 6) + 1;
    const base = (bay - 1) * 6;
    const labels: Array<{ code: BerthInfo["code"]; label: string; side: BerthInfo["side"]; tip: string }> = [
      { code: "LB", label: "Lower Berth", side: "Main bay", tip: "Wide berth with curtains & easy luggage access." },
      { code: "UB", label: "Upper Berth", side: "Main bay", tip: "Extra headroom (no middle berth) & reading lamp." },
      { code: "LB", label: "Lower Berth", side: "Main bay", tip: "Spacious daytime seating opposite bay lower." },
      { code: "UB", label: "Upper Berth", side: "Main bay", tip: "Private upper berth with charging point." },
      { code: "SL", label: "Side Lower", side: "Side aisle", tip: "Popular window berth with privacy curtain." },
      { code: "SU", label: "Side Upper", side: "Side aisle", tip: "Quiet overnight spot along the aisle." },
    ];
    const mod = (seat - 1) % 6;
    return {
      seat,
      coachClass,
      maxSeats: meta.maxSeats,
      bay,
      ...labels[mod],
      baySeats: labels.map((l, idx) => ({
        seat: base + idx + 1,
        code: l.code,
        isTarget: base + idx + 1 === seat,
        isSide: idx >= 4,
      })),
    };
  }

  if (coachClass === "CC") {
    const bay = Math.floor((seat - 1) / 5) + 1;
    const base = (bay - 1) * 5;
    const labels: Array<{ code: BerthInfo["code"]; label: string; side: BerthInfo["side"]; tip: string }> = [
      { code: "WS", label: "Window Seat (2-side)", side: "Window side", tip: "Best view & wall plug access (usually near pair seats)." },
      { code: "AS", label: "Aisle Seat (2-side)", side: "Center", tip: "Easy exit on short student commutes." },
      { code: "AS", label: "Aisle Seat (3-side)", side: "Center", tip: "Extra elbow room next to aisle." },
      { code: "MS", label: "Middle Seat (3-side)", side: "Center", tip: "Center seat in the 3-seat row." },
      { code: "WS", label: "Window Seat (3-side)", side: "Window side", tip: "Scenic window spot for daytime hops." },
    ];
    const mod = (seat - 1) % 5;
    return {
      seat,
      coachClass,
      maxSeats: meta.maxSeats,
      bay,
      ...labels[mod],
      baySeats: labels.map((l, idx) => ({
        seat: base + idx + 1,
        code: l.code,
        isTarget: base + idx + 1 === seat,
        isSide: idx >= 2,
      })),
    };
  }

  // Second Sitting (2S) — 3 + 3 bench layout (108 seats)
  const bay = Math.floor((seat - 1) / 6) + 1;
  const base = (bay - 1) * 6;
  const labels: Array<{ code: BerthInfo["code"]; label: string; side: BerthInfo["side"]; tip: string }> = [
    { code: "WS", label: "Window Seat", side: "Window side", tip: "Airy window spot on the cheapest reserved sitting class." },
    { code: "MS", label: "Middle Seat", side: "Center", tip: "Reserved spot — no crowding risk like UR/GS coaches." },
    { code: "AS", label: "Aisle Seat", side: "Center", tip: "Quick boarding & bag access near aisle." },
    { code: "AS", label: "Aisle Seat", side: "Center", tip: "Quick exit for short intercity stops." },
    { code: "MS", label: "Middle Seat", side: "Center", tip: "Guaranteed seat in center of the bench." },
    { code: "WS", label: "Window Seat", side: "Window side", tip: "Best breeze & view on non-AC express routes." },
  ];
  const mod = (seat - 1) % 6;
  return {
    seat,
    coachClass,
    maxSeats: meta.maxSeats,
    bay,
    ...labels[mod],
    baySeats: labels.map((l, idx) => ({
      seat: base + idx + 1,
      code: l.code,
      isTarget: base + idx + 1 === seat,
      isSide: idx >= 3,
    })),
  };
}

export interface RakeCoach {
  code: string;
  kind: "eng" | "ur" | "sl" | "3a" | "2a" | "1a" | "pc" | "slr";
}

export const RAKE_PRESETS: Record<"lhb_express" | "student_superfast" | "jan_shatabdi", { label: string; note: string; coaches: RakeCoach[] }> = {
  lhb_express: {
    label: "Standard LHB Express (22)",
    note: "Typical rake: 2 UR/GS coaches right behind the engine and 2 at the very rear. Check platform coach indicator boards for exact order.",
    coaches: [
      { code: "ENG", kind: "eng" },
      { code: "EOG", kind: "slr" },
      { code: "GS", kind: "ur" },
      { code: "GS", kind: "ur" },
      { code: "S1", kind: "sl" },
      { code: "S2", kind: "sl" },
      { code: "S3", kind: "sl" },
      { code: "S4", kind: "sl" },
      { code: "S5", kind: "sl" },
      { code: "S6", kind: "sl" },
      { code: "PC", kind: "pc" },
      { code: "B1", kind: "3a" },
      { code: "B2", kind: "3a" },
      { code: "B3", kind: "3a" },
      { code: "B4", kind: "3a" },
      { code: "B5", kind: "3a" },
      { code: "A1", kind: "2a" },
      { code: "A2", kind: "2a" },
      { code: "H1", kind: "1a" },
      { code: "GS", kind: "ur" },
      { code: "GS", kind: "ur" },
      { code: "SLR", kind: "slr" },
    ],
  },
  student_superfast: {
    label: "Budget Sleeper SF (18)",
    note: "Sleeper-heavy student express — best for overnight IVs and semester breaks. Front & rear GS fill up first.",
    coaches: [
      { code: "ENG", kind: "eng" },
      { code: "SLR", kind: "slr" },
      { code: "GS", kind: "ur" },
      { code: "GS", kind: "ur" },
      { code: "S1", kind: "sl" },
      { code: "S2", kind: "sl" },
      { code: "S3", kind: "sl" },
      { code: "S4", kind: "sl" },
      { code: "S5", kind: "sl" },
      { code: "S6", kind: "sl" },
      { code: "S7", kind: "sl" },
      { code: "S8", kind: "sl" },
      { code: "B1", kind: "3a" },
      { code: "B2", kind: "3a" },
      { code: "A1", kind: "2a" },
      { code: "GS", kind: "ur" },
      { code: "GS", kind: "ur" },
      { code: "SLR", kind: "slr" },
    ],
  },
  jan_shatabdi: {
    label: "Jan Shatabdi / 2S (14)",
    note: "Daytime intercity rake with reserved D1–D9 (2S) & C1–C2 (CC) coaches. No sleeper/GS crowding.",
    coaches: [
      { code: "ENG", kind: "eng" },
      { code: "EOG", kind: "slr" },
      { code: "D1", kind: "sl" },
      { code: "D2", kind: "sl" },
      { code: "D3", kind: "sl" },
      { code: "D4", kind: "sl" },
      { code: "D5", kind: "sl" },
      { code: "D6", kind: "sl" },
      { code: "D7", kind: "sl" },
      { code: "D8", kind: "sl" },
      { code: "C1", kind: "3a" },
      { code: "C2", kind: "3a" },
      { code: "EOG", kind: "slr" },
    ],
  },
};

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export function buildOfficialRailUrls(opts: {
  pnr?: string;
  trainNo?: string;
  fromCode?: string;
  toCode?: string;
}) {
  const cleanPnr = (opts.pnr ?? "").replace(/\D/g, "").slice(0, 10);
  const cleanTrain = (opts.trainNo ?? "").replace(/\D/g, "").slice(0, 5);
  return {
    pnrUrl: "https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html?locale=en",
    ntesUrl: "https://enquiry.indianrail.gov.in/mntes/",
    irctcUrl: "https://www.irctc.co.in/nget/train-search",
    utsUrl: "https://www.utsonmobile.indianrail.gov.in/",
    railMadadUrl: "https://railmadad.indianrailways.gov.in/",
    googleTrainUrl: cleanTrain
      ? `https://www.google.com/search?q=${encodeURIComponent(`${cleanTrain} train live running status`)}`
      : opts.fromCode && opts.toCode
        ? `https://www.google.com/search?q=${encodeURIComponent(`trains from ${opts.fromCode} to ${opts.toCode} timetable`)}`
        : "https://enquiry.indianrail.gov.in/mntes/",
    googlePnrUrl:
      cleanPnr.length === 10
        ? `https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html?locale=en`
        : "https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html?locale=en",
    validPnr: cleanPnr.length === 10,
    validTrain: cleanTrain.length === 5,
    cleanPnr,
    cleanTrain,
  };
}
