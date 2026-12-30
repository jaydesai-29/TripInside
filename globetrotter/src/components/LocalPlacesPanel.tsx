import { useMemo, useState } from "react";
import { Compass, ExternalLink, MapPin, Search, Sparkles, TrainFront } from "lucide-react";
import {
  COUNTRY_LOCAL_PACKS,
  LOCAL_CATEGORIES,
  type LocalCategory,
} from "../data/localPlaces";

export function LocalPlacesPanel({
  onRoute,
}: {
  onRoute?: (from: string, to: string) => void;
}) {
  const [countryCode, setCountryCode] = useState("IN");
  const [category, setCategory] = useState<LocalCategory>("All");
  const [query, setQuery] = useState("");

  const pack =
    COUNTRY_LOCAL_PACKS.find((c) => c.countryCode === countryCode) ??
    COUNTRY_LOCAL_PACKS[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pack.places.filter((p) => {
      if (category !== "All" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.stateOrRegion.toLowerCase().includes(q) ||
        p.nearestHub.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q)
      );
    });
  }, [pack, category, query]);

  return (
    <div className="mt-5 space-y-5">
      {/* Country Spotlight Selector (scalable for future countries) */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#0B6E99] dark:text-sky-300">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Country Local Explorer · Pilot Region
            </p>
            <h2 className="mt-1 font-display text-lg font-bold text-[#0F1D2B] dark:text-white">
              {pack.flag} {pack.countryName} Local Gems
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs text-[#4B6075] dark:text-slate-300">
              {pack.summary}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {COUNTRY_LOCAL_PACKS.map((c) => {
              const active = c.countryCode === countryCode;
              return (
                <button
                  key={c.countryCode}
                  type="button"
                  onClick={() => {
                    setCountryCode(c.countryCode);
                    setCategory("All");
                    setQuery("");
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "border-[#0B6E99] bg-[#0B6E99] text-white"
                      : "border-[#CBD5E1] bg-[#F8FAFC] text-[#334155] hover:border-[#0B6E99] dark:border-white/15 dark:bg-white/5 dark:text-slate-200"
                  }`}
                >
                  <span>{c.flag}</span>
                  <span>{c.countryName}</span>
                  <span className="rounded-full bg-black/10 px-1.5 py-0.5 font-mono text-[9.5px] dark:bg-white/15">
                    {c.status === "live" ? c.places.length : "Soon"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {pack.status === "live" ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {LOCAL_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                    category === cat
                      ? "border-amber-500 bg-amber-400 text-[#061829]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#4B6075] hover:border-[#0B6E99] dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${pack.countryName} places or station code…`}
                className="h-8 w-60 rounded-lg border border-[#CBD5E1] bg-white pl-8 pr-2.5 text-xs text-[#0F1D2B] dark:border-white/15 dark:bg-[#0B141E] dark:text-white"
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Coming Soon Slot for Future Country Expansion */}
      {pack.status === "coming_soon" ? (
        <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center dark:border-white/15 dark:bg-[#0F1D2B]">
          <p className="text-3xl">{pack.flag}</p>
          <h3 className="mt-2 font-display text-lg font-bold text-[#0F1D2B] dark:text-white">
            {pack.countryName} Local Pack — Coming Next
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#4B6075] dark:text-slate-300">
            {pack.summary} Starting with India first while keeping our 110-city Global Atlas active for everyone.
          </p>
          <button
            type="button"
            onClick={() => setCountryCode("IN")}
            className="mt-4 cursor-pointer rounded-xl bg-[#0B6E99] px-4 py-2 text-xs font-bold text-white hover:bg-[#085476]"
          >
            Explore India Local Places ({COUNTRY_LOCAL_PACKS[0].places.length})
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <article
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 transition-all hover:-translate-y-0.5 hover:border-[#0B6E99]/40 hover:shadow-sm dark:border-white/10 dark:bg-[#0F1D2B]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide text-amber-900 dark:bg-amber-400/20 dark:text-amber-200">
                      {p.category}
                    </span>
                    <h3 className="mt-1.5 font-display text-base font-bold text-[#0F1D2B] dark:text-white">
                      {p.name}
                    </h3>
                    <p className="text-[11px] font-semibold text-[#0B6E99] dark:text-sky-300">
                      {p.stateOrRegion} · Best {p.bestMonths}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] px-2.5 py-1.5 text-right dark:bg-white/5">
                    <p className="font-mono text-xs font-bold tabular-nums text-[#0F1D2B] dark:text-white">
                      ₹{p.budgetPerDayInr.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[9.5px] text-[#64748B] dark:text-slate-400">per day · {p.idealDays}d</p>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#4B6075] dark:text-slate-300">
                  {p.tagline}
                </p>
                <p className="mt-2 inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
                  <TrainFront className="h-3 w-3 text-[#0B6E99]" aria-hidden="true" />
                  Nearest hub: {p.nearestHub} ({p.nearestCity})
                </p>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#F1F5F9] pt-2.5 dark:border-white/10">
                {onRoute ? (
                  <button
                    type="button"
                    onClick={() => onRoute(p.nearestCity, p.name)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0B6E99] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#085476]"
                  >
                    <TrainFront className="h-3 w-3" aria-hidden="true" />
                    Route
                  </button>
                ) : null}
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-semibold text-[#085476] hover:bg-[#F0F9FF] dark:border-white/15 dark:bg-white/5 dark:text-sky-300"
                >
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  Maps
                  <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent("ti:ask-ai", {
                        detail: {
                          prompt: `Plan a ${p.idealDays}-day budget trip to ${p.name}, ${p.stateOrRegion} (${pack.countryName}) starting from ${p.nearestCity} (${p.nearestHub} rail hub) under ₹${(p.budgetPerDayInr * p.idealDays).toLocaleString("en-IN")}/person.`,
                        },
                      })
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Ask AI
                </button>
              </div>
            </article>
          ))}
          {filtered.length === 0 ? (
            <p className="col-span-full py-10 text-center text-xs text-[#64748B]">
              No matching local spots. Try clearing the search or choosing another category.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
