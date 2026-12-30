import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Droplets,
  GraduationCap,
  Info,
  Luggage,
  Phone,
  Plug,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrainFront,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import type {
  AppRoute,
  CurrencyCode,
  DistanceUnit,
  EmergencyContact,
  InsideTab,
  LuggageItem,
  PassportCode,
  SplitExpense,
  TravelDocument,
  Trip,
} from "../types";
import { RouteComparePanel } from "./RouteComparePanel";
import { PlanBPanel } from "./PlanBPanel";
import { SafetyRadarPanel } from "./SafetyRadarPanel";
import { SmartUtilitiesPanel } from "./SmartUtilitiesPanel";
import { StudentHubPanel } from "./StudentHubPanel";
import {
  buildPreviewTripFromDest,
  buildPreviewTripFromLocal,
  InsideTripPicker,
  type InsideSelection,
} from "./InsideTripPicker";
import { DESTINATIONS } from "../data/destinations";
import { COUNTRY_LOCAL_PACKS } from "../data/localPlaces";
import { parseNaturalExpense } from "../lib/freeApis";
import type { RouteCity, TransitModeOption } from "../lib/routeCompare";
import {
  PASSPORT_OPTIONS,
  getCountryGuide,
} from "../data/countryGuides";
import { auditTrip, computeSettlements } from "../lib/tripDoctor";
import {
  daysBetween,
  formatMoney,
  getTripTotalSpentUsd,
  toUsd,
  uid,
} from "../lib/utils";

interface InsideToolsViewProps {
  trips: Trip[];
  currency: CurrencyCode;
  units: DistanceUnit;
  homeCity: string;
  defaultAuthor: string;
  splitExpenses: SplitExpense[];
  documents: TravelDocument[];
  luggage: LuggageItem[];
  contacts: EmergencyContact[];
  initialTab?: InsideTab;
  initialFrom?: string;
  initialTo?: string;
  handoffNonce?: number;
  onChangeDocuments: (next: TravelDocument[]) => void;
  onChangeLuggage: (next: LuggageItem[]) => void;
  onChangeContacts: (next: EmergencyContact[]) => void;
  onAddSplitExpense: (exp: SplitExpense) => void;
  onDeleteSplitExpense: (id: string) => void;
  onPushChecklistItems: (tripId: string, labels: string[]) => void;
  onAddTransitToTrip: (
    tripId: string,
    mode: TransitModeOption,
    from: RouteCity,
    to: RouteCity,
    totalCostUsd: number
  ) => void;
  onUpdateTrip: (updated: Trip) => void;
  onNavigate: (route: AppRoute) => void;
}


