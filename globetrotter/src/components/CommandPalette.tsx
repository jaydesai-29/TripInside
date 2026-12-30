import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Briefcase,
  Compass,
  Globe2,
  Map as MapIcon,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TrainFront,
  X,
} from "lucide-react";
import type { AppRoute, CurrencyCode, Trip } from "../types";
import { DESTINATIONS } from "../data/destinations";
import { CURRENCY_RATES } from "../lib/utils";

interface CommandPaletteProps {
  open: boolean;
  trips: Trip[];
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
  onCurrencyChange: (code: CurrencyCode) => void;
  onOpenCreate: () => void;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon: typeof Compass;
  action: () => void;
}

export function CommandPalette({
  open,
  trips,
  onClose,
  onNavigate,
  onCurrencyChange,
  onOpenCreate,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      inputRef.current?.focus();
    }
  }, [open]);

  const items: PaletteItem[] = useMemo(() => {
    const go = (route: AppRoute) => () => {
      onNavigate(route);
      onClose();
    };

    const base: PaletteItem[] = [
      { id: "act-plan", group: "Quick Actions", label: "Plan a new trip (3-Step Studio)", subtitle: "Live cost split & transit preview", icon: Sparkles, action: go({ view: "planner" }) },
      { id: "act-blank", group: "Quick Actions", label: "Create blank itinerary", subtitle: "Start fresh with custom dates", icon: MapIcon, action: () => { onClose(); onOpenCreate(); } },
      { id: "act-routes", group: "Quick Actions", label: "Compare Flights, Trains, UR & Buses", subtitle: "Money vs peaceful journey score", icon: TrainFront, action: go({ view: "inside", tab: "routes" }) },
      { id: "act-student", group: "Quick Actions", label: "Student & College Journey Hub", subtitle: "UR rail pass, batch split & HOD letters", icon: Sparkles, action: go({ view: "inside", tab: "student" }) },
      { id: "act-planb", group: "Quick Actions", label: "Plan B Disruption Swaps", subtitle: "Rain, heat, delay & budget rescues", icon: ShieldCheck, action: go({ view: "inside", tab: "planb" }) },
      { id: "act-radar", group: "Quick Actions", label: "Live Safety Radar & SOS", subtitle: "Emergency numbers, hospitals & weather", icon: ShieldCheck, action: go({ view: "inside", tab: "radar" }) },
      { id: "act-book", group: "Quick Actions", label: "Open Search & Book Desk", subtitle: "Flights, Hotels, Trains, PNR Vault & Web Check-In", icon: Briefcase, action: go({ view: "bookings" }) },
      { id: "act-discover", group: "Quick Actions", label: `Explore ${DESTINATIONS.length} global cities`, subtitle: "Live Open-Meteo weather & Insider Tips", icon: Compass, action: go({ view: "discover" }) },
      { id: "act-tools", group: "Quick Actions", label: "Trip Doctor, Bill Split, Safety & Visas", subtitle: "Exclusive TripInside intelligence", icon: ShieldCheck, action: go({ view: "inside", tab: "doctor" }) },
      { id: "act-ai", group: "Quick Actions", label: "Ask TripInside AI Copilot", subtitle: "Multi-model RAG travel assistant", icon: Sparkles, action: () => { onClose(); window.dispatchEvent(new CustomEvent("ti:ask-ai", { detail: { prompt: "" } })); } },
      { id: "act-settings", group: "Quick Actions", label: "Settings & Home City", icon: Settings, action: go({ view: "settings" }) },
    ];

    const tripItems: PaletteItem[] = trips.map((t) => ({
      id: `trip-${t.id}`,
      group: "My Trips",
      label: t.title,
      subtitle: `${t.cities.map((c) => c.name).join(" → ") || "No stops yet"} • ${t.travelers} travelers`,
      icon: MapIcon,
      action: go({ view: "trip", tripId: t.id }),
    }));

    const destItems: PaletteItem[] = DESTINATIONS.map((d) => ({
      id: `dest-${d.id}`,
      group: "Destinations",
      label: `${d.name}, ${d.country}`,
      subtitle: `${d.region} • Best ${d.bestSeason}`,
      icon: Globe2,
      action: go({ view: "discover" }),
    }));

    const currencyItems: PaletteItem[] = (Object.keys(CURRENCY_RATES) as CurrencyCode[]).map(
      (code) => ({
        id: `fx-${code}`,
        group: "Currency",
        label: `Switch currency to ${code} (${CURRENCY_RATES[code].symbol})`,
        subtitle: CURRENCY_RATES[code].label,
        icon: Briefcase,
        action: () => {
          onCurrencyChange(code);
          onClose();
        },
      })
    );

    const all = [...base, ...tripItems, ...destItems, ...currencyItems];
    const q = query.trim().toLowerCase();
    if (!q) return [...base.slice(0, 5), ...tripItems.slice(0, 4), ...destItems.slice(0, 4)];
    return all
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.subtitle || "").toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [query, trips, onNavigate, onClose, onCurrencyChange, onOpenCreate]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) => Math.min(items.length - 1, i + 1));
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      }
      if (e.key === "Enter" && items[activeIdx]) {
        e.preventDefault();
        items[activeIdx].action();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, items, activeIdx, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick search and commands"
      className="fixed inset-0 z-[70] flex items-start justify-center bg-[#0F1D2B]/55 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/60 bg-white/95 shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-4 py-3.5">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#0B6E99]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search trips, cities, flights, tools, or currencies…"
            className="flex-1 bg-transparent text-sm font-medium text-[#0F1D2B] placeholder:text-[#94A3B8] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick jump"
            className="cursor-pointer rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="max-h-[55vh] overflow-y-auto p-2" data-lenis-prevent>
          {items.length === 0 ? (
            <li className="px-4 py-8 text-center text-xs text-[#64748B]">
              No matching trips, cities, or commands.
            </li>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIdx;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={item.action}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      active ? "bg-[#E6F3F8] text-[#085476]" : "text-[#0F1D2B] hover:bg-[#F7F9FB]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          active ? "bg-[#0B6E99] text-white" : "bg-[#F1F5F9] text-[#4B6075]"
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold">{item.label}</p>
                        {item.subtitle ? (
                          <p className="truncate text-[11px] text-[#4B6075]">{item.subtitle}</p>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="hidden rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B] sm:inline">
                        {item.group}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F7F9FB] px-4 py-2 text-[10px] font-medium text-[#64748B]">
          <span>Use ↑ ↓ arrows to navigate • Enter to jump</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
