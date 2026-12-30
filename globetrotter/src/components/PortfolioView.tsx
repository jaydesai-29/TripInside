import { useEffect, useState, type FormEvent } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Award, BookOpen, CalendarClock, Flame, Globe2, MapPin, Milestone, Sparkles, Stamp, Trash2, Wallet } from "lucide-react";
import type { CurrencyCode, Trip } from "../types";
import {
  daysBetween,
  formatMoney,
  formatShortDate,
  fromUsd,
  getTripTotalSpentUsd,
  haversineKm,
  uid,
} from "../lib/utils";

interface PortfolioViewProps {
  trips: Trip[];
  currency: CurrencyCode;
  wishlistCount: number;
}

interface JournalEntry {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

const STREAK_KEY = "tripinside_streak_v1";
const JOURNAL_KEY = "tripinside_journal_v1";

function updateStreak(): number {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const raw = localStorage.getItem(STREAK_KEY);
    const prev = raw ? (JSON.parse(raw) as { lastDay: string; count: number }) : null;
    if (!prev) {
      localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDay: today, count: 1 }));
      return 1;
    }
    if (prev.lastDay === today) return prev.count;
    const diff = Math.round((new Date(today).getTime() - new Date(prev.lastDay).getTime()) / 86400_000);
    const nextCount = diff === 1 ? prev.count + 1 : 1;
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDay: today, count: nextCount }));
    return nextCount;
  } catch {
    return 1;
  }
}

