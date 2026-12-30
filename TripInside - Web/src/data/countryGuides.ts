import type { PassportCode } from "../types";

export interface VisaNote {
  status: "Visa-free" | "e-Visa" | "Visa on Arrival" | "Sticker Visa" | "Domestic";
  days: string;
  feeUsd: number;
}

export interface CountryGuide {
  country: string;
  emergency: { police: string; ambulance: string; tourist?: string };
  tapWater: "Safe" | "Filter recommended" | "Bottled only";
  plugType: string;
  tipping: string;
  transportApp: string;
  simTip: string;
  scams: string[];
  phrases: Array<{ meaning: string; local: string; pronunciation: string }>;
  visa: Record<PassportCode, VisaNote>;
  packingTips: string[];
}

export const PASSPORT_OPTIONS: Array<{ code: PassportCode; label: string }> = [
  { code: "IN", label: "India (IN)" },
  { code: "US", label: "United States (US)" },
  { code: "EU", label: "UK / EU" },
  { code: "JP", label: "Japan (JP)" },
];

export const COUNTRY_GUIDES: Record<string, CountryGuide> = {
  India: {
    country: "India",
    emergency: { police: "112", ambulance: "108", tourist: "1363" },
    tapWater: "Bottled only",
    plugType: "Type C / D / M (230V)",
    tipping: "5–10% at sit-down restaurants if no service charge; round up auto/taxi fares.",
    transportApp: "Uber / Ola / Rapido + IRCTC / UTS for rail",
    simTip: "Airtel or Jio prepaid tourist SIM at major airports (passport + photo needed).",
    scams: [
      "Always agree on auto-rickshaw fare or insist on the meter/app before boarding.",
      "Ignore 'your hotel/station is closed today' pitches outside major railway stations.",
      "Buy monument tickets directly at official ASI counters or online portals.",
    ],
    phrases: [
      { meaning: "Hello", local: "नमस्ते", pronunciation: "Namaste" },
      { meaning: "How much?", local: "कितना हुआ?", pronunciation: "Kitna hua?" },
      { meaning: "Thank you", local: "धन्यवाद", pronunciation: "Dhanyavaad" },
    ],
    visa: {
      IN: { status: "Domestic", days: "Unlimited", feeUsd: 0 },
      US: { status: "e-Visa", days: "30–365d", feeUsd: 25 },
      EU: { status: "e-Visa", days: "30–365d", feeUsd: 25 },
      JP: { status: "Visa on Arrival", days: "60d", feeUsd: 25 },
    },
    packingTips: ["Light breathable layers", "Scarf/socks for temple visits", "UPI / cash small notes", "Hand sanitizer & ORS"],
  },
  Japan: {
    country: "Japan",
    emergency: { police: "110", ambulance: "119", tourist: "050-3816-2787" },
    tapWater: "Safe",
    plugType: "Type A / B (100V)",
    tipping: "Do not tip — it can be politely refused or feel awkward.",
    transportApp: "Google Maps + Suica / Pasmo IC card in phone wallet",
    simTip: "Order an eSIM before departure (Airalo/Ubigi) or pick up airport pocket Wi-Fi.",
    scams: [
      "Avoid touts inviting you into nightlife bars in Kabukicho or Roppongi.",
      "Confirm cover/seating fees ('otoshi') at small izakayas before ordering.",
    ],
    phrases: [
      { meaning: "Excuse me / Hello", local: "すみません", pronunciation: "Sumimasen" },
      { meaning: "Thank you", local: "ありがとうございます", pronunciation: "Arigatō gozaimasu" },
      { meaning: "How much?", local: "いくらですか？", pronunciation: "Ikura desu ka?" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "15–90d", feeUsd: 10 },
      US: { status: "Visa-free", days: "90d", feeUsd: 0 },
      EU: { status: "Visa-free", days: "90d", feeUsd: 0 },
      JP: { status: "Domestic", days: "Unlimited", feeUsd: 0 },
    },
    packingTips: ["Easy slip-on shoes", "Small coin pouch", "Foldable umbrella", "Compact day towel"],
  },
  France: {
    country: "France",
    emergency: { police: "112", ambulance: "15" },
    tapWater: "Safe",
    plugType: "Type C / E (230V)",
    tipping: "Service is legally included; leave €1–€5 for standout table service.",
    transportApp: "Citymapper / Île-de-France Mobilités / SNCF Connect",
    simTip: "EU roaming eSIM works seamlessly across France, Italy, Portugal & Switzerland.",
    scams: [
      "Ignore petition clipboards, friendship-bracelet approaches, and cup-and-ball street games.",
      "Keep phones away from Metro doors right before they close.",
    ],
    phrases: [
      { meaning: "Hello", local: "Bonjour", pronunciation: "Bohn-zhoor" },
      { meaning: "Thank you", local: "Merci", pronunciation: "Mehr-see" },
      { meaning: "The bill, please", local: "L'addition, s'il vous plaît", pronunciation: "La-dee-syohn" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "90d (Schengen)", feeUsd: 98 },
      US: { status: "Visa-free", days: "90d", feeUsd: 0 },
      EU: { status: "Domestic", days: "Unlimited", feeUsd: 0 },
      JP: { status: "Visa-free", days: "90d", feeUsd: 0 },
    },
    packingTips: ["Crossbody anti-theft bag", "Comfortable walking shoes", "Type E plug adapter"],
  },
  Switzerland: {
    country: "Switzerland",
    emergency: { police: "117", ambulance: "144" },
    tapWater: "Safe",
    plugType: "Type J (230V)",
    tipping: "Included in bills; simply round up to the nearest CHF 1–5.",
    transportApp: "SBB Mobile (essential for live train platforms & passes)",
    simTip: "Verify your EU eSIM includes Switzerland — some EU plans exclude it!",
    scams: [
      "Rarely scam-prone, though unmarked station taxis cost far more than SBB/public transit.",
    ],
    phrases: [
      { meaning: "Hello", local: "Grüezi / Bonjour", pronunciation: "Groo-et-see" },
      { meaning: "Thank you", local: "Danke / Merci", pronunciation: "Dahn-keh" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "90d (Schengen)", feeUsd: 98 },
      US: { status: "Visa-free", days: "90d", feeUsd: 0 },
      EU: { status: "Domestic", days: "Unlimited", feeUsd: 0 },
      JP: { status: "Visa-free", days: "90d", feeUsd: 0 },
    },
    packingTips: ["Type J 3-pin adapter", "Waterproof alpine shell", "Refillable water bottle"],
  },
  Portugal: {
    country: "Portugal",
    emergency: { police: "112", ambulance: "112" },
    tapWater: "Safe",
    plugType: "Type C / F (230V)",
    tipping: "5–10% at nicer restaurants; rounding up at cafés is appreciated.",
    transportApp: "Bolt / Uber / Navegante card for Lisbon trams & metro",
    simTip: "Vodafone PT or EU eSIM covers city and coastal stops reliably.",
    scams: [
      "Decline table appetizers (olives/bread) you didn't order if you don't want them billed.",
      "Watch pockets closely on Lisbon Tram 28.",
    ],
    phrases: [
      { meaning: "Hello", local: "Olá", pronunciation: "Oh-lah" },
      { meaning: "Thank you", local: "Obrigado / Obrigada", pronunciation: "Oh-bree-gah-doo" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "90d (Schengen)", feeUsd: 98 },
      US: { status: "Visa-free", days: "90d", feeUsd: 0 },
      EU: { status: "Domestic", days: "Unlimited", feeUsd: 0 },
      JP: { status: "Visa-free", days: "90d", feeUsd: 0 },
    },
    packingTips: ["Grippy shoes for tiled hills", "Light windbreaker", "Sunglasses"],
  },
  Italy: {
    country: "Italy",
    emergency: { police: "112", ambulance: "118" },
    tapWater: "Safe",
    plugType: "Type C / F / L (230V)",
    tipping: "Check for 'coperto' (cover fee); extra tipping is optional.",
    transportApp: "Trenitalia / Italo + FREE NOW / Uber Black",
    simTip: "EU eSIM works nationwide; download offline maps for historic alleys.",
    scams: [
      "Verify restaurant menu prices before sitting near major piazzas.",
      "Validate regional train tickets at green machines before boarding to avoid fines.",
    ],
    phrases: [
      { meaning: "Hello", local: "Ciao / Buongiorno", pronunciation: "Chow / Bwohn-johr-noh" },
      { meaning: "Thank you", local: "Grazie", pronunciation: "Graht-syeh" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "90d (Schengen)", feeUsd: 98 },
      US: { status: "Visa-free", days: "90d", feeUsd: 0 },
      EU: { status: "Domestic", days: "Unlimited", feeUsd: 0 },
      JP: { status: "Visa-free", days: "90d", feeUsd: 0 },
    },
    packingTips: ["Shoulder-covering wrap for churches", "Refillable bottle for 'nasoni' fountains"],
  },
  "United Kingdom": {
    country: "United Kingdom",
    emergency: { police: "999", ambulance: "999" },
    tapWater: "Safe",
    plugType: "Type G (230V)",
    tipping: "Check if 12.5% service charge is already added; otherwise 10%.",
    transportApp: "Citymapper + contactless card directly on Tube & buses",
    simTip: "Use a UK/EU eSIM; check roaming policy after Brexit if traveling from Europe.",
    scams: [
      "Skip unlicensed minicabs at night — use official black cabs, Uber, or Bolt.",
      "Keep phones tucked back when walking along busy curbs.",
    ],
    phrases: [
      { meaning: "Thank you", local: "Cheers / Thank you", pronunciation: "Cheers" },
      { meaning: "Underground train", local: "The Tube", pronunciation: "The Tube" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "180d", feeUsd: 145 },
      US: { status: "Visa-free", days: "180d", feeUsd: 0 },
      EU: { status: "Visa-free", days: "180d", feeUsd: 0 },
      JP: { status: "Visa-free", days: "180d", feeUsd: 0 },
    },
    packingTips: ["Type G 3-pin adapter", "Compact rain jacket", "Contactless payment card"],
  },
  UAE: {
    country: "UAE",
    emergency: { police: "999", ambulance: "998" },
    tapWater: "Filter recommended",
    plugType: "Type G (230V)",
    tipping: "10% at restaurants if not included; AED 5–10 for valets/porters.",
    transportApp: "Careem / Uber + Nol card for Dubai Metro",
    simTip: "Free tourist SIM is often offered at Dubai immigration with limited starter data.",
    scams: [
      "Use official cream-colored RTA taxis or Careem rather than unmarked hotel hawkers.",
      "Check VoIP restrictions (WhatsApp calling is limited on local Wi-Fi without permitted alternatives).",
    ],
    phrases: [
      { meaning: "Hello", local: "مرحبا", pronunciation: "Marhaba" },
      { meaning: "Thank you", local: "شكراً", pronunciation: "Shukran" },
    ],
    visa: {
      IN: { status: "e-Visa", days: "30–60d", feeUsd: 80 },
      US: { status: "Visa on Arrival", days: "30d", feeUsd: 0 },
      EU: { status: "Visa-free", days: "90d", feeUsd: 0 },
      JP: { status: "Visa-free", days: "30d", feeUsd: 0 },
    },
    packingTips: ["Type G adapter", "Modest attire for mosques", "High-SPF sunscreen"],
  },
  Singapore: {
    country: "Singapore",
    emergency: { police: "999", ambulance: "995" },
    tapWater: "Safe",
    plugType: "Type G (230V)",
    tipping: "Not expected — restaurants add service charge + GST automatically.",
    transportApp: "Grab + contactless card directly on MRT & buses",
    simTip: "Airport eSIMs/Singtel tourist SIMs are instant and affordable.",
    scams: [
      "Very safe; just avoid bringing restricted items (chewing gum resale, vapes).",
    ],
    phrases: [
      { meaning: "Thank you", local: "Terima kasih / Xie xie", pronunciation: "Teh-ree-mah kah-see" },
      { meaning: "Takeaway food", local: "Ta-pao", pronunciation: "Tah-pow" },
    ],
    visa: {
      IN: { status: "e-Visa", days: "30d", feeUsd: 24 },
      US: { status: "Visa-free", days: "90d", feeUsd: 0 },
      EU: { status: "Visa-free", days: "90d", feeUsd: 0 },
      JP: { status: "Visa-free", days: "90d", feeUsd: 0 },
    },
    packingTips: ["Breathable humid-weather wear", "Light cardigan for strong A/C", "Umbrella"],
  },
  Thailand: {
    country: "Thailand",
    emergency: { police: "191", ambulance: "1669", tourist: "1155" },
    tapWater: "Bottled only",
    plugType: "Type A / B / C (220V)",
    tipping: "Round up street food/taxis; 20–50 THB tip for good restaurant/massage service.",
    transportApp: "Grab / Bolt + BTS Skytrain & MRT",
    simTip: "AIS or TrueMove tourist eSIM gives fast coverage across cities and islands.",
    scams: [
      "Ignore 'the Grand Palace / temple is closed today — come to this tuk-tuk tour' claims.",
      "Inspect rental scooters with video before riding.",
    ],
    phrases: [
      { meaning: "Hello", local: "สวัสดี", pronunciation: "Sawadee khrap/kha" },
      { meaning: "Thank you", local: "ขอบคุณ", pronunciation: "Khob khun khrap/kha" },
    ],
    visa: {
      IN: { status: "Visa-free", days: "60d (check latest)", feeUsd: 0 },
      US: { status: "Visa-free", days: "60d", feeUsd: 0 },
      EU: { status: "Visa-free", days: "60d", feeUsd: 0 },
      JP: { status: "Visa-free", days: "60d", feeUsd: 0 },
    },
    packingTips: ["Temple-ready shoulder/knee cover", "Mosquito repellent", "Small cash bills"],
  },
  Egypt: {
    country: "Egypt",
    emergency: { police: "122", ambulance: "123", tourist: "126" },
    tapWater: "Bottled only",
    plugType: "Type C / F (220V)",
    tipping: "'Baksheesh' (small tips) is customary for guides, drivers, and washroom attendants.",
    transportApp: "Uber / InDrive (avoid unmetered street taxis)",
    simTip: "Vodafone Egypt or Orange desk right after Cairo baggage claim.",
    scams: [
      "Confirm camel/photo/boat prices explicitly in writing or via Uber/guide before starting.",
      "Ignore unsolicited 'free' souvenirs handed to you near the Pyramids.",
    ],
    phrases: [
      { meaning: "Hello", local: "أهلاً", pronunciation: "Ahlan" },
      { meaning: "No, thank you", local: "لا شكراً", pronunciation: "La shukran" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "30d", feeUsd: 35 },
      US: { status: "e-Visa", days: "30d", feeUsd: 25 },
      EU: { status: "e-Visa", days: "30d", feeUsd: 25 },
      JP: { status: "Visa on Arrival", days: "30d", feeUsd: 25 },
    },
    packingTips: ["Sun hat & electrolytes", "Small EGP bills for tips", "Light scarf for dust/wind"],
  },
  "South Africa": {
    country: "South Africa",
    emergency: { police: "10111", ambulance: "10177" },
    tapWater: "Safe",
    plugType: "Type M / N (230V)",
    tipping: "10–15% is standard at restaurants; R10–20 for parking guards.",
    transportApp: "Uber (avoid walking alone after dark outside busy hubs)",
    simTip: "Vodacom or MTN tourist SIM at Cape Town airport.",
    scams: [
      "Never accept help from strangers at ATMs; cancel immediately if a machine retains your card.",
      "Store valuables out of sight inside parked rental cars.",
    ],
    phrases: [
      { meaning: "Hello", local: "Howzit / Sawubona", pronunciation: "How-zit" },
      { meaning: "Thank you", local: "Dankie / Enkosi", pronunciation: "Dahn-kee" },
    ],
    visa: {
      IN: { status: "e-Visa", days: "30d", feeUsd: 40 },
      US: { status: "Visa-free", days: "90d", feeUsd: 0 },
      EU: { status: "Visa-free", days: "90d", feeUsd: 0 },
      JP: { status: "Visa-free", days: "90d", feeUsd: 0 },
    },
    packingTips: ["Type M big-prong adapter", "Windproof jacket for Table Mountain", "Headlamp for load-shedding"],
  },
  Turkey: {
    country: "Turkey",
    emergency: { police: "112", ambulance: "112" },
    tapWater: "Bottled only",
    plugType: "Type C / F (230V)",
    tipping: "5–10% at restaurants; round up taxi fares.",
    transportApp: "BiTaksi / Uber + Istanbulkart for trams & ferries",
    simTip: "Order an eSIM before landing — local airport SIM prices are heavily marked up.",
    scams: [
      "Insist on the taximeter ('taksimetre') in yellow cabs.",
      "Watch out for the 'dropped shoe-brush' trick near Galata Bridge.",
    ],
    phrases: [
      { meaning: "Hello", local: "Merhaba", pronunciation: "Mehr-hah-bah" },
      { meaning: "Thank you", local: "Teşekkür ederim", pronunciation: "Teh-sheh-koor eh-deh-reem" },
    ],
    visa: {
      IN: { status: "e-Visa", days: "30d (conditional)", feeUsd: 43 },
      US: { status: "Visa-free", days: "90d", feeUsd: 0 },
      EU: { status: "Visa-free", days: "90d", feeUsd: 0 },
      JP: { status: "Visa-free", days: "90d", feeUsd: 0 },
    },
    packingTips: ["Headscarf for mosques", "Comfortable cobblestone sneakers", "Istanbulkart wallet"],
  },
  "United States": {
    country: "United States",
    emergency: { police: "911", ambulance: "911" },
    tapWater: "Safe",
    plugType: "Type A / B (120V)",
    tipping: "18–20% at sit-down restaurants, bars & taxis is standard.",
    transportApp: "Uber / Lyft + OMNY contactless on NYC Subway",
    simTip: "T-Mobile / Airalo US eSIM works instantly with unlimited maps.",
    scams: [
      "Decline unsolicited 'free' CDs or costume photos in Times Square unless you agree on a tip.",
    ],
    phrases: [
      { meaning: "Bill / Tab", local: "Check, please", pronunciation: "Check, please" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "B1/B2 (10y)", feeUsd: 185 },
      US: { status: "Domestic", days: "Unlimited", feeUsd: 0 },
      EU: { status: "e-Visa", days: "90d (ESTA)", feeUsd: 21 },
      JP: { status: "e-Visa", days: "90d (ESTA)", feeUsd: 21 },
    },
    packingTips: ["Type A flat-prong adapter", "Credit card with chip/tap", "Layers for strong A/C"],
  },
  Brazil: {
    country: "Brazil",
    emergency: { police: "190", ambulance: "192" },
    tapWater: "Filter recommended",
    plugType: "Type N (127/220V)",
    tipping: "10% service fee ('serviço') is usually printed on the bill.",
    transportApp: "Uber / 99 (safest and easiest for pricing)",
    simTip: "Pre-activated global eSIM saves needing a Brazilian CPF tax ID for local SIMs.",
    scams: [
      "Watch your card reader screen carefully to verify the amount entered.",
      "Leave flashy jewelry and spare phones locked inside your hotel safe.",
    ],
    phrases: [
      { meaning: "Hello", local: "Oi / Olá", pronunciation: "Oy / Oh-lah" },
      { meaning: "Thank you", local: "Obrigado / Obrigada", pronunciation: "Oh-bree-gah-doo" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "90d", feeUsd: 80 },
      US: { status: "e-Visa", days: "90d", feeUsd: 81 },
      EU: { status: "Visa-free", days: "90d", feeUsd: 0 },
      JP: { status: "Visa-free", days: "90d", feeUsd: 0 },
    },
    packingTips: ["Minimal beach pouch", "Flip-flops + sneakers", "Sunscreen & insect spray"],
  },
  Australia: {
    country: "Australia",
    emergency: { police: "000", ambulance: "000" },
    tapWater: "Safe",
    plugType: "Type I (230V)",
    tipping: "Optional — staff are paid full wages; 10% only for standout dining.",
    transportApp: "Uber + Opal contactless card for Sydney ferries & trains",
    simTip: "Telstra or Optus eSIM gives best coastal/regional signal.",
    scams: [
      "Very low scam risk; watch strict biosecurity rules on food/plants at customs.",
    ],
    phrases: [
      { meaning: "Thank you", local: "Ta / Thanks mate", pronunciation: "Tah" },
    ],
    visa: {
      IN: { status: "e-Visa", days: "90d (Subclass 600)", feeUsd: 130 },
      US: { status: "e-Visa", days: "90d (ETA)", feeUsd: 14 },
      EU: { status: "e-Visa", days: "90d (eVisitor)", feeUsd: 0 },
      JP: { status: "e-Visa", days: "90d (ETA)", feeUsd: 14 },
    },
    packingTips: ["SPF 50+ reef-safe sunscreen", "Type I angled-prong adapter", "Polarized sunglasses"],
  },
  "New Zealand": {
    country: "New Zealand",
    emergency: { police: "111", ambulance: "111" },
    tapWater: "Safe",
    plugType: "Type I (230V)",
    tipping: "Not expected anywhere.",
    transportApp: "Uber + regional bus/intercity passes",
    simTip: "One NZ or Spark eSIM handles South Island valleys well.",
    scams: [
      "Declare all hiking boots and food at customs — strict biosecurity fines apply.",
    ],
    phrases: [
      { meaning: "Hello / Welcome", local: "Kia ora", pronunciation: "Kee-ah oh-rah" },
    ],
    visa: {
      IN: { status: "e-Visa", days: "90d", feeUsd: 165 },
      US: { status: "e-Visa", days: "90d (NZeTA)", feeUsd: 15 },
      EU: { status: "e-Visa", days: "90d (NZeTA)", feeUsd: 15 },
      JP: { status: "e-Visa", days: "90d (NZeTA)", feeUsd: 15 },
    },
    packingTips: ["Merino thermal layer", "Waterproof hiking shoes", "Sandfly repellent"],
  },
  Iceland: {
    country: "Iceland",
    emergency: { police: "112", ambulance: "112" },
    tapWater: "Safe",
    plugType: "Type C / F (230V)",
    tipping: "Not expected — service is included across restaurants and taxis.",
    transportApp: "Road.is + SafeTravel.is + Strætó (Reykjavík bus)",
    simTip: "EU/EEA eSIMs generally include Iceland; verify data limits before driving Ring Road.",
    scams: [
      "Always inspect rental cars thoroughly and add gravel/wind-door insurance.",
      "Check SafeTravel.is & Vedur.is weather alerts daily before coastal or highland drives.",
    ],
    phrases: [
      { meaning: "Hello", local: "Halló / Góðan daginn", pronunciation: "Hah-loh" },
      { meaning: "Thank you", local: "Takk", pronunciation: "Tahk" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "90d (Schengen)", feeUsd: 98 },
      US: { status: "Visa-free", days: "90d", feeUsd: 0 },
      EU: { status: "Visa-free", days: "90d", feeUsd: 0 },
      JP: { status: "Visa-free", days: "90d", feeUsd: 0 },
    },
    packingTips: ["Waterproof wind shell", "Thermal base layers", "Swimwear for lagoons", "Eye mask (summer)"],
  },
  Indonesia: {
    country: "Indonesia",
    emergency: { police: "110", ambulance: "118", tourist: "112" },
    tapWater: "Bottled only",
    plugType: "Type C / F (230V)",
    tipping: "5–10% at cafés/spas if service charge isn't already on the bill.",
    transportApp: "Grab / Gojek (cheaper and safer than unmetered taxis; Blue Bird for cabs)",
    simTip: "Telkomsel eSIM or airport desk offers the strongest coverage across Bali & islands.",
    scams: [
      "Only exchange money at authorized bank counters — skip tiny street booths offering '0% commission'.",
      "Always use official Blue Bird taxis or Grab/Gojek to avoid meter scams.",
    ],
    phrases: [
      { meaning: "Hello", local: "Halo / Selamat pagi", pronunciation: "Hah-loh" },
      { meaning: "Thank you", local: "Terima kasih", pronunciation: "Teh-ree-mah kah-see" },
    ],
    visa: {
      IN: { status: "Visa on Arrival", days: "30d (e-VOA avail.)", feeUsd: 32 },
      US: { status: "Visa on Arrival", days: "30d (e-VOA avail.)", feeUsd: 32 },
      EU: { status: "Visa on Arrival", days: "30d (e-VOA avail.)", feeUsd: 32 },
      JP: { status: "Visa on Arrival", days: "30d (e-VOA avail.)", feeUsd: 32 },
    },
    packingTips: ["Sarong for temple visits", "Reef-safe sunscreen", "Mosquito repellent", "Water shoes"],
  },
};