export function InsideToolsView({
  trips,
  currency,
  units,
  homeCity,
  defaultAuthor,
  splitExpenses,
  documents,
  luggage,
  contacts,
  initialTab,
  initialFrom,
  initialTo,
  handoffNonce,
  onChangeDocuments,
  onChangeLuggage,
  onChangeContacts,
  onAddSplitExpense,
  onDeleteSplitExpense,
  onPushChecklistItems,
  onAddTransitToTrip,
  onUpdateTrip,
  onNavigate,
}: InsideToolsViewProps) {
  const [selection, setSelection] = useState<InsideSelection>(() =>
    trips[0]
      ? { kind: "saved", id: trips[0].id }
      : { kind: "local", id: COUNTRY_LOCAL_PACKS[0]?.places[0]?.id ?? "in-mount-abu" }
  );
  const [previewOverride, setPreviewOverride] = useState<Trip | null>(null);
  const [tab, setTab] = useState<InsideTab>(initialTab ?? "routes");
  const [corridorHandoff, setCorridorHandoff] = useState<{ from: string; to: string; nonce: number } | null>(
    initialFrom && initialTo ? { from: initialFrom, to: initialTo, nonce: handoffNonce ?? 1 } : null
  );
  const [passport, setPassport] = useState<PassportCode>("IN");

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab, handoffNonce]);

  useEffect(() => {
    if (initialFrom && initialTo) {
      setCorridorHandoff({ from: initialFrom, to: initialTo, nonce: handoffNonce ?? Date.now() });
    }
  }, [initialFrom, initialTo, handoffNonce]);
  const [copiedPhrase, setCopiedPhrase] = useState<string | null>(null);
  const [quickExpText, setQuickExpText] = useState("");

  // Split & Hidden Costs state
  const [peopleInput, setPeopleInput] = useState("");
  const [extraPeople, setExtraPeople] = useState<string[]>([]);
  const [expTitle, setExpTitle] = useState("");
  const [expPaidBy, setExpPaidBy] = useState("");
  const [expAmount, setExpAmount] = useState("");

  // Hidden-cost toggles
  const [includeVisa, setIncludeVisa] = useState(true);
  const [includeEsim, setIncludeEsim] = useState(true);
  const [includeInsurance, setIncludeInsurance] = useState(true);
  const [includeLocalTransit, setIncludeLocalTransit] = useState(true);
  const [zeroForexCard, setZeroForexCard] = useState(false);

  useEffect(() => {
    if (selection.kind === "saved" && !trips.some((t) => t.id === selection.id)) {
      if (trips[0]) setSelection({ kind: "saved", id: trips[0].id });
      else setSelection({ kind: "local", id: COUNTRY_LOCAL_PACKS[0]?.places[0]?.id ?? "in-mount-abu" });
    }
  }, [trips, selection]);

  const isPreview = selection.kind !== "saved";
  const indiaLocalList = COUNTRY_LOCAL_PACKS.find((c) => c.countryCode === "IN")?.places ?? [];
  const activeTrip: Trip | null =
    selection.kind === "saved"
      ? trips.find((t) => t.id === selection.id) ?? null
      : previewOverride && previewOverride.id === `preview-${selection.kind}-${selection.id}`
        ? previewOverride
        : selection.kind === "local"
          ? (() => {
              const p = indiaLocalList.find((x) => x.id === selection.id);
              return p ? buildPreviewTripFromLocal(p) : null;
            })()
          : (() => {
              const d = DESTINATIONS.find((x) => x.id === selection.id);
              return d ? buildPreviewTripFromDest(d) : null;
            })();

  const handleSelectInside = (next: InsideSelection) => {
    setPreviewOverride(null);
    setSelection(next);
  };

  const handleTripUpdate = (updated: Trip) => {
    if (isPreview) setPreviewOverride(updated);
    else onUpdateTrip(updated);
  };

  const uniqueCountries = activeTrip
    ? Array.from(new Set(activeTrip.cities.map((c) => c.country)))
    : [];
  const guides = uniqueCountries.map((c) => getCountryGuide(c));
  const totalDays = activeTrip
    ? daysBetween(activeTrip.startDate, activeTrip.endDate)
    : 1;

  // Participants list defaults cleanly to owner + Traveler 2..N
  const baseParticipants = activeTrip
    ? Array.from({ length: Math.min(8, Math.max(1, activeTrip.travelers)) }, (_, idx) =>
        idx === 0 ? defaultAuthor || "You" : `Traveler ${idx + 1}`
      )
    : [defaultAuthor || "You"];
  const participants = Array.from(new Set([...baseParticipants, ...extraPeople]));

  useEffect(() => {
    if (!participants.includes(expPaidBy)) {
      setExpPaidBy(participants[0] ?? "");
    }
  }, [participants, expPaidBy]);

  const tripExpenses = activeTrip
    ? splitExpenses.filter((e) => e.tripId === activeTrip.id)
    : [];
  const settlement = computeSettlements(participants, tripExpenses);

  // Hidden-cost estimator (sticker itinerary total vs true all-in door-to-door cost)
  const stickerUsd = activeTrip ? getTripTotalSpentUsd(activeTrip) : 0;
  const visaFeeTotalUsd = guides.reduce(
    (sum, g) => sum + (g.visa[passport]?.feeUsd ?? 0) * (activeTrip?.travelers ?? 1),
    0
  );
  const hasIntl = guides.some((g) => g.visa[passport]?.status !== "Domestic");
  const esimCostUsd = hasIntl ? 14 * (activeTrip?.travelers ?? 1) : 0;
  const insuranceCostUsd = hasIntl ? Math.max(12, totalDays * 2.5) * (activeTrip?.travelers ?? 1) : 0;
  const localTransitUsd = totalDays * 8 * (activeTrip?.travelers ?? 1);
  const forexMarkupUsd = hasIntl && !zeroForexCard ? stickerUsd * 0.035 : 0;

  const hiddenAddonUsd =
    (includeVisa ? visaFeeTotalUsd : 0) +
    (includeEsim ? esimCostUsd : 0) +
    (includeInsurance ? insuranceCostUsd : 0) +
    (includeLocalTransit ? localTransitUsd : 0) +
    forexMarkupUsd;
  const allInTotalUsd = stickerUsd + hiddenAddonUsd;

  const audit = activeTrip ? auditTrip(activeTrip) : null;

  // Smart packing list builder
  const baseDocs = [
    ...(hasIntl
      ? [
          "Passport (6+ months validity & blank pages)",
          "Printed visa / e-Visa & return flight copy",
          "Travel & medical insurance PDF (offline copy)",
          "Zero-markup forex card + small local cash",
        ]
      : ["Government photo ID (Aadhaar / Driving License)", "UPI + backup debit card"]),
    "Hotel confirmation PDFs saved offline",
  ];
  const smartPacking = Array.from(
    new Set([
      ...baseDocs,
      `${Math.min(10, Math.max(3, totalDays))} days of breathable outfits`,
      "Power bank (20,000 mAh) + charging cables",
      "Personal medicines + basic first-aid pouch",
      ...guides.flatMap((g) => g.packingTips),
    ])
  );

  const handleAddPerson = (e: FormEvent) => {
    e.preventDefault();
    const clean = peopleInput.trim();
    if (!clean || participants.includes(clean)) return;
    setExtraPeople((prev) => [...prev, clean]);
    setPeopleInput("");
  };

  const handleAddExpense = (e: FormEvent) => {
    e.preventDefault();
    if (!activeTrip || !expTitle.trim()) return;
    const amt = Number(expAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    onAddSplitExpense({
      id: uid("split"),
      tripId: activeTrip.id,
      title: expTitle.trim(),
      paidBy: expPaidBy || participants[0] || "You",
      amountUsd: toUsd(amt, currency),
      createdAt: new Date().toISOString(),
    });
    setExpTitle("");
    setExpAmount("");
  };

  const handleCopyPhrase = (text: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedPhrase(text);
    window.setTimeout(() => setCopiedPhrase(null), 1600);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      {/* Editorial Command Center Hero Banner */}
      <div className="ti-grain relative z-20 flex flex-wrap items-end justify-between gap-5 rounded-3xl border border-[#1E3A5F] bg-gradient-to-br from-[#071524] via-[#0B2238] to-[#085476] px-6 py-7 text-white shadow-[0_20px_48px_-24px_rgba(7,21,36,0.55)] sm:px-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
          <svg viewBox="0 0 200 200" className="absolute -right-12 -top-12 h-56 w-56 opacity-45">
            <circle cx="100" cy="100" r="36" fill="none" stroke="rgba(251,191,36,0.35)" strokeWidth="1.2" className="ti-radar-ping" />
            <circle cx="100" cy="100" r="36" fill="none" stroke="rgba(56,189,248,0.28)" strokeWidth="1.2" className="ti-radar-ping ti-radar-ping-delay" />
            <circle cx="100" cy="100" r="68" fill="none" stroke="rgba(125,211,252,0.18)" strokeWidth="1" strokeDasharray="4 4" />
          </svg>
        </div>
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200 ring-1 ring-amber-300/30">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Only on TripInside • Intelligence Suite
          </span>
          <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Inside Travel Intelligence
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-sky-100/90">
            Everything booking portals ignore after you pay: multi-modal route comparison, Plan B swaps, live OSM emergency radar, bill splitting, conflict checks &amp; passport-aware visas.
          </p>
        </div>

        <InsideTripPicker
          trips={trips}
          selection={selection}
          activeLabel={activeTrip?.title ?? "Pick a trip or city"}
          activeMeta={
            activeTrip
              ? `${activeTrip.cities.length} ${activeTrip.cities.length === 1 ? "city" : "cities"} · ${totalDays}d · ${activeTrip.travelers} pax`
              : "24 India Local + 110 Global Atlas"
          }
          onSelect={handleSelectInside}
          onPlanNew={() => onNavigate({ view: "planner" })}
        />
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="TripInside exclusive tools"
        className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1 sm:flex sm:flex-wrap"
      >
        {(
          [
            { id: "routes", label: "Routes", short: "Routes", icon: TrainFront },
            { id: "planb", label: "Plan B", short: "Plan B", icon: RefreshCw },
            { id: "student", label: "Student & College", short: "College", icon: GraduationCap },
            { id: "radar", label: "Safety Radar", short: "Radar", icon: ShieldCheck },
            { id: "utilities", label: "Utilities", short: "Utilities", icon: Smartphone },
            { id: "doctor", label: "Trip Doctor", icon: Activity },
            { id: "split", label: "Split & Costs", short: "Split", icon: Wallet },
            { id: "safety", label: "SOS & Phrases", short: "SOS", icon: ShieldAlert },
            { id: "visa", label: "Visa & Pack", short: "Visa", icon: Luggage },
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
              className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors sm:px-3.5 ${
                active
                  ? "bg-[#0B6E99] text-white"
                  : "text-[#4B6075] hover:bg-[#F1F5F9] hover:text-[#0F1D2B]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">{"short" in item ? item.short : item.label}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {!activeTrip ? (
        <div className="mt-8 rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center">
          <p className="font-display text-base font-bold text-[#0F1D2B]">Create a trip first</p>
          <p className="mt-1 text-xs text-[#4B6075]">
            TripInside tools automatically analyze your cities, schedule, countries, and budget.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ view: "planner" })}
            className="mt-4 cursor-pointer rounded-xl bg-[#0B6E99] px-5 py-2.5 text-xs font-semibold text-white"
          >
            Open Smart Planner
          </button>
        </div>
      ) : null}

      {/* TAB 0: FLIGHT / TRAIN / BUS ROUTE COMPARATOR */}
      {tab === "routes" ? (
        <div className="mt-5">
          <RouteComparePanel
            trip={activeTrip}
            homeCity={homeCity}
            currency={currency}
            units={units}
            initialFrom={corridorHandoff?.from}
            initialTo={corridorHandoff?.to}
            handoffNonce={corridorHandoff?.nonce}
            onOpenStudentHub={() => setTab("student")}
            onAddTransitToTrip={
              activeTrip && !isPreview
                ? (mode, from, to, totalCostUsd) =>
                    onAddTransitToTrip(activeTrip.id, mode, from, to, totalCostUsd)
                : undefined
            }
          />
        </div>
      ) : null}

      {/* TAB 0B: PLAN B CONTINGENCY ENGINE */}
      {activeTrip && tab === "planb" ? (
        <div className="mt-5">
          <PlanBPanel
            trip={activeTrip}
            currency={currency}
            onApplyTrip={handleTripUpdate}
          />
        </div>
      ) : null}

      {/* TAB 0C: STUDENT & COLLEGE JOURNEY HUB + UNRESERVED RAIL */}
      {tab === "student" ? (
        <div className="mt-5">
          <StudentHubPanel
            currency={currency}
            onOpenRoutes={(from, to) => {
              setCorridorHandoff({ from, to, nonce: Date.now() });
              setTab("routes");
            }}
            onOpenSafety={() => setTab("radar")}
          />
        </div>
      ) : null}

      {/* TAB 0C: LIVE SAFETY RADAR (OSM Overpass + GPS SOS + 7-Day Forecast) */}
      {tab === "radar" ? (
        <div className="mt-5">
          <SafetyRadarPanel trip={activeTrip} contacts={contacts} />
        </div>
      ) : null}

      {/* TAB 0D: UTILITIES (World Clock, Document Vault, Luggage Weight, Contacts) */}
      {tab === "utilities" ? (
        <div className="mt-5">
          <SmartUtilitiesPanel
            documents={documents}
            luggage={luggage}
            contacts={contacts}
            onChangeDocuments={onChangeDocuments}
            onChangeLuggage={onChangeLuggage}
            onChangeContacts={onChangeContacts}
          />
        </div>
      ) : null}

      {/* TAB 1: TRIP DOCTOR */}
      {activeTrip && tab === "doctor" && audit ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 lg:col-span-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#4B6075]">
              Itinerary Health Score
            </p>
            <div className="mt-3 flex items-baseline gap-2">
              <span
                className={`font-display text-5xl font-bold tabular-nums ${
                  audit.score >= 82
                    ? "text-emerald-700"
                    : audit.score >= 58
                      ? "text-amber-600"
                      : "text-red-600"
                }`}
              >
                {audit.score}
              </span>
              <span className="text-sm font-semibold text-[#4B6075]">/ 100</span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
              <div
                className={`h-full rounded-full transition-[width,background-color] duration-500 ${
                  audit.score >= 82
                    ? "bg-emerald-600"
                    : audit.score >= 58
                      ? "bg-amber-500"
                      : "bg-red-500"
                }`}
                style={{ width: `${audit.score}%` }}
              />
            </div>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#0F1D2B]">
              {audit.score >= 82 ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
              )}
              {audit.label}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#F7F9FB] p-3">
                <p className="text-[#4B6075]">Time clashes</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#0F1D2B]">
                  {audit.stats.overlaps}
                </p>
              </div>
              <div className="rounded-xl bg-[#F7F9FB] p-3">
                <p className="text-[#4B6075]">Overpacked days</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#0F1D2B]">
                  {audit.stats.overpackedDays}
                </p>
              </div>
              <div className="rounded-xl bg-[#F7F9FB] p-3">
                <p className="text-[#4B6075]">Open days</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#0F1D2B]">
                  {audit.stats.openDays}
                </p>
              </div>
              <div className="rounded-xl bg-[#F7F9FB] p-3">
                <p className="text-[#4B6075]">Missing stays</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#0F1D2B]">
                  {audit.stats.missingLodging}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(isPreview ? { view: "planner" } : { view: "trip", tripId: activeTrip.id })}
              className="mt-5 flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B6E99] text-xs font-semibold text-white hover:bg-[#085476]"
            >
              Fix in itinerary builder
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3 lg:col-span-8">
            <h2 className="font-display text-sm font-bold text-[#0F1D2B]">
              Diagnostic findings ({audit.findings.length})
            </h2>
            {audit.findings.length === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-emerald-900">
                <p className="flex items-center gap-2 font-display text-base font-bold">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                  Your itinerary is cleanly paced with zero clashes!
                </p>
                <p className="mt-1 text-xs">
                  No overlapping timings, no missing stays or transit legs, and spending sits within your target budget.
                </p>
              </div>
            ) : (
              audit.findings.map((f) => {
                const styles =
                  f.severity === "critical"
                    ? "border-red-200 bg-red-50/70 text-red-900"
                    : f.severity === "warning"
                      ? "border-amber-200 bg-amber-50/70 text-amber-900"
                      : "border-[#B7DFEE] bg-[#E6F3F8]/60 text-[#085476]";
                return (
                  <div key={f.id} className={`rounded-xl border p-4 ${styles}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold">{f.title}</p>
                        <p className="mt-0.5 text-xs opacity-90">{f.detail}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold tabular-nums">
                        −{f.deduction} pts
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 2: SPLIT BILLS & HIDDEN-COST REALITY CHECK */}
      {activeTrip && tab === "split" ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          {/* Hidden-Cost Reality Check */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-5">
            <h2 className="font-display text-base font-bold text-[#0F1D2B]">
              True All-In Cost Reality Check
            </h2>
            <p className="mt-1 text-xs text-[#4B6075]">
              OTAs show only the sticker price. Toggle real-world extras to uncover your true door-to-door budget.
            </p>

            <div className="mt-4 rounded-xl bg-[#0F1D2B] p-4 text-white">
              <div className="flex items-baseline justify-between text-xs text-slate-300">
                <span>Sticker itinerary total</span>
                <span className="tabular-nums">{formatMoney(stickerUsd, currency)}</span>
              </div>
              <div className="mt-1 flex items-baseline justify-between text-xs text-amber-300">
                <span>Hidden / extra travel costs</span>
                <span className="tabular-nums">+{formatMoney(hiddenAddonUsd, currency)}</span>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between border-t border-slate-700 pt-2.5">
                <span className="text-xs font-semibold">True all-in estimate</span>
                <span className="font-display text-2xl font-bold tabular-nums">
                  {formatMoney(allInTotalUsd, currency)}
                </span>
              </div>
              <p className="mt-1 text-right text-[11px] text-slate-300 tabular-nums">
                {formatMoney(allInTotalUsd / Math.max(1, activeTrip.travelers), currency)} / person
              </p>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              {[
                { label: "Estimated visa fees", val: visaFeeTotalUsd, checked: includeVisa, set: setIncludeVisa },
                { label: "Travel eSIM / roaming data", val: esimCostUsd, checked: includeEsim, set: setIncludeEsim },
                { label: "Medical & trip insurance", val: insuranceCostUsd, checked: includeInsurance, set: setIncludeInsurance },
                { label: "Local metro / cab buffer", val: localTransitUsd, checked: includeLocalTransit, set: setIncludeLocalTransit },
              ].map((row) => (
                <label
                  key={row.label}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E2E8F0] px-3 py-2 hover:bg-[#F7F9FB]"
                >
                  <span className="flex items-center gap-2 text-[#0F1D2B]">
                    <input
                      type="checkbox"
                      checked={row.checked}
                      onChange={(e) => row.set(e.target.checked)}
                      className="h-4 w-4 accent-[#0B6E99]"
                    />
                    {row.label}
                  </span>
                  <span className="font-semibold tabular-nums text-[#4B6075]">
                    {formatMoney(row.val, currency)}
                  </span>
                </label>
              ))}

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                <span className="flex items-center gap-2 font-medium text-emerald-900">
                  <input
                    type="checkbox"
                    checked={zeroForexCard}
                    onChange={(e) => setZeroForexCard(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Using 0% forex markup card?
                </span>
                <span className="font-bold tabular-nums text-emerald-800">
                  {zeroForexCard ? "Saved!" : `−${formatMoney(stickerUsd * 0.035, currency)}`}
                </span>
              </label>
            </div>
          </section>

          {/* Group Bill Splitter */}
          <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-1.5 font-display text-base font-bold text-[#0F1D2B]">
                  <Users className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
                  Smart Group Bill Splitter
                </h2>
                <p className="text-xs text-[#4B6075]">
                  Logs who paid what and computes the fewest possible settlement transfers.
                </p>
              </div>
            </div>

            {/* Participants */}
            <div className="flex flex-wrap items-center gap-1.5">
              {participants.map((p) => (
                <span
                  key={p}
                  className="rounded-full border border-[#E2E8F0] bg-[#F7F9FB] px-2.5 py-1 text-xs font-semibold text-[#0F1D2B]"
                >
                  {p}
                </span>
              ))}
              <form onSubmit={handleAddPerson} className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={peopleInput}
                  onChange={(e) => setPeopleInput(e.target.value)}
                  placeholder="+ Add friend"
                  className="h-7 w-28 rounded-full border border-[#CBD5E1] px-2.5 text-xs focus:border-[#0B6E99] focus:outline-none"
                />
              </form>
            </div>

            {/* Natural-Language Quick Add */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!activeTrip) return;
                const parsed = parseNaturalExpense(quickExpText, participants);
                if (!parsed) return;
                onAddSplitExpense({
                  id: uid("split"),
                  tripId: activeTrip.id,
                  title: parsed.title,
                  paidBy: parsed.paidBy,
                  amountUsd: toUsd(parsed.amount, currency),
                  createdAt: new Date().toISOString(),
                });
                setQuickExpText("");
              }}
              className="flex gap-2 rounded-xl border border-[#0B6E99]/25 bg-[#E6F3F8]/50 p-2.5"
            >
              <input
                type="text"
                value={quickExpText}
                onChange={(e) => setQuickExpText(e.target.value)}
                placeholder={`Quick add: "dinner 1200 paid by ${participants[0] ?? "Raj"}"`}
                className="h-9 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs focus:border-[#0B6E99] focus:outline-none"
              />
              <button
                type="submit"
                className="h-9 cursor-pointer rounded-lg bg-[#0B6E99] px-3.5 text-xs font-bold text-white hover:bg-[#085476]"
              >
                Parse & Add
              </button>
            </form>

            {/* Add expense */}
            <form
              onSubmit={handleAddExpense}
              className="grid gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-3 sm:grid-cols-12"
            >
              <input
                type="text"
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Shared expense (e.g. Dinner, Cab, Tickets)"
                className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs sm:col-span-5"
              />
              <select
                value={expPaidBy}
                onChange={(e) => setExpPaidBy(e.target.value)}
                className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs font-semibold text-[#0F1D2B] sm:col-span-3"
              >
                {participants.map((p) => (
                  <option key={p} value={p}>
                    Paid by {p}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                step="any"
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder={`Amt (${currency})`}
                className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs tabular-nums sm:col-span-2"
              />
              <button
                type="submit"
                className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0B6E99] px-3 text-xs font-semibold text-white hover:bg-[#085476] sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </form>

            {/* Settlement Plan */}
            <div className="rounded-xl border border-[#0B6E99]/25 bg-[#E6F3F8]/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#085476]">Minimal settlement plan</span>
                <span className="tabular-nums text-[#4B6075]">
                  Total: <strong>{formatMoney(settlement.totalUsd, currency)}</strong> ({formatMoney(settlement.sharePerPersonUsd, currency)}/person)
                </span>
              </div>
              {settlement.transfers.length === 0 ? (
                <p className="mt-2 text-xs text-[#4B6075]">
                  Everyone is settled up. Log shared expenses above to calculate who pays whom.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-1.5">
                  {settlement.transfers.map((tr, idx) => (
                    <li
                      key={`${tr.from}-${tr.to}-${idx}`}
                      className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs shadow-2xs"
                    >
                      <span>
                        <strong className="text-[#0F1D2B]">{tr.from}</strong>{" "}
                        <span className="text-[#4B6075]">pays</span>{" "}
                        <strong className="text-[#0F1D2B]">{tr.to}</strong>
                      </span>
                      <span className="font-bold tabular-nums text-[#0B6E99]">
                        {formatMoney(tr.amountUsd, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {tripExpenses.length > 0 ? (
              <ul className="divide-y divide-[#F1F5F9] text-xs">
                {tripExpenses.map((e) => (
                  <li key={e.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-semibold text-[#0F1D2B]">{e.title}</p>
                      <p className="text-[11px] text-[#4B6075]">Paid by {e.paidBy}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold tabular-nums text-[#0F1D2B]">
                        {formatMoney(e.amountUsd, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteSplitExpense(e.id)}
                        aria-label={`Delete ${e.title}`}
                        className="cursor-pointer rounded p-1 text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </div>
      ) : null}

      {/* TAB 3: SAFETY, SOS, SCAM SHIELD & PHRASES */}
      {activeTrip && tab === "safety" ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {guides.map((g) => (
            <article
              key={g.country}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F1D2B]">
                  {g.country} Pocket Safety Guide
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3F8] px-2.5 py-0.5 text-[11px] font-semibold text-[#085476]">
                  <Droplets className="h-3 w-3" aria-hidden="true" />
                  Tap water: {g.tapWater}
                </span>
              </div>

              {/* Emergency SOS Strip */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <a
                  href={`tel:${g.emergency.police}`}
                  className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900 hover:bg-red-100"
                >
                  <span className="font-medium">Police</span>
                  <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                    <Phone className="h-3 w-3" aria-hidden="true" />
                    {g.emergency.police}
                  </span>
                </a>
                <a
                  href={`tel:${g.emergency.ambulance}`}
                  className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 hover:bg-amber-100"
                >
                  <span className="font-medium">Medical</span>
                  <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                    <Phone className="h-3 w-3" aria-hidden="true" />
                    {g.emergency.ambulance}
                  </span>
                </a>
                {g.emergency.tourist ? (
                  <a
                    href={`tel:${g.emergency.tourist}`}
                    className="flex items-center justify-between rounded-xl border border-[#B7DFEE] bg-[#E6F3F8] px-3 py-2 text-xs text-[#085476] hover:bg-[#D2EBF4]"
                  >
                    <span className="font-medium">Tourist</span>
                    <span className="font-bold tabular-nums">{g.emergency.tourist}</span>
                  </a>
                ) : null}
              </div>

              {/* Essentials */}
              <div className="grid gap-2 text-xs sm:grid-cols-2">
                <div className="flex items-start gap-2 rounded-xl bg-[#F7F9FB] p-2.5">
                  <Plug className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B6E99]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#0F1D2B]">Plug & Voltage</p>
                    <p className="text-[#4B6075]">{g.plugType}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-xl bg-[#F7F9FB] p-2.5">
                  <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#0F1D2B]">Best Transit & SIM</p>
                    <p className="text-[#4B6075]">{g.transportApp}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <p className="font-bold text-[#0F1D2B]">Tipping etiquette</p>
                <p className="text-[#4B6075]">{g.tipping}</p>
                <p className="pt-1 font-bold text-[#0F1D2B]">SIM / eSIM tip</p>
                <p className="text-[#4B6075]">{g.simTip}</p>
              </div>

              {/* Scam Shield */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Local Scam-Shield Alerts
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-amber-900/90">
                  {g.scams.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>

              {/* Local Phrases */}
              <div>
                <p className="text-xs font-bold text-[#0F1D2B]">Tap to copy local phrases</p>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {g.phrases.map((ph) => {
                    const isCopied = copiedPhrase === ph.local;
                    return (
                      <button
                        key={`${g.country}-${ph.meaning}`}
                        type="button"
                        onClick={() => handleCopyPhrase(ph.local)}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F7F9FB] px-2.5 py-2 text-left text-xs hover:border-[#0B6E99]/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#0F1D2B]">{ph.local}</p>
                          <p className="truncate text-[10px] text-[#4B6075]">
                            {ph.meaning} • {ph.pronunciation}
                          </p>
                        </div>
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {/* TAB 4: PASSPORT-AWARE VISA & SMART PACKING */}
      {activeTrip && tab === "visa" ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          <section className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0F1D2B]">
                  Passport-aware visa preview
                </h2>
                <p className="text-xs text-[#4B6075]">
                  General guidance only — verify latest rules on official embassy portals before booking.
                </p>
              </div>
              <select
                value={passport}
                onChange={(e) => setPassport(e.target.value as PassportCode)}
                aria-label="Passport nationality"
                className="h-9 cursor-pointer rounded-lg border border-[#CBD5E1] bg-[#F7F9FB] px-3 text-xs font-bold text-[#0F1D2B]"
              >
                {PASSPORT_OPTIONS.map((p) => (
                  <option key={p.code} value={p.code}>
                    Passport: {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {guides.map((g) => {
                const v = g.visa[passport];
                const badgeClass =
                  v.status === "Domestic" || v.status === "Visa-free"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : v.status === "e-Visa" || v.status === "Visa on Arrival"
                      ? "bg-[#E6F3F8] text-[#085476] border-[#B7DFEE]"
                      : "bg-amber-50 text-amber-900 border-amber-200";
                return (
                  <div
                    key={g.country}
                    className="rounded-2xl border border-[#E2E8F0] bg-white p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-[#0F1D2B]">
                        {g.country}
                      </h3>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}>
                        {v.status}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#F7F9FB] p-2.5 text-xs">
                      <div>
                        <p className="text-[10px] text-[#4B6075]">Typical stay</p>
                        <p className="font-semibold text-[#0F1D2B]">{v.days}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#4B6075]">Est. fee / person</p>
                        <p className="font-bold tabular-nums text-[#0F1D2B]">
                          {v.feeUsd === 0 ? "Free" : formatMoney(v.feeUsd, currency)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-3 text-xs text-[#4B6075]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0B6E99]" aria-hidden="true" />
              <p>
                Visa rules and fees change frequently. Confirm exact document lists and processing times with the official government/embassy website or your assigned travel agent before non-refundable bookings.
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 font-display text-base font-bold text-[#0F1D2B]">
                <Luggage className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
                Smart Packing List
              </h2>
              <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#4B6075]">
                {totalDays}d • {uniqueCountries.length} {uniqueCountries.length === 1 ? "country" : "countries"}
              </span>
            </div>
            <ul className="mt-3 space-y-1.5 text-xs text-[#0F1D2B]">
              {smartPacking.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 rounded-lg bg-[#F7F9FB] px-3 py-2"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onPushChecklistItems(activeTrip.id, smartPacking)}
              className="mt-4 flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B6E99] text-xs font-semibold text-white hover:bg-[#085476]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Push all items to trip checklist
            </button>
          </section>
        </div>
      ) : null}
    </div>
  );
}
