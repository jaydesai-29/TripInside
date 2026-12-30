import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Compass, Globe2, MapPin, Plus, Search, Sparkles } from "lucide-react";
import { DESTINATIONS } from "../data/destinations";
import { COUNTRY_LOCAL_PACKS, type LocalPlace } from "../data/localPlaces";
import type { DestinationTemplate, Trip } from "../types";

export interface InsideSelection {
  kind: "saved" | "local" | "global";
  id: string;
}

const INDIA_LOCAL_PLACES: LocalPlace[] =
  COUNTRY_LOCAL_PACKS.find((c) => c.countryCode === "IN")?.places ?? [];

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildPreviewTripFromDest(dest: DestinationTemplate): Trip {
  const startDate = new Date().toISOString().slice(0, 10);
  const days = Math.max(2, dest.suggestedDays || 3);
  const endDate = addDaysIso(startDate, days - 1);
  const cityId = `prev-city-${dest.id}`;
  return {
    id: `preview-global-${dest.id}`,
    title: `${dest.name} Preview`,
    subtitle: `${dest.country} • ${days} days`,
    description: dest.tagline,
    startDate,
    endDate,
    budgetUsd: Math.round(dest.avgDailyUsd * days * 2),
    travelers: 2,
    style: dest.tags[0] ?? "cultural",
    isPublic: false,
    authorName: "Preview",
    likes: 0,
    coverGradient: dest.gradient,
    coverLabel: `${dest.country} • Preview`,
    cities: [
      {
        id: cityId,
        name: dest.name,
        country: dest.country,
        lat: dest.lat,
        lng: dest.lng,
        arrivalDate: startDate,
        departureDate: endDate,
        notes: `Best season: ${dest.bestSeason}.`,
        color: "#0B6E99",
        heroTone: dest.gradient,
      },
    ],
    activities: dest.highlights.map((h, idx) => ({
      id: `prev-act-${dest.id}-${idx}`,
      cityId,
      dayIndex: Math.min(days, Math.floor(idx / 2) + 1),
      title: h.title,
      category: h.category,
      startTime: h.startTime,
      endTime: h.endTime,
      costUsd: h.costUsd,
      notes: h.notes,
      votes: 0,
    })),
    comments: [],
    checklist: [],
    createdAt: startDate,
    updatedAt: startDate,
  };
}

export function buildPreviewTripFromLocal(place: LocalPlace): Trip {
  const startDate = new Date().toISOString().slice(0, 10);
  const days = Math.max(1, place.idealDays || 2);
  const endDate = addDaysIso(startDate, Math.max(1, days - 1));
  const dailyUsd = Math.max(8, Math.round(place.budgetPerDayInr / 84.5));
  const cityId = `prev-local-city-${place.id}`;
  return {
    id: `preview-local-${place.id}`,
    title: `${place.name} (India Local)`,
    subtitle: `${place.stateOrRegion} • ${days}d • Hub ${place.nearestHub}`,
    description: place.tagline,
    startDate,
    endDate,
    budgetUsd: dailyUsd * days * 2,
    travelers: 2,
    style: place.category === "Student Escape" ? "adventure" : place.category === "Heritage" ? "cultural" : "nature",
    isPublic: false,
    authorName: "Preview",
    likes: 0,
    coverGradient: "linear-gradient(135deg, #085476 0%, #D97706 100%)",
    coverLabel: `India • ${place.stateOrRegion}`,
    cities: [
      {
        id: cityId,
        name: place.name,
        country: "India",
        lat: place.lat,
        lng: place.lng,
        arrivalDate: startDate,
        departureDate: endDate,
        notes: `Nearest rail hub: ${place.nearestHub} (${place.nearestCity}). Best: ${place.bestMonths}.`,
        color: "#D97706",
        heroTone: "linear-gradient(135deg, #085476, #D97706)",
      },
    ],
    activities: [
      {
        id: `prev-loc-1-${place.id}`,
        cityId,
        dayIndex: 1,
        title: `${place.name} Morning Viewpoints & Walk`,
        category: "sightseeing",
        startTime: "08:30",
        endTime: "11:30",
        costUsd: Math.round(dailyUsd * 0.2),
        notes: place.tagline,
        votes: 0,
      },
      {
        id: `prev-loc-2-${place.id}`,
        cityId,
        dayIndex: 1,
        title: `Local ${place.stateOrRegion} Food & Café Break`,
        category: "food",
        startTime: "13:00",
        endTime: "14:30",
        costUsd: Math.round(dailyUsd * 0.25),
        notes: "Budget local thali or rooftop café stop.",
        votes: 0,
      },
      {
        id: `prev-loc-3-${place.id}`,
        cityId,
        dayIndex: Math.min(days, 2),
        title: `${place.name} Evening Market & Sunset Spot`,
        category: "sightseeing",
        startTime: "16:30",
        endTime: "19:00",
        costUsd: Math.round(dailyUsd * 0.15),
        notes: `Reach via ${place.nearestHub} (${place.nearestCity}) corridor.`,
        votes: 0,
      },
    ],
    comments: [],
    checklist: [],
    createdAt: startDate,
    updatedAt: startDate,
  };
}

interface InsideTripPickerProps {
  trips: Trip[];
  selection: InsideSelection;
  activeLabel: string;
  activeMeta: string;
  onSelect: (next: InsideSelection) => void;
  onPlanNew: () => void;
}

