import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Bus,
  Car,
  CheckCircle2,
  Clock,
  ExternalLink,
  Heart,
  Info,
  Leaf,
  Plane,
  Plus,
  Search,
  Sparkles,
  Ticket,
  TrainFront,
  Wallet,
  Zap,
} from "lucide-react";
import type { CurrencyCode, DistanceUnit, Trip } from "../types";
import {
  ALL_ROUTE_HUBS,
  compareTransitModes,
  findKnownCity,
  formatDuration,
  type RouteCity,
  type RoutePriority,
  type TransitModeId,
  type TransitModeOption,
} from "../lib/routeCompare";
import { fetchRoadRoute, searchCities, type GeoResult, type LiveRoadRoute } from "../lib/services";
import { formatDistance, formatMoney } from "../lib/utils";

interface RouteComparePanelProps {
  trip: Trip | null;
  homeCity: string;
  currency: CurrencyCode;
  units: DistanceUnit;
  initialFrom?: string;
  initialTo?: string;
  handoffNonce?: number;
  onOpenStudentHub?: () => void;
  onAddTransitToTrip?: (
    mode: TransitModeOption,
    from: RouteCity,
    to: RouteCity,
    totalCostUsd: number
  ) => void;
}

const MODE_ICON: Record<TransitModeId, typeof Plane> = {
  flight: Plane,
  train: TrainFront,
  train_ur: Ticket,
  bus: Bus,
  car: Car,
};

const QUICK_ROUTES: Array<[string, string]> = [
  ["Ahmedabad", "Lucknow"],
  ["Jaipur", "Udaipur"],
  ["Mumbai", "Goa"],
  ["Delhi", "Jaipur"],
];

const PRIORITIES: Array<{ id: RoutePriority; label: string; icon: typeof Sparkles }> = [
  { id: "balanced", label: "Balanced", icon: Sparkles },
  { id: "cost", label: "Lowest Cost", icon: Wallet },
  { id: "peace", label: "Most Peaceful", icon: Heart },
  { id: "speed", label: "Fastest", icon: Zap },
];

