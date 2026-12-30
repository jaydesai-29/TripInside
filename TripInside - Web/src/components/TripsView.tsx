import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  Award,
  CalendarRange,
  Copy,
  Download,
  FileText,
  MapPin,
  PieChart,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { AppRoute, CurrencyCode, DistanceUnit, Trip } from "../types";
import { PortfolioView } from "./PortfolioView";
import { auditTrip } from "../lib/tripDoctor";
import { parseTextToTrip } from "../lib/textImport";
import { DESTINATIONS } from "../data/destinations";
import {
  daysBetween,
  formatDistance,
  formatMoney,
  formatShortDate,
  getTripRouteDistanceKm,
  getTripTotalSpentUsd,
  isReducedMotionPreferred,
} from "../lib/utils";

interface TripsViewProps {
  trips: Trip[];
  currency: CurrencyCode;
  units: DistanceUnit;
  wishlistCount: number;
  authorName: string;
  onNavigate: (route: AppRoute) => void;
  onOpenCreate: () => void;
  onCreateImportedTrip: (trip: Trip) => void;
  onDuplicate: (tripId: string) => void;
  onDelete: (tripId: string) => void;
  onExportJson: () => void;
  onImportJson: (raw: string) => void;
  onLoadStarters: () => void;
}

export function TripsView({
  trips,
  currency,
  units,
  wishlistCount,
  authorName,
  onNavigate,
  onOpenCreate,
  onCreateImportedTrip,
  onDuplicate,
  onDelete,
  onExportJson,
  onImportJson,
  onLoadStarters,
}: TripsViewProps) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"trips" | "portfolio">("trips");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteBody, setPasteBody] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!gridRef.current || isReducedMotionPreferred()) return;
    const ctx = gsap.context(() => {
      gsap.from(".gt-trip-card", {
        y: 14,
        opacity: 0,
        duration: 0.4,
        stagger: 0.05,
        ease: "power2.out",
        clearProps: "transform,opacity",
      });
    }, gridRef);
    return () => ctx.revert();
  }, [trips.length]);

  const totalCities = trips.reduce((s, t) => s + t.cities.length, 0);
  const totalKm = trips.reduce((s, t) => s + getTripRouteDistanceKm(t), 0);
  const totalBudgetUsd = trips.reduce((s, t) => s + t.budgetUsd, 0);
  const totalSpentUsd = trips.reduce((s, t) => s + getTripTotalSpentUsd(t), 0);

  const filtered = trips.filter((t) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.cities.some((c) => c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q))
    );
  });

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportJson(text);
    e.target.value = "";
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      {/* Editorial Journey Workspace Banner */}
      <div className="ti-grain relative overflow-hidden rounded-3xl border border-[#1E3A5F] bg-gradient-to-br from-[#071524] via-[#0B2D45] to-[#0B6E99] px-6 py-6 text-white shadow-[0_20px_48px_-24px_rgba(7,21,36,0.55)] sm:px-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-amber-400/18 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-100 ring-1 ring-white/20">
              <Award className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Journey Workspace &amp; Passport
            </span>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
              My trips
            </h1>
            <p className="mt-1 text-sm text-sky-100/90">
              Create, duplicate, budget, and organize your multi-city itineraries.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/20"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import
            </button>
            <input ref={fileRef} type="file" accept="application/json" onChange={handleFile} className="hidden" />
            <button
              type="button"
              onClick={onLoadStarters}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Load starters
            </button>
            <button
              type="button"
              onClick={() => setPasteOpen(true)}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-sky-300/35 bg-sky-500/20 px-3 text-xs font-semibold text-sky-100 backdrop-blur-sm hover:bg-sky-500/30"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Paste Text
            </button>
            <button
              type="button"
              onClick={onOpenCreate}
              className="ti-btn-shine inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#C86D18] px-4 text-sm font-bold text-white shadow-lg shadow-amber-950/30 hover:bg-[#A8570E]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New trip
            </button>
          </div>
        </div>
      </div>

      {/* Portfolio Switcher */}
      <div className="mt-4 inline-flex gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1">
        <button
          type="button"
          onClick={() => setTab("trips")}
          className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            tab === "trips" ? "bg-[#0B6E99] text-white" : "text-[#4B6075] hover:bg-[#F1F5F9]"
          }`}
        >
          My Trips ({trips.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("portfolio")}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            tab === "portfolio" ? "bg-[#0B6E99] text-white" : "text-[#4B6075] hover:bg-[#F1F5F9]"
          }`}
        >
          <Award className="h-3.5 w-3.5" aria-hidden="true" />
          Portfolio & Badges
        </button>
      </div>

      {tab === "portfolio" ? (
        <div className="mt-5">
          <PortfolioView trips={trips} currency={currency} wishlistCount={wishlistCount} />
        </div>
      ) : (
        <>
      {/* Slim Portfolio Summary + Search Bar on one compact row */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <div>
            <span className="text-[#4B6075]">Trips</span>
            <p className="font-display text-sm font-bold tabular-nums text-[#0F1D2B]">{trips.length}</p>
          </div>
          <div>
            <span className="text-[#4B6075]">Cities</span>
            <p className="font-display text-sm font-bold tabular-nums text-[#0F1D2B]">{totalCities}</p>
          </div>
          <div>
            <span className="text-[#4B6075]">Distance</span>
            <p className="font-display text-sm font-bold tabular-nums text-[#0F1D2B]">{formatDistance(totalKm, units)}</p>
          </div>
          <div>
            <span className="text-[#4B6075]">Planned / Budget</span>
            <p className="font-display text-sm font-bold tabular-nums text-[#0B6E99]">
              {formatMoney(totalSpentUsd, currency)} / {formatMoney(totalBudgetUsd, currency)}
            </p>
          </div>
        </div>

        <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <span className="sr-only">Search trips</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4B6075]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by trip title or city…"
            className="h-9 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] pl-9 pr-3 text-xs text-[#0F1D2B] placeholder:text-[#94A3B8] focus:border-[#0B6E99] focus:bg-white focus:outline-none"
          />
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-[#CBD5E1] bg-white px-6 py-16 text-center">
          <MapPin className="mx-auto h-8 w-8 text-[#0B6E99]" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#0F1D2B]">
            No trips match right now
          </h2>
          <p className="mt-1 text-sm text-[#4B6075]">
            Start from scratch or generate a balanced multi-city route automatically.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={onOpenCreate}
              className="min-h-[42px] cursor-pointer rounded-xl bg-[#0B6E99] px-5 text-sm font-semibold text-white hover:bg-[#085476]"
            >
              Create trip
            </button>
          </div>
        </div>
      ) : (
        <div ref={gridRef} className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((trip) => {
            const spent = getTripTotalSpentUsd(trip);
            const pct = trip.budgetUsd > 0 ? Math.min(100, Math.round((spent / trip.budgetUsd) * 100)) : 0;
            const over = spent > trip.budgetUsd;
            const days = daysBetween(trip.startDate, trip.endDate);
            const health = auditTrip(trip);
            const coverImg = trip.cities
              .map((c) => DESTINATIONS.find((d) => d.name.toLowerCase() === c.name.toLowerCase())?.image)
              .find(Boolean);

            return (
              <article
                key={trip.id}
                className="gt-trip-card gt-card-hover flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => onNavigate({ view: "trip", tripId: trip.id })}
                  className="group relative cursor-pointer overflow-hidden p-4 text-left text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
                  style={{ background: trip.coverGradient }}
                >
                  {coverImg ? (
                    <>
                      <img
                        src={coverImg}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      />
                      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0F1D2B]/85 via-[#0F1D2B]/40 to-[#0F1D2B]/35" />
                    </>
                  ) : null}
                  <div className="relative z-10 flex items-center justify-between text-xs font-medium text-white/90">
                    <span className="tabular-nums">
                      {formatShortDate(trip.startDate)} – {formatShortDate(trip.endDate)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        title={`Trip Health: ${health.label}`}
                        className="inline-flex items-center gap-0.5 rounded-full bg-white/22 px-2 py-0.5 text-[10px] font-bold tabular-nums backdrop-blur-sm"
                      >
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        {health.score}
                      </span>
                      <span className="rounded-full bg-white/20 px-2 py-0.5 tabular-nums backdrop-blur-xs">
                        {days}d
                      </span>
                    </div>
                  </div>
                  <h2 className="relative z-10 mt-3 font-display text-xl font-bold leading-snug drop-shadow-xs">
                    {trip.title}
                  </h2>
                  <p className="relative z-10 mt-1 text-xs text-white/90">
                    {trip.cities.length > 0
                      ? trip.cities.map((c) => c.name).join(" → ")
                      : "No cities added yet"}
                  </p>
                </button>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#4B6075]">
                      {trip.activities.length} activities •{" "}
                      {formatDistance(getTripRouteDistanceKm(trip), units)}
                    </span>
                    <span className={`font-semibold tabular-nums ${over ? "text-red-600" : "text-[#0F1D2B]"}`}>
                      {formatMoney(spent, currency)} / {formatMoney(trip.budgetUsd, currency)}
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                    <div
                      className={`h-full rounded-full transition-[width,background-color] duration-300 ${
                        over ? "bg-red-500" : "bg-[#0B6E99]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: "trip", tripId: trip.id })}
                        className="cursor-pointer rounded-lg bg-[#E6F3F8] px-3 py-1.5 text-xs font-semibold text-[#085476] hover:bg-[#D2EBF4]"
                      >
                        Plan
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: "budget", tripId: trip.id })}
                        aria-label={`Budget for ${trip.title}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#4B6075] hover:bg-[#F1F5F9] hover:text-[#0F1D2B]"
                      >
                        <PieChart className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: "calendar", tripId: trip.id })}
                        aria-label={`Calendar for ${trip.title}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#4B6075] hover:bg-[#F1F5F9] hover:text-[#0F1D2B]"
                      >
                        <CalendarRange className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onDuplicate(trip.id)}
                        aria-label={`Duplicate ${trip.title}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#4B6075] hover:bg-[#F1F5F9] hover:text-[#0F1D2B]"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(trip.id)}
                        aria-label={`Delete ${trip.title}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#4B6075] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
        </>
      )}

      {pasteOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Import trip from pasted text"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1D2B]/55 p-4 backdrop-blur-xs"
          onClick={() => setPasteOpen(false)}
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F1D2B]">Import Trip from Notes / WhatsApp</h2>
                <p className="mt-0.5 text-xs text-[#4B6075]">Paste lines like <code>City: Goa</code> or <code>Day 1: Beach Walk 17:00</code>.</p>
              </div>
              <button type="button" onClick={() => setPasteOpen(false)} aria-label="Close importer" className="cursor-pointer rounded p-1 hover:bg-[#F1F5F9]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              value={pasteTitle}
              onChange={(e) => setPasteTitle(e.target.value)}
              placeholder="Trip title (optional)"
              className="mt-4 h-10 w-full rounded-xl border border-[#CBD5E1] px-3 text-xs"
            />
            <textarea
              rows={6}
              value={pasteBody}
              onChange={(e) => setPasteBody(e.target.value)}
              placeholder={"City: Jaipur\nDay 1: Check-in at Johari Haveli 12:00\nDay 1: Hawa Mahal Walk 15:30\nDay 2: Amber Fort Sunrise 07:30\nDay 2: Masala Chai & Lunch 13:00"}
              className="mt-3 w-full rounded-xl border border-[#CBD5E1] p-3 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                const trip = parseTextToTrip(pasteBody, pasteTitle, authorName);
                if (!trip) return;
                onCreateImportedTrip(trip);
                setPasteOpen(false);
                setPasteBody("");
                setPasteTitle("");
              }}
              className="mt-4 h-10 w-full cursor-pointer rounded-xl bg-[#0B6E99] text-xs font-bold text-white hover:bg-[#085476]"
            >
              Parse & Create Trip
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
