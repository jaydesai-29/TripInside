import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Dices,
  Heart,
  MapPin,
  Sparkles,
  TrainFront,
  Users,
  Wallet,
} from "lucide-react";
import type { BudgetTier, CurrencyCode, Trip, TripStyle } from "../types";
import {
  generateSmartTrip,
  type DailyPace,
  type PlannerRegion,
  type TravelerPersona,
} from "../lib/planner";
import { ALL_ROUTE_HUBS } from "../lib/routeCompare";
import { CATEGORY_META, formatMoney, getTripTotalSpentUsd } from "../lib/utils";

interface PlannerViewProps {
  authorName: string;
  homeCity: string;
  currency: CurrencyCode;
  onCreated: (trip: Trip) => void;
}

const REGIONS: PlannerRegion[] = [
  "India",
  "Asia",
  "Europe",
  "Middle East",
  "Africa",
  "Americas",
  "Oceania",
  "Any",
];

const PERSONAS: Array<{ id: TravelerPersona; label: string; hint: string }> = [
  { id: "solo", label: "Solo", hint: "Agile & flexible" },
  { id: "couple", label: "Couple", hint: "Scenic & balanced" },
  { id: "friends", label: "Friends", hint: "Shared & lively" },
  { id: "family", label: "Family", hint: "Easy & comfortable" },
  { id: "seniors", label: "Seniors", hint: "Calm, zero rush" },
];

const STYLES: Array<{ id: TripStyle; label: string; desc: string }> = [
  { id: "cultural", label: "Heritage & Culture", desc: "Forts, temples, museums" },
  { id: "food", label: "Food & Cafés", desc: "Street eats & local kitchens" },
  { id: "nature", label: "Lakes & Nature", desc: "Valleys, coasts, views" },
  { id: "adventure", label: "Adventure", desc: "Passes, hikes, thrills" },
  { id: "relaxed", label: "Slow & Peaceful", desc: "Boutique, unrushed pace" },
  { id: "mixed", label: "Best-of-All Mix", desc: "Iconic balanced highlights" },
];

const PACES: Array<{ id: DailyPace; label: string; desc: string }> = [
  { id: "slow", label: "Slow & Peaceful", desc: "2 stops/day • late mornings" },
  { id: "balanced", label: "Balanced", desc: "Comfort + highlights" },
  { id: "packed", label: "Explorer", desc: "Max sights per day" },
];

const VIBE_CHIPS = [
  "Sunrise views",
  "Hidden gems",
  "Veg-friendly",
  "No early wakeups",
  "Local bazaars",
  "Photography spots",
];

const BLUEPRINT_PRESETS: Array<{
  name: string;
  region: PlannerRegion;
  style: TripStyle;
  tier: BudgetTier;
  days: number;
  pace: DailyPace;
  persona: TravelerPersona;
  gradient: string;
}> = [
  {
    name: "Royal Rajasthan",
    region: "India",
    style: "cultural",
    tier: "balanced",
    days: 5,
    pace: "balanced",
    persona: "couple",
    gradient: "linear-gradient(135deg, #0B6E99, #D97706)",
  },
  {
    name: "Peaceful Goa Reset",
    region: "India",
    style: "relaxed",
    tier: "balanced",
    days: 4,
    pace: "slow",
    persona: "friends",
    gradient: "linear-gradient(135deg, #0284C7, #0D9488)",
  },
  {
    name: "Japan Autumn Rail",
    region: "Asia",
    style: "cultural",
    tier: "comfort",
    days: 7,
    pace: "balanced",
    persona: "couple",
    gradient: "linear-gradient(135deg, #7C2D12, #0F1D2B)",
  },
  {
    name: "Europe Scenic Loop",
    region: "Europe",
    style: "mixed",
    tier: "comfort",
    days: 8,
    pace: "balanced",
    persona: "family",
    gradient: "linear-gradient(135deg, #085476, #4338CA)",
  },
];

const STEP_LABELS = [
  { num: 1 as const, label: "Where & When" },
  { num: 2 as const, label: "Vibe & Pace" },
  { num: 3 as const, label: "Comfort & Launch" },
];

