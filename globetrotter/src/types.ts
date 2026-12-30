export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP" | "JPY";
export type DistanceUnit = "km" | "mi";
export type ActivityCategory =
  | "sightseeing"
  | "food"
  | "transit"
  | "lodging"
  | "other";

export type TripStyle =
  | "cultural"
  | "adventure"
  | "food"
  | "nature"
  | "relaxed"
  | "mixed";

export type BudgetTier = "backpacker" | "balanced" | "comfort";

export interface ActivityItem {
  id: string;
  cityId: string;
  dayIndex: number; // 1-based within that city stop
  title: string;
  category: ActivityCategory;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  costUsd: number; // stored canonically in USD for crisp multi-currency conversion
  notes: string;
  location?: string;
  votes: number;
  done?: boolean;
}

export interface CityStop {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  arrivalDate: string; // YYYY-MM-DD
  departureDate: string; // YYYY-MM-DD
  notes: string;
  color: string;
  heroTone: string;
}

export interface TripComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface Trip {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  budgetUsd: number; // stored canonically in USD
  travelers: number;
  style: TripStyle;
  isPublic: boolean;
  authorName: string;
  likes: number;
  coverGradient: string;
  coverLabel: string;
  cities: CityStop[];
  activities: ActivityItem[];
  comments: TripComment[];
  checklist: ChecklistItem[];
  assignedAgentId?: string | null;
  selectedPlanId?: ServicePlan["id"];
  createdAt: string;
  updatedAt: string;
}

export interface DestinationTemplate {
  id: string;
  name: string;
  country: string;
  region: "India" | "Europe" | "Asia" | "Middle East" | "Africa" | "Americas" | "Oceania";
  lat: number;
  lng: number;
  tagline: string;
  bestSeason: string;
  avgDailyUsd: number;
  rating: number;
  tags: TripStyle[];
  gradient: string;
  image?: string;
  suggestedDays: number;
  highlights: Array<{
    title: string;
    category: ActivityCategory;
    startTime: string;
    endTime: string;
    costUsd: number;
    notes: string;
  }>;
}

export interface TravelAgent {
  id: string;
  name: string;
  agency: string;
  region: string;
  specialties: string[];
  rating: number;
  reviews: number;
  languages: string[];
  responseTime: string;
  phone: string;
  whatsapp: string; // digits with country code
  email: string;
  serviceRateUsd: number; // flat trip planning fee
  dailyConciergeUsd: number;
  verified: boolean;
}

export interface ServicePlan {
  id: "explorer" | "copilot" | "vip";
  name: string;
  tagline: string;
  priceUsd: number;
  perks: string[];
  recommended?: boolean;
}

export interface BookingReceipt {
  id: string;
  tripId: string;
  tripTitle: string;
  planId: ServicePlan["id"];
  planName: string;
  agentId: string | null;
  agentName: string | null;
  gateway: "razorpay_live" | "partner_inquiry";
  subtotalUsd: number;
  gstUsd: number;
  totalUsd: number;
  currency: CurrencyCode;
  status: "PAID" | "INQUIRY_LOGGED";
  createdAt: string;
}

export interface UserSettings {
  name: string;
  homeCity: string;
  currency: CurrencyCode;
  units: DistanceUnit;
}

export interface WeatherInfo {
  tempC: number;
  windKmh: number;
  label: string;
  code: number;
}

export interface SplitExpense {
  id: string;
  tripId: string;
  title: string;
  paidBy: string;
  amountUsd: number;
  createdAt: string;
}

export type PassportCode = "IN" | "US" | "EU" | "JP";

export interface SavedBookingRef {
  id: string;
  kind: "flight" | "hotel" | "train" | "bus" | "cab" | "experience";
  provider: string;
  pnr: string;
  title: string;
  travelDate: string;
  notes: string;
}

export interface FareWatchItem {
  id: string;
  from: string;
  to: string;
  mode: "flight" | "train" | "bus";
  travelDate: string;
  targetCostUsd: number;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  homeCity: string;
  currency: string;
  units: string;
  createdAt: string;
}

export interface TravelDocument {
  id: string;
  docType: "passport" | "visa" | "insurance" | "id" | "license";
  label: string;
  numberMasked: string;
  expiryDate: string; // YYYY-MM-DD
  notes: string;
}

export interface LuggageItem {
  id: string;
  name: string;
  bag: "cabin" | "checkin";
  weightKg: number;
  qty: number;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
}

export interface UserVaultPayload {
  documents: TravelDocument[];
  luggage: LuggageItem[];
  contacts: EmergencyContact[];
  wishlistIds: string[];
  splitExpenses: SplitExpense[];
  bookingRefs: SavedBookingRef[];
  fareWatches: FareWatchItem[];
}

export type LegalPage = "privacy" | "terms" | "refunds" | "contact";

export type DiscoverTab = "explore" | "local" | "compare" | "budget" | "globe" | "quiz" | "wishlist";

export type InsideTab =
  | "routes"
  | "planb"
  | "student"
  | "radar"
  | "utilities"
  | "doctor"
  | "split"
  | "safety"
  | "visa";

export type AppRoute =
  | { view: "home" }
  | { view: "trips" }
  | { view: "trip"; tripId: string }
  | { view: "budget"; tripId: string }
  | { view: "calendar"; tripId: string }
  | { view: "discover"; tab?: DiscoverTab }
  | { view: "planner" }
  | { view: "bookings" }
  | { view: "inside"; tab?: InsideTab; from?: string; to?: string; nonce?: number }
  | { view: "community" }
  | { view: "settings" }
  | { view: "legal"; page: LegalPage }
  | { view: "shared"; encoded: string };
