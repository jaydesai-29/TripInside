import { useState } from "react";
import {
  Briefcase,
  Bus,
  Car,
  CreditCard,
  ExternalLink,
  Hotel,
  Plane,
  Search,
  ShieldCheck,
  TrainFront,
} from "lucide-react";
import type { CurrencyCode } from "../types";
import { ALL_ROUTE_HUBS } from "../lib/routeCompare";
import { CURRENCY_RATES, formatMoney, getFxMeta } from "../lib/utils";

export type SearchHubTab =
  | "flights"
  | "hotels"
  | "trains"
  | "buses"
  | "cabs"
  | "forex";

interface SearchHubWidgetProps {
  defaultFrom?: string;
  defaultTo?: string;
  defaultDate?: string;
  currency: CurrencyCode;
  compact?: boolean;
  onCompareRoutes?: () => void;
  onOpenPackages?: () => void;
}

const TABS: Array<{ id: SearchHubTab; label: string; icon: typeof Plane }> = [
  { id: "flights", label: "Flights", icon: Plane },
  { id: "hotels", label: "Hotels", icon: Hotel },
  { id: "trains", label: "Trains", icon: TrainFront },
  { id: "buses", label: "Buses", icon: Bus },
  { id: "cabs", label: "Cabs", icon: Car },
  { id: "forex", label: "Forex & eSIM", icon: CreditCard },
];

