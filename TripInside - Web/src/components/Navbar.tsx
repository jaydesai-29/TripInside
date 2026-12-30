import { useEffect, useState } from "react";
import {
  Briefcase,
  Cloud,
  Compass,
  Map as MapIcon,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  X,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import type { AppRoute, AuthUser, CurrencyCode } from "../types";
import { CURRENCY_RATES } from "../lib/utils";

interface NavbarProps {
  route: AppRoute;
  currency: CurrencyCode;
  tripCount: number;
  authUser: AuthUser | null;
  onNavigate: (route: AppRoute) => void;
  onCurrencyChange: (currency: CurrencyCode) => void;
  onOpenCommand: () => void;
  onOpenAuth: () => void;
}

const NAV_LINKS: Array<{ id: AppRoute["view"]; label: string; icon: typeof Compass }> = [
  { id: "planner", label: "Plan", icon: Sparkles },
  { id: "trips", label: "My Trips", icon: MapIcon },
  { id: "discover", label: "Discover", icon: Compass },
  { id: "inside", label: "Tools", icon: ShieldCheck },
  { id: "bookings", label: "Book", icon: Briefcase },
];

export function Navbar({
  route,
  currency,
  tripCount,
  authUser,
  onNavigate,
  onCurrencyChange,
  onOpenCommand,
  onOpenAuth,
}: NavbarProps) {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("tripinside_theme_v1") === "dark";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("tripinside_theme_v1", dark ? "dark" : "light");
    } catch {
      // ignore
    }
  }, [dark]);

  const isActive = (id: AppRoute["view"]) => {
    if (id === "trips") {
      return route.view === "trips" || route.view === "trip" || route.view === "budget" || route.view === "calendar";
    }
    return route.view === id;
  };

  const go = (next: AppRoute) => {
    onNavigate(next);
    setOpen(false);
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/60 bg-white/82 shadow-[0_6px_24px_-18px_rgba(15,29,43,0.18)] backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => go({ view: "home" })}
          className="group flex shrink-0 cursor-pointer items-center text-left transition-transform duration-200 hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99] focus-visible:ring-offset-2 rounded-lg"
        >
          <BrandLogo size={36} withWordmark />
        </button>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go({ view: item.id } as AppRoute)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99] ${
                  active
                    ? "bg-[#E6F3F8] text-[#085476]"
                    : "text-[#4B6075] hover:bg-[#F1F5F9] hover:text-[#0F1D2B]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
                {item.id === "trips" && tripCount > 0 ? (
                  <span className="ml-0.5 rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#085476] ring-1 ring-[#CBD5E1]">
                    {tripCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCommand}
            aria-label="Quick search"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F7F9FB] text-[#4B6075] transition-colors hover:border-[#0B6E99]/40 hover:text-[#085476] lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99]"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenCommand}
            aria-label="Quick search (Ctrl+K)"
            className="hidden h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F7F9FB] px-2.5 text-xs font-medium text-[#4B6075] transition-colors hover:border-[#0B6E99]/40 hover:bg-[#E6F3F8]/60 hover:text-[#085476] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99] lg:inline-flex"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Search…</span>
            <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#64748B] ring-1 ring-[#E2E8F0]">
              ⌘K
            </kbd>
          </button>

          <label className="hidden items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F7F9FB] px-2.5 py-1.5 text-xs font-medium text-[#4B6075] sm:inline-flex">
            <span className="sr-only">Display currency</span>
            <select
              value={currency}
              onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
              aria-label="Display currency"
              className="cursor-pointer rounded bg-transparent font-semibold text-[#0F1D2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99]"
            >
              {(Object.keys(CURRENCY_RATES) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {code} ({CURRENCY_RATES[code].symbol})
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onOpenAuth}
            aria-label={authUser ? `Account (${authUser.name})` : "Sign in or create account"}
            className={`hidden h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors md:inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99] ${
              authUser
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                : "border-[#0B6E99]/30 bg-[#E6F3F8] text-[#085476] hover:bg-[#D2EBF4]"
            }`}
          >
            {authUser ? <Cloud className="h-3.5 w-3.5" aria-hidden="true" /> : <User className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{authUser ? authUser.name.split(" ")[0] : "Sign In"}</span>
          </button>

          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            title={dark ? "Light mode" : "Dark mode"}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] text-[#4B6075] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F1D2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99]"
          >
            {dark ? <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={() => go({ view: "settings" })}
            aria-label="Settings"
            className={`hidden h-9 w-9 cursor-pointer items-center justify-center rounded-lg border transition-colors md:inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99] ${
              route.view === "settings"
                ? "border-[#0B6E99] bg-[#E6F3F8] text-[#085476]"
                : "border-[#E2E8F0] text-[#4B6075] hover:bg-[#F1F5F9] hover:text-[#0F1D2B]"
            }`}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] text-[#0F1D2B] hover:bg-[#F1F5F9] md:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="border-t border-[#E2E8F0] bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go({ view: item.id } as AppRoute)}
                  className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm font-medium ${
                    active ? "bg-[#E6F3F8] text-[#085476]" : "text-[#4B6075] hover:bg-[#F1F5F9]"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAuth();
              }}
              className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-[#085476] hover:bg-[#E6F3F8]"
            >
              {authUser ? <Cloud className="h-4 w-4" aria-hidden="true" /> : <User className="h-4 w-4" aria-hidden="true" />}
              <span>{authUser ? `${authUser.name} (Synced)` : "Sign In / Cloud Sync"}</span>
            </button>
            <button
              type="button"
              onClick={() => go({ view: "settings" })}
              className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-[#4B6075] hover:bg-[#F1F5F9]"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span>Settings</span>
            </button>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs text-[#4B6075]">
            <span>Currency</span>
            <select
              value={currency}
              onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
              className="min-h-[40px] rounded-lg border border-[#E2E8F0] bg-[#F7F9FB] px-3 font-semibold text-[#0F1D2B]"
            >
              {(Object.keys(CURRENCY_RATES) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {code} ({CURRENCY_RATES[code].symbol})
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : null}
    </header>
  );
}
