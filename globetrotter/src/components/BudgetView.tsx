import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import type { ActivityCategory, AppRoute, CurrencyCode, Trip } from "../types";
import {
  CATEGORY_META,
  addDays,
  daysBetween,
  formatMoney,
  formatShortDate,
  fromUsd,
  getTripTotalSpentUsd,
  toUsd,
} from "../lib/utils";

interface BudgetViewProps {
  trip: Trip;
  currency: CurrencyCode;
  onNavigate: (route: AppRoute) => void;
  onUpdateBudgetUsd: (budgetUsd: number) => void;
}

export function BudgetView({ trip, currency, onNavigate, onUpdateBudgetUsd }: BudgetViewProps) {
  const spentUsd = getTripTotalSpentUsd(trip);
  const perPersonUsd = trip.travelers > 0 ? spentUsd / trip.travelers : spentUsd;
  const remainingUsd = trip.budgetUsd - spentUsd;
  const pct = trip.budgetUsd > 0 ? Math.min(100, Math.round((spentUsd / trip.budgetUsd) * 100)) : 0;
  const over = spentUsd > trip.budgetUsd;

  const categoryData = (Object.keys(CATEGORY_META) as ActivityCategory[])
    .map((cat) => {
      const usd = trip.activities
        .filter((a) => a.category === cat)
        .reduce((s, a) => s + a.costUsd, 0);
      return {
        name: CATEGORY_META[cat].label,
        value: fromUsd(usd, currency),
        usd,
        color: CATEGORY_META[cat].color,
      };
    })
    .filter((d) => d.usd > 0);

  const cityData = trip.cities.map((c) => {
    const usd = trip.activities
      .filter((a) => a.cityId === c.id)
      .reduce((s, a) => s + a.costUsd, 0);
    return { name: c.name, amount: fromUsd(usd, currency), fill: c.color };
  });

  // Daily spend breakdown across entire itinerary
  const dailyMap = new Map<string, number>();
  trip.cities.forEach((city) => {
    const dCount = daysBetween(city.arrivalDate, city.departureDate);
    for (let i = 0; i < dCount; i++) {
      const dateStr = addDays(city.arrivalDate, i);
      if (!dailyMap.has(dateStr)) dailyMap.set(dateStr, 0);
    }
  });
  trip.activities.forEach((act) => {
    const city = trip.cities.find((c) => c.id === act.cityId);
    if (!city) return;
    const dateStr = addDays(city.arrivalDate, Math.max(0, act.dayIndex - 1));
    dailyMap.set(dateStr, (dailyMap.get(dateStr) ?? 0) + act.costUsd);
  });
  const dailyData = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, usd]) => ({
      day: formatShortDate(date),
      spend: fromUsd(usd, currency),
    }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => onNavigate({ view: "trip", tripId: trip.id })}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#0B6E99] hover:text-[#085476]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to {trip.title}
          </button>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F1D2B] sm:text-3xl">
            Budget & expenses
          </h1>
        </div>

        <label className="text-xs font-medium text-[#4B6075]">
          Total budget ({currency})
          <input
            type="number"
            min={0}
            value={fromUsd(trip.budgetUsd, currency)}
            onChange={(e) => onUpdateBudgetUsd(Math.max(0, toUsd(Number(e.target.value) || 0, currency)))}
            className="mt-1 block h-9 w-36 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm font-semibold tabular-nums text-[#0F1D2B]"
          />
        </label>
      </div>

      {over ? (
        <div role="alert" className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          Planned expenses exceed your budget by {formatMoney(Math.abs(remainingUsd), currency)}.
        </div>
      ) : null}

      {/* Compact 4-KPI Row + Utilization Bar */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs text-[#4B6075]">Total budget</p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums text-[#0F1D2B]">
            {formatMoney(trip.budgetUsd, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs text-[#4B6075]">Estimated spend</p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums text-[#0B6E99]">
            {formatMoney(spentUsd, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs text-[#4B6075]">Per person ({trip.travelers} travelers)</p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums text-[#0F1D2B]">
            {formatMoney(perPersonUsd, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#4B6075]">{over ? "Over budget" : "Remaining"}</span>
            <span className={`font-semibold tabular-nums ${over ? "text-red-600" : "text-emerald-700"}`}>{pct}%</span>
          </div>
          <p className={`mt-1 font-display text-xl font-bold tabular-nums ${over ? "text-red-600" : "text-emerald-700"}`}>
            {formatMoney(Math.abs(remainingUsd), currency)}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div className={`h-full rounded-full transition-[width,background-color] duration-300 ${over ? "bg-red-500" : "bg-[#0B6E99]"}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {/* 3 Compact Charts Side-by-Side */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 lg:col-span-4">
          <h2 className="font-display text-sm font-bold text-[#0F1D2B]">By category ({currency})</h2>
          {categoryData.length === 0 ? (
            <p className="mt-8 text-center text-xs text-[#4B6075]">No costs recorded yet.</p>
          ) : (
            <div className="mt-2 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3} isAnimationActive={false}>
                    {categoryData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <ul className="mt-2 space-y-1 text-xs">
            {categoryData.map((c) => (
              <li key={c.name} className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[#4B6075]">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
                  {c.name}
                </span>
                <span className="font-semibold tabular-nums text-[#0F1D2B]">{formatMoney(c.usd, currency)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 lg:col-span-4">
          <h2 className="font-display text-sm font-bold text-[#0F1D2B]">By city ({currency})</h2>
          {cityData.length === 0 ? (
            <p className="mt-8 text-center text-xs text-[#4B6075]">Add cities to view breakdown.</p>
          ) : (
            <div className="mt-3 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cityData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fill: "#4B6075", fontSize: 11 }} />
                  <YAxis tick={{ fill: "#4B6075", fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {cityData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 lg:col-span-4">
          <h2 className="font-display text-sm font-bold text-[#0F1D2B]">Daily spend ({currency})</h2>
          {dailyData.length === 0 ? (
            <p className="mt-8 text-center text-xs text-[#4B6075]">Add activities to chart daily spend.</p>
          ) : (
            <div className="mt-3 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="day" tick={{ fill: "#4B6075", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#4B6075", fontSize: 10 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="spend" stroke="#0B6E99" fill="#E6F3F8" strokeWidth={2} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
