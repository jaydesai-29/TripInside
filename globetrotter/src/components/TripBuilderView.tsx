import { useEffect, useRef, useState, type FormEvent } from "react";
import gsap from "gsap";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Briefcase,
  CalendarRange,
  Check,
  CheckSquare,
  CloudSun,
  Download,
  ExternalLink,
  GripVertical,
  Hotel,
  Landmark,
  Map as MapIcon,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  PieChart,
  Plus,
  Printer,
  RefreshCw,
  Share2,
  ShieldCheck,
  Square,
  ThumbsUp,
  TrainFront,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import type {
  ActivityCategory,
  ActivityItem,
  AppRoute,
  CityStop,
  CurrencyCode,
  DistanceUnit,
  Trip,
  WeatherInfo,
} from "../types";
import { RouteMap } from "./RouteMap";
import { RouteComparePanel } from "./RouteComparePanel";
import { PlanBPanel } from "./PlanBPanel";
import { optimizeCitySequence } from "../lib/routeOptimizer";
import type { RouteCity, TransitModeOption } from "../lib/routeCompare";
import { auditTrip } from "../lib/tripDoctor";
import {
  SERVICE_PLANS,
  googleMapsPlaceUrl,
  googleMapsRouteUrl,
  googleMapsSearchNearbyUrl,
} from "../data/services";
import { fetchCityWeather, searchCities, type GeoResult } from "../lib/services";
import {
  CATEGORY_META,
  addDays,
  daysBetween,
  downloadTripIcs,
  formatMoney,
  formatShortDate,
  fromUsd,
  getTripTotalSpentUsd,
  isReducedMotionPreferred,
  toUsd,
  uid,
} from "../lib/utils";

interface TripBuilderViewProps {
  trip: Trip;
  agents: import("../types").TravelAgent[];
  currency: CurrencyCode;
  units: DistanceUnit;
  homeCity: string;
  authorName: string;
  onNavigate: (route: AppRoute) => void;
  onUpdateTrip: (updated: Trip) => void;
  onOpenShare: () => void;
}

const CITY_COLORS = ["#0B6E99", "#0F766E", "#D97706", "#4338CA", "#0369A1"];