export function PortfolioView({ trips, currency, wishlistCount }: PortfolioViewProps) {
  const [streakDays, setStreakDays] = useState(1);
  const [journal, setJournal] = useState<JournalEntry[]>(() => {
    try {
      const raw = localStorage.getItem(JOURNAL_KEY);
      return raw ? (JSON.parse(raw) as JournalEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [jTitle, setJTitle] = useState("");
  const [jBody, setJBody] = useState("");
  const [savedLocal, setSavedLocal] = useState<string>(() => {
    try {
      return localStorage.getItem("tripinside_savings_v1") || "15000";
    } catch {
      return "15000";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("tripinside_savings_v1", savedLocal);
    } catch {
      // ignore
    }
  }, [savedLocal]);

  useEffect(() => {
    setStreakDays(updateStreak());
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(JOURNAL_KEY, JSON.stringify(journal));
    } catch {
      // ignore
    }
  }, [journal]);

  const uniqueCountries = new Set<string>();
  const uniqueCities = new Map<string, { name: string; country: string; date: string }>();
  let totalKm = 0;
  let totalSpendUsd = 0;
  let totalDays = 0;

  trips.forEach((trip) => {
    totalSpendUsd += getTripTotalSpentUsd(trip);
    totalDays += daysBetween(trip.startDate, trip.endDate);
    trip.cities.forEach((c, i) => {
      uniqueCountries.add(c.country);
      uniqueCities.set(`${c.name}|${c.country}`, { name: c.name, country: c.country, date: c.arrivalDate });
      if (i > 0) {
        const prev = trip.cities[i - 1];
        totalKm += haversineKm(prev.lat, prev.lng, c.lat, c.lng);
      }
    });
  });

  const nowMs = Date.now();
  const nextTrip = [...trips]
    .filter((t) => new Date(`${t.startDate}T00:00:00`).getTime() > nowMs)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const countdownDays = nextTrip
    ? Math.max(0, Math.ceil((new Date(`${nextTrip.startDate}T00:00:00`).getTime() - nowMs) / 86400_000))
    : null;

  const chartData = trips.map((t) => ({
    name: t.title.length > 16 ? `${t.title.slice(0, 15)}…` : t.title,
    planned: fromUsd(getTripTotalSpentUsd(t), currency),
    budget: fromUsd(t.budgetUsd, currency),
  }));

  const badges = [
    { id: "first", title: "First Blueprint", desc: "Planned at least 1 trip", unlocked: trips.length >= 1 },
    { id: "multi", title: "Route Architect", desc: "3+ cities in one journey", unlocked: trips.some((t) => t.cities.length >= 3) },
    { id: "intl", title: "Globe Crosser", desc: "2+ countries mapped", unlocked: uniqueCountries.size >= 2 },
    { id: "km1000", title: "1,000 km Explorer", desc: "1,000+ route km planned", unlocked: totalKm >= 1000 },
    { id: "dreamer", title: "Bucket Curator", desc: "Saved destinations to wishlist", unlocked: wishlistCount >= 1 },
    { id: "journal", title: "Story Keeper", desc: "Wrote a travel journal note", unlocked: journal.length >= 1 },
  ];

  const handleAddJournal = (e: FormEvent) => {
    e.preventDefault();
    if (!jTitle.trim() && !jBody.trim()) return;
    setJournal((prev) => [
      {
        id: uid("jrn"),
        title: jTitle.trim() || "Trip memory",
        body: jBody.trim(),
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    setJTitle("");
    setJBody("");
  };

  return (
    <div className="space-y-6">
      {/* Live Countdown & Planning Streak */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-2xl border border-[#0B6E99]/25 bg-gradient-to-r from-[#0F1D2B] to-[#085476] p-5 text-white">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-200">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              Next Journey Countdown
            </p>
            <p className="mt-1 font-display text-lg font-bold">
              {nextTrip ? nextTrip.title : "No upcoming dates set"}
            </p>
            <p className="text-xs text-slate-300">
              {nextTrip ? formatShortDate(nextTrip.startDate) : "Pick departure dates to start counting down."}
            </p>
          </div>
          {countdownDays !== null ? (
            <div className="text-right">
              <p className="font-display text-4xl font-bold tabular-nums text-amber-300">{countdownDays}</p>
              <p className="text-[10px] font-bold uppercase text-sky-200">days</p>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              Planning Streak
            </p>
            <p className="mt-1 font-display text-lg font-bold text-[#0F1D2B]">
              {streakDays} day{streakDays === 1 ? "" : "s"} active
            </p>
            <p className="text-xs text-[#4B6075]">Keep exploring & refining your dream atlas.</p>
          </div>
          <span className="font-display text-4xl font-bold tabular-nums text-amber-600">{streakDays}</span>
        </div>
      </div>

      {/* Portfolio KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6F3F8] text-[#0B6E99]">
            <Globe2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[#0F1D2B]">{uniqueCountries.size}</p>
          <p className="text-xs text-[#4B6075]">Countries mapped</p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <MapPin className="h-4 w-4" aria-hidden="true" />
          </span>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[#0F1D2B]">{uniqueCities.size}</p>
          <p className="text-xs text-[#4B6075]">Cities • {totalDays} travel days</p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Milestone className="h-4 w-4" aria-hidden="true" />
          </span>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[#0F1D2B]">{Math.round(totalKm).toLocaleString()}</p>
          <p className="text-xs text-[#4B6075]">Route km plotted</p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
            <Wallet className="h-4 w-4" aria-hidden="true" />
          </span>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[#0F1D2B]">{formatMoney(totalSpendUsd, currency)}</p>
          <p className="text-xs text-[#4B6075]">Total portfolio budget</p>
        </div>
      </div>

      {/* Travel Savings Goal Tracker */}
      {nextTrip ? (() => {
        const targetLocal = Math.max(1, Math.round(fromUsd(nextTrip.budgetUsd, currency)));
        const savedNum = Math.max(0, Number(savedLocal) || 0);
        const pct = Math.min(100, Math.round((savedNum / targetLocal) * 100));
        return (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#0F1D2B]">
                  Savings Goal — {nextTrip.title}
                </h2>
                <p className="text-xs text-[#4B6075]">
                  Target: {formatMoney(nextTrip.budgetUsd, currency)} • <strong className="tabular-nums text-[#085476]">{pct}% saved</strong>
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#0F1D2B]">
                Saved ({currency}):
                <input
                  type="number"
                  min={0}
                  value={savedLocal}
                  onChange={(e) => setSavedLocal(e.target.value)}
                  className="h-9 w-28 rounded-lg border border-[#CBD5E1] px-2.5 tabular-nums"
                />
              </label>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#E2E8F0]">
              <div className="h-full rounded-full bg-gradient-to-r from-[#0B6E99] to-emerald-500 transition-[width,background-color]" style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })() : null}

      {/* Virtual Passport Digital Stamps */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-center gap-2">
          <Stamp className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#0F1D2B]">Virtual Passport Stamps</h2>
        </div>
        {uniqueCities.size === 0 ? (
          <p className="mt-2 text-xs text-[#4B6075]">Add cities to any trip to collect digital passport stamps.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-3">
            {Array.from(uniqueCities.values()).map((c, idx) => (
              <div
                key={`${c.name}-${c.country}`}
                className="flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 border-dashed border-[#0B6E99]/55 bg-[#E6F3F8]/45 p-2 text-center"
                style={{ transform: `rotate(${(idx % 2 === 0 ? -1 : 1) * ((idx * 3) % 9)}deg)` }}
              >
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#085476]">{c.country.slice(0, 10)}</span>
                <span className="font-display text-xs font-bold leading-tight text-[#0F1D2B]">{c.name}</span>
                <span className="mt-0.5 font-mono text-[9px] text-[#4B6075]">{c.date.slice(0, 7)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Achievement Badges */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-amber-600" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#0F1D2B]">Travel Achievement Badges</h2>
          <span className="ml-auto rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-800">
            {badges.filter((b) => b.unlocked).length} / {badges.length} unlocked
          </span>
        </div>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`flex items-center gap-3 rounded-xl border p-3 text-xs ${
                b.unlocked
                  ? "border-amber-200 bg-amber-50/70 text-[#0F1D2B]"
                  : "border-[#E2E8F0] bg-[#F7F9FB] text-[#94A3B8]"
              }`}
            >
              <Sparkles className={`h-5 w-5 shrink-0 ${b.unlocked ? "text-amber-600" : "text-[#CBD5E1]"}`} aria-hidden="true" />
              <div>
                <p className="font-bold">{b.title}</p>
                <p className="text-[11px]">{b.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Historical Trip Cost Comparison */}
      {chartData.length > 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <h2 className="font-display text-base font-bold text-[#0F1D2B]">Historical Trip Cost Comparison</h2>
          <p className="text-xs text-[#4B6075]">Planned itinerary spend vs. target budget across all your trips ({currency}).</p>
          <div className="mt-4 h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#4B6075" }} />
                <YAxis tick={{ fontSize: 11, fill: "#4B6075" }} />
                <Tooltip />
                <Bar dataKey="budget" name="Target Budget" fill="#CBD5E1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="planned" name="Planned Cost" fill="#0B6E99" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}

      {/* Private Travel Journal / Diary */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#0F1D2B]">Private Travel Journal</h2>
        </div>
        <form onSubmit={handleAddJournal} className="mt-3 space-y-2">
          <input
            value={jTitle}
            onChange={(e) => setJTitle(e.target.value)}
            placeholder="Title (e.g. Sunset chai above Amber Fort)"
            className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs"
          />
          <textarea
            value={jBody}
            onChange={(e) => setJBody(e.target.value)}
            rows={2}
            placeholder="Write a memory, hidden café name, or tip for future you…"
            className="w-full rounded-lg border border-[#CBD5E1] p-3 text-xs"
          />
          <button type="submit" className="h-9 cursor-pointer rounded-lg bg-[#0B6E99] px-4 text-xs font-bold text-white hover:bg-[#085476]">
            Save Memory
          </button>
        </form>
        {journal.length > 0 ? (
          <ul className="mt-4 space-y-2">
            {journal.map((entry) => (
              <li key={entry.id} className="rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-[#0F1D2B]">{entry.title}</strong>
                  <span className="flex items-center gap-2 text-[10px] text-[#64748B]">
                    {new Date(entry.createdAt).toLocaleDateString()}
                    <button
                      type="button"
                      onClick={() => setJournal((p) => p.filter((x) => x.id !== entry.id))}
                      aria-label="Delete journal entry"
                      className="cursor-pointer hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                </div>
                {entry.body ? <p className="mt-1 text-[#4B6075]">{entry.body}</p> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