export function getCountryGuide(country: string): CountryGuide {
  const normalized = country === "USA" ? "United States" : country;
  const exact = COUNTRY_GUIDES[normalized];
  if (exact) return exact;
  return {
    country,
    emergency: { police: "112", ambulance: "112" },
    tapWater: "Filter recommended",
    plugType: "Universal adapter recommended",
    tipping: "Check local etiquette — typically 5–10% for table service.",
    transportApp: "Google Maps + local official taxi/ride-hail app",
    simTip: "A global travel eSIM works reliably before you land.",
    scams: [
      "Verify taxi meters or ride-hail fares upfront before starting a ride.",
      "Double-check official ticket counters rather than street touts.",
    ],
    phrases: [
      { meaning: "Hello", local: "Hello", pronunciation: "Local greeting" },
      { meaning: "Thank you", local: "Thank you", pronunciation: "Verify locally" },
    ],
    visa: {
      IN: { status: "Sticker Visa", days: "Check embassy", feeUsd: 60 },
      US: { status: "Visa-free", days: "Check embassy", feeUsd: 0 },
      EU: { status: "Visa-free", days: "Check embassy", feeUsd: 0 },
      JP: { status: "Visa-free", days: "Check embassy", feeUsd: 0 },
    },
    packingTips: ["Universal plug adapter", "Copies of passport & insurance", "Daypack & power bank"],
  };
}