export function TripBuilderView({
  trip,
  agents,
  currency,
  units,
  homeCity,
  authorName,
  onNavigate,
  onUpdateTrip,
  onOpenShare,
}: TripBuilderViewProps) {
  const [activeCityId, setActiveCityId] = useState<string | null>(trip.cities[0]?.id ?? null);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [routesModalOpen, setRoutesModalOpen] = useState(false);
  const [planBModalOpen, setPlanBModalOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [weatherMap, setWeatherMap] = useState<Record<string, WeatherInfo>>({});
  const timelineRef = useRef<HTMLDivElement | null>(null);

  // Header inline title edit
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(trip.title);

  // Drag-and-drop state for cities
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  // Add city state
  const [addingCity, setAddingCity] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<GeoResult[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);

  // Category filter
  const [catFilter, setCatFilter] = useState<"all" | ActivityCategory>("all");

  // Add/Edit activity state
  const [addingAct, setAddingAct] = useState(false);
  const [editingActId, setEditingActId] = useState<string | null>(null);
  const [actDay, setActDay] = useState(1);
  const [actTitle, setActTitle] = useState("");
  const [actCat, setActCat] = useState<ActivityCategory>("sightseeing");
  const [actStart, setActStart] = useState("10:00");
  const [actEnd, setActEnd] = useState("12:00");
  const [actCost, setActCost] = useState("0");
  const [actNotes, setActNotes] = useState("");

  // Collaboration
  const [newTask, setNewTask] = useState("");
  const [newComment, setNewComment] = useState("");

  useEffect(() => {
    setTitleDraft(trip.title);
  }, [trip.title]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!activeCityId || !trip.cities.some((c) => c.id === activeCityId)) {
      setActiveCityId(trip.cities[0]?.id ?? null);
    }
  }, [trip.cities, activeCityId]);

  useEffect(() => {
    if (!timelineRef.current || isReducedMotionPreferred()) return;
    gsap.fromTo(
      timelineRef.current,
      { opacity: 0.4, y: 8 },
      { opacity: 1, y: 0, duration: 0.26, ease: "power2.out", clearProps: "transform,opacity" }
    );
  }, [activeCityId]);

  useEffect(() => {
    let active = true;
    trip.cities.forEach((c) => {
      void fetchCityWeather(c.lat, c.lng).then((w) => {
        if (active && w) setWeatherMap((prev) => ({ ...prev, [c.id]: w }));
      });
    });
    return () => {
      active = false;
    };
  }, [trip.cities]);

  useEffect(() => {
    if (!addingCity) return;
    let alive = true;
    setSearchingCity(true);
    const t = window.setTimeout(() => {
      void searchCities(cityQuery).then((res) => {
        if (alive) {
          setCityResults(res);
          setSearchingCity(false);
        }
      });
    }, 200);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [cityQuery, addingCity]);

  const activeCity = trip.cities.find((c) => c.id === activeCityId) ?? null;
  const activeCityDays = activeCity ? daysBetween(activeCity.arrivalDate, activeCity.departureDate) : 1;
  const spentUsd = getTripTotalSpentUsd(trip);
  const overBudget = spentUsd > trip.budgetUsd;
  const tripHealth = auditTrip(trip);

  const commit = (partial: Partial<Trip>) => {
    const nextCities = partial.cities ?? trip.cities;
    onUpdateTrip({
      ...trip,
      ...partial,
      subtitle:
        nextCities.length > 0
          ? `${nextCities.map((c) => c.name).join(" → ")} • ${daysBetween(
              partial.startDate ?? trip.startDate,
              partial.endDate ?? trip.endDate
            )} days`
          : trip.subtitle,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSaveTitle = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== trip.title) commit({ title: clean });
    else setTitleDraft(trip.title);
    setEditingTitle(false);
  };

  const handleAddCity = (geo: GeoResult) => {
    const last = trip.cities[trip.cities.length - 1];
    const arrival = last ? last.departureDate : trip.startDate;
    const departure = addDays(arrival, 2);
    const stop: CityStop = {
      id: uid("city"),
      name: geo.name,
      country: geo.country || "Destination",
      lat: geo.lat,
      lng: geo.lng,
      arrivalDate: arrival,
      departureDate: departure,
      notes: "",
      color: CITY_COLORS[trip.cities.length % CITY_COLORS.length],
      heroTone: "linear-gradient(135deg, #0B6E99, #0F766E)",
    };
    const nextCities = [...trip.cities, stop];
    commit({ cities: nextCities, endDate: departure > trip.endDate ? departure : trip.endDate });
    setActiveCityId(stop.id);
    setAddingCity(false);
    setCityQuery("");
  };

  const reorderCities = (from: number, to: number) => {
    if (from === to || to < 0 || to >= trip.cities.length) return;
    const next = [...trip.cities];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    commit({ cities: next });
  };

  const handleDeleteCity = (cityId: string) => {
    const nextCities = trip.cities.filter((c) => c.id !== cityId);
    commit({
      cities: nextCities,
      activities: trip.activities.filter((a) => a.cityId !== cityId),
    });
    if (activeCityId === cityId) setActiveCityId(nextCities[0]?.id ?? null);
  };

  const handleCityDateChange = (cityId: string, field: "arrivalDate" | "departureDate", value: string) => {
    const nextCities = trip.cities.map((c) => {
      if (c.id !== cityId) return c;
      const updated = { ...c, [field]: value };
      if (updated.departureDate < updated.arrivalDate) updated.departureDate = updated.arrivalDate;
      return updated;
    });
    commit({ cities: nextCities });
  };

  const resetActivityForm = () => {
    setActTitle("");
    setActCost("0");
    setActNotes("");
    setActStart("10:00");
    setActEnd("12:00");
    setActCat("sightseeing");
    setEditingActId(null);
    setAddingAct(false);
  };

  const startEditActivity = (act: ActivityItem) => {
    setEditingActId(act.id);
    setActDay(act.dayIndex);
    setActTitle(act.title);
    setActCat(act.category);
    setActStart(act.startTime);
    setActEnd(act.endTime);
    setActCost(String(fromUsd(act.costUsd, currency)));
    setActNotes(act.notes);
    setAddingAct(true);
  };

  const handleSaveActivity = (e: FormEvent) => {
    e.preventDefault();
    if (!activeCity || !actTitle.trim()) return;
    const costUsd = Math.max(0, toUsd(Number(actCost) || 0, currency));
    const dayIndex = Math.min(Math.max(1, actDay), activeCityDays);

    if (editingActId) {
      commit({
        activities: trip.activities.map((a) =>
          a.id === editingActId
            ? {
                ...a,
                dayIndex,
                title: actTitle.trim(),
                category: actCat,
                startTime: actStart,
                endTime: actEnd,
                costUsd,
                notes: actNotes.trim(),
              }
            : a
        ),
      });
    } else {
      const item: ActivityItem = {
        id: uid("act"),
        cityId: activeCity.id,
        dayIndex,
        title: actTitle.trim(),
        category: actCat,
        startTime: actStart,
        endTime: actEnd,
        costUsd,
        notes: actNotes.trim(),
        votes: 1,
      };
      commit({ activities: [...trip.activities, item] });
    }
    resetActivityForm();
  };

  const handleDeleteActivity = (actId: string) => {
    commit({ activities: trip.activities.filter((a) => a.id !== actId) });
    if (editingActId === actId) resetActivityForm();
  };

  const handleVoteActivity = (actId: string) => {
    commit({
      activities: trip.activities.map((a) => (a.id === actId ? { ...a, votes: a.votes + 1 } : a)),
    });
  };

  const handleToggleChecklist = (id: string) => {
    commit({
      checklist: trip.checklist.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
    });
  };

  const handleAddChecklist = (e: FormEvent) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    commit({ checklist: [...trip.checklist, { id: uid("chk"), label: newTask.trim(), done: false }] });
    setNewTask("");
  };

  const handleAddComment = (e: FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    commit({
      comments: [
        ...trip.comments,
        { id: uid("cmt"), author: authorName || "Traveler", text: newComment.trim(), createdAt: new Date().toISOString() },
      ],
    });
    setNewComment("");
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 lg:px-8">
      {/* Compact Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <button
              type="button"
              onClick={() => onNavigate({ view: "trips" })}
              className="no-print inline-flex cursor-pointer items-center gap-1 font-semibold text-[#0B6E99] hover:text-[#085476]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Trips
            </button>
            <span className="text-[#CBD5E1]">/</span>
            <span className="tabular-nums text-[#4B6075]">
              {formatShortDate(trip.startDate)} – {formatShortDate(trip.endDate)}
            </span>
            <span className="text-[#CBD5E1]">•</span>
            <span className="tabular-nums text-[#4B6075]">{trip.travelers} travelers</span>
            <span className="text-[#CBD5E1]">•</span>
            <span className={`font-semibold tabular-nums ${overBudget ? "text-red-600" : "text-[#085476]"}`}>
              {formatMoney(spentUsd, currency)} / {formatMoney(trip.budgetUsd, currency)}
            </span>
            <span className="text-[#CBD5E1]">•</span>
            <button
              type="button"
              onClick={() => onNavigate({ view: "inside", tab: "doctor" })}
              className={`no-print inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                tripHealth.score >= 82
                  ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                  : tripHealth.score >= 58
                    ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                    : "bg-red-50 text-red-700 ring-1 ring-red-200"
              }`}
            >
              Health {tripHealth.score}/100
            </button>
            {(() => {
              const totalD = Math.max(1, daysBetween(trip.startDate, trip.endDate));
              const pace = trip.activities.length / totalD;
              const diff = pace >= 4.2 || trip.cities.length >= 4 ? "Challenging" : pace >= 2.2 ? "Moderate" : "Easy";
              const cls =
                diff === "Challenging"
                  ? "bg-rose-50 text-rose-800 ring-rose-200"
                  : diff === "Moderate"
                    ? "bg-sky-50 text-[#085476] ring-sky-200"
                    : "bg-emerald-50 text-emerald-800 ring-emerald-200";
              return (
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${cls}`}>
                  Pace: {diff}
                </span>
              );
            })()}
          </div>

          {editingTitle ? (
            <div className="mt-1 flex items-center gap-2">
              <input
                type="text"
                value={titleDraft}
                autoFocus
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveTitle();
                  if (e.key === "Escape") {
                    setTitleDraft(trip.title);
                    setEditingTitle(false);
                  }
                }}
                className="h-9 rounded-lg border border-[#0B6E99] bg-white px-2.5 font-display text-lg font-bold text-[#0F1D2B] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveTitle}
                aria-label="Save trip title"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[#0B6E99] text-white"
              >
                <Check className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="mt-0.5 flex items-center gap-2">
              <h1 className="truncate font-display text-xl font-bold tracking-tight text-[#0F1D2B] sm:text-2xl">
                {trip.title}
              </h1>
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                aria-label="Rename trip"
                className="no-print inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0F1D2B]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="no-print flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRoutesModalOpen(true)}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#0B6E99]/40 bg-[#E6F3F8] px-3 text-xs font-semibold text-[#085476] hover:bg-[#D2EBF4]"
          >
            <TrainFront className="h-3.5 w-3.5" aria-hidden="true" />
            Routes
          </button>
          <button
            type="button"
            onClick={() => setPlanBModalOpen(true)}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Plan B
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigate({
                view: "inside",
                tab: "routes",
                from: trip.cities.length >= 2 ? trip.cities[0].name : homeCity || undefined,
                to: trip.cities.length >= 2 ? trip.cities[1].name : trip.cities[0]?.name,
                nonce: Date.now(),
              })
            }
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Inside Tools
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: "budget", tripId: trip.id })}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
          >
            <PieChart className="h-3.5 w-3.5 text-[#0B6E99]" aria-hidden="true" />
            Budget
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: "calendar", tripId: trip.id })}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
          >
            <CalendarRange className="h-3.5 w-3.5 text-[#0B6E99]" aria-hidden="true" />
            Calendar
          </button>
          <button
            type="button"
            onClick={() => downloadTripIcs(trip)}
            title="Download .ics file for Google/Apple Calendar"
            className="hidden min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB] sm:inline-flex"
          >
            <Download className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
            .ICS
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            aria-label="Print itinerary"
            className="hidden min-h-[36px] cursor-pointer items-center justify-center rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#4B6075] hover:bg-[#F7F9FB] sm:inline-flex"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMobileMapOpen((v) => !v)}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#0B6E99] bg-[#E6F3F8] px-3 text-xs font-semibold text-[#085476] lg:hidden"
          >
            <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {mobileMapOpen ? "Hide map" : "Show map"}
          </button>
          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#0B6E99] px-3.5 text-xs font-semibold text-white hover:bg-[#085476]"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            Share
          </button>
        </div>
      </div>

      {/* Mobile collapsible map drawer */}
      {!isDesktop && mobileMapOpen ? (
        <div className="mt-4">
          <RouteMap
            cities={trip.cities}
            activeCityId={activeCityId}
            units={units}
            onSelectCity={(id) => setActiveCityId(id)}
            heightClass="h-[300px]"
          />
        </div>
      ) : null}

      {/* Tight, Balanced 3-Column Layout */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        {/* Column 1: Draggable City Stops */}
        <section className="min-w-0 space-y-2.5 lg:col-span-3">
          <div className="flex items-center justify-between gap-1">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-[#4B6075]">
              Stops ({trip.cities.length})
            </h2>
            <div className="flex items-center gap-1">
              {trip.cities.length >= 3 ? (
                <button
                  type="button"
                  title="Reorder stops to minimize total distance (2-opt)"
                  onClick={() => {
                    const opt = optimizeCitySequence(trip.cities, trip.startDate);
                    if (opt.improved) {
                      commit({
                        cities: opt.orderedCities,
                        endDate: opt.orderedCities[opt.orderedCities.length - 1].departureDate,
                      });
                    }
                  }}
                  className="no-print inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Optimize
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setAddingCity((v) => !v)}
                className="no-print inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#E6F3F8] px-2.5 py-1 text-xs font-semibold text-[#085476] hover:bg-[#D2EBF4]"
              >
                {addingCity ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                {addingCity ? "Close" : "Add city"}
              </button>
            </div>
          </div>

          {addingCity ? (
            <div className="rounded-xl border border-[#0B6E99]/40 bg-white p-2.5 shadow-sm">
              <input
                type="search"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Search any city worldwide…"
                autoFocus
                className="h-9 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-xs text-[#0F1D2B] focus:border-[#0B6E99] focus:outline-none"
              />
              <ul className="mt-1.5 max-h-44 space-y-0.5 overflow-y-auto text-xs">
                {searchingCity ? (
                  <li className="px-2 py-1.5 text-[#4B6075]">Searching…</li>
                ) : cityResults.length === 0 ? (
                  <li className="px-2 py-1.5 text-[#4B6075]">No matching cities found.</li>
                ) : (
                  cityResults.map((geo) => (
                    <li key={`${geo.name}-${geo.lat.toFixed(2)}`}>
                      <button
                        type="button"
                        onClick={() => handleAddCity(geo)}
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-[#E6F3F8]"
                      >
                        <span className="truncate font-medium text-[#0F1D2B]">
                          {geo.name}{geo.country ? `, ${geo.country}` : ""}
                        </span>
                        <span className="ml-2 shrink-0 text-[10px] text-[#4B6075]">
                          {geo.source === "osm" ? "OSM" : "Curated"}
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>
          ) : null}

          <div className="space-y-2">
            {trip.cities.map((city, idx) => {
              const selected = city.id === activeCityId;
              const citySpend = trip.activities
                .filter((a) => a.cityId === city.id)
                .reduce((s, a) => s + a.costUsd, 0);
              const w = weatherMap[city.id];

              return (
                <div
                  key={city.id}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverIdx(idx);
                  }}
                  onDragLeave={() => setDragOverIdx(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIdx !== null) reorderCities(dragIdx, idx);
                    setDragIdx(null);
                    setDragOverIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragIdx(null);
                    setDragOverIdx(null);
                  }}
                  onClick={() => setActiveCityId(city.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveCityId(city.id);
                    }
                  }}
                  className={`cursor-pointer rounded-xl border p-3 transition-[border-color,box-shadow,background-color] ${
                    dragOverIdx === idx && dragIdx !== idx
                      ? "border-[#D97706] bg-[#FEF3C7]/40 ring-2 ring-[#D97706]/30"
                      : selected
                        ? "border-[#0B6E99] bg-white shadow-sm ring-1 ring-[#0B6E99]/20"
                        : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <GripVertical className="no-print h-3.5 w-3.5 shrink-0 cursor-grab text-[#CBD5E1]" aria-hidden="true" />
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                        style={{ backgroundColor: selected ? "#D97706" : city.color }}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold leading-tight text-[#0F1D2B]">{city.name}</p>
                        <p className="truncate text-[10px] text-[#4B6075]">
                          {formatShortDate(city.arrivalDate)} – {formatShortDate(city.departureDate)}
                        </p>
                      </div>
                    </div>
                    {w ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#F7F9FB] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#0F1D2B]">
                        <CloudSun className="h-3 w-3 text-[#D97706]" aria-hidden="true" />
                        {w.tempC}°
                      </span>
                    ) : null}
                  </div>

                  <div
                    className="no-print mt-2 flex items-center justify-between border-t border-[#F1F5F9] pt-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] font-semibold tabular-nums text-[#085476]">
                      {formatMoney(citySpend, currency)}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => reorderCities(idx, idx - 1)}
                        aria-label={`Move ${city.name} earlier`}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#4B6075] hover:bg-[#F1F5F9] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === trip.cities.length - 1}
                        onClick={() => reorderCities(idx, idx + 1)}
                        aria-label={`Move ${city.name} later`}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#4B6075] hover:bg-[#F1F5F9] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCity(city.id)}
                        aria-label={`Remove ${city.name}`}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#4B6075] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Compact Checklist */}
          <div className="no-print rounded-xl border border-[#E2E8F0] bg-white p-3.5">
            <h3 className="text-xs font-bold text-[#0F1D2B]">
              Checklist ({trip.checklist.filter((c) => c.done).length}/{trip.checklist.length})
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs">
              {trip.checklist.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleToggleChecklist(item.id)}
                    className="flex w-full cursor-pointer items-start gap-2 text-left text-[#0F1D2B]"
                  >
                    {item.done ? (
                      <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B6E99]" />
                    ) : (
                      <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                    )}
                    <span className={item.done ? "line-through text-[#94A3B8]" : ""}>{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
            <form onSubmit={handleAddChecklist} className="mt-2.5 flex gap-1.5">
              <input
                type="text"
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Add task…"
                className="h-8 min-w-0 flex-1 rounded-lg border border-[#CBD5E1] px-2.5 text-xs"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-lg bg-[#0F1D2B] px-2.5 text-xs font-semibold text-white"
              >
                Add
              </button>
            </form>
          </div>
          {/* Compact Travel Agent & Plan card */}
          {(() => {
            const assignedAgent = trip.assignedAgentId
              ? agents.find((a) => a.id === trip.assignedAgentId) ?? null
              : null;
            const plan =
              SERVICE_PLANS.find((p) => p.id === (trip.selectedPlanId ?? "explorer")) ??
              SERVICE_PLANS[0];
            return (
              <div className="no-print rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0F1D2B]">
                    <Briefcase className="h-3.5 w-3.5 text-[#0B6E99]" aria-hidden="true" />
                    Agent & Service Plan
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: "bookings" })}
                    className="cursor-pointer text-[11px] font-semibold text-[#0B6E99] hover:text-[#085476]"
                  >
                    {assignedAgent ? "Manage" : "Assign"}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-[#4B6075]">
                  Plan: <span className="font-semibold text-[#0F1D2B]">{plan.name}</span>
                </p>
                {assignedAgent ? (
                  <div className="mt-2 rounded-lg bg-[#F7F9FB] p-2.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold text-[#0F1D2B]">{assignedAgent.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums text-[#085476]">
                        {formatMoney(assignedAgent.serviceRateUsd, currency)}
                      </span>
                    </div>
                    <p className="truncate text-[10px] text-[#4B6075]">{assignedAgent.agency}</p>
                    <div className="mt-2 grid grid-cols-2 gap-1.5 font-semibold">
                      <a
                        href={`tel:${assignedAgent.phone.replace(/\s+/g, "")}`}
                        className="inline-flex min-h-[28px] items-center justify-center gap-1 rounded-md border border-[#E2E8F0] bg-white text-[#0F1D2B] hover:bg-[#F1F5F9]"
                      >
                        <Phone className="h-3 w-3 text-[#0B6E99]" aria-hidden="true" />
                        Call
                      </a>
                      <a
                        href={`https://wa.me/${assignedAgent.whatsapp}?text=${encodeURIComponent(
                          `Hi ${assignedAgent.name}, need help with ${trip.title} on TripInside.`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[28px] items-center justify-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3 w-3" aria-hidden="true" />
                        WhatsApp
                      </a>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: "bookings" })}
                    className="mt-2.5 flex min-h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#E6F3F8] px-3 text-[11px] font-semibold text-[#085476] hover:bg-[#D2EBF4]"
                  >
                    <Briefcase className="h-3 w-3" aria-hidden="true" />
                    Book hotels, plans & agents
                  </button>
                )}
              </div>
            );
          })()}
        </section>

        {/* Column 2: Compact Day-by-Day Timeline with Inline Edit & Category Filters */}
        <section ref={timelineRef} className="min-w-0 space-y-3 lg:col-span-5">
          {!activeCity ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center text-sm text-[#4B6075]">
              Add a city stop to start crafting your day-by-day schedule.
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0F1D2B]">{activeCity.name}</h2>
                    <p className="text-[11px] text-[#4B6075]">
                      {activeCity.country} • {activeCityDays} {activeCityDays === 1 ? "day" : "days"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <input
                      type="date"
                      value={activeCity.arrivalDate}
                      aria-label="Arrival date"
                      onChange={(e) => handleCityDateChange(activeCity.id, "arrivalDate", e.target.value)}
                      className="h-8 rounded-lg border border-[#CBD5E1] bg-[#F7F9FB] px-2 text-[11px] tabular-nums text-[#0F1D2B]"
                    />
                    <span className="text-[#94A3B8]">→</span>
                    <input
                      type="date"
                      value={activeCity.departureDate}
                      min={activeCity.arrivalDate}
                      aria-label="Departure date"
                      onChange={(e) => handleCityDateChange(activeCity.id, "departureDate", e.target.value)}
                      className="h-8 rounded-lg border border-[#CBD5E1] bg-[#F7F9FB] px-2 text-[11px] tabular-nums text-[#0F1D2B]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (addingAct) resetActivityForm();
                        else setAddingAct(true);
                      }}
                      className="no-print inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#0B6E99] px-3 text-xs font-semibold text-white hover:bg-[#085476]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add
                    </button>
                  </div>
                </div>

                {/* Google Maps Quick Links */}
                <div className="no-print mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <a
                    href={googleMapsPlaceUrl(activeCity.name, activeCity.country, activeCity.lat, activeCity.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F7F9FB] px-2 py-1 font-medium text-[#085476] hover:bg-[#E6F3F8]"
                  >
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    Google Maps
                  </a>
                  <a
                    href={googleMapsSearchNearbyUrl(activeCity, "hotels")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F7F9FB] px-2 py-1 font-medium text-[#4B6075] hover:bg-[#E6F3F8] hover:text-[#085476]"
                  >
                    <Hotel className="h-3 w-3" aria-hidden="true" />
                    Hotels
                  </a>
                  <a
                    href={googleMapsSearchNearbyUrl(activeCity, "restaurants")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F7F9FB] px-2 py-1 font-medium text-[#4B6075] hover:bg-[#E6F3F8] hover:text-[#085476]"
                  >
                    <Utensils className="h-3 w-3" aria-hidden="true" />
                    Food
                  </a>
                  <a
                    href={googleMapsSearchNearbyUrl(activeCity, "attractions")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F7F9FB] px-2 py-1 font-medium text-[#4B6075] hover:bg-[#E6F3F8] hover:text-[#085476]"
                  >
                    <Landmark className="h-3 w-3" aria-hidden="true" />
                    Attractions
                  </a>
                  {trip.cities.length >= 2 ? (
                    <a
                      href={googleMapsRouteUrl(trip.cities)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 font-semibold text-[#0F1D2B] hover:bg-[#F1F5F9]"
                    >
                      <MapIcon className="h-3 w-3 text-[#0B6E99]" aria-hidden="true" />
                      Full Route
                    </a>
                  ) : null}
                </div>

                {/* Category Filter Pills */}
                <div className="no-print mt-3 flex flex-wrap gap-1.5 border-t border-[#F1F5F9] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setCatFilter("all")}
                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      catFilter === "all"
                        ? "bg-[#0F1D2B] text-white"
                        : "bg-[#F1F5F9] text-[#4B6075] hover:bg-[#E2E8F0]"
                    }`}
                  >
                    All
                  </button>
                  {(Object.keys(CATEGORY_META) as ActivityCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCatFilter(cat)}
                      className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        catFilter === cat
                          ? "bg-[#0B6E99] text-white"
                          : "bg-[#F1F5F9] text-[#4B6075] hover:bg-[#E2E8F0]"
                      }`}
                    >
                      {CATEGORY_META[cat].label}
                    </button>
                  ))}
                </div>

                {/* Add / Edit Activity Form */}
                {addingAct ? (
                  <form
                    onSubmit={handleSaveActivity}
                    className="mt-3 space-y-2 rounded-xl border border-[#0B6E99]/30 bg-[#F7F9FB] p-3 text-xs"
                  >
                    <p className="font-semibold text-[#085476]">
                      {editingActId ? "Edit activity" : "New activity"}
                    </p>
                    <input
                      type="text"
                      required
                      value={actTitle}
                      onChange={(e) => setActTitle(e.target.value)}
                      placeholder="Activity title (e.g. City Palace Walk)"
                      className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[#0F1D2B]"
                    />
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <select
                        value={actDay}
                        onChange={(e) => setActDay(Number(e.target.value))}
                        className="h-8 rounded-lg border border-[#CBD5E1] bg-white px-2 text-[#0F1D2B]"
                      >
                        {Array.from({ length: activeCityDays }, (_, i) => (
                          <option key={i + 1} value={i + 1}>Day {i + 1}</option>
                        ))}
                      </select>
                      <select
                        value={actCat}
                        onChange={(e) => setActCat(e.target.value as ActivityCategory)}
                        className="h-8 rounded-lg border border-[#CBD5E1] bg-white px-2 text-[#0F1D2B]"
                      >
                        {(Object.keys(CATEGORY_META) as ActivityCategory[]).map((cat) => (
                          <option key={cat} value={cat}>{CATEGORY_META[cat].label}</option>
                        ))}
                      </select>
                      <input type="time" value={actStart} onChange={(e) => setActStart(e.target.value)} className="h-8 rounded-lg border border-[#CBD5E1] bg-white px-2 tabular-nums" />
                      <input type="time" value={actEnd} onChange={(e) => setActEnd(e.target.value)} className="h-8 rounded-lg border border-[#CBD5E1] bg-white px-2 tabular-nums" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        min={0}
                        value={actCost}
                        onChange={(e) => setActCost(e.target.value)}
                        placeholder={`Cost (${currency})`}
                        className="h-8 rounded-lg border border-[#CBD5E1] bg-white px-2 tabular-nums"
                      />
                      <input
                        type="text"
                        value={actNotes}
                        onChange={(e) => setActNotes(e.target.value)}
                        placeholder="Quick note (optional)"
                        className="col-span-2 h-8 rounded-lg border border-[#CBD5E1] bg-white px-2"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={resetActivityForm} className="cursor-pointer rounded-lg px-2.5 py-1 text-[#4B6075]">
                        Cancel
                      </button>
                      <button type="submit" className="cursor-pointer rounded-lg bg-[#0B6E99] px-3 py-1 font-semibold text-white">
                        {editingActId ? "Update" : "Save"}
                      </button>
                    </div>
                  </form>
                ) : null}
              </div>

              {/* Compact Day Groups */}
              {Array.from({ length: activeCityDays }, (_, idx) => {
                const dayNum = idx + 1;
                const dayDate = addDays(activeCity.arrivalDate, idx);
                const dayItems = trip.activities
                  .filter(
                    (a) =>
                      a.cityId === activeCity.id &&
                      a.dayIndex === dayNum &&
                      (catFilter === "all" || a.category === catFilter)
                  )
                  .sort((a, b) => a.startTime.localeCompare(b.startTime));

                return (
                  <div key={dayNum} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="font-display text-xs font-bold uppercase tracking-wide text-[#0F1D2B]">
                        Day {dayNum} • {formatShortDate(dayDate)}
                      </h3>
                      <span className="text-[11px] font-semibold tabular-nums text-[#4B6075]">
                        {formatMoney(dayItems.reduce((s, a) => s + a.costUsd, 0), currency)}
                      </span>
                    </div>

                    {dayItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white/70 px-3 py-3.5 text-center text-xs text-[#4B6075]">
                        {catFilter === "all" ? "Open day — click Add to schedule." : "No activities in this category."}
                      </div>
                    ) : (
                      dayItems.map((act) => {
                        const meta = CATEGORY_META[act.category];
                        return (
                          <article
                            key={act.id}
                            className="gt-card-hover rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5"
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none"
                                    style={{ color: meta.color, backgroundColor: meta.bg, borderColor: meta.border }}
                                  >
                                    {meta.label}
                                  </span>
                                  <span className="text-[11px] tabular-nums text-[#4B6075]">
                                    {act.startTime}–{act.endTime}
                                  </span>
                                </div>
                                <h4 className="mt-1 text-sm font-semibold leading-snug text-[#0F1D2B]">
                                  {act.title}
                                </h4>
                                {act.notes ? (
                                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#4B6075]">
                                    {act.notes}
                                  </p>
                                ) : null}
                              </div>

                              <div className="flex shrink-0 flex-col items-end gap-1">
                                <span className="text-xs font-bold tabular-nums text-[#0F1D2B]">
                                  {act.costUsd === 0 ? "Free" : formatMoney(act.costUsd, currency)}
                                </span>
                                <div className="no-print flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleVoteActivity(act.id)}
                                    aria-label={`Upvote ${act.title}`}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E2E8F0] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[#4B6075] hover:border-[#0B6E99] hover:text-[#0B6E99]"
                                  >
                                    <ThumbsUp className="h-2.5 w-2.5" aria-hidden="true" />
                                    {act.votes}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => startEditActivity(act)}
                                    aria-label={`Edit ${act.title}`}
                                    className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#94A3B8] hover:bg-[#E6F3F8] hover:text-[#0B6E99]"
                                  >
                                    <Pencil className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteActivity(act.id)}
                                    aria-label={`Delete ${act.title}`}
                                    className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                );
              })}

              {/* Compact Collaborator Notes */}
              <div className="no-print rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0F1D2B]">
                  <MessageSquare className="h-3.5 w-3.5 text-[#0B6E99]" aria-hidden="true" />
                  Co-traveler notes ({trip.comments.length})
                </h3>
                {trip.comments.length > 0 ? (
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {trip.comments.map((c) => (
                      <li key={c.id} className="rounded-lg bg-[#F7F9FB] px-2.5 py-1.5">
                        <span className="font-semibold text-[#0F1D2B]">{c.author}: </span>
                        <span className="text-[#4B6075]">{c.text}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <form onSubmit={handleAddComment} className="mt-2.5 flex gap-1.5">
                  <input
                    type="text"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Suggest a stop or swap…"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-[#CBD5E1] px-2.5 text-xs"
                  />
                  <button type="submit" className="cursor-pointer rounded-lg bg-[#0B6E99] px-3 text-xs font-semibold text-white">
                    Post
                  </button>
                </form>
              </div>
            </>
          )}
        </section>

        {/* Column 3: Sticky Interactive Map (single active instance) */}
        {isDesktop ? (
          <aside className="no-print lg:col-span-4">
            <div className="sticky top-[76px]">
              <RouteMap
                cities={trip.cities}
                activeCityId={activeCityId}
                units={units}
                onSelectCity={(id) => setActiveCityId(id)}
                heightClass="h-[calc(100vh-100px)]"
              />
            </div>
          </aside>
        ) : null}
      </div>

      {/* Flight / Train / Bus Route Comparison Modal */}
      {routesModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Compare flights, trains and buses"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0F1D2B]/55 p-4 backdrop-blur-xs sm:py-8"
          onClick={() => setRoutesModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl border border-[#E2E8F0] bg-[#F7F9FB] p-4 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F1D2B]">
                  Compare Flights, Trains & Buses
                </h2>
                <p className="text-xs text-[#4B6075]">
                  Find the best option for cost, comfort & peaceful travel for {trip.title}.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close route comparator"
                onClick={() => setRoutesModalOpen(false)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#CBD5E1] bg-white text-[#4B6075] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <RouteComparePanel
              trip={trip}
              homeCity={homeCity}
              currency={currency}
              units={units}
              onAddTransitToTrip={(mode: TransitModeOption, from: RouteCity, to: RouteCity, totalCostUsd: number) => {
                const targetCity =
                  trip.cities.find((c) => c.name.toLowerCase() === to.name.toLowerCase()) ??
                  trip.cities[0];
                if (!targetCity) return;
                const endHour = Math.min(23, 8 + Math.max(1, Math.round(mode.inTransitHours)));
                const item: ActivityItem = {
                  id: uid("act"),
                  cityId: targetCity.id,
                  dayIndex: 1,
                  title: `${mode.label}: ${from.name} → ${to.name}`,
                  category: "transit",
                  startTime: "08:00",
                  endTime: `${String(endHour).padStart(2, "0")}:00`,
                  costUsd: totalCostUsd,
                  notes: `${mode.bestClass} • ${mode.verdict}`,
                  votes: 1,
                };
                commit({ activities: [...trip.activities, item] });
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Plan B Contingency Engine Modal */}
      {planBModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Plan B Engine"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0F1D2B]/55 p-4 backdrop-blur-xs sm:py-8"
          onClick={() => setPlanBModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl border border-[#E2E8F0] bg-[#F7F9FB] p-4 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#0F1D2B]">
                Plan B Engine — {trip.title}
              </h2>
              <button
                type="button"
                aria-label="Close Plan B Engine"
                onClick={() => setPlanBModalOpen(false)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#CBD5E1] bg-white text-[#4B6075] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <PlanBPanel
              trip={trip}
              currency={currency}
              onApplyTrip={onUpdateTrip}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
