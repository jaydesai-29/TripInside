import { lazy, Suspense, useEffect, useState } from "react";
import { CloudSun, Compass, Download, ExternalLink, Globe2, Heart, Info, Plus, Scale, Search, Shuffle, Sparkles, Star, Wallet, X } from "lucide-react";
import { DESTINATIONS } from "../data/destinations";
import { getPlaceInsight } from "../data/placeInsights";
import { getCountryGuide } from "../data/countryGuides";
import type { AppRoute, CurrencyCode, DestinationTemplate, DiscoverTab, Trip, TripStyle, WeatherInfo } from "../types";
import { fetchBulkCityWeather, wikivoyageUrl } from "../lib/services";
import { streetViewUrl } from "../lib/freeApis";
import { downloadDestinationPostcard } from "../lib/postcard";
import { formatMoney, toUsd } from "../lib/utils";
import { TravelPersonalityQuiz } from "./TravelPersonalityQuiz";
import { LocalPlacesPanel } from "./LocalPlacesPanel";

const GlobeAtlas = lazy(() =>
  import("./GlobeAtlas").then((m) => ({ default: m.GlobeAtlas }))
);

interface DiscoverViewProps {
  trips: Trip[];
  currency: CurrencyCode;
  wishlistIds: string[];
  initialTab?: DiscoverTab;
  onToggleWishlist: (destId: string) => void;
  onAddDestinationToTrip: (tripId: string, dest: DestinationTemplate) => void;
  onNavigate?: (route: AppRoute) => void;
}

type DiscoverMode = DiscoverTab;

const REGIONS = ["All", "India", "Asia", "Europe", "Middle East", "Africa", "Americas", "Oceania"] as const;
const STYLES: Array<{ id: "all" | TripStyle; label: string }> = [
  { id: "all", label: "All styles" },
  { id: "cultural", label: "Cultural" },
  { id: "food", label: "Food" },
  { id: "nature", label: "Nature" },
  { id: "adventure", label: "Adventure" },
  { id: "relaxed", label: "Relaxed" },
];

