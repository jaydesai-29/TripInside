import { Copy } from "lucide-react";
import type { CurrencyCode, DistanceUnit, Trip } from "../types";
import { CATEGORY_META, decodeShareTrip, formatMoney, formatShortDate } from "../lib/utils";
import { RouteMap } from "./RouteMap";

interface SharedTripViewProps {
  encoded: string;
  currency: CurrencyCode;
  units: DistanceUnit;
  onClone: (trip: Trip) => void;
  onGoHome: () => void;
}

export function SharedTripView({ encoded, currency, units, onClone, onGoHome }: SharedTripViewProps) {
  const trip = decodeShareTrip(encoded);

  if (!trip) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#0F1D2B]">Share link expired or invalid</h1>
        <p className="mt-2 text-sm text-[#4B6075]">
          This itinerary link could not be decoded. Ask the trip owner for a fresh link.
        </p>
        <button
          type="button"
          onClick={onGoHome}
          className="mt-6 min-h-[44px] cursor-pointer rounded-xl bg-[#0B6E99] px-5 text-sm font-semibold text-white"
        >
          Go to TripInside
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl p-8 text-white" style={{ background: trip.coverGradient }}>
        <div>
          <p className="text-xs font-semibold text-white/85">Shared itinerary • Read-only view</p>
          <h1 className="mt-2 font-display text-3xl font-bold">{trip.title}</h1>
          <p className="mt-1 text-sm text-white/90">
            {formatShortDate(trip.startDate)} – {formatShortDate(trip.endDate)} • {trip.cities.map((c) => c.name).join(" → ")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onClone(trip)}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-[#0F1D2B] shadow-sm hover:bg-[#F7F9FB]"
        >
          <Copy className="h-4 w-4" aria-hidden="true" />
          Clone to my trips
        </button>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {trip.cities.map((city, idx) => {
            const acts = trip.activities.filter((a) => a.cityId === city.id);
            return (
              <section key={city.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: city.color }}
                  >
                    {idx + 1}
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0F1D2B]">{city.name}</h2>
                    <p className="text-xs text-[#4B6075]">
                      {formatShortDate(city.arrivalDate)} – {formatShortDate(city.departureDate)}
                    </p>
                  </div>
                </div>
                <ul className="mt-4 space-y-2 text-sm">
                  {acts.map((a) => {
                    const meta = CATEGORY_META[a.category];
                    return (
                      <li key={a.id} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] px-3.5 py-2.5">
                        <div>
                          <p className="font-semibold text-[#0F1D2B]">{a.title}</p>
                          <p className="text-xs text-[#4B6075]">
                            Day {a.dayIndex} • {a.startTime}–{a.endTime} • {meta.label}
                          </p>
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-[#0F1D2B]">
                          {a.costUsd === 0 ? "Free" : formatMoney(a.costUsd, currency)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>

        <aside className="lg:col-span-5">
          <RouteMap
            cities={trip.cities}
            activeCityId={trip.cities[0]?.id ?? null}
            units={units}
            onSelectCity={() => undefined}
            heightClass="h-[420px]"
          />
        </aside>
      </div>
    </div>
  );
}
