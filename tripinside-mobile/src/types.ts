export type TabId = "home" | "explore" | "routes" | "planb" | "safety" | "ai";
export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP";

export interface DestinationHighlight {
  title: string;
  category: string;
  startTime: string;
  endTime: string;
  costUsd: number;
  notes: string;
}

export interface Destination {
  id: string;
  name: string;
  country: string;
  region: string;
  lat: number;
  lng: number;
  tagline: string;
  bestSeason: string;
  avgDailyUsd: number;
  rating: number;
  tags: string[];
  gradient: string;
  image?: string;
  suggestedDays: number;
  highlights: DestinationHighlight[];
}

export interface VisaNote {
  status: string;
  days: string;
  feeUsd: number;
}

export interface CountryGuide {
  country: string;
  emergency: { police: string; ambulance: string; tourist?: string };
  tapWater: string;
  plugType: string;
  tipping: string;
  transportApp: string;
  simTip: string;
  scams: string[];
  phrases: Array<{ meaning: string; local: string; pronunciation: string }>;
  visa: Record<string, VisaNote>;
  packingTips: string[];
}

export interface ActivityItem {
  id: string;
  cityId: string;
  dayIndex: number;
  title: string;
  category: string;
  startTime: string;
  endTime: string;
  costUsd: number;
  notes: string;
}

export interface Trip {
  id: string;
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  travelers: number;
  budgetUsd: number;
  cities: Array<{ id: string; name: string; country: string; arrivalDate?: string; departureDate?: string; days?: number }>;
  activities: ActivityItem[];
}
