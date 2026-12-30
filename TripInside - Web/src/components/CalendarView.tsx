import { ArrowLeft } from "lucide-react";
import type { AppRoute, CurrencyCode, Trip } from "../types";
import { CATEGORY_META, addDays, daysBetween, formatMoney, formatShortDate } from "../lib/utils";

interface CalendarViewProps {
  trip: Trip;
  currency: CurrencyCode;
  onNavigate: (route: AppRoute) => void;
}

export function CalendarView({ trip, currency, onNavigate }: CalendarViewProps) {
  const columns = trip.cities.flatMap((city) => {
    const count = daysBetween(city.arrivalDate, city.departureDate);
    return Array.from({ length: count }, (_, idx) => ({
      key: `${city.id}-${idx + 1}`,
      city,
      dayIndex: idx + 1,
      date: addDays(city.arrivalDate, idx),
      activities: trip.activities
        .filter((a) => a.cityId === city.id && a.dayIndex === idx + 1)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    }));
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => onNavigate({ view: "trip", tripId: trip.id })}
        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#0B6E99] hover:text-[#085476]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to {trip.title}
      </button>

      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0F1D2B]">
        Visual timeline & calendar
      </h1>
      <p className="mt-1 text-sm text-[#4B6075]">
        Chronological overview across every city stop and day of your journey.
      </p>

      {columns.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center text-sm text-[#4B6075]">
          No days scheduled yet—add city stops inside the itinerary builder.
        </div>
      ) : (
        <div className="mt-7 grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {columns.map((col, idx) => (
            <section
              key={col.key}
              className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white"
            >
              <div
                className="px-4 py-3 text-white"
                style={{ backgroundColor: col.city.color }}
              >
                <div className="flex items-center justify-between text-xs font-medium text-white/85">
                  <span>Trip Day {idx + 1}</span>
                  <span className="tabular-nums">{formatShortDate(col.date)}</span>
                </div>
                <p className="mt-0.5 font-display text-base font-bold">{col.city.name}</p>
              </div>

              <div className="flex-1 space-y-2 p-3.5">
                {col.activities.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#94A3B8]">Free exploration day</p>
                ) : (
                  col.activities.map((a) => {
                    const meta = CATEGORY_META[a.category];
                    return (
                      <div
                        key={a.id}
                        className="rounded-xl border p-2.5 text-xs"
                        style={{
                          backgroundColor: meta.bg,
                          borderColor: meta.border,
                        }}
                      >
                        <div className="flex items-center justify-between text-[10px] font-semibold" style={{ color: meta.color }}>
                          <span className="tabular-nums">{a.startTime}</span>
                          <span>{meta.label}</span>
                        </div>
                        <p className="mt-1 font-semibold text-[#0F1D2B]">{a.title}</p>
                        <p className="mt-0.5 text-[11px] tabular-nums text-[#4B6075]">
                          {a.costUsd === 0 ? "Free" : formatMoney(a.costUsd, currency)}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
