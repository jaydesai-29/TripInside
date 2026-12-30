import { useState } from "react";
import { Copy, Heart, Search } from "lucide-react";
import type { CurrencyCode, Trip, TripStyle } from "../types";
import { daysBetween, formatMoney, getTripTotalSpentUsd } from "../lib/utils";

interface CommunityViewProps {
  templates: Trip[];
  currency: CurrencyCode;
  onClone: (template: Trip) => void;
}

const STYLE_FILTERS: Array<{ id: "all" | TripStyle; label: string }> = [
  { id: "all", label: "All" },
  { id: "cultural", label: "Cultural" },
  { id: "nature", label: "Nature" },
  { id: "relaxed", label: "Relaxed" },
  { id: "mixed", label: "Mixed" },
  { id: "food", label: "Food" },
];

export function CommunityView({ templates, currency, onClone }: CommunityViewProps) {
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState<"all" | TripStyle>("all");

  const filtered = templates.filter((tpl) => {
    const q = query.trim().toLowerCase();
    if (style !== "all" && tpl.style !== style) return false;
    if (!q) return true;
    return (
      tpl.title.toLowerCase().includes(q) ||
      tpl.authorName.toLowerCase().includes(q) ||
      tpl.cities.some((c) => c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q))
    );
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F1D2B] sm:text-3xl">
            Community itineraries
          </h1>
          <p className="mt-0.5 text-sm text-[#4B6075]">
            Browse shared blueprints and clone any route directly into your workspace.
          </p>
        </div>

        <label className="relative min-w-[220px] sm:w-72">
          <span className="sr-only">Search community templates</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4B6075]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search destination or author…"
            className="h-9 w-full rounded-xl border border-[#CBD5E1] bg-white pl-9 pr-3 text-xs text-[#0F1D2B] focus:border-[#0B6E99] focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {STYLE_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setStyle(f.id)}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              style === f.id
                ? "bg-[#0B6E99] text-white"
                : "border border-[#E2E8F0] bg-white text-[#4B6075] hover:bg-[#F1F5F9]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((tpl) => {
          const spent = getTripTotalSpentUsd(tpl);
          return (
            <article
              key={tpl.id}
              className="gt-card-hover flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white"
            >
              <div className="p-4 text-white" style={{ background: tpl.coverGradient }}>
                <div className="flex items-center justify-between text-xs font-medium text-white/85">
                  <span>By {tpl.authorName}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 tabular-nums backdrop-blur-xs">
                    <Heart className="h-3 w-3 fill-white" aria-hidden="true" />
                    {tpl.likes}
                  </span>
                </div>
                <h2 className="mt-2 font-display text-lg font-bold">{tpl.title}</h2>
                <p className="mt-0.5 text-xs text-white/85">
                  {tpl.cities.map((c) => c.name).join(" → ")} • {daysBetween(tpl.startDate, tpl.endDate)}d
                </p>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="text-xs leading-relaxed text-[#4B6075]">{tpl.description}</p>
                <div className="mt-auto flex items-center justify-between border-t border-[#E2E8F0] pt-3 mt-4">
                  <span className="text-xs font-semibold tabular-nums text-[#0F1D2B]">
                    Est. {formatMoney(spent, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onClone(tpl)}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#0B6E99] px-3 text-xs font-semibold text-white hover:bg-[#085476]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Clone trip
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