export function DiscoverView({
  trips,
  currency,
  wishlistIds,
  initialTab,
  onToggleWishlist,
  onAddDestinationToTrip,
  onNavigate,
}: DiscoverViewProps) {
  const [mode, setMode] = useState<DiscoverMode>(initialTab ?? "explore");

  useEffect(() => {
    if (initialTab) setMode(initialTab);
  }, [initialTab]);
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<(typeof REGIONS)[number]>("All");
  const [style, setStyle] = useState<"all" | TripStyle>("all");
  const [targetTripId, setTargetTripId] = useState(trips[0]?.id ?? "");
  const [weatherMap, setWeatherMap] = useState<Record<string, WeatherInfo>>({});
  const [selectedDest, setSelectedDest] = useState<DestinationTemplate | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>(["jaipur", "udaipur", "goa"]);
  const [budgetMaxLocal, setBudgetMaxLocal] = useState("85000");
  const [budgetDays, setBudgetDays] = useState(5);
  const [budgetPeople, setBudgetPeople] = useState(2);
  const [visibleCount, setVisibleCount] = useState(18);

  useEffect(() => {
    setVisibleCount(18);
  }, [query, region, style, mode]);

  useEffect(() => {
    if (!targetTripId && trips[0]) setTargetTripId(trips[0].id);
  }, [trips, targetTripId]);

  useEffect(() => {
    let active = true;
    void fetchBulkCityWeather(DESTINATIONS).then((allWeather) => {
      if (active && Object.keys(allWeather).length > 0) {
        setWeatherMap(allWeather);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const filtered = DESTINATIONS.filter((d) => {
    if (mode === "wishlist" && !wishlistIds.includes(d.id)) return false;
    const q = query.trim().toLowerCase();
    if (q && !d.name.toLowerCase().includes(q) && !d.country.toLowerCase().includes(q) && !d.tagline.toLowerCase().includes(q)) {
      return false;
    }
    if (region !== "All" && d.region !== region) return false;
    if (style !== "all" && !d.tags.includes(style)) return false;
    return true;
  });

  const maxBudgetUsd = toUsd(Number(budgetMaxLocal) || 0, currency);
  const budgetMatches = DESTINATIONS.map((d) => ({
    dest: d,
    totalUsd: d.avgDailyUsd * Math.max(1, budgetDays) * Math.max(1, budgetPeople),
  }))
    .filter((x) => x.totalUsd <= maxBudgetUsd)
    .sort((a, b) => b.totalUsd - a.totalUsd);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : [prev[1], prev[2], id]
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      {/* Editorial World Discovery Hero Banner */}
      <div className="ti-grain relative flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-3xl border border-[#1E3A5F] bg-gradient-to-br from-[#061321] via-[#0B2B44] to-[#0B6E99] px-6 py-7 text-white shadow-[0_20px_48px_-24px_rgba(7,21,36,0.55)] sm:px-8">
        <svg viewBox="0 0 280 120" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-4 hidden h-28 w-64 opacity-55 md:block">
          <ellipse cx="150" cy="145" rx="140" ry="90" fill="none" stroke="rgba(125,211,252,0.35)" strokeWidth="1.2" />
          <path d="M 40 90 Q 150 10 245 78" fill="none" stroke="#fbbf24" strokeWidth="1.6" className="ti-arc-flow" />
          <circle cx="40" cy="90" r="3" fill="#38bdf8" />
          <circle cx="245" cy="78" r="3" fill="#fbbf24" />
        </svg>
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-400/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-200 ring-1 ring-sky-300/30">
            <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
            Real-World Atlas • Live Weather
          </span>
          <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Discover destinations
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-sky-100/90">
            {DESTINATIONS.length} curated cities across 7 world regions with live Open-Meteo weather — plus real satellite 3D Earth, side-by-side compare &amp; budget finder.
          </p>
        </div>

        {trips.length > 0 ? (
          <label className="relative z-10 flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-medium text-sky-100 backdrop-blur-md">
            <span>Add directly to:</span>
            <select
              value={targetTripId}
              onChange={(e) => setTargetTripId(e.target.value)}
              className="cursor-pointer bg-transparent font-bold text-white focus:outline-none [&>option]:bg-[#0B141E] [&>option]:text-white"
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

      {/* Mode Switcher */}
      <div className="mt-5 flex flex-wrap gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1 sm:inline-flex">
        {(
          [
            { id: "explore", label: "Explore", icon: Compass },
            { id: "local", label: "🇮🇳 India Local", icon: Compass },
            { id: "globe", label: "3D Atlas", icon: Globe2 },
            { id: "quiz", label: "Quiz", icon: Sparkles },
            { id: "compare", label: "Compare", icon: Scale },
            { id: "budget", label: "Budget Finder", icon: Wallet },
            { id: "wishlist", label: `Wishlist (${wishlistIds.length})`, icon: Heart },
          ] as const
        ).map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                mode === m.id ? "bg-[#0B6E99] text-white" : "text-[#4B6075] hover:bg-[#F1F5F9]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {m.label}
            </button>
          );
        })}
      </div>

      {mode === "local" ? (
        <LocalPlacesPanel
          onRoute={
            onNavigate
              ? (from, to) => onNavigate({ view: "inside", tab: "routes", from, to, nonce: Date.now() })
              : undefined
          }
        />
      ) : null}

      {mode === "globe" ? (
        <div className="mt-6">
          <Suspense
            fallback={
              <div className="flex h-[560px] flex-col items-center justify-center rounded-3xl border border-[#1E3348] bg-[#0B141E] text-center text-[#CBD5E1]">
                <Globe2 className="h-9 w-9 animate-pulse text-[#38BDF8]" />
                <p className="mt-3 text-sm font-semibold">Loading Real-World 3D Earth…</p>
                <p className="mt-1 text-xs text-[#9EB0C4]">Preparing Esri satellite tiles &amp; 110 live pins</p>
              </div>
            }
          >
            <GlobeAtlas trips={trips} currency={currency} onSelectDestination={setSelectedDest} />
          </Suspense>
        </div>
      ) : null}

      {mode === "quiz" ? (
        <div className="mt-6">
          <TravelPersonalityQuiz onPickDestination={setSelectedDest} />
        </div>
      ) : null}

      {mode === "compare" ? (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {DESTINATIONS.slice(0, 28).map((d) => {
              const active = compareIds.includes(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => toggleCompare(d.id)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    active ? "bg-[#0B6E99] text-white" : "border border-[#E2E8F0] bg-white text-[#4B6075] hover:bg-[#F1F5F9]"
                  }`}
                >
                  {d.name}
                </button>
              );
            })}
          </div>
          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F7F9FB]">
                <tr>
                  <th className="p-3.5 font-bold text-[#4B6075]">Criteria</th>
                  {compareIds.map((id) => {
                    const d = DESTINATIONS.find((x) => x.id === id);
                    return d ? (
                      <th key={id} className="p-3.5 font-display text-sm font-bold text-[#0F1D2B]">
                        {d.name} <span className="text-[11px] font-normal text-[#64748B]">({d.country})</span>
                      </th>
                    ) : null;
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                <tr>
                  <td className="p-3.5 font-semibold text-[#4B6075]">Est. Daily / Person</td>
                  {compareIds.map((id) => {
                    const d = DESTINATIONS.find((x) => x.id === id);
                    return d ? <td key={id} className="p-3.5 font-bold tabular-nums text-[#085476]">{formatMoney(d.avgDailyUsd, currency)}</td> : null;
                  })}
                </tr>
                <tr>
                  <td className="p-3.5 font-semibold text-[#4B6075]">Ideal Duration</td>
                  {compareIds.map((id) => {
                    const d = DESTINATIONS.find((x) => x.id === id);
                    return d ? <td key={id} className="p-3.5 tabular-nums">{d.suggestedDays} days</td> : null;
                  })}
                </tr>
                <tr>
                  <td className="p-3.5 font-semibold text-[#4B6075]">Live Weather</td>
                  {compareIds.map((id) => {
                    const w = weatherMap[id];
                    return <td key={id} className="p-3.5 tabular-nums">{w ? `${w.tempC}°C • ${w.label}` : "Loading…"}</td>;
                  })}
                </tr>
                <tr>
                  <td className="p-3.5 font-semibold text-[#4B6075]">Best Season</td>
                  {compareIds.map((id) => {
                    const d = DESTINATIONS.find((x) => x.id === id);
                    return d ? <td key={id} className="p-3.5">{d.bestSeason}</td> : null;
                  })}
                </tr>
                <tr>
                  <td className="p-3.5 font-semibold text-[#4B6075]">Visa (IN Passport)</td>
                  {compareIds.map((id) => {
                    const d = DESTINATIONS.find((x) => x.id === id);
                    return d ? <td key={id} className="p-3.5">{getCountryGuide(d.country).visa.IN.status}</td> : null;
                  })}
                </tr>
                <tr>
                  <td className="p-3.5 font-semibold text-[#4B6075]">360° Preview</td>
                  {compareIds.map((id) => {
                    const d = DESTINATIONS.find((x) => x.id === id);
                    return d ? (
                      <td key={id} className="p-3.5">
                        <a href={streetViewUrl(d.lat, d.lng)} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0B6E99] hover:underline">
                          Street View ↗
                        </a>
                      </td>
                    ) : null;
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {mode === "budget" ? (
        <div className="mt-6 space-y-5">
          <div className="grid gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:grid-cols-3">
            <label className="text-xs font-semibold text-[#0F1D2B]">
              Total Budget ({currency})
              <input type="number" min="1000" value={budgetMaxLocal} onChange={(e) => setBudgetMaxLocal(e.target.value)} className="mt-1.5 block h-10 w-full rounded-xl border border-[#CBD5E1] px-3 tabular-nums" />
            </label>
            <label className="text-xs font-semibold text-[#0F1D2B]">
              Trip Length (Days)
              <input type="number" min="1" max="30" value={budgetDays} onChange={(e) => setBudgetDays(Number(e.target.value) || 1)} className="mt-1.5 block h-10 w-full rounded-xl border border-[#CBD5E1] px-3 tabular-nums" />
            </label>
            <label className="text-xs font-semibold text-[#0F1D2B]">
              Travelers
              <input type="number" min="1" max="12" value={budgetPeople} onChange={(e) => setBudgetPeople(Number(e.target.value) || 1)} className="mt-1.5 block h-10 w-full rounded-xl border border-[#CBD5E1] px-3 tabular-nums" />
            </label>
          </div>
          {budgetMatches.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center text-xs text-[#4B6075]">
              No destinations fit this total budget yet — try raising the budget or reducing days. (Lowest option for {budgetDays}d × {budgetPeople} is{" "}
              <strong className="tabular-nums text-[#0F1D2B]">
                {formatMoney(
                  Math.min(...DESTINATIONS.map((d) => d.avgDailyUsd)) * Math.max(1, budgetDays) * Math.max(1, budgetPeople),
                  currency
                )}
              </strong>
              .)
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {budgetMatches.map(({ dest, totalUsd }) => (
                <div key={dest.id} className="flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4">
                  <div>
                    <p className="font-display text-base font-bold text-[#0F1D2B]">{dest.name}</p>
                    <p className="text-xs text-[#4B6075]">{dest.country} • {budgetDays}d × {budgetPeople}</p>
                    <p className="mt-1 text-xs font-bold tabular-nums text-emerald-700">
                      Est. {formatMoney(totalUsd, currency)} total
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDest(dest)}
                    className="cursor-pointer rounded-xl bg-[#E6F3F8] px-3 py-2 text-xs font-semibold text-[#085476] hover:bg-[#D2EBF4]"
                  >
                    Inspect
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Filters (Explore & Wishlist modes) */}
      {(mode === "explore" || mode === "wishlist") ? (
      <>
      {mode === "explore" ? (() => {
        const daySeed = Math.floor(Date.now() / 86400_000);
        const dailyPick = DESTINATIONS[daySeed % DESTINATIONS.length];
        return (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0B6E99]/25 bg-gradient-to-r from-[#E6F3F8] to-[#FEF3C7]/45 px-5 py-3.5">
            <div className="text-xs">
              <span className="font-bold uppercase tracking-wider text-[#085476]">Daily Pick</span>
              <p className="mt-0.5 font-display text-sm font-bold text-[#0F1D2B]">
                {dailyPick.name}, {dailyPick.country} — <span className="font-normal text-[#4B6075]">{dailyPick.tagline}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDest(dailyPick)}
                className="cursor-pointer rounded-xl border border-[#0B6E99]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#085476] hover:bg-[#F7F9FB]"
              >
                View Daily Pick
              </button>
              <button
                type="button"
                onClick={() => {
                  const pick = DESTINATIONS[Math.floor(Math.random() * DESTINATIONS.length)];
                  setSelectedDest(pick);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0F1D2B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
              >
                <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                Surprise Me
              </button>
            </div>
          </div>
        );
      })() : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <label className="relative min-w-[240px] flex-1">
          <span className="sr-only">Search destinations</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4B6075]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Jaipur, Kyoto, Lisbon, Alps…"
            className="h-11 w-full rounded-xl border border-[#CBD5E1] bg-white pl-9 pr-4 text-sm text-[#0F1D2B] placeholder:text-[#94A3B8] focus:border-[#0B6E99] focus:outline-none focus:ring-2 focus:ring-[#0B6E99]/20"
          />
        </label>

        <div className="flex flex-wrap gap-1.5">
          {REGIONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRegion(r)}
              className={`min-h-[38px] cursor-pointer rounded-full px-3.5 text-xs font-semibold transition-colors ${
                region === r
                  ? "bg-[#0B6E99] text-white"
                  : "border border-[#E2E8F0] bg-white text-[#4B6075] hover:bg-[#F1F5F9]"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <select
          value={style}
          onChange={(e) => setStyle(e.target.value as "all" | TripStyle)}
          aria-label="Filter by travel style"
          className="h-10 cursor-pointer rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F1D2B]"
        >
          {STYLES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.slice(0, visibleCount).map((dest) => {
          const w = weatherMap[dest.id];
          return (
            <article
              key={dest.id}
              className="ti-card-cv gt-card-hover ti-card-sheen flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white hover:border-[#0B6E99]/40"
            >
              <div
                className="group relative flex h-44 flex-col justify-between overflow-hidden p-4 text-white"
                style={{ background: dest.gradient }}
              >
                {dest.image ? (
                  <>
                    <img
                      src={dest.image}
                      alt={`${dest.name}, ${dest.country}`}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#0F1D2B]/80 via-[#0F1D2B]/20 to-[#0F1D2B]/25"
                    />
                  </>
                ) : null}
                <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/22 px-2.5 py-0.5 backdrop-blur-md">
                    <Star className="h-3 w-3 fill-amber-300 text-amber-300" aria-hidden="true" />
                    <span className="tabular-nums">{dest.rating.toFixed(1)}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(dest.id)}
                      aria-label={wishlistIds.includes(dest.id) ? `Remove ${dest.name} from wishlist` : `Save ${dest.name} to wishlist`}
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/28 backdrop-blur-md transition-transform hover:scale-110"
                    >
                      <Heart className={`h-3.5 w-3.5 ${wishlistIds.includes(dest.id) ? "fill-rose-400 text-rose-400" : "text-white"}`} aria-hidden="true" />
                    </button>
                    {w ? (
                      <span
                        title={`${w.label} • Wind ${w.windKmh} km/h (Live Open-Meteo)`}
                        className="inline-flex items-center gap-1 rounded-full bg-white/22 px-2.5 py-0.5 tabular-nums backdrop-blur-md"
                      >
                        <CloudSun className="h-3.5 w-3.5" aria-hidden="true" />
                        {w.tempC}°C
                      </span>
                    ) : (
                      <span className="rounded-full bg-white/22 px-2.5 py-0.5 backdrop-blur-md">
                        {dest.bestSeason}
                      </span>
                    )}
                  </div>
                </div>
                <div className="relative z-10">
                  <h2 className="font-display text-xl font-bold leading-tight drop-shadow-xs">{dest.name}</h2>
                  <p className="text-xs text-white/90">{dest.country}</p>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <p className="text-sm leading-relaxed text-[#4B6075]">{dest.tagline}</p>

                <ul className="mt-3 space-y-1.5 border-t border-[#E2E8F0] pt-3 text-xs text-[#0F1D2B]">
                  {dest.highlights.slice(0, 3).map((h) => (
                    <li key={h.title} className="flex items-center justify-between gap-2">
                      <span className="truncate">{h.title}</span>
                      <span className="shrink-0 tabular-nums text-[#4B6075]">
                        {h.costUsd === 0 ? "Free" : formatMoney(h.costUsd, currency)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto flex items-center justify-between gap-2 pt-5">
                  <div>
                    <p className="text-[11px] text-[#4B6075]">Est. daily budget</p>
                    <p className="text-sm font-bold tabular-nums text-[#0F1D2B]">
                      {formatMoney(dest.avgDailyUsd, currency)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedDest(dest)}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] px-2.5 text-[11px] font-semibold text-[#085476] hover:bg-[#E6F3F8]"
                    >
                      <Info className="h-3 w-3" aria-hidden="true" />
                      Best tips
                    </button>
                    <button
                      type="button"
                      disabled={!targetTripId}
                      onClick={() => targetTripId && onAddDestinationToTrip(targetTripId, dest)}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B6E99] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#085476] disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length > visibleCount ? (
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => Math.min(filtered.length, n + 24))}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-[#0B6E99] px-5 text-xs font-bold text-white shadow-sm hover:bg-[#085476]"
          >
            Show more places ({filtered.length - visibleCount} remaining)
          </button>
          <button
            type="button"
            onClick={() => setVisibleCount(filtered.length)}
            className="inline-flex min-h-[42px] cursor-pointer items-center rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F1F5F9]"
          >
            Show all {filtered.length}
          </button>
        </div>
      ) : null}
      </>
      ) : null}

      {/* Best Ways, Best Things & Country Essentials Modal */}
      {selectedDest ? (() => {
        const insight = getPlaceInsight(selectedDest.id);
        const guide = getCountryGuide(selectedDest.country);
        const w = weatherMap[selectedDest.id];
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedDest.name} insider guide`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1D2B]/55 p-4 backdrop-blur-xs"
            onClick={() => setSelectedDest(null)}
          >
            <div
              className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="relative flex h-36 flex-col justify-between p-5 text-white"
                style={{ background: selectedDest.gradient }}
              >
                {selectedDest.image ? (
                  <>
                    <img
                      src={selectedDest.image}
                      alt={selectedDest.name}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0F1D2B]/85 via-[#0F1D2B]/30 to-[#0F1D2B]/30" />
                  </>
                ) : null}
                <div className="relative z-10 flex items-center justify-between">
                  <span className="rounded-full bg-white/22 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md">
                    {selectedDest.bestSeason}{w ? ` • Live ${w.tempC}°C` : ""}
                  </span>
                  <button
                    type="button"
                    aria-label="Close guide"
                    onClick={() => setSelectedDest(null)}
                    className="cursor-pointer rounded-full bg-black/30 p-1.5 text-white backdrop-blur-sm hover:bg-black/50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="relative z-10">
                  <h2 className="font-display text-2xl font-bold leading-tight">{selectedDest.name}</h2>
                  <p className="text-xs text-white/90">{selectedDest.country} • Est. {formatMoney(selectedDest.avgDailyUsd, currency)}/day</p>
                </div>
              </div>

              <div className="max-h-[65vh] space-y-3 overflow-y-auto p-5 text-xs">
                {insight ? (
                  <div className="grid gap-2.5">
                    <div className="rounded-xl bg-[#E6F3F8]/65 p-3">
                      <p className="font-bold text-[#085476]">Best way to reach & move around</p>
                      <p className="mt-0.5 text-[#0F1D2B]">{insight.bestWay}</p>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl bg-[#F7F9FB] p-3">
                        <p className="font-bold text-[#0F1D2B]">Best thing to experience</p>
                        <p className="mt-0.5 text-[#4B6075]">{insight.bestThing}</p>
                      </div>
                      <div className="rounded-xl bg-[#F7F9FB] p-3">
                        <p className="font-bold text-[#0F1D2B]">Best time of day</p>
                        <p className="mt-0.5 text-[#4B6075]">{insight.bestTimeOfDay}</p>
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#FEF3C7]/60 p-3">
                      <p className="flex items-center gap-1 font-bold text-[#92400E]">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        Must-try local food
                      </p>
                      <p className="mt-0.5 text-[#0F1D2B]">{insight.mustTryDish}</p>
                    </div>
                    <div className="rounded-xl border border-red-200 bg-red-50/70 p-3">
                      <p className="font-bold text-red-900">Common mistake to avoid</p>
                      <p className="mt-0.5 text-red-900/90">{insight.avoidMistake}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[#4B6075]">{selectedDest.tagline}</p>
                )}

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-3 text-center">
                  <div>
                    <p className="text-[10px] text-[#4B6075]">Police / SOS</p>
                    <p className="font-bold tabular-nums text-[#0F1D2B]">{guide.emergency.police}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#4B6075]">Tap water</p>
                    <p className="font-bold text-[#0F1D2B]">{guide.tapWater}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#4B6075]">Plug type</p>
                    <p className="font-bold text-[#0F1D2B]">{guide.plugType.split(" ")[0]} {guide.plugType.split(" ")[1]}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={`https://www.tripadvisor.com/Search?q=${encodeURIComponent(selectedDest.name + " " + selectedDest.country)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    TripAdvisor Reviews
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <a
                    href={streetViewUrl(selectedDest.lat, selectedDest.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 font-semibold text-[#085476] hover:bg-sky-100"
                  >
                    360° View
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <a
                    href={wikivoyageUrl(selectedDest.name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
                  >
                    Wikivoyage
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => downloadDestinationPostcard(selectedDest)}
                    className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Postcard
                  </button>
                  <button
                    type="button"
                    disabled={!targetTripId}
                    onClick={() => {
                      if (targetTripId) {
                        onAddDestinationToTrip(targetTripId, selectedDest);
                        setSelectedDest(null);
                      }
                    }}
                    className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B6E99] font-semibold text-white hover:bg-[#085476] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add to trip
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}