export function SearchHubWidget({
  defaultFrom = "Ahmedabad",
  defaultTo = "Jaipur",
  defaultDate = "2027-01-20",
  currency,
  compact = false,
  onCompareRoutes,
  onOpenPackages,
}: SearchHubWidgetProps) {
  const [tab, setTab] = useState<SearchHubTab>("flights");
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [date, setDate] = useState(defaultDate);
  const [returnDate, setReturnDate] = useState("");
  const [guests, setGuests] = useState(2);
  const [cabin, setCabin] = useState("Economy");
  const [flightTripType, setFlightTripType] = useState<"oneway" | "round" | "multi">("round");
  const [specialFare, setSpecialFare] = useState("Regular");
  const [nonStopOnly, setNonStopOnly] = useState(false);
  const [stayType, setStayType] = useState("Any stay");
  const [rooms, setRooms] = useState(1);
  const [freeCancelOnly, setFreeCancelOnly] = useState(true);
  const [trainClass, setTrainClass] = useState("2AC / 3AC");
  const [busType, setBusType] = useState("AC Sleeper");
  const [cabMode, setCabMode] = useState("One-Way");
  const [cabVehicle, setCabVehicle] = useState("Sedan");
  const [forexAmountUsd, setForexAmountUsd] = useState(1000);
  const [fxTarget, setFxTarget] = useState<CurrencyCode>("INR");
  const [showResults, setShowResults] = useState(!compact);

  const encFrom = encodeURIComponent(from.trim() || "Ahmedabad");
  const encTo = encodeURIComponent(to.trim() || "Jaipur");
  const slugFrom = (from.trim() || "ahmedabad").toLowerCase().replace(/\s+/g, "-");
  const slugTo = (to.trim() || "jaipur").toLowerCase().replace(/\s+/g, "-");

  const getResultLinks = (): Array<{ name: string; note: string; url: string }> => {
    if (tab === "flights") {
      const tripLabel =
        flightTripType === "oneway" ? "One-way" : flightTripType === "multi" ? "Multi-city" : "Round-trip";
      const opts = `${tripLabel} • ${cabin} • ${specialFare}${nonStopOnly ? " • Non-stop" : ""}`;
      return [
        {
          name: "Google Flights",
          note: `${opts} • price graph & baggage rules`,
          url: `https://www.google.com/travel/flights?q=Flights+from+${encFrom}+to+${encTo}${date ? `+on+${date}` : ""}${flightTripType === "round" && returnDate ? `+through+${returnDate}` : ""}`,
        },
        {
          name: "MakeMyTrip Flights",
          note: `${specialFare} fares • UPI / bank card offers`,
          url: `https://www.makemytrip.com/flights/?q=${encFrom}+to+${encTo}`,
        },
        {
          name: "Skyscanner",
          note: "Compare airlines & OTAs side by side",
          url: `https://www.skyscanner.co.in/transport/flights-from/?q=${encFrom}+to+${encTo}`,
        },
        {
          name: "Cleartrip",
          note: "Clean fare breakup & student/senior fares",
          url: `https://www.cleartrip.com/flights`,
        },
        {
          name: "EaseMyTrip",
          note: "Check zero-convenience-fee promo options",
          url: `https://www.easemytrip.com/flights.html`,
        },
        {
          name: "Goibibo Flights",
          note: "Check instant bank offers & domestic promos",
          url: `https://www.goibibo.com/flights/`,
        },
      ];
    }
    if (tab === "hotels") {
      const hotelNote = `${stayType} • ${rooms} ${rooms === 1 ? "room" : "rooms"}, ${guests} guests${freeCancelOnly ? " • Free cancel" : ""}`;
      return [
        {
          name: "Booking.com",
          note: `${hotelNote} in ${to}`,
          url: `https://www.booking.com/searchresults.html?ss=${encTo}${date ? `&checkin=${date}` : ""}${returnDate ? `&checkout=${returnDate}` : ""}&group_adults=${guests}&no_rooms=${rooms}${freeCancelOnly ? "&nflt=fc%3D2" : ""}`,
        },
        {
          name: "Google Hotels",
          note: "Compare Booking, Agoda, MMT & direct hotel rates on map",
          url: `https://www.google.com/travel/hotels/${encTo}`,
        },
        {
          name: "Airbnb",
          note: "Homestays, apartments & group villas",
          url: `https://www.airbnb.com/s/${encTo}/homes${date && returnDate ? `?checkin=${date}&checkout=${returnDate}` : ""}`,
        },
        {
          name: "Agoda",
          note: "Strong member rates across India & Asia",
          url: `https://www.agoda.com/search?text=${encTo}`,
        },
        {
          name: "Goibibo Hotels",
          note: "Verified Indian hotels, couple-friendly & pay-at-hotel",
          url: `https://www.goibibo.com/hotels/`,
        },
        {
          name: "TripAdvisor Stays",
          note: `Read unfiltered guest reviews & photos for ${to}`,
          url: `https://www.tripadvisor.com/Search?q=${encTo}+hotels`,
        },
      ];
    }
    if (tab === "trains") {
      return [
        {
          name: "IRCTC Official",
          note: `Book ${trainClass} tickets at official base fare (lowest fee)`,
          url: "https://www.irctc.co.in/nget/train-search",
        },
        {
          name: "ConfirmTkt",
          note: "Live train list & waitlist confirmation prediction",
          url: `https://www.confirmtkt.com/trains/${slugFrom}-to-${slugTo}-train-tickets`,
        },
        {
          name: "NTES Live Running Status",
          note: "Official Indian Railways live train location & platform",
          url: "https://enquiry.indianrail.gov.in/mntes/",
        },
        {
          name: "PNR Status Check",
          note: "Official Indian Railways PNR status portal",
          url: "https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html",
        },
        {
          name: "Rome2Rio Rail (Global)",
          note: "International high-speed rail & regional routes",
          url: `https://www.rome2rio.com/s/${encFrom}/${encTo}`,
        },
      ];
    }
    if (tab === "buses") {
      return [
        {
          name: "RedBus",
          note: `${busType} • live seat map & boarding points`,
          url: `https://www.redbus.in/bus-tickets/${slugFrom}-to-${slugTo}`,
        },
        {
          name: "AbhiBus",
          note: "Compare private Volvo & state RTC operators",
          url: "https://www.abhibus.com/",
        },
        {
          name: "MakeMyTrip Buses",
          note: "AC sleepers, Volvo multi-axle & RTC passes",
          url: "https://www.makemytrip.com/bus-tickets/",
        },
        {
          name: "Goibibo Buses",
          note: "Indian sleeper & RTC buses with instant refunds",
          url: "https://www.goibibo.com/bus/",
        },
        {
          name: "FlixBus (Europe / Global)",
          note: "Intercity coaches across Europe, US & select Indian routes",
          url: "https://www.flixbus.com/",
        },
      ];
    }
    if (tab === "cabs") {
      return [
        {
          name: "Savaari Car Rentals",
          note: `${cabMode} • ${cabVehicle} chauffeur cabs across India`,
          url: "https://www.savaari.com/",
        },
        {
          name: "MakeMyTrip Cabs",
          note: `${cabVehicle} airport transfers & outstation rides`,
          url: "https://www.makemytrip.com/cabs/",
        },
        {
          name: "Google Maps Driving",
          note: "Live traffic, toll routes & ETA estimate",
          url: `https://www.google.com/maps/dir/?api=1&origin=${encFrom}&destination=${encTo}&travelmode=driving`,
        },
        {
          name: "Uber / Intercity",
          note: "On-demand city & airport pickups",
          url: "https://www.uber.com/",
        },
      ];
    }
    return [
      {
        name: "BookMyForex",
        note: "Compare live INR forex card & currency cash rates",
        url: "https://www.bookmyforex.com/",
      },
      {
        name: "Airalo eSIM",
        note: "Pre-activated international data eSIMs (no roaming shock)",
        url: "https://www.airalo.com/",
      },
      {
        name: "Niyo Global",
        note: "0% forex markup card options for Indian travelers",
        url: "https://goniyo.com/",
      },
      {
        name: "Policybazaar Travel Insurance",
        note: "Compare Schengen/global medical & delay coverage",
        url: "https://www.policybazaar.com/travel-insurance/",
      },
    ];
  };

  const bankFeeSavedUsd = forexAmountUsd * 0.035;

  return (
    <div className="overflow-hidden rounded-3xl border border-white/80 bg-white/98 shadow-[0_22px_55px_-26px_rgba(15,29,43,0.28)] ring-1 ring-[#0F1D2B]/6 backdrop-blur-xl">
      {/* Category Tabs — single sleek horizontal rail on mobile */}
      <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F7F9FB]/90 px-3 py-2">
        <div role="tablist" aria-label="Travel booking categories" className="flex flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setTab(t.id);
                  if (!compact) setShowResults(true);
                }}
                className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#0B6E99] text-white shadow-2xs"
                    : "text-[#4B6075] hover:bg-white hover:text-[#0F1D2B]"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
          {onOpenPackages ? (
            <button
              type="button"
              onClick={onOpenPackages}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
            >
              <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Packages
            </button>
          ) : null}
        </div>
        {onCompareRoutes ? (
          <button
            type="button"
            onClick={onCompareRoutes}
            className="hidden cursor-pointer text-[11px] font-semibold text-[#0B6E99] hover:text-[#085476] sm:inline"
          >
            Compare Money vs Peaceful →
          </button>
        ) : null}
      </div>

      {/* Form Controls */}
      <div className="p-4">
        {tab === "forex" ? (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-display text-sm font-bold text-emerald-900">
                  Live Forex Converter & Markup Calculator
                </p>
                <p className="text-xs text-emerald-800/90">
                  Uses {getFxMeta().live ? `live ${getFxMeta().date}` : "reference"} ECB rates. Standard bank cards add ~3.5% markup + GST abroad.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="text-xs font-medium text-emerald-900">
                  Amount (USD)
                  <input
                    type="number"
                    min={10}
                    step={50}
                    value={forexAmountUsd}
                    onChange={(e) => setForexAmountUsd(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1 block h-9 w-28 rounded-lg border border-emerald-300 bg-white px-2.5 text-sm font-bold tabular-nums text-[#0F1D2B]"
                  />
                </label>
                <label className="text-xs font-medium text-emerald-900">
                  Convert to
                  <select
                    value={fxTarget}
                    onChange={(e) => setFxTarget(e.target.value as CurrencyCode)}
                    className="mt-1 block h-9 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-bold text-[#0F1D2B]"
                  >
                    {(Object.keys(CURRENCY_RATES) as CurrencyCode[]).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <div className="rounded-xl bg-white px-3.5 py-2 text-right shadow-2xs">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#4B6075]">
                    Converted ({fxTarget})
                  </p>
                  <p className="font-display text-lg font-bold tabular-nums text-[#0F1D2B]">
                    {formatMoney(forexAmountUsd, fxTarget)}
                  </p>
                </div>
                <div className="rounded-xl bg-white px-3.5 py-2 text-right shadow-2xs">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                    0% Card Saves
                  </p>
                  <p className="font-display text-lg font-bold tabular-nums text-emerald-700">
                    {formatMoney(bankFeeSavedUsd, currency)}
                  </p>
                </div>
              </div>
            </div>
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-900/90">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Also compare travel insurance, international eSIMs & forex cash cards directly below.
            </p>
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-12">
            {tab !== "hotels" ? (
              <label className="sm:col-span-3">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-[#4B6075]">
                  From
                </span>
                <input
                  type="text"
                  list="ti-search-hubs"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-3 text-sm font-medium text-[#0F1D2B] focus:border-[#0B6E99] focus:bg-white focus:outline-none"
                />
              </label>
            ) : null}

            <label className={tab === "hotels" ? "sm:col-span-4" : "sm:col-span-3"}>
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-[#4B6075]">
                {tab === "hotels" ? "City or property area" : "To"}
              </span>
              <input
                type="text"
                list="ti-search-hubs"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-3 text-sm font-medium text-[#0F1D2B] focus:border-[#0B6E99] focus:bg-white focus:outline-none"
              />
            </label>

            <label className="sm:col-span-2">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-[#4B6075]">
                {tab === "hotels" ? "Check-in" : "Departure"}
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-2.5 text-xs tabular-nums text-[#0F1D2B]"
              />
            </label>

            {tab === "flights" || tab === "hotels" ? (
              <label className="sm:col-span-2">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-[#4B6075]">
                  {tab === "hotels" ? "Check-out" : "Return (opt.)"}
                </span>
                <input
                  type="date"
                  value={returnDate}
                  min={date}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-2.5 text-xs tabular-nums text-[#0F1D2B]"
                />
              </label>
            ) : (
              <label className="sm:col-span-2">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-[#4B6075]">
                  {tab === "trains" ? "Class" : tab === "buses" ? "Coach type" : "Trip type"}
                </span>
                {tab === "trains" ? (
                  <select
                    value={trainClass}
                    onChange={(e) => setTrainClass(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-2.5 text-xs font-medium text-[#0F1D2B]"
                  >
                    <option>2AC / 3AC</option>
                    <option>Vande Bharat / CC</option>
                    <option>1AC</option>
                    <option>Sleeper (SL)</option>
                  </select>
                ) : tab === "buses" ? (
                  <select
                    value={busType}
                    onChange={(e) => setBusType(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-2.5 text-xs font-medium text-[#0F1D2B]"
                  >
                    <option>AC Sleeper</option>
                    <option>Volvo Multi-Axle</option>
                    <option>AC Seater</option>
                    <option>Non-AC Budget</option>
                  </select>
                ) : (
                  <select
                    value={cabMode}
                    onChange={(e) => setCabMode(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-2.5 text-xs font-medium text-[#0F1D2B]"
                  >
                    <option>One-Way</option>
                    <option>Round Trip</option>
                    <option>Airport Transfer</option>
                    <option>Local Hourly</option>
                  </select>
                )}
              </label>
            )}

            <div className="flex items-end sm:col-span-2">
              <button
                type="button"
                onClick={() => setShowResults(true)}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B6E99] px-3 text-xs font-semibold text-white hover:bg-[#085476]"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                Search Live
              </button>
            </div>

            {/* Extra compact row for guests / cabin / stay type */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#4B6075] sm:col-span-12">
              <label className="inline-flex items-center gap-1.5">
                <span>Travelers:</span>
                <select
                  value={guests}
                  onChange={(e) => setGuests(Number(e.target.value))}
                  className="rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 font-semibold text-[#0F1D2B]"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              {tab === "flights" ? (
                <>
                  <div className="inline-flex rounded-lg border border-[#CBD5E1] bg-[#F7F9FB] p-0.5">
                    {(
                      [
                        { id: "oneway", label: "One-Way" },
                        { id: "round", label: "Round Trip" },
                        { id: "multi", label: "Multi-City" },
                      ] as const
                    ).map((ft) => (
                      <button
                        key={ft.id}
                        type="button"
                        onClick={() => setFlightTripType(ft.id)}
                        className={`cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          flightTripType === ft.id ? "bg-[#0B6E99] text-white" : "text-[#4B6075]"
                        }`}
                      >
                        {ft.label}
                      </button>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-1.5">
                    <span>Cabin:</span>
                    <select
                      value={cabin}
                      onChange={(e) => setCabin(e.target.value)}
                      className="rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 font-semibold text-[#0F1D2B]"
                    >
                      <option>Economy</option>
                      <option>Premium Economy</option>
                      <option>Business</option>
                      <option>First</option>
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <span>Fare:</span>
                    <select
                      value={specialFare}
                      onChange={(e) => setSpecialFare(e.target.value)}
                      className="rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 font-semibold text-[#0F1D2B]"
                    >
                      <option>Regular</option>
                      <option>Student</option>
                      <option>Senior Citizen</option>
                      <option>Armed Forces</option>
                    </select>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1">
                    <input
                      type="checkbox"
                      checked={nonStopOnly}
                      onChange={(e) => setNonStopOnly(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#0B6E99]"
                    />
                    Non-stop
                  </label>
                </>
              ) : null}
              {tab === "hotels" ? (
                <>
                  <label className="inline-flex items-center gap-1.5">
                    <span>Rooms:</span>
                    <select
                      value={rooms}
                      onChange={(e) => setRooms(Number(e.target.value))}
                      className="rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 font-semibold text-[#0F1D2B]"
                    >
                      {[1, 2, 3, 4].map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <span>Type:</span>
                    <select
                      value={stayType}
                      onChange={(e) => setStayType(e.target.value)}
                      className="rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 font-semibold text-[#0F1D2B]"
                    >
                      <option>Any stay</option>
                      <option>Hotel</option>
                      <option>Heritage Haveli</option>
                      <option>Villa / Homestay</option>
                      <option>Resort</option>
                      <option>Hostel</option>
                    </select>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1">
                    <input
                      type="checkbox"
                      checked={freeCancelOnly}
                      onChange={(e) => setFreeCancelOnly(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#0B6E99]"
                    />
                    Free cancellation
                  </label>
                </>
              ) : null}
              {tab === "cabs" ? (
                <label className="inline-flex items-center gap-1.5">
                  <span>Vehicle:</span>
                  <select
                    value={cabVehicle}
                    onChange={(e) => setCabVehicle(e.target.value)}
                    className="rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 font-semibold text-[#0F1D2B]"
                  >
                    <option>Hatchback</option>
                    <option>Sedan</option>
                    <option>SUV / Innova</option>
                    <option>Tempo Traveller</option>
                  </select>
                </label>
              ) : null}
              <span className="text-[#64748B]">
                No hidden markup — opens official & top live portals pre-filled for your search.
              </span>
            </div>
          </div>
        )}

        <datalist id="ti-search-hubs">
          {ALL_ROUTE_HUBS.map((h) => (
            <option key={`${h.name}-${h.country}`} value={h.name} />
          ))}
        </datalist>

        {/* Multi-provider Live Results Strip */}
        {showResults || tab === "forex" ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {getResultLinks().map((item) => (
              <a
                key={item.name}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center justify-between gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB]/80 px-3.5 py-2.5 transition-colors hover:border-[#0B6E99]/40 hover:bg-[#E6F3F8]/45"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F1D2B] group-hover:text-[#085476]">
                    {item.name}
                  </p>
                  <p className="truncate text-[11px] text-[#4B6075]">{item.note}</p>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#0B6E99]" aria-hidden="true" />
              </a>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