export function PlannerView({
  authorName,
  homeCity,
  currency,
  onCreated,
}: PlannerViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState("");
  const [departFrom, setDepartFrom] = useState(homeCity || "Ahmedabad");
  const [region, setRegion] = useState<PlannerRegion>("India");
  const [persona, setPersona] = useState<TravelerPersona>("couple");
  const [style, setStyle] = useState<TripStyle>("cultural");
  const [pace, setPace] = useState<DailyPace>("balanced");
  const [tier, setTier] = useState<BudgetTier>("balanced");
  const [days, setDays] = useState(5);
  const [travelers, setTravelers] = useState(2);
  const [startDate, setStartDate] = useState("2027-02-20");
  const [preferences, setPreferences] = useState<string[]>(["Hidden gems"]);
  const [preferPeacefulTransit, setPreferPeacefulTransit] = useState(true);

  const togglePref = (pref: string) => {
    setPreferences((prev) =>
      prev.includes(pref) ? prev.filter((p) => p !== pref) : [...prev, pref]
    );
  };

  const applyPreset = (p: (typeof BLUEPRINT_PRESETS)[number]) => {
    setTitle("");
    setRegion(p.region);
    setStyle(p.style);
    setTier(p.tier);
    setDays(p.days);
    setPace(p.pace);
    setPersona(p.persona);
  };

  const handleSurprise = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    setTitle("");
    setRegion(pick(["India", "Asia", "Europe", "Middle East", "Africa", "Oceania"]));
    setStyle(pick(STYLES).id);
    setPersona(pick(PERSONAS).id);
    setPace(pick(PACES).id);
    setTier(pick<BudgetTier>(["backpacker", "balanced", "comfort"]));
    setDays(pick([4, 5, 6, 7, 8]));
    setPreferPeacefulTransit(Math.random() > 0.35);
  };

  const previewTrip = useMemo(
    () =>
      generateSmartTrip({
        title,
        homeCity: departFrom,
        region,
        style,
        tier,
        days,
        travelers,
        startDate,
        authorName,
        persona,
        pace,
        preferences,
        preferPeacefulTransit,
      }),
    [title, departFrom, region, style, tier, days, travelers, startDate, authorName, persona, pace, preferences, preferPeacefulTransit]
  );

  const totalEstUsd = getTripTotalSpentUsd(previewTrip);
  const perPersonUsd = totalEstUsd / Math.max(1, travelers);
  const peaceRating =
    pace === "slow" ? 94 : pace === "balanced" ? (preferPeacefulTransit ? 84 : 74) : 58;

  const breakdown = (["lodging", "transit", "sightseeing", "food", "other"] as const).map((cat) => ({
    cat,
    label: CATEGORY_META[cat].label,
    color: CATEGORY_META[cat].color,
    usd: previewTrip.activities
      .filter((a) => a.category === cat)
      .reduce((s, a) => s + a.costUsd, 0),
  }));

  const transitLeg = previewTrip.activities.find((a) => a.category === "transit");
  const sampleActs = previewTrip.activities
    .filter((a) => a.category !== "lodging" && a.category !== "transit")
    .slice(0, 3);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      setStep((s) => (s + 1) as 1 | 2 | 3);
      return;
    }
    onCreated(previewTrip);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      {/* Editorial Blueprint Studio Hero Banner */}
      <div className="ti-grain relative flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-3xl border border-[#1E3A5F] bg-gradient-to-br from-[#071524] via-[#0B2D45] to-[#085476] px-6 py-7 text-white shadow-[0_20px_48px_-24px_rgba(7,21,36,0.55)] sm:px-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full bg-amber-400/20 blur-3xl" />
        <svg viewBox="0 0 260 90" aria-hidden="true" className="pointer-events-none absolute bottom-0 right-10 hidden h-20 w-60 opacity-45 md:block">
          <path d="M 14 70 Q 130 0 246 58" fill="none" stroke="#fbbf24" strokeWidth="1.8" className="ti-arc-flow" />
          <circle cx="14" cy="70" r="3.5" fill="#38bdf8" />
          <circle cx="246" cy="58" r="3.5" fill="#fbbf24" />
        </svg>
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200 ring-1 ring-amber-300/30">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            TripInside Studio
          </span>
          <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Plan your trip in 3 easy steps
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-sky-100/90">
            Watch your live route, cost split, and recommended transit update as you choose.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSurprise}
          className="ti-btn-shine relative z-10 inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-[#C86D18] px-4.5 text-xs font-bold text-white shadow-lg shadow-amber-950/30 hover:bg-[#A8570E]"
        >
          <Dices className="h-4 w-4" aria-hidden="true" />
          Surprise me!
        </button>
      </div>

      {/* Quick Presets Row */}
      <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {BLUEPRINT_PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => applyPreset(p)}
            className="group flex cursor-pointer items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-left transition-[border-color,box-shadow,background-color,color] hover:border-[#0B6E99]/40 hover:shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <span
                className="h-7 w-7 shrink-0 rounded-lg"
                style={{ background: p.gradient }}
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-bold text-[#0F1D2B]">{p.name}</p>
                <p className="text-[11px] text-[#4B6075]">
                  {p.days}d • {p.region}
                </p>
              </div>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8] group-hover:text-[#0B6E99]" />
          </button>
        ))}
      </div>

      {/* Split-Screen: 3-Step Guided Form | Sticky Live Blueprint */}
      <form onSubmit={handleSubmit} className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-7 lg:col-span-7">
          {/* Stepper Indicator */}
          <div role="tablist" aria-label="Planner steps" className="grid grid-cols-3 gap-2 border-b border-[#E2E8F0] pb-5">
            {STEP_LABELS.map((s) => {
              const active = step === s.num;
              const done = step > s.num;
              return (
                <button
                  key={s.num}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setStep(s.num)}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-colors sm:px-3 ${
                    active
                      ? "bg-[#E6F3F8] text-[#085476]"
                      : done
                        ? "bg-emerald-50/70 text-emerald-800 hover:bg-emerald-50"
                        : "text-[#64748B] hover:bg-[#F7F9FB]"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      active
                        ? "bg-[#0B6E99] text-white"
                        : done
                          ? "bg-emerald-600 text-white"
                          : "bg-[#E2E8F0] text-[#4B6075]"
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : s.num}
                  </span>
                  <span className="truncate text-xs font-bold">{s.label}</span>
                </button>
              );
            })}
          </div>

          {/* Step Content (one calm focus at a time!) */}
          <div key={step} className="gt-view-enter flex-1 py-6 space-y-6">
            {step === 1 ? (
              <>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#4B6075]">
                    Where in the world?
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {REGIONS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRegion(r)}
                        className={`cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                          region === r
                            ? "bg-[#0B6E99] text-white shadow-2xs"
                            : "border border-[#E2E8F0] bg-[#F7F9FB] text-[#4B6075] hover:border-[#CBD5E1]"
                        }`}
                      >
                        {r === "Any" ? "Surprise me" : r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-[#0F1D2B]">
                    Starting from city
                    <input
                      type="text"
                      list="ti-planner-hubs"
                      value={departFrom}
                      onChange={(e) => setDepartFrom(e.target.value)}
                      placeholder="e.g. Ahmedabad"
                      className="mt-1.5 block h-11 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-3.5 text-sm font-medium focus:border-[#0B6E99] focus:bg-white focus:outline-none"
                    />
                  </label>
                  <label className="text-xs font-semibold text-[#0F1D2B]">
                    Start date
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="mt-1.5 block h-11 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-3.5 text-sm tabular-nums focus:border-[#0B6E99] focus:bg-white focus:outline-none"
                    />
                  </label>
                </div>
                <datalist id="ti-planner-hubs">
                  {ALL_ROUTE_HUBS.map((h) => (
                    <option key={`${h.name}-${h.country}`} value={h.name} />
                  ))}
                </datalist>

                <div className="grid gap-5 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FB] p-4 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-[#0F1D2B]">
                    <div className="flex justify-between">
                      <span>Duration</span>
                      <span className="font-bold tabular-nums text-[#0B6E99]">{days} days</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={14}
                      value={days}
                      onChange={(e) => setDays(Number(e.target.value))}
                      className="mt-2.5 w-full accent-[#0B6E99]"
                    />
                  </label>

                  <label className="text-xs font-semibold text-[#0F1D2B]">
                    <div className="flex justify-between">
                      <span>Travelers</span>
                      <span className="font-bold tabular-nums text-[#0B6E99]">{travelers}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={travelers}
                      onChange={(e) => setTravelers(Number(e.target.value))}
                      className="mt-2.5 w-full accent-[#0B6E99]"
                    />
                  </label>
                </div>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#4B6075]">
                    Who is traveling?
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {PERSONAS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPersona(p.id);
                          if (p.id === "solo") setTravelers(1);
                          else if (p.id === "couple") setTravelers(2);
                          else if (p.id === "friends" && travelers < 3) setTravelers(4);
                        }}
                        className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                          persona === p.id
                            ? "border-[#0B6E99] bg-[#E6F3F8]"
                            : "border-[#E2E8F0] bg-[#F7F9FB] hover:border-[#CBD5E1]"
                        }`}
                      >
                        <p className="text-xs font-bold text-[#0F1D2B]">{p.label}</p>
                        <p className="mt-0.5 text-[10px] text-[#4B6075]">{p.hint}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#4B6075]">
                    Main vibe
                  </p>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                    {STYLES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setStyle(s.id)}
                        className={`cursor-pointer rounded-xl border p-3.5 text-left transition-colors ${
                          style === s.id
                            ? "border-[#0B6E99] bg-[#E6F3F8] ring-1 ring-[#0B6E99]/20"
                            : "border-[#E2E8F0] bg-[#F7F9FB] hover:border-[#CBD5E1]"
                        }`}
                      >
                        <p className="text-xs font-bold text-[#0F1D2B]">{s.label}</p>
                        <p className="mt-0.5 text-[11px] text-[#4B6075]">{s.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#4B6075]">
                    Daily energy rhythm
                  </p>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                    {PACES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPace(p.id)}
                        className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                          pace === p.id
                            ? "border-[#D97706] bg-[#FEF3C7]/70"
                            : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                        }`}
                      >
                        <p className="text-xs font-bold text-[#0F1D2B]">{p.label}</p>
                        <p className="text-[11px] text-[#4B6075]">{p.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-[#0F1D2B]">
                    Custom trip title (optional)
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Auto-named if left blank"
                      className="mt-1.5 block h-11 w-full rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-3.5 text-sm focus:border-[#0B6E99] focus:bg-white focus:outline-none"
                    />
                  </label>

                  <div className="text-xs font-semibold text-[#0F1D2B]">
                    Budget tier
                    <div className="mt-1.5 grid h-11 grid-cols-3 gap-1 rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] p-1">
                      {(["backpacker", "balanced", "comfort"] as BudgetTier[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTier(t)}
                          className={`cursor-pointer rounded-lg text-xs font-bold capitalize transition-colors ${
                            tier === t ? "bg-[#0F1D2B] text-white" : "text-[#4B6075]"
                          }`}
                        >
                          {t === "backpacker" ? "Saver" : t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#4B6075]">
                    Fine-tune preferences
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {VIBE_CHIPS.map((chip) => {
                      const active = preferences.includes(chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => togglePref(chip)}
                          className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? "border-[#0F766E] bg-[#CCFBF1] text-[#0F766E]"
                              : "border-[#E2E8F0] bg-white text-[#4B6075] hover:border-[#CBD5E1]"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#0B6E99]/25 bg-[#E6F3F8]/60 px-4 py-3.5 text-xs">
                  <span className="flex items-center gap-2.5 font-semibold text-[#085476]">
                    <TrainFront className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                    Prioritize most peaceful route (trains & comfort over rushing)
                  </span>
                  <input
                    type="checkbox"
                    checked={preferPeacefulTransit}
                    onChange={(e) => setPreferPeacefulTransit(e.target.checked)}
                    className="h-4 w-4 accent-[#0B6E99]"
                  />
                </label>
              </>
            ) : null}
          </div>

          {/* Step Footer Actions */}
          <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#CBD5E1] px-4 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB] disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </button>

            {step < 3 ? (
              <button
                key="planner-next"
                type="button"
                onClick={() => setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s))}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B6E99] px-6 text-xs font-bold text-white hover:bg-[#085476]"
              >
                Next step
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                key="planner-submit"
                type="button"
                onClick={() => onCreated(previewTrip)}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#D97706] px-6 text-xs font-bold text-white shadow-sm hover:bg-[#B45309]"
              >
                Create & Open Live Map
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Sticky Live Blueprint Preview */}
        <aside className="lg:col-span-5">
          <div className="sticky top-[80px] overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-[0_24px_60px_-28px_rgba(15,29,43,0.25)]">
            <div
              className="p-5 text-white transition-[border-color,box-shadow,background-color,color] duration-300"
              style={{ background: previewTrip.coverGradient }}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-white/90">
                <span className="inline-flex items-center gap-1">
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  Live Blueprint
                </span>
                <span className="rounded-full bg-white/22 px-2.5 py-0.5 tabular-nums backdrop-blur-sm">
                  {previewTrip.cities.length} {previewTrip.cities.length === 1 ? "city" : "cities"} • {days}d
                </span>
              </div>
              <h2 className="mt-2 font-display text-2xl font-bold leading-tight">
                {previewTrip.title}
              </h2>
              <p className="mt-1 flex items-center gap-1 text-xs text-white/90">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {previewTrip.cities.map((c) => c.name).join(" → ")}
              </p>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-[#F7F9FB] p-2.5">
                  <p className="flex items-center justify-center gap-1 text-[10px] text-[#4B6075]">
                    <Wallet className="h-3 w-3 text-[#0B6E99]" /> Total
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0F1D2B]">
                    {formatMoney(totalEstUsd, currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F7F9FB] p-2.5">
                  <p className="flex items-center justify-center gap-1 text-[10px] text-[#4B6075]">
                    <Users className="h-3 w-3 text-[#0F766E]" /> / Person
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0F1D2B]">
                    {formatMoney(perPersonUsd, currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#E6F3F8] p-2.5">
                  <p className="flex items-center justify-center gap-1 text-[10px] text-[#085476]">
                    <Heart className="h-3 w-3 text-[#D97706]" /> Peace
                  </p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#085476]">
                    {peaceRating}/100
                  </p>
                </div>
              </div>

              {/* Cost Split Bar */}
              <div>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                  {breakdown.map((b) =>
                    b.usd > 0 ? (
                      <div
                        key={b.cat}
                        style={{
                          width: `${Math.max(4, (b.usd / Math.max(1, totalEstUsd)) * 100)}%`,
                          backgroundColor: b.color,
                        }}
                      />
                    ) : null
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#4B6075]">
                  {breakdown
                    .filter((b) => b.usd > 0)
                    .map((b) => (
                      <span key={b.cat} className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: b.color }} />
                        {b.label}
                      </span>
                    ))}
                </div>
              </div>

              {transitLeg ? (
                <div className="rounded-xl border border-[#0B6E99]/25 bg-[#E6F3F8]/60 px-3.5 py-2.5 text-xs">
                  <p className="font-bold text-[#085476]">Best transit: {transitLeg.title}</p>
                  <p className="mt-0.5 text-[11px] text-[#4B6075]">{transitLeg.notes}</p>
                </div>
              ) : null}

              <ul className="space-y-1.5 text-xs">
                {sampleActs.map((act) => (
                  <li key={act.id} className="flex items-center justify-between gap-2 rounded-lg bg-[#F7F9FB] px-3 py-2">
                    <span className="truncate font-medium text-[#0F1D2B]">
                      <span className="mr-1.5 tabular-nums text-[#64748B]">{act.startTime}</span>
                      {act.title}
                    </span>
                    <span className="shrink-0 tabular-nums text-[#4B6075]">
                      {act.costUsd === 0 ? "Free" : formatMoney(act.costUsd, currency)}
                    </span>
                  </li>
                ))}
              </ul>

              <button
                type="submit"
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0F1D2B] px-5 text-xs font-bold text-white hover:bg-[#1E344A]"
              >
                Create & Open Live Map
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
