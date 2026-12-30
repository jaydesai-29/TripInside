import { useEffect, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Hotel,
  Landmark,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plane,
  Plus,
  Receipt,
  Sparkles,
  Ticket,
  TrainFront,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import type {
  AppRoute,
  BookingReceipt,
  CurrencyCode,
  FareWatchItem,
  SavedBookingRef,
  ServicePlan,
  TravelAgent,
  Trip,
} from "../types";
import { SearchHubWidget } from "./SearchHubWidget";
import { BookingsVaultTab } from "./BookingsVaultTab";
import {
  BOOKING_PARTNERS,
  SERVICE_PLANS,
  googleMapsPlaceUrl,
  googleMapsRouteUrl,
  googleMapsSearchNearbyUrl,
  type BookingPartner,
} from "../data/services";
import { SITE_CONFIG } from "../config/site";
import { startRazorpayCheckout } from "../lib/payments";
import { formatMoney, formatShortDate, fromUsd, toUsd, uid } from "../lib/utils";

interface BookingsViewProps {
  trips: Trip[];
  agents: TravelAgent[];
  receipts: BookingReceipt[];
  bookingRefs: SavedBookingRef[];
  fareWatches: FareWatchItem[];
  homeCity: string;
  currency: CurrencyCode;
  customerName: string;
  onAddAgent: (agent: TravelAgent) => void;
  onDeleteAgent: (agentId: string) => void;
  onAssignAgent: (tripId: string, agentId: string | null) => void;
  onSelectPlan: (tripId: string, planId: ServicePlan["id"]) => void;
  onCreateReceipt: (receipt: BookingReceipt) => void;
  onAddBookingRef: (item: SavedBookingRef) => void;
  onDeleteBookingRef: (id: string) => void;
  onAddFareWatch: (item: FareWatchItem) => void;
  onDeleteFareWatch: (id: string) => void;
  onNavigate: (route: AppRoute) => void;
}

type BookingTab = "partners" | "vault" | "plans" | "agents";

const CATEGORY_ORDER: BookingPartner["category"][] = [
  "Flights",
  "Hotels",
  "Trains & Transit",
  "Experiences",
];

const CATEGORY_ICON: Record<BookingPartner["category"], typeof Plane> = {
  Flights: Plane,
  Hotels: Hotel,
  "Trains & Transit": TrainFront,
  Experiences: Ticket,
};

export function BookingsView({
  trips,
  agents,
  receipts,
  bookingRefs,
  fareWatches,
  homeCity,
  currency,
  customerName,
  onAddAgent,
  onDeleteAgent,
  onAssignAgent,
  onSelectPlan,
  onCreateReceipt,
  onAddBookingRef,
  onDeleteBookingRef,
  onAddFareWatch,
  onDeleteFareWatch,
  onNavigate,
}: BookingsViewProps) {
  const [selectedTripId, setSelectedTripId] = useState(trips[0]?.id ?? "");
  const [tab, setTab] = useState<BookingTab>("partners");

  // Checkout / Inquiry modal state
  const [checkoutPlan, setCheckoutPlan] = useState<ServicePlan | null>(null);
  const [includeAgentFee, setIncludeAgentFee] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);

  // Real Travel Partner onboarding form
  const [addingAgent, setAddingAgent] = useState(false);
  const [agName, setAgName] = useState("");
  const [agAgency, setAgAgency] = useState("");
  const [agRegion, setAgRegion] = useState("India");
  const [agPhone, setAgPhone] = useState("");
  const [agEmail, setAgEmail] = useState("");
  const [agFlatFee, setAgFlatFee] = useState("2500");
  const [agDailyFee, setAgDailyFee] = useState("1000");
  const [agSpecs, setAgSpecs] = useState("");

  useEffect(() => {
    if (!trips.some((t) => t.id === selectedTripId)) {
      setSelectedTripId(trips[0]?.id ?? "");
    }
  }, [trips, selectedTripId]);

  const activeTrip = trips.find((t) => t.id === selectedTripId) ?? null;
  const primaryCity = activeTrip?.cities[0] ?? null;
  const assignedAgent = activeTrip?.assignedAgentId
    ? agents.find((a) => a.id === activeTrip.assignedAgentId) ?? null
    : null;
  const activePlanId: ServicePlan["id"] = activeTrip?.selectedPlanId ?? "explorer";
  const activePlan = SERVICE_PLANS.find((p) => p.id === activePlanId) ?? SERVICE_PLANS[0];

  const handleOpenCheckout = (plan: ServicePlan) => {
    if (!activeTrip) return;
    if (plan.priceUsd === 0 && !assignedAgent) {
      onSelectPlan(activeTrip.id, plan.id);
      return;
    }
    setIncludeAgentFee(Boolean(assignedAgent));
    setPaymentError(null);
    setCheckoutPlan(plan);
  };

  const subtotalUsd =
    (checkoutPlan?.priceUsd ?? 0) +
    (includeAgentFee && assignedAgent ? assignedAgent.serviceRateUsd : 0);
  const gstUsd = Number((subtotalUsd * 0.18).toFixed(2));
  const totalUsd = Number((subtotalUsd + gstUsd).toFixed(2));

  const buildBookingBrief = (plan: ServicePlan) => {
    if (!activeTrip) return "";
    const routeText = activeTrip.cities.map((c) => c.name).join(" → ") || "TBD";
    return [
      `${SITE_CONFIG.name} Concierge Request`,
      `Trip: ${activeTrip.title} (${formatShortDate(activeTrip.startDate)} – ${formatShortDate(activeTrip.endDate)})`,
      `Route: ${routeText}`,
      `Travelers: ${activeTrip.travelers}`,
      `Selected Plan: ${plan.name}`,
      includeAgentFee && assignedAgent ? `Assigned Agent: ${assignedAgent.name} (${assignedAgent.agency})` : "",
      `Estimated Total (incl. 18% GST): ${formatMoney(totalUsd, currency)}`,
    ]
      .filter(Boolean)
      .join("\n");
  };

  const handleLivePayment = async () => {
    if (!activeTrip || !checkoutPlan) return;
    setProcessing(true);
    setPaymentError(null);

    await startRazorpayCheckout({
      trip: activeTrip,
      plan: checkoutPlan,
      amountInDisplayCurrency: fromUsd(totalUsd, currency),
      currency,
      customerName: customerName || "Traveler",
      onSuccess: (paymentId) => {
        onCreateReceipt({
          id: paymentId,
          tripId: activeTrip.id,
          tripTitle: activeTrip.title,
          planId: checkoutPlan.id,
          planName: checkoutPlan.name,
          agentId: includeAgentFee && assignedAgent ? assignedAgent.id : null,
          agentName: includeAgentFee && assignedAgent ? assignedAgent.name : null,
          gateway: "razorpay_live",
          subtotalUsd,
          gstUsd,
          totalUsd,
          currency,
          status: "PAID",
          createdAt: new Date().toISOString(),
        });
        onSelectPlan(activeTrip.id, checkoutPlan.id);
        setProcessing(false);
        setCheckoutPlan(null);
      },
      onFailure: (message) => {
        setProcessing(false);
        setPaymentError(message);
      },
    });
  };

  const handleCopyBriefAndLog = () => {
    if (!activeTrip || !checkoutPlan) return;
    const text = buildBookingBrief(checkoutPlan);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    onCreateReceipt({
      id: `TI-INQ-${String(Math.floor(1000 + Math.random() * 9000))}`,
      tripId: activeTrip.id,
      tripTitle: activeTrip.title,
      planId: checkoutPlan.id,
      planName: checkoutPlan.name,
      agentId: includeAgentFee && assignedAgent ? assignedAgent.id : null,
      agentName: includeAgentFee && assignedAgent ? assignedAgent.name : null,
      gateway: "partner_inquiry",
      subtotalUsd,
      gstUsd,
      totalUsd,
      currency,
      status: "INQUIRY_LOGGED",
      createdAt: new Date().toISOString(),
    });
    setCopiedBrief(true);
    window.setTimeout(() => setCopiedBrief(false), 2000);
  };

  const handleSaveAgent = (e: FormEvent) => {
    e.preventDefault();
    const digits = agPhone.replace(/\D+/g, "");
    if (!agName.trim() || !agAgency.trim() || digits.length < 7) return;
    const newAgent: TravelAgent = {
      id: uid("agent"),
      name: agName.trim(),
      agency: agAgency.trim(),
      region: agRegion,
      specialties: agSpecs
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5),
      rating: 0,
      reviews: 0,
      languages: ["English"],
      responseTime: "Direct",
      phone: agPhone.trim(),
      whatsapp: digits,
      email: agEmail.trim(),
      serviceRateUsd: Math.max(0, toUsd(Number(agFlatFee) || 0, currency)),
      dailyConciergeUsd: Math.max(0, toUsd(Number(agDailyFee) || 0, currency)),
      verified: true,
    };
    onAddAgent(newAgent);
    setAgName("");
    setAgAgency("");
    setAgPhone("");
    setAgEmail("");
    setAgSpecs("");
    setAddingAgent(false);
  };

  const whatsappMessage = (agentName: string) => {
    const tripSummary = activeTrip
      ? `${activeTrip.title} (${formatShortDate(activeTrip.startDate)} – ${formatShortDate(
          activeTrip.endDate
        )}, ${activeTrip.cities.map((c) => c.name).join(" → ")})`
      : "my upcoming trip";
    return encodeURIComponent(
      `Hi ${agentName}, I'm planning ${tripSummary} on ${SITE_CONFIG.name} and would like assistance with booking & rates.`
    );
  };

  const directWhatsappTarget = assignedAgent?.whatsapp || SITE_CONFIG.supportWhatsapp;
  const directEmailTarget = assignedAgent?.email || SITE_CONFIG.supportEmail;

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="ti-grain relative flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-3xl border border-[#1E3A5F] bg-gradient-to-br from-[#071524] via-[#0B2D45] to-[#085476] px-6 py-7 text-white shadow-[0_20px_48px_-24px_rgba(7,21,36,0.55)] sm:px-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full bg-amber-400/20 blur-3xl" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200 ring-1 ring-amber-300/30">
            <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
            Bookings &amp; Concierge Desk
          </span>
          <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Bookings, Plans &amp; Travel Agents
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-sky-100/90">
            Live booking links pre-filled for your route, concierge service plans, and verified travel partner management.
          </p>
        </div>

        {trips.length > 0 ? (
          <label className="relative z-10 flex min-w-[240px] flex-col gap-1 rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs backdrop-blur-md">
            <span className="font-semibold text-sky-200">Active trip</span>
            <select
              value={selectedTripId}
              onChange={(e) => setSelectedTripId(e.target.value)}
              className="cursor-pointer bg-transparent text-sm font-bold text-white focus:outline-none [&>option]:bg-[#0B141E] [&>option]:text-white"
            >
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {/* Active Trip Context Strip */}
      {activeTrip ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="inline-flex items-center gap-1 font-semibold text-[#0F1D2B]">
              <MapPin className="h-3.5 w-3.5 text-[#0B6E99]" aria-hidden="true" />
              {primaryCity ? `${primaryCity.name}, ${primaryCity.country}` : "No city added yet"}
            </span>
            <span className="hidden text-[#CBD5E1] sm:inline">|</span>
            <span className="tabular-nums text-[#4B6075]">
              {formatShortDate(activeTrip.startDate)} – {formatShortDate(activeTrip.endDate)}
            </span>
            <span className="hidden text-[#CBD5E1] sm:inline">|</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3F8] px-2.5 py-0.5 font-semibold text-[#085476]">
              Plan: {activePlan.name}
            </span>
            {assignedAgent ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 font-semibold text-[#92400E]">
                Agent: {assignedAgent.name} ({formatMoney(assignedAgent.serviceRateUsd, currency)})
              </span>
            ) : (
              <span className="text-[#4B6075]">No travel agent assigned</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: "trip", tripId: activeTrip.id })}
            className="cursor-pointer font-semibold text-[#0B6E99] hover:text-[#085476]"
          >
            Open itinerary →
          </button>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Booking sections" className="grid w-full grid-cols-2 gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1 sm:inline-flex sm:w-auto">
          {(
            [
              { id: "partners", label: "Search & Book", shortLabel: "Search & Book", icon: Plane },
              { id: "vault", label: `PNR Vault & Alerts (${bookingRefs.length})`, shortLabel: "PNR & Alerts", icon: Ticket },
              { id: "plans", label: "Service Plans", shortLabel: "Plans", icon: CreditCard },
              { id: "agents", label: `Travel Agents (${agents.length})`, shortLabel: `Agents (${agents.length})`, icon: Phone },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors sm:px-3.5 ${
                  active
                    ? "bg-[#0B6E99] text-white"
                    : "text-[#4B6075] hover:bg-[#F1F5F9] hover:text-[#0F1D2B]"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
            SITE_CONFIG.isLivePaymentConfigured
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-[#B7DFEE] bg-[#E6F3F8] text-[#085476]"
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {SITE_CONFIG.isLivePaymentConfigured
            ? "Secured by Razorpay Checkout"
            : "Direct booking links live • Concierge checkout via partner desk"}
        </span>
      </div>

      {/* Tab 1: Search & Book Hub + Live Partners */}
      {tab === "partners" ? (
        <div className="mt-5 space-y-6">
          <SearchHubWidget
            defaultFrom={homeCity || "Ahmedabad"}
            defaultTo={primaryCity?.name || "Lucknow"}
            defaultDate={activeTrip?.startDate || "2027-01-20"}
            currency={currency}
            onCompareRoutes={() =>
              onNavigate({
                view: "inside",
                tab: "routes",
                from: homeCity || "Ahmedabad",
                to: primaryCity?.name || "Lucknow",
                nonce: Date.now(),
              })
            }
            onOpenPackages={() => onNavigate({ view: "community" })}
          />
          {primaryCity ? (
            <div className="rounded-2xl border border-[#0B6E99]/25 bg-gradient-to-r from-[#E6F3F8] via-white to-[#FEF3C7]/45 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#0F1D2B]">
                    Explore {primaryCity.name} live on Google Maps
                  </h2>
                  <p className="mt-0.5 text-xs text-[#4B6075]">
                    Jump straight to live reviews, directions, stays, restaurants, and sights.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={googleMapsPlaceUrl(primaryCity.name, primaryCity.country, primaryCity.lat, primaryCity.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0B6E99] px-3 text-xs font-semibold text-white hover:bg-[#085476]"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    City Map
                  </a>
                  <a
                    href={googleMapsSearchNearbyUrl(primaryCity, "hotels")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
                  >
                    <Hotel className="h-3.5 w-3.5 text-[#0B6E99]" aria-hidden="true" />
                    Hotels
                  </a>
                  <a
                    href={googleMapsSearchNearbyUrl(primaryCity, "restaurants")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
                  >
                    <Utensils className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                    Restaurants
                  </a>
                  <a
                    href={googleMapsSearchNearbyUrl(primaryCity, "attractions")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
                  >
                    <Landmark className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                    Attractions
                  </a>
                  {activeTrip && activeTrip.cities.length >= 2 ? (
                    <a
                      href={googleMapsRouteUrl(activeTrip.cities)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0F1D2B] px-3 text-xs font-semibold text-white hover:bg-[#1E293B]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Multi-city Route
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          <div className="grid gap-5 md:grid-cols-2">
            {CATEGORY_ORDER.map((category) => {
              const Icon = CATEGORY_ICON[category];
              const items = BOOKING_PARTNERS.filter((p) => p.category === category);
              const cityLabel = primaryCity?.name ?? "India";
              return (
                <section key={category} className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#0F1D2B]">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E6F3F8] text-[#0B6E99]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {category}
                  </h3>
                  <div className="mt-3 space-y-2">
                    {items.map((partner) => (
                      <a
                        key={partner.id}
                        href={partner.buildUrl(cityLabel, primaryCity?.arrivalDate, primaryCity?.departureDate)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB]/70 px-3.5 py-2.5 transition-colors hover:border-[#0B6E99]/40 hover:bg-[#E6F3F8]/40"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F1D2B] group-hover:text-[#085476]">
                            {partner.name}
                          </p>
                          <p className="truncate text-xs text-[#4B6075]">{partner.note}</p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B6E99] ring-1 ring-[#E2E8F0]">
                          Search
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </span>
                      </a>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Tab 1B: PNR Vault & Fare Alerts */}
      {tab === "vault" ? (
        <BookingsVaultTab
          currency={currency}
          bookingRefs={bookingRefs}
          fareWatches={fareWatches}
          onAddBookingRef={onAddBookingRef}
          onDeleteBookingRef={onDeleteBookingRef}
          onAddFareWatch={onAddFareWatch}
          onDeleteFareWatch={onDeleteFareWatch}
        />
      ) : null}

      {/* Tab 2: Service Plans & Live Checkout / Partner Request */}
      {tab === "plans" ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          {SERVICE_PLANS.map((plan) => {
            const isCurrent = plan.id === activePlanId;
            return (
              <article
                key={plan.id}
                className={`relative flex flex-col rounded-2xl border p-5 transition-shadow ${
                  plan.recommended
                    ? "border-[#0B6E99] bg-white shadow-md ring-1 ring-[#0B6E99]/20"
                    : "border-[#E2E8F0] bg-white"
                }`}
              >
                {plan.recommended ? (
                  <span className="absolute -top-2.5 right-4 inline-flex items-center gap-1 rounded-full bg-[#D97706] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Recommended
                  </span>
                ) : null}
                <h2 className="font-display text-lg font-bold text-[#0F1D2B]">{plan.name}</h2>
                <p className="mt-1 text-xs text-[#4B6075]">{plan.tagline}</p>

                <div className="mt-4 flex items-baseline gap-1">
                  <span className="font-display text-3xl font-bold tabular-nums text-[#0F1D2B]">
                    {plan.priceUsd === 0 ? "Free" : formatMoney(plan.priceUsd, currency)}
                  </span>
                  {plan.priceUsd > 0 ? <span className="text-xs text-[#4B6075]">/ trip</span> : null}
                </div>

                <ul className="mt-4 flex-1 space-y-2 border-t border-[#F1F5F9] pt-4 text-xs text-[#0F1D2B]">
                  {plan.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>

                {assignedAgent && plan.priceUsd > 0 ? (
                  <p className="mt-3 rounded-lg bg-[#FEF3C7]/60 px-2.5 py-1.5 text-[11px] font-medium text-[#92400E]">
                    Includes option to add {assignedAgent.name}'s fee ({formatMoney(assignedAgent.serviceRateUsd, currency)}).
                  </p>
                ) : null}

                <button
                  type="button"
                  disabled={!activeTrip}
                  onClick={() => handleOpenCheckout(plan)}
                  className={`mt-5 min-h-[42px] w-full cursor-pointer rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 ${
                    isCurrent && plan.priceUsd === 0
                      ? "border border-[#CBD5E1] bg-[#F7F9FB] text-[#4B6075]"
                      : plan.recommended
                        ? "bg-[#0B6E99] text-white hover:bg-[#085476]"
                        : "bg-[#0F1D2B] text-white hover:bg-[#1E293B]"
                  }`}
                >
                  {isCurrent && plan.priceUsd === 0
                    ? "Current plan"
                    : plan.priceUsd === 0
                      ? "Switch to Explorer"
                      : SITE_CONFIG.isLivePaymentConfigured
                        ? "Pay Securely with Razorpay"
                        : "Request This Plan"}
                </button>
              </article>
            );
          })}
        </div>
      ) : null}

      {/* Tab 3: Verified Travel Agents Manager (zero fabricated contacts) */}
      {tab === "agents" ? (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F1D2B]">
                Verified Travel Partner Directory
              </h2>
              <p className="text-xs text-[#4B6075]">
                Add real licensed travel agents with their phone, WhatsApp, email, and service rates to assign them to trips.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAddingAgent((v) => !v)}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B6E99] px-4 text-xs font-semibold text-white hover:bg-[#085476]"
            >
              {addingAgent ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {addingAgent ? "Cancel" : "Add Travel Agent"}
            </button>
          </div>

          {addingAgent ? (
            <form
              onSubmit={handleSaveAgent}
              className="grid gap-3 rounded-2xl border border-[#0B6E99]/35 bg-white p-5 text-xs sm:grid-cols-2 lg:grid-cols-3"
            >
              <input
                type="text"
                required
                value={agName}
                onChange={(e) => setAgName(e.target.value)}
                placeholder="Agent full name *"
                className="h-10 rounded-xl border border-[#CBD5E1] px-3"
              />
              <input
                type="text"
                required
                value={agAgency}
                onChange={(e) => setAgAgency(e.target.value)}
                placeholder="Agency / company name *"
                className="h-10 rounded-xl border border-[#CBD5E1] px-3"
              />
              <select
                value={agRegion}
                onChange={(e) => setAgRegion(e.target.value)}
                className="h-10 rounded-xl border border-[#CBD5E1] bg-white px-3"
              >
                <option>India</option>
                <option>Asia</option>
                <option>Europe</option>
                <option>Middle East</option>
                <option>Africa</option>
                <option>Americas</option>
                <option>Oceania</option>
                <option>Global</option>
              </select>
              <input
                type="tel"
                required
                value={agPhone}
                onChange={(e) => setAgPhone(e.target.value)}
                placeholder="Phone / WhatsApp with country code *"
                className="h-10 rounded-xl border border-[#CBD5E1] px-3 tabular-nums"
              />
              <input
                type="email"
                value={agEmail}
                onChange={(e) => setAgEmail(e.target.value)}
                placeholder="Email address"
                className="h-10 rounded-xl border border-[#CBD5E1] px-3"
              />
              <input
                type="text"
                value={agSpecs}
                onChange={(e) => setAgSpecs(e.target.value)}
                placeholder="Specialties (e.g. Rajasthan, Dubai, Visas)"
                className="h-10 rounded-xl border border-[#CBD5E1] px-3"
              />
              <label className="flex flex-col gap-1 font-medium text-[#4B6075]">
                Flat trip planning fee ({currency})
                <input
                  type="number"
                  min={0}
                  value={agFlatFee}
                  onChange={(e) => setAgFlatFee(e.target.value)}
                  className="h-10 rounded-xl border border-[#CBD5E1] px-3 text-[#0F1D2B] tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 font-medium text-[#4B6075]">
                Daily concierge rate ({currency}/day)
                <input
                  type="number"
                  min={0}
                  value={agDailyFee}
                  onChange={(e) => setAgDailyFee(e.target.value)}
                  className="h-10 rounded-xl border border-[#CBD5E1] px-3 text-[#0F1D2B] tabular-nums"
                />
              </label>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="min-h-[40px] w-full cursor-pointer rounded-xl bg-[#0F1D2B] px-4 font-semibold text-white hover:bg-[#1E293B]"
                >
                  Save Verified Partner
                </button>
              </div>
            </form>
          ) : null}

          {agents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white px-6 py-12 text-center">
              <Building2 className="mx-auto h-8 w-8 text-[#0B6E99]" aria-hidden="true" />
              <h3 className="mt-3 font-display text-base font-bold text-[#0F1D2B]">
                No travel partners added yet
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#4B6075]">
                We never list fabricated phone numbers or placeholder agents. Add your real verified travel agent partners (with their WhatsApp number and service rates) to start assigning them directly to trips.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setAddingAgent(true)}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B6E99] px-4 text-xs font-semibold text-white hover:bg-[#085476]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add your first agent
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: "legal", page: "contact" })}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
                >
                  Partner onboarding info
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {agents.map((agent) => {
                const isAssigned = activeTrip?.assignedAgentId === agent.id;
                return (
                  <article
                    key={agent.id}
                    className={`flex flex-col rounded-2xl border bg-white p-4 transition-[border-color,box-shadow,background-color] ${
                      isAssigned
                        ? "border-[#0B6E99] ring-1 ring-[#0B6E99]/25 shadow-sm"
                        : "border-[#E2E8F0] hover:border-[#CBD5E1]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="truncate font-display text-base font-bold text-[#0F1D2B]">
                            {agent.name}
                          </h3>
                          <BadgeCheck className="h-4 w-4 shrink-0 text-[#0B6E99]" aria-label="Verified partner" />
                        </div>
                        <p className="flex items-center gap-1 text-xs text-[#4B6075]">
                          <Building2 className="h-3 w-3" aria-hidden="true" />
                          {agent.agency}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteAgent(agent.id)}
                        aria-label={`Remove ${agent.name}`}
                        className="cursor-pointer rounded-lg p-1.5 text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#4B6075]">
                      <span className="font-semibold text-[#085476]">{agent.region}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-[#0F766E]" aria-hidden="true" />
                        {agent.responseTime}
                      </span>
                    </div>

                    {agent.specialties.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {agent.specialties.map((s) => (
                          <span
                            key={s}
                            className="rounded-full border border-[#E2E8F0] bg-[#F7F9FB] px-2 py-0.5 text-[10px] font-medium text-[#4B6075]"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#F7F9FB] p-2.5 text-[11px]">
                      <div>
                        <p className="text-[#4B6075]">Trip planning fee</p>
                        <p className="text-sm font-bold tabular-nums text-[#0F1D2B]">
                          {formatMoney(agent.serviceRateUsd, currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#4B6075]">Daily concierge</p>
                        <p className="text-sm font-bold tabular-nums text-[#0F1D2B]">
                          {formatMoney(agent.dailyConciergeUsd, currency)}/d
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
                      <a
                        href={`tel:${agent.phone.replace(/\s+/g, "")}`}
                        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white text-[#0F1D2B] hover:bg-[#F7F9FB]"
                      >
                        <Phone className="h-3 w-3 text-[#0B6E99]" aria-hidden="true" />
                        Call
                      </a>
                      <a
                        href={`https://wa.me/${agent.whatsapp}?text=${whatsappMessage(agent.name)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3 w-3" aria-hidden="true" />
                        WhatsApp
                      </a>
                      {agent.email ? (
                        <a
                          href={`mailto:${agent.email}?subject=${encodeURIComponent(
                            `${SITE_CONFIG.name} Inquiry: ${activeTrip?.title ?? "Upcoming Trip"}`
                          )}`}
                          className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white text-[#0F1D2B] hover:bg-[#F7F9FB]"
                        >
                          <Mail className="h-3 w-3 text-[#D97706]" aria-hidden="true" />
                          Email
                        </a>
                      ) : (
                        <span className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#F1F5F9] text-[#CBD5E1]">
                          No email
                        </span>
                      )}
                    </div>

                    <p className="mt-2 truncate text-[10px] tabular-nums text-[#64748B]">{agent.phone}</p>

                    <button
                      type="button"
                      disabled={!activeTrip}
                      onClick={() =>
                        activeTrip && onAssignAgent(activeTrip.id, isAssigned ? null : agent.id)
                      }
                      className={`mt-3 min-h-[38px] w-full cursor-pointer rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 ${
                        isAssigned
                          ? "border border-[#0B6E99] bg-[#E6F3F8] text-[#085476] hover:bg-[#D2EBF4]"
                          : "bg-[#0B6E99] text-white hover:bg-[#085476]"
                      }`}
                    >
                      {isAssigned ? "Assigned ✓ (click to remove)" : "Assign to trip"}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Booking & Payment Records */}
      <section className="mt-8 rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-sm font-bold text-[#0F1D2B]">
            <Receipt className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
            Bookings & Plan Requests ({receipts.length})
          </h2>
          <span className="text-[11px] text-[#4B6075]">Saved to your browser</span>
        </div>

        {receipts.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F7F9FB] px-4 py-6 text-center text-xs text-[#4B6075]">
            No bookings or plan requests yet. Choose a service plan or jump straight into a live flight/hotel booking partner above.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wide text-[#4B6075]">
                  <th className="py-2 pr-3 font-semibold">Reference</th>
                  <th className="py-2 pr-3 font-semibold">Trip</th>
                  <th className="py-2 pr-3 font-semibold">Plan</th>
                  <th className="py-2 pr-3 font-semibold">Agent</th>
                  <th className="py-2 pr-3 text-right font-semibold">Total</th>
                  <th className="py-2 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {receipts.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#0F1D2B]">{r.id}</td>
                    <td className="py-2.5 pr-3 text-[#0F1D2B]">{r.tripTitle}</td>
                    <td className="py-2.5 pr-3 text-[#4B6075]">{r.planName}</td>
                    <td className="py-2.5 pr-3 text-[#4B6075]">{r.agentName ?? "—"}</td>
                    <td className="py-2.5 pr-3 text-right font-bold tabular-nums text-[#0F1D2B]">
                      {formatMoney(r.totalUsd, currency)}
                    </td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${
                          r.status === "PAID"
                            ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                            : "bg-[#E6F3F8] text-[#085476] ring-[#B7DFEE]"
                        }`}
                      >
                        {r.status === "PAID" ? "PAID" : "REQUEST LOGGED"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Checkout / Plan Request Modal */}
      {checkoutPlan && activeTrip ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1D2B]/55 p-4 backdrop-blur-xs"
          onClick={() => !processing && setCheckoutPlan(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F7F9FB] px-5 py-3">
              <span className="text-xs font-bold text-[#0F1D2B]">
                {SITE_CONFIG.isLivePaymentConfigured ? "Secure Razorpay Checkout" : "Confirm Concierge Plan Request"}
              </span>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setCheckoutPlan(null)}
                className="cursor-pointer rounded-lg p-1 text-[#4B6075] hover:bg-[#E2E8F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5">
              <h2 id="checkout-title" className="font-display text-lg font-bold text-[#0F1D2B]">
                {checkoutPlan.name}
              </h2>
              <p className="text-xs text-[#4B6075]">Trip: {activeTrip.title}</p>

              {assignedAgent ? (
                <label className="mt-3 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] px-3 py-2 text-xs">
                  <span>Include {assignedAgent.name}'s planning fee</span>
                  <span className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums">
                      {formatMoney(assignedAgent.serviceRateUsd, currency)}
                    </span>
                    <input
                      type="checkbox"
                      checked={includeAgentFee}
                      onChange={(e) => setIncludeAgentFee(e.target.checked)}
                      className="h-4 w-4 accent-[#0B6E99]"
                    />
                  </span>
                </label>
              ) : null}

              <div className="mt-4 rounded-xl bg-[#F7F9FB] p-3 text-xs space-y-1">
                <div className="flex justify-between text-[#4B6075]">
                  <span>{checkoutPlan.name}</span>
                  <span className="tabular-nums">{formatMoney(checkoutPlan.priceUsd, currency)}</span>
                </div>
                {includeAgentFee && assignedAgent ? (
                  <div className="flex justify-between text-[#4B6075]">
                    <span>Agent fee ({assignedAgent.name})</span>
                    <span className="tabular-nums">{formatMoney(assignedAgent.serviceRateUsd, currency)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between text-[#4B6075]">
                  <span>Estimated GST (18%)</span>
                  <span className="tabular-nums">{formatMoney(gstUsd, currency)}</span>
                </div>
                <div className="flex justify-between border-t border-[#CBD5E1] pt-1.5 text-sm font-bold text-[#0F1D2B]">
                  <span>Total</span>
                  <span className="tabular-nums">{formatMoney(totalUsd, currency)}</span>
                </div>
              </div>

              {paymentError ? (
                <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {paymentError}
                </p>
              ) : null}

              {SITE_CONFIG.isLivePaymentConfigured ? (
                <button
                  type="button"
                  disabled={processing}
                  onClick={handleLivePayment}
                  className="mt-4 min-h-[42px] w-full cursor-pointer rounded-xl bg-[#0B6E99] text-xs font-semibold text-white hover:bg-[#085476] disabled:opacity-60"
                >
                  {processing ? "Opening Razorpay…" : `Pay ${formatMoney(totalUsd, currency)} with Razorpay`}
                </button>
              ) : (
                <div className="mt-4 space-y-2.5">
                  <p className="text-[11px] leading-relaxed text-[#4B6075]">
                    Copy or send this itemized booking brief directly to your assigned partner or concierge desk to confirm availability and receive your official payment link.
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyBriefAndLog}
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B6E99] text-xs font-semibold text-white hover:bg-[#085476]"
                  >
                    {copiedBrief ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedBrief ? "Brief Copied & Logged!" : "Copy Booking Brief & Log Request"}
                  </button>
                  {directWhatsappTarget || directEmailTarget ? (
                    <div className="flex gap-2">
                      {directWhatsappTarget ? (
                        <a
                          href={`https://wa.me/${directWhatsappTarget}?text=${encodeURIComponent(
                            buildBookingBrief(checkoutPlan)
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>
                      ) : null}
                      {directEmailTarget ? (
                        <a
                          href={`mailto:${directEmailTarget}?subject=${encodeURIComponent(
                            `${SITE_CONFIG.name} Plan Request: ${activeTrip.title}`
                          )}&body=${encodeURIComponent(buildBookingBrief(checkoutPlan))}`}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Email Desk
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