export function InsideTripPicker({
  trips,
  selection,
  activeLabel,
  activeMeta,
  onSelect,
  onPlanNew,
}: InsideTripPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const q = query.trim().toLowerCase();

  const matchTrips = useMemo(
    () =>
      !q
        ? trips
        : trips.filter(
            (t) =>
              t.title.toLowerCase().includes(q) ||
              t.cities.some((c) => c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q))
          ),
    [trips, q]
  );

  const matchLocal = useMemo(
    () =>
      (!q ? INDIA_LOCAL_PLACES.slice(0, 8) : INDIA_LOCAL_PLACES.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.stateOrRegion.toLowerCase().includes(q) ||
          p.nearestHub.toLowerCase().includes(q)
      ).slice(0, 12)),
    [q]
  );

  const matchGlobal = useMemo(
    () =>
      (!q ? DESTINATIONS.slice(0, 8) : DESTINATIONS.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.country.toLowerCase().includes(q) ||
          d.region.toLowerCase().includes(q)
      ).slice(0, 12)),
    [q]
  );

  const choose = (next: InsideSelection) => {
    onSelect(next);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={rootRef} className="relative z-30">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="flex min-w-[260px] max-w-[320px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/25 bg-[#0C2A40]/85 px-4 py-2.5 text-left text-white shadow-[0_10px_28px_-14px_rgba(0,0,0,0.65)] backdrop-blur-md transition-colors hover:border-sky-300/60 hover:bg-[#10344E]/95"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-sky-200">
              Analyzing
            </span>
            <span
              className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide ${
                selection.kind === "saved"
                  ? "bg-emerald-400/25 text-emerald-200"
                  : "bg-amber-400/25 text-amber-200"
              }`}
            >
              {selection.kind === "saved" ? "Saved" : selection.kind === "local" ? "IN Local" : "Atlas"}
            </span>
          </div>
          <p className="mt-0.5 truncate text-sm font-bold text-white">{activeLabel}</p>
          <p className="truncate text-[11px] text-sky-100/75">{activeMeta}</p>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-sky-200 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Choose a saved trip or any city to analyze"
          className="absolute right-0 mt-2 w-[320px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white text-[#0F1D2B] shadow-[0_24px_56px_-18px_rgba(7,21,36,0.42)] dark:border-white/15 dark:bg-[#0F1D2B] dark:text-white"
        >
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-3 py-2.5 dark:border-white/10">
            <Search className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search trips, 24 India & ${DESTINATIONS.length} cities…`}
              className="w-full bg-transparent text-xs font-medium text-[#0F1D2B] placeholder:text-[#64748B] focus:outline-none dark:text-white"
            />
          </div>

          <div className="max-h-[340px] overflow-y-auto p-1.5">
            {matchTrips.length > 0 ? (
              <div className="mb-2">
                <p className="flex items-center gap-1 px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  <Sparkles className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                  My Saved Trips ({matchTrips.length})
                </p>
                {matchTrips.map((t) => {
                  const active = selection.kind === "saved" && selection.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => choose({ kind: "saved", id: t.id })}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                        active
                          ? "bg-[#E0F2FE] text-[#085476] dark:bg-sky-500/20 dark:text-sky-200"
                          : "hover:bg-[#F8FAFC] dark:hover:bg-white/5"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold">{t.title}</p>
                        <p className="truncate text-[10.5px] text-[#64748B] dark:text-slate-400">
                          {t.cities.map((c) => c.name).join(" → ") || "No cities"} · {t.travelers} pax
                        </p>
                      </div>
                      {active ? <Check className="h-3.5 w-3.5 shrink-0 text-[#0B6E99]" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {matchLocal.length > 0 ? (
              <div className="mb-2">
                <p className="flex items-center gap-1 px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  🇮🇳 India Local Gems ({q ? matchLocal.length : `${INDIA_LOCAL_PLACES.length} total`})
                </p>
                {matchLocal.map((p) => {
                  const active = selection.kind === "local" && selection.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => choose({ kind: "local", id: p.id })}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                        active
                          ? "bg-amber-100 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200"
                          : "hover:bg-[#F8FAFC] dark:hover:bg-white/5"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{p.name}</p>
                        <p className="truncate text-[10.5px] text-[#64748B] dark:text-slate-400">
                          {p.stateOrRegion} · Hub {p.nearestHub} · ₹{p.budgetPerDayInr.toLocaleString("en-IN")}/d
                        </p>
                      </div>
                      {active ? <Check className="h-3.5 w-3.5 shrink-0 text-amber-700" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {matchGlobal.length > 0 ? (
              <div>
                <p className="flex items-center gap-1 px-2.5 py-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-[#0B6E99] dark:text-sky-300">
                  <Globe2 className="h-3 w-3" aria-hidden="true" />
                  Global Atlas ({q ? matchGlobal.length : `${DESTINATIONS.length} cities`})
                </p>
                {matchGlobal.map((d) => {
                  const active = selection.kind === "global" && selection.id === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => choose({ kind: "global", id: d.id })}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                        active
                          ? "bg-[#E0F2FE] text-[#085476] dark:bg-sky-500/20 dark:text-sky-200"
                          : "hover:bg-[#F8FAFC] dark:hover:bg-white/5"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{d.name}</p>
                        <p className="truncate text-[10.5px] text-[#64748B] dark:text-slate-400">
                          {d.country} · {d.region} · {d.suggestedDays}d
                        </p>
                      </div>
                      {active ? <Check className="h-3.5 w-3.5 shrink-0 text-[#0B6E99]" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {matchTrips.length === 0 && matchLocal.length === 0 && matchGlobal.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-[#64748B]">
                <Compass className="mx-auto mb-1 h-5 w-5 opacity-60" />
                No match for “{query}”.
              </div>
            ) : null}
          </div>

          <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-2 dark:border-white/10 dark:bg-[#0B141E]">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onPlanNew();
              }}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B6E99] py-2 text-xs font-bold text-white hover:bg-[#085476]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Plan a new custom trip
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
