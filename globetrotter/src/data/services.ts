import type { CityStop, ServicePlan, TravelAgent } from "../types";

export const SERVICE_PLANS: ServicePlan[] = [
  {
    id: "explorer",
    name: "Self-Guided Explorer",
    tagline: "Plan, map, budget, and share on your own",
    priceUsd: 0,
    perks: [
      "Unlimited multi-city trips & Google Maps links",
      "Automated budget, per-person split & .ICS export",
      "Live Open-Meteo weather & community cloning",
    ],
  },
  {
    id: "copilot",
    name: "Concierge Co-Pilot",
    tagline: "Human travel expert + booking desk assistance",
    priceUsd: 29,
    recommended: true,
    perks: [
      "Everything in Explorer",
      "Assigned regional travel agent with WhatsApp support",
      "Assisted flight, hotel & visa checklist verification",
      "Priority re-routing during delays",
    ],
  },
  {
    id: "vip",
    name: "Full Managed VIP",
    tagline: "End-to-end itinerary execution & local driver desk",
    priceUsd: 79,
    perks: [
      "Everything in Concierge Co-Pilot",
      "Dedicated senior manager across multiple countries",
      "Airport pickups, restaurant reservations & rail passes",
      "24/7 live emergency desk during travel dates",
    ],
  },
];

/**
 * Default verified travel agent directory starts empty so zero fabricated phone numbers
 * or placeholder people ever appear on a live site. Add real verified partners inside
 * Bookings -> Travel Agents (or hydrate from your backend database).
 */
export const TRAVEL_AGENTS: TravelAgent[] = [];

export interface BookingPartner {
  id: string;
  category: "Flights" | "Hotels" | "Trains & Transit" | "Experiences";
  name: string;
  note: string;
  buildUrl: (city: string, arrival?: string, departure?: string) => string;
}

export const BOOKING_PARTNERS: BookingPartner[] = [
  {
    id: "google-flights",
    category: "Flights",
    name: "Google Flights",
    note: "Compare airlines, baggage rules & price calendars",
    buildUrl: (city) =>
      `https://www.google.com/travel/flights?q=Flights+to+${encodeURIComponent(city)}`,
  },
  {
    id: "skyscanner",
    category: "Flights",
    name: "Skyscanner",
    note: "Multi-city global flight deals",
    buildUrl: (city) =>
      `https://www.skyscanner.co.in/transport/flights-to/?q=${encodeURIComponent(city)}`,
  },
  {
    id: "makemytrip",
    category: "Flights",
    name: "MakeMyTrip",
    note: "Popular Indian domestic & international fares",
    buildUrl: (city) =>
      `https://www.makemytrip.com/flights/?q=${encodeURIComponent(city)}`,
  },
  {
    id: "booking-com",
    category: "Hotels",
    name: "Booking.com",
    note: "Free-cancellation hotels, havelis & apartments",
    buildUrl: (city, arrival, departure) =>
      `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(city)}${
        arrival ? `&checkin=${arrival}` : ""
      }${departure ? `&checkout=${departure}` : ""}`,
  },
  {
    id: "airbnb",
    category: "Hotels",
    name: "Airbnb",
    note: "Boutique homes & group villas",
    buildUrl: (city, arrival, departure) =>
      `https://www.airbnb.com/s/${encodeURIComponent(city)}/homes${
        arrival && departure ? `?checkin=${arrival}&checkout=${departure}` : ""
      }`,
  },
  {
    id: "google-hotels",
    category: "Hotels",
    name: "Google Hotels",
    note: "Map-based hotel comparison with live reviews",
    buildUrl: (city) =>
      `https://www.google.com/travel/hotels/${encodeURIComponent(city)}`,
  },
  {
    id: "irctc",
    category: "Trains & Transit",
    name: "IRCTC Rail",
    note: "Official Indian Railways & Vande Bharat tickets",
    buildUrl: () => `https://www.irctc.co.in/nget/train-search`,
  },
  {
    id: "rome2rio",
    category: "Trains & Transit",
    name: "Rome2Rio",
    note: "Compare train, bus, ferry & flight routes worldwide",
    buildUrl: (city) => `https://www.rome2rio.com/s/${encodeURIComponent(city)}`,
  },
  {
    id: "getyourguide",
    category: "Experiences",
    name: "GetYourGuide",
    note: "Skip-the-line tours, day trips & museum passes",
    buildUrl: (city) => `https://www.getyourguide.com/s/?q=${encodeURIComponent(city)}`,
  },
  {
    id: "klook",
    category: "Experiences",
    name: "Klook",
    note: "Asia/global rail passes, eSIMs & attraction tickets",
    buildUrl: (city) => `https://www.klook.com/search/result/?query=${encodeURIComponent(city)}`,
  },
];

export function googleMapsPlaceUrl(name: string, country?: string, lat?: number, lng?: number): string {
  if (typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${country ?? ""}`.trim())}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${country ?? ""}`.trim())}`;
}

export function googleMapsRouteUrl(cities: CityStop[]): string {
  if (cities.length === 0) return "https://www.google.com/maps";
  if (cities.length === 1) {
    return `https://www.google.com/maps/search/?api=1&query=${cities[0].lat},${cities[0].lng}`;
  }
  const origin = `${cities[0].lat},${cities[0].lng}`;
  const destination = `${cities[cities.length - 1].lat},${cities[cities.length - 1].lng}`;
  const waypoints = cities
    .slice(1, -1)
    .map((c) => `${c.lat},${c.lng}`)
    .join("|");
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}${
    waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : ""
  }&travelmode=driving`;
}

export function googleMapsEmbedUrl(city: CityStop): string {
  return `https://maps.google.com/maps?q=${city.lat},${city.lng}&z=11&output=embed`;
}

export function googleMapsSearchNearbyUrl(city: CityStop, category: "hotels" | "restaurants" | "attractions"): string {
  return `https://www.google.com/maps/search/${encodeURIComponent(`${category} in ${city.name} ${city.country}`)}`;
}
