import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CloudRain,
  Heart,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wallet,
} from "lucide-react";
import type { CurrencyCode, Trip, WeatherInfo } from "../types";
import {
  applyPlanBSwaps,
  buildPlanB,
  type PlanBScenario,
} from "../lib/planBEngine";
import { fetchBulkCityWeather } from "../lib/services";
import { formatMoney } from "../lib/utils";

interface PlanBPanelProps {
  trip: Trip;
  currency: CurrencyCode;
  onApplyTrip: (updated: Trip) => void;
}

const SCENARIOS: Array<{
  id: PlanBScenario;
  label: string;
  desc: string;
  icon: typeof CloudRain;
}> = [
  { id: "weather", label: "Rain / Heat", desc: "Swap outdoor stops indoors", icon: CloudRain },
  { id: "delay", label: "Delay (+4 hrs)", desc: "Re-time late arrival Day 1", icon: Clock },
  { id: "budget", label: "Save 30%", desc: "Trim top spend smartly", icon: Wallet },
  { id: "fatigue", label: "Low Energy", desc: "Max 2 calm stops / day", icon: Heart },
];

export function PlanBPanel({ trip, currency, onApplyTrip }: PlanBPanelProps) {
  const [scenario, setScenario] = useState<PlanBScenario>("weather");
  const [weatherMap, setWeatherMap] = useState<Record<string, WeatherInfo>>({});
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [backupTrip, setBackupTrip] = useState<Trip | null>(null);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchBulkCityWeather(trip.cities).then((res) => {
      if (active) setWeatherMap(res);
    });
    return () => {
      active = false;
    };
  }, [trip.cities]);

  // Reset unchecked items when switching scenario or trip
  useEffect(() => {
    setExcludedIds(new Set());
  }, [scenario, trip.id]);

  const analysis = useMemo(
    () => buildPlanB(trip, scenario, weatherMap),
    [trip, scenario, weatherMap]
  );

  const selectedSwaps = analysis.swaps.filter((s) => !excludedIds.has(s.id));
  const selectedSavingsUsd = selectedSwaps.reduce((s, x) => s + x.savingsUsd, 0);

  const toggleSwap = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApply = () => {
    if (selectedSwaps.length === 0) return;
    setBackupTrip(trip);
    const updated = applyPlanBSwaps(trip, selectedSwaps);
    onApplyTrip(updated);
    setAppliedBanner(`Applied ${selectedSwaps.length} Plan B change(s) to "${trip.title}"`);
  };

  const handleRevert = () => {
    if (!backupTrip) return;
    onApplyTrip(backupTrip);
    setBackupTrip(null);
    setAppliedBanner("Reverted back to your original Plan A.");
  };

  const waBackupText = [
    `*Plan B Backup — ${trip.title}* (${analysis.headline})`,
    ...selectedSwaps.map((sw) =>
      sw.action === "remove"
        ? `• Skip Day ${sw.dayIndex}: ${sw.original.title}`
        : `• Day ${sw.dayIndex}: ${sw.original.title} → ${sw.replacement?.title}`
    ),
  ].join("\n");

  return (
    <div className="space-y-4">
      {/* Banner */}
      <div className="rounded-2xl border border-[#0B6E99]/25 bg-gradient-to-r from-[#0F1D2B] to-[#085476] p-5 text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 backdrop-blur-sm">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Plan B Engine • Zero OTAs Offer This
            </span>
            <h2 className="mt-2 font-display text-xl font-bold sm:text-2xl">
              When real life disrupts your trip, switch in one click.
            </h2>
            <p className="mt-1 max-w-xl text-xs text-slate-200">
              Preview realistic backup swaps for rain, heatwaves, delayed flights/trains, tight budgets, or low energy—and revert back to Plan A anytime.
            </p>
          </div>
          {backupTrip ? (
            <button
              type="button"
              onClick={handleRevert}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#0F1D2B] shadow-sm hover:bg-[#F7F9FB]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Revert to Plan A
            </button>
          ) : null}
        </div>

        {analysis.liveWeatherTrigger ? (
          <p className="mt-3 rounded-xl bg-amber-400/20 px-3 py-2 text-xs font-semibold text-amber-100 ring-1 ring-amber-300/35">
            Live weather alert: {analysis.liveWeatherTrigger}
          </p>
        ) : null}
      </div>

      {appliedBanner ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            {appliedBanner}
          </span>
          {backupTrip ? (
            <button
              type="button"
              onClick={handleRevert}
              className="cursor-pointer underline hover:text-emerald-700"
            >
              Undo (restore Plan A)
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Scenario Selector Cards */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {SCENARIOS.map((sc) => {
          const Icon = sc.icon;
          const active = scenario === sc.id;
          return (
            <button
              key={sc.id}
              type="button"
              aria-pressed={active}
              onClick={() => setScenario(sc.id)}
              className={`cursor-pointer rounded-2xl border p-3.5 text-left transition-[border-color,box-shadow,background-color,transform] ${
                active
                  ? "border-[#0B6E99] bg-[#E6F3F8] ring-1 ring-[#0B6E99]/20"
                  : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
              }`}
            >
              <span
                className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${
                  active ? "bg-[#0B6E99] text-white" : "bg-[#F1F5F9] text-[#4B6075]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="mt-2 font-display text-sm font-bold text-[#0F1D2B]">{sc.label}</p>
              <p className="text-[11px] text-[#4B6075]">{sc.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Swap Preview List */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] pb-3.5">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F1D2B]">{analysis.headline}</h3>
            <p className="text-xs text-[#4B6075]">{analysis.summary}</p>
          </div>
          {selectedSwaps.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {selectedSavingsUsd !== 0 ? (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                    selectedSavingsUsd > 0
                      ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                      : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                  }`}
                >
                  {selectedSavingsUsd > 0
                    ? `Saves ${formatMoney(selectedSavingsUsd, currency)}`
                    : `+${formatMoney(Math.abs(selectedSavingsUsd), currency)} diff`}
                </span>
              ) : null}
              <a
                href={`https://wa.me/?text=${encodeURIComponent(waBackupText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Share Plan B
              </a>
              <button
                type="button"
                onClick={handleApply}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B6E99] px-4 text-xs font-bold text-white hover:bg-[#085476]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Apply {selectedSwaps.length} Swap{selectedSwaps.length === 1 ? "" : "s"}
              </button>
            </div>
          ) : null}
        </div>

        {analysis.swaps.length === 0 ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-6 text-center text-xs font-medium text-emerald-900">
            <CheckCircle2 className="mx-auto mb-1.5 h-5 w-5 text-emerald-600" aria-hidden="true" />
            {analysis.summary}
          </div>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {analysis.swaps.map((sw) => {
              const checked = !excludedIds.has(sw.id);
              return (
                <li
                  key={sw.id}
                  className={`rounded-xl border p-3.5 text-xs transition-colors ${
                    checked ? "border-[#0B6E99]/35 bg-[#F7F9FB]" : "border-[#E2E8F0] opacity-60"
                  }`}
                >
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSwap(sw.id)}
                      className="mt-1 h-4 w-4 accent-[#0B6E99]"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#085476]">
                          {sw.cityName} • Day {sw.dayIndex} • {sw.reason}
                        </span>
                        {sw.savingsUsd > 0 ? (
                          <span className="font-bold tabular-nums text-emerald-700">
                            −{formatMoney(sw.savingsUsd, currency)}
                          </span>
                        ) : null}
                      </div>

                      <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                        <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                          <p className="text-[10px] font-bold uppercase text-[#64748B]">Plan A</p>
                          <p className="font-semibold text-[#0F1D2B] line-through decoration-red-400/70">
                            {sw.original.startTime} · {sw.original.title}
                          </p>
                        </div>
                        <ArrowRight className="mx-auto hidden h-4 w-4 text-[#0B6E99] sm:block" aria-hidden="true" />
                        <div
                          className={`rounded-lg border px-3 py-2 ${
                            sw.action === "remove"
                              ? "border-amber-200 bg-amber-50/70"
                              : "border-emerald-200 bg-emerald-50/70"
                          }`}
                        >
                          <p className="text-[10px] font-bold uppercase text-[#4B6075]">
                            {sw.action === "remove" ? "Plan B (Drop)" : sw.action === "shift" ? "Plan B (Shifted)" : "Plan B (Swap)"}
                          </p>
                          {sw.replacement ? (
                            <p className="font-semibold text-[#0F1D2B]">
                              {sw.replacement.startTime} · {sw.replacement.title}
                            </p>
                          ) : (
                            <p className="font-medium text-amber-900">
                              Free rest / buffer window
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