export function RouteComparePanel({
  trip,
  homeCity,
  currency,
  units,
  initialFrom,
  initialTo,
  handoffNonce,
  onOpenStudentHub,
  onAddTransitToTrip,
}: RouteComparePanelProps) {
  const defaultFrom =
    findKnownCity(homeCity) ?? findKnownCity("Ahmedabad") ?? ALL_ROUTE_HUBS[0];
  const defaultTo = trip?.cities[0]
    ? {
        name: trip.cities[0].name,
        country: trip.cities[0].country,
        lat: trip.cities[0].lat,
        lng: trip.cities[0].lng,
      }
    : findKnownCity("Lucknow") ?? ALL_ROUTE_HUBS[1];

  const [fromCity, setFromCity] = useState<RouteCity>(defaultFrom);
  const [toCity, setToCity] = useState<RouteCity>(defaultTo);
  const [fromInput, setFromInput] = useState(defaultFrom.name);
  const [toInput, setToInput] = useState(defaultTo.name);
  const [priority, setPriority] = useState<RoutePriority>("balanced");
  const [resolving, setResolving] = useState(false);
  const [resolveNote, setResolveNote] = useState<string | null>(null);
  const [addedMode, setAddedMode] = useState<string | null>(null);
  const [liveRoad, setLiveRoad] = useState<LiveRoadRoute | null>(null);
  const [activeField, setActiveField] = useState<"from" | "to" | null>(null);
  const [suggestions, setSuggestions] = useState<GeoResult[]>([]);
  const [loadingSug, setLoadingSug] = useState(false);

  // Debounced live worldwide autocomplete (Atlas + Open-Meteo + OSM Nominatim)
  useEffect(() => {
    if (!activeField) return;
    const q = activeField === "from" ? fromInput : toInput;
    let alive = true;
    const timer = window.setTimeout(() => {
      setLoadingSug(true);
      void searchCities(q).then((hits) => {
        if (alive) {
          setSuggestions(hits);
          setLoadingSug(false);
        }
      });
    }, 200);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [activeField, fromInput, toInput]);

  useEffect(() => {
    let active = true;
    setLiveRoad(null);
    void fetchRoadRoute(fromCity, toCity).then((r) => {
      if (active && r) setLiveRoad(r);
    });
    return () => {
      active = false;
    };
  }, [fromCity, toCity]);

  // Accept pre-loaded corridor handoffs from Home, Student Hub, or Command Palette
  useEffect(() => {
    if (!initialFrom || !initialTo) return;
    let alive = true;
    const fLocal = findKnownCity(initialFrom);
    const tLocal = findKnownCity(initialTo);
    if (fLocal) {
      setFromCity(fLocal);
      setFromInput(fLocal.name);
    } else {
      setFromInput(initialFrom);
    }
    if (tLocal) {
      setToCity(tLocal);
      setToInput(tLocal.name);
    } else {
      setToInput(initialTo);
    }
    if (!fLocal || !tLocal) {
      void Promise.all([
        fLocal ? Promise.resolve([]) : searchCities(initialFrom),
        tLocal ? Promise.resolve([]) : searchCities(initialTo),
      ]).then(([fh, th]) => {
        if (!alive) return;
        if (!fLocal && fh[0]) {
          setFromCity({ name: fh[0].name, country: fh[0].country, lat: fh[0].lat, lng: fh[0].lng });
          setFromInput(fh[0].name);
        }
        if (!tLocal && th[0]) {
          setToCity({ name: th[0].name, country: th[0].country, lat: th[0].lat, lng: th[0].lng });
          setToInput(th[0].name);
        }
      });
    }
    return () => {
      alive = false;
    };
  }, [initialFrom, initialTo, handoffNonce]);

  const travelers = Math.max(1, trip?.travelers ?? 1);
  const dateStr = trip?.startDate ?? "";

  // Preset leg buttons from the active trip
  const tripLegs: Array<{ label: string; from: RouteCity; to: RouteCity }> = useMemo(() => {
    if (!trip || trip.cities.length === 0) return [];
    const list: Array<{ label: string; from: RouteCity; to: RouteCity }> = [];
    const home = findKnownCity(homeCity);
    if (home && home.name.toLowerCase() !== trip.cities[0].name.toLowerCase()) {
      list.push({
        label: `${home.name} → ${trip.cities[0].name}`,
        from: home,
        to: trip.cities[0],
      });
    }
    for (let i = 1; i < trip.cities.length; i++) {
      list.push({
        label: `${trip.cities[i - 1].name} → ${trip.cities[i].name}`,
        from: trip.cities[i - 1],
        to: trip.cities[i],
      });
    }
    return list;
  }, [trip, homeCity]);

  const result = useMemo(
    () => compareTransitModes(fromCity, toCity, dateStr, priority, liveRoad),
    [fromCity, toCity, dateStr, priority, liveRoad]
  );

  const resolveCity = async (query: string): Promise<RouteCity | null> => {
    const clean = query.trim();
    if (!clean) return null;
    // Exact local hub match only when no region/country qualifier is typed
    if (!clean.includes(",")) {
      const exact = ALL_ROUTE_HUBS.find((c) => c.name.toLowerCase() === clean.toLowerCase());
      if (exact) return exact;
    }
    const hits = await searchCities(clean);
    if (hits.length > 0) {
      return {
        name: hits[0].name,
        country: hits[0].country,
        lat: hits[0].lat,
        lng: hits[0].lng,
      };
    }
    return null;
  };

  const handleCompare = async () => {
    setActiveField(null);
    setResolveNote(null);
    setResolving(true);
    const [a, b] = await Promise.all([resolveCity(fromInput), resolveCity(toInput)]);
    setResolving(false);
    if (!a || !b) {
      setResolveNote("Could not locate one of those places. Try adding the state or country name.");
      return;
    }
    setFromCity(a);
    setToCity(b);
    setFromInput(a.name);
    setToInput(b.name);
  };

  const pickSuggestion = (hit: GeoResult) => {
    const city: RouteCity = { name: hit.name, country: hit.country, lat: hit.lat, lng: hit.lng };
    if (activeField === "from") {
      setFromCity(city);
      setFromInput(city.name);
    } else if (activeField === "to") {
      setToCity(city);
      setToInput(city.name);
    }
    setActiveField(null);
    setResolveNote(null);
  };

  const selectPair = (a: RouteCity, b: RouteCity) => {
    setFromCity(a);
    setToCity(b);
    setFromInput(a.name);
    setToInput(b.name);
    setResolveNote(null);
  };

  const handleAddLeg = (mode: TransitModeOption) => {
    if (!onAddTransitToTrip) return;
    onAddTransitToTrip(mode, fromCity, toCity, mode.avgCostUsd * travelers);
    setAddedMode(mode.id);
    window.setTimeout(() => setAddedMode(null), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Route Search & Quick Legs */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <div className="grid gap-2.5 sm:grid-cols-12">
          <label className="relative sm:col-span-4">
            <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#4B6075]">
              From city or town (worldwide)
            </span>
            <input
              type="text"
              value={fromInput}
              onFocus={() => setActiveField("from")}
              onBlur={() => window.setTimeout(() => setActiveField((cur) => (cur === "from" ? null : cur)), 160)}
              onChange={(e) => {
                setFromInput(e.target.value);
                setActiveField("from");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleCompare();
                }
              }}
              placeholder="Any city, town, or landmark"
              className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-3 text-sm font-medium text-[#0F1D2B] focus:border-[#0B6E99] focus:bg-white focus:outline-none"
            />
            {activeField === "from" && (suggestions.length > 0 || loadingSug) ? (
              <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-lg">
                {loadingSug ? (
                  <p className="px-3 py-2 text-xs text-[#64748B]">Searching worldwide…</p>
                ) : (
                  suggestions.map((hit, idx) => (
                    <button
                      key={`${hit.name}-${hit.lat}-${idx}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        pickSuggestion(hit);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 border-b border-[#F1F5F9] px-3 py-2 text-left text-xs last:border-b-0 hover:bg-[#F0F9FF]"
                    >
                      <span className="truncate font-semibold text-[#0F1D2B]">
                        {hit.name}
                        <span className="ml-1 font-normal text-[#64748B]">
                          {[hit.region, hit.country].filter(Boolean).join(", ")}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${hit.source === "catalog" ? "bg-[#E6F3F8] text-[#085476]" : "bg-emerald-50 text-emerald-700"}`}>
                        {hit.source === "catalog" ? "Atlas" : "World"}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </label>
          <label className="relative sm:col-span-4">
            <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#4B6075]">
              To city or town (worldwide)
            </span>
            <input
              type="text"
              value={toInput}
              onFocus={() => setActiveField("to")}
              onBlur={() => window.setTimeout(() => setActiveField((cur) => (cur === "to" ? null : cur)), 160)}
              onChange={(e) => {
                setToInput(e.target.value);
                setActiveField("to");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleCompare();
                }
              }}
              placeholder="Any city, town, or landmark"
              className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-3 text-sm font-medium text-[#0F1D2B] focus:border-[#0B6E99] focus:bg-white focus:outline-none"
            />
            {activeField === "to" && (suggestions.length > 0 || loadingSug) ? (
              <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-lg">
                {loadingSug ? (
                  <p className="px-3 py-2 text-xs text-[#64748B]">Searching worldwide…</p>
                ) : (
                  suggestions.map((hit, idx) => (
                    <button
                      key={`${hit.name}-${hit.lat}-${idx}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        pickSuggestion(hit);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 border-b border-[#F1F5F9] px-3 py-2 text-left text-xs last:border-b-0 hover:bg-[#F0F9FF]"
                    >
                      <span className="truncate font-semibold text-[#0F1D2B]">
                        {hit.name}
                        <span className="ml-1 font-normal text-[#64748B]">
                          {[hit.region, hit.country].filter(Boolean).join(", ")}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${hit.source === "catalog" ? "bg-[#E6F3F8] text-[#085476]" : "bg-emerald-50 text-emerald-700"}`}>
                        {hit.source === "catalog" ? "Atlas" : "World"}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </label>
          <div className="flex items-end sm:col-span-4">
            <button
              type="button"
              onClick={() => void handleCompare()}
              disabled={resolving}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B6E99] px-4 text-xs font-semibold text-white hover:bg-[#085476] disabled:opacity-60"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              {resolving ? "Locating worldwide…" : "Compare Flights, Trains & Buses"}
            </button>
          </div>
        </div>

        {resolveNote ? (
          <p className="mt-2 text-xs font-medium text-red-600">{resolveNote}</p>
        ) : null}

        {/* Quick Trip Legs & Popular Corridors */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          {tripLegs.length > 0 ? (
            <>
              <span className="font-semibold text-[#4B6075]">Your trip legs:</span>
              {tripLegs.map((leg) => (
                <button
                  key={leg.label}
                  type="button"
                  onClick={() => selectPair(leg.from, leg.to)}
                  className="cursor-pointer rounded-full border border-[#0B6E99]/35 bg-[#E6F3F8] px-2.5 py-1 font-semibold text-[#085476] hover:bg-[#D2EBF4]"
                >
                  {leg.label}
                </button>
              ))}
            </>
          ) : null}
          <span className="ml-0 font-semibold text-[#4B6075] sm:ml-2">Popular:</span>
          {QUICK_ROUTES.map(([a, b]) => {
            const cA = findKnownCity(a);
            const cB = findKnownCity(b);
            if (!cA || !cB) return null;
            return (
              <button
                key={`${a}-${b}`}
                type="button"
                onClick={() => selectPair(cA, cB)}
                className="cursor-pointer rounded-full border border-[#E2E8F0] bg-[#F7F9FB] px-2.5 py-1 font-medium text-[#4B6075] hover:border-[#CBD5E1] hover:text-[#0F1D2B]"
              >
                {a} → {b}
              </button>
            );
          })}
        </div>
      </div>

      {/* Priority Toggle + Winner Summary */}
      <div className="rounded-2xl border border-[#0B6E99]/25 bg-gradient-to-r from-[#0F1D2B] to-[#085476] p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-display text-lg font-bold sm:text-xl">
              {fromCity.name}
              <ArrowRight className="h-4 w-4 text-amber-300" aria-hidden="true" />
              {toCity.name}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-200 tabular-nums">
              <span>
                {formatDistance(result.roadKm, units)} road/rail ({formatDistance(result.airKm, units)} air)
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  result.isLiveRoad
                    ? "bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40"
                    : "bg-white/15 text-slate-200"
                }`}
              >
                {result.isLiveRoad ? "OSRM Live Road" : "Est. Distance"}
              </span>
              <span>• {travelers} {travelers === 1 ? "traveler" : "travelers"}</span>
            </p>
          </div>

          <div
            role="group"
            aria-label="Optimize route priority"
            className="flex flex-wrap gap-1 rounded-xl bg-white/12 p-1 backdrop-blur-xs"
          >
            {PRIORITIES.map((p) => {
              const Icon = p.icon;
              const active = priority === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPriority(p.id)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    active ? "bg-white text-[#0F1D2B]" : "text-white/90 hover:bg-white/15"
                  }`}
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Winners strip */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
          {result.bestOverall ? (
            <div className="rounded-xl bg-white/12 px-3.5 py-2.5 backdrop-blur-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Best for you ({PRIORITIES.find((p) => p.id === priority)?.label})
              </p>
              <p className="mt-0.5 font-display text-sm font-bold">
                {result.bestOverall.label} • {result.bestOverall.matchScore}/100
              </p>
            </div>
          ) : null}
          {result.bestMoney ? (
            <div className="rounded-xl bg-white/12 px-3.5 py-2.5 backdrop-blur-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Best for money
              </p>
              <p className="mt-0.5 font-display text-sm font-bold tabular-nums">
                {result.bestMoney.label} ({formatMoney(result.bestMoney.minCostUsd, currency)}–{formatMoney(result.bestMoney.maxCostUsd, currency)})
              </p>
            </div>
          ) : null}
          {result.bestPeace ? (
            <div className="rounded-xl bg-white/12 px-3.5 py-2.5 backdrop-blur-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-sky-200">
                Most peaceful journey
              </p>
              <p className="mt-0.5 font-display text-sm font-bold tabular-nums">
                {result.bestPeace.label} (Comfort {result.bestPeace.peaceScore}/100)
              </p>
            </div>
          ) : null}
        </div>

        {result.corridorHint ? (
          <p className="mt-3 rounded-lg bg-black/20 px-3 py-2 text-xs text-slate-100">
            <strong>Corridor insight:</strong> {result.corridorHint}
          </p>
        ) : null}
      </div>

      {/* Mode Cards — 4 primary modes in 2x2 grid, Unreserved Train as dedicated full-width ticket strip */}
      <div className="grid gap-4 md:grid-cols-2">
        {result.modes.map((mode) => {
          const Icon = MODE_ICON[mode.id];
          const isUr = mode.id === "train_ur";
          const isTop = result.bestOverall?.id === mode.id && mode.available;
          const isMoney = result.bestMoney?.id === mode.id && mode.available;
          const isPeace = result.bestPeace?.id === mode.id && mode.available;

          return (
            <article
              key={mode.id}
              className={`flex flex-col rounded-2xl border p-4 transition-[border-color,box-shadow,background-color] ${
                isUr ? "md:col-span-2" : ""
              } ${
                !mode.available
                  ? "border-dashed border-[#CBD5E1] bg-white opacity-75"
                  : isUr
                    ? isTop
                      ? "border-amber-500 bg-gradient-to-br from-amber-50/85 via-white to-orange-50/40 ring-1 ring-amber-400/40 shadow-sm"
                      : "border-amber-300/80 bg-gradient-to-br from-amber-50/55 via-white to-white shadow-xs"
                    : isTop
                      ? "border-[#0B6E99] bg-white ring-1 ring-[#0B6E99]/25 shadow-sm"
                      : "border-[#E2E8F0] bg-white"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isUr
                        ? isTop
                          ? "bg-amber-600 text-white"
                          : "bg-amber-100 text-amber-800 ring-1 ring-amber-300/60"
                        : isTop
                          ? "bg-[#0B6E99] text-white"
                          : "bg-[#E6F3F8] text-[#0B6E99]"
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="font-display text-base font-bold leading-snug text-[#0F1D2B]">
                        {isUr ? "Train · Unreserved" : mode.label}
                      </h3>
                      {isUr ? (
                        <span className="rounded-full bg-amber-200/80 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide text-amber-950">
                          UR / GS · UTS
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-[11px] text-[#4B6075]">{mode.bestClass}</p>
                  </div>
                </div>

                {mode.available ? (
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    {isTop ? (
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${isUr ? "bg-amber-600" : "bg-[#0B6E99]"}`}>
                        Top Match
                      </span>
                    ) : null}
                    {isMoney ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                        Cheapest
                      </span>
                    ) : null}
                    {isPeace ? (
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800 ring-1 ring-sky-200">
                        Peaceful
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                    Not recommended
                  </span>
                )}
              </div>

              {!mode.available ? (
                <p className="mt-3 text-xs text-[#4B6075]">{mode.unavailableReason}</p>
              ) : (
                <>
                  {/* Key metrics */}
                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#F7F9FB] p-2.5 text-xs">
                    <div>
                      <p className="flex items-center gap-1 text-[10px] text-[#4B6075]">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Door-to-door
                      </p>
                      <p className="mt-0.5 font-bold tabular-nums text-[#0F1D2B]">
                        {formatDuration(mode.doorToDoorHours)}
                      </p>
                      <p className="text-[10px] text-[#64748B] tabular-nums">
                        {mode.overheadMinutes > 0
                          ? `incl. ${mode.overheadMinutes}m wait`
                          : "direct"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#4B6075]">Est. / person</p>
                      <p className="mt-0.5 font-bold tabular-nums text-[#0F1D2B]">
                        {formatMoney(mode.minCostUsd, currency)}–{formatMoney(mode.maxCostUsd, currency)}
                      </p>
                      {travelers > 1 ? (
                        <p className="text-[10px] text-[#64748B] tabular-nums">
                          ~{formatMoney(mode.avgCostUsd * travelers, currency)} ({travelers}x)
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <p className="flex items-center gap-1 text-[10px] text-[#4B6075]">
                        <Leaf className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                        CO₂ / person
                      </p>
                      <p className="mt-0.5 font-bold tabular-nums text-[#0F1D2B]">
                        {mode.co2KgPerPerson} kg
                      </p>
                    </div>
                  </div>

                  {/* Peace & Money Score Bars */}
                  <div className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
                    <div>
                      <div className="flex justify-between font-medium">
                        <span className="text-[#4B6075]">Peace & Comfort</span>
                        <span className="font-bold tabular-nums text-[#0F1D2B]">{mode.peaceScore}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#E2E8F0]">
                        <div className="h-full rounded-full bg-[#0B6E99]" style={{ width: `${mode.peaceScore}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between font-medium">
                        <span className="text-[#4B6075]">Money Value</span>
                        <span className="font-bold tabular-nums text-[#0F1D2B]">{mode.moneyScore}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#E2E8F0]">
                        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${mode.moneyScore}%` }} />
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs font-medium text-[#0F1D2B]">{mode.verdict}</p>

                  {isUr ? (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/90 bg-amber-50/90 px-3 py-2 text-[11px] text-amber-950">
                      <p className="min-w-0 flex-1 leading-relaxed">
                        <strong>Heads up:</strong> {mode.cons[0] || "No guaranteed seat — reach 35–45m early near GS/UR markers."}
                        {result.roadKm > 250 ? " Tip: Compare 2S reserved sitting for longer legs." : ""}
                      </p>
                      {onOpenStudentHub ? (
                        <button
                          type="button"
                          onClick={onOpenStudentHub}
                          className="shrink-0 cursor-pointer rounded-full border border-amber-400 bg-white px-2.5 py-1 text-[10.5px] font-bold text-amber-950 transition-colors hover:bg-amber-100"
                        >
                          Student Hub &amp; Split →
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  <div className={`mt-2 grid gap-1 text-[11px] text-[#4B6075] ${isUr ? "sm:grid-cols-2" : ""}`}>
                    {mode.pros.slice(0, 2).map((p) => (
                      <p key={p} className="flex items-start gap-1.5">
                        <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" aria-hidden="true" />
                        <span>{p}</span>
                      </p>
                    ))}
                  </div>

                  {/* Live Schedule & Booking Links */}
                  <div className={`mt-3 flex flex-wrap gap-1.5 border-t pt-3 ${isUr ? "border-amber-200/60" : "border-[#F1F5F9]"}`}>
                    {mode.links.map((lk, lkIdx) => (
                      <a
                        key={lk.label}
                        href={lk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          isUr && lkIdx === 0
                            ? "border-amber-500 bg-amber-600 text-white hover:bg-amber-700"
                            : "border-[#E2E8F0] bg-[#F7F9FB] text-[#085476] hover:border-[#0B6E99]/40 hover:bg-[#E6F3F8]"
                        }`}
                      >
                        {lk.label}
                        <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                      </a>
                    ))}
                  </div>

                  {onAddTransitToTrip && trip ? (
                    <button
                      type="button"
                      onClick={() => handleAddLeg(mode)}
                      className={`mt-3 inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-white ${
                        isUr ? "bg-amber-900 hover:bg-amber-950" : "bg-[#0F1D2B] hover:bg-[#1E293B]"
                      }`}
                    >
                      {addedMode === mode.id ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          Added to trip timeline
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add {mode.label} leg to trip (~{formatMoney(mode.avgCostUsd * travelers, currency)})
                        </>
                      )}
                    </button>
                  ) : null}
                </>
              )}
            </article>
          );
        })}
      </div>

      {/* Honest Data Disclaimer */}
      <div className="flex items-start gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] px-3.5 py-2.5 text-[11px] text-[#4B6075]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B6E99]" aria-hidden="true" />
        <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1">
            Travel times and fare ranges are realistic distance-based estimates (including real airport check-in buffers). Click <strong>IRCTC Official</strong>, <strong>Google Flights</strong>, <strong>MakeMyTrip</strong>, <strong>RedBus</strong>, or <strong>Rome2Rio</strong> above to check exact live train numbers, flights, buses, seats, and fares.
          </p>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("ti:ask-ai", {
                  detail: {
                    prompt: `Compare fastest, cheapest, and most peaceful way to travel from ${fromCity.name} to ${toCity.name} (${result.roadKm} km) including train vs flight advice.`,
                  },
                })
              )
            }
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#0B6E99]/30 bg-white px-3 py-1 text-[11px] font-bold text-[#085476] hover:bg-[#E6F3F8]"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Ask AI about this route
          </button>
        </div>
      </div>
    </div>
  );
}
