import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  CloudSun,
  Globe2,
  Minus,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Star,
  TrainFront,
  Wallet,
} from "lucide-react";
import type { AppRoute, CurrencyCode, DistanceUnit, Trip, WeatherInfo } from "../types";
import { SearchHubWidget } from "./SearchHubWidget";
import { HeroReel } from "./HeroReel";
import { Ascii } from "ascii.rest/react";
import * as earth from "ascii.rest/pieces/earth";
import { NumberTicker } from "./magicui/NumberTicker";
import { BorderBeam } from "./magicui/BorderBeam";
import { TaglineReveal } from "./TaglineReveal";
import { GlassCard } from "@/components/liquid-glass/glass-card";
import { GlassBadge } from "@/components/liquid-glass/glass-badge";
import SpotlightCard from "./reactbits/SpotlightCard";
import BorderGlow from "./reactbits/BorderGlow";
import ClickSpark from "./reactbits/ClickSpark";
import LightRays from "./reactbits/LightRays";
import Topography from "./reactbits/Topography";
import CurvedLoop from "./reactbits/CurvedLoop";
import { DESTINATIONS } from "../data/destinations";
import { compareTransitModes, findKnownCity, formatDuration } from "../lib/routeCompare";
import { fetchBulkCityWeather } from "../lib/services";
import {
  daysBetween,
  formatDistance,
  formatMoney,
  getTripRouteDistanceKm,
  getTripTotalSpentUsd,
  isReducedMotionPreferred,
} from "../lib/utils";

interface HomeViewProps {
  trips: Trip[];
  homeCity: string;
  currency: CurrencyCode;
  units: DistanceUnit;
  onNavigate: (route: AppRoute) => void;
  onOpenCreate: () => void;
}

const WORKFLOW_STEPS = [
  {
    step: "01",
    icon: Sparkles,
    title: "Build your blueprint",
    desc: "Pick your vibe, pace, and days in a calm 3-step studio with live cost previews.",
    action: "Start planning",
    route: { view: "planner" } as AppRoute,
  },
  {
    step: "02",
    icon: TrainFront,
    title: "Pick the best route",
    desc: "Compare flights, trains, buses & road by money vs peaceful journey, then add straight to your trip.",
    action: "Compare routes",
    route: { view: "inside", tab: "routes" } as AppRoute,
  },
  {
    step: "03",
    icon: Wallet,
    title: "Book & split cleanly",
    desc: "Search official portals with zero hidden markup, split group bills & save PNRs in one vault.",
    action: "Open booking desk",
    route: { view: "bookings" } as AppRoute,
  },
  {
    step: "04",
    icon: ShieldCheck,
    title: "Travel safely prepared",
    desc: "Plan B swaps, Trip Doctor clash alerts, SOS hospitals, visas & smart packing lists.",
    action: "View safety tools",
    route: { view: "inside", tab: "radar" } as AppRoute,
  },
];

const CURIOSITY_CORRIDORS: Array<{ from: string; to: string; hook: string }> = [
  { from: "Tokyo", to: "Kyoto", hook: "Bullet train vs flight — wait, who really wins?" },
  { from: "Mumbai", to: "Goa", hook: "Coastal rail vs night bus vs highway traffic" },
  { from: "Jaipur", to: "Udaipur", hook: "Royal Rajasthan — train or scenic drive?" },
  { from: "Ahmedabad", to: "Lucknow", hook: "Overnight sleeper vs quick flight?" },
  { from: "Delhi", to: "Varanasi", hook: "Heritage rail showdown vs morning hop" },
  { from: "Paris", to: "Rome", hook: "Scenic Euro rail vs budget flight" },
  { from: "Bangkok", to: "Chiang Mai", hook: "Night sleeper train or morning hop north?" },
  { from: "Mumbai", to: "Bengaluru", hook: "Sleeper train, bus, or air on a budget?" },
];

const MARQUEE_ROUTES = [
  "Pick Your Corridor",
  "Jaipur · Rajasthan",
  "Udaipur · Lake Pichola",
  "Goa · Arabian Sea",
  "Leh-Ladakh · Himalayas",
  "Tokyo & Kyoto · Japan",
  "Paris · France",
  "Dubai · UAE",
  "Ubud & Bali",
  "Cape Town",
  "Sydney",
  "Istanbul",
];

const TRUST_ITEMS = [
  "Live ECB FX Rates",
  "Open-Meteo Weather",
  "OSRM Highway Routing",
  "OSM Emergency Radar",
  "Firebase Auth",
  "Zero Hidden Markup",
];

const LANDING_FAQ = [
  {
    q: "Is TripInside free to use?",
    a: "Yes. Planning, route comparison, bill splitting, Plan B swaps, and safety guides are free with no booking markup.",
  },
  {
    q: "Where do flights, hotels, and trains get booked?",
    a: "Directly on official partner portals including Skyscanner, Booking.com, Agoda, Airbnb, redBus, and Rome2rio at their verified rates.",
  },
  {
    q: "Does Plan B overwrite my original itinerary?",
    a: "No. Plan B saves a backup snapshot first so you can preview every swap and undo back to Plan A in one click.",
  },
  {
    q: "Does the Android app work offline?",
    a: "Yes. All 110 destination guides, photos, 19 country safety guides, your itineraries, and your PNR vault stay available offline and queue changes until you reconnect.",
  },
  {
    q: "How does currency conversion stay accurate?",
    a: "Displayed totals sync live exchange rates from the European Central Bank via Frankfurter whenever you are online.",
  },
  {
    q: "Are my bookings or API keys stored inside the app?",
    a: "No server secrets ship in the web frontend or Android app. Live AI and OTP verification run strictly through the backend server.",
  },
];

export function HomeView({ trips, homeCity, currency, units, onNavigate, onOpenCreate }: HomeViewProps) {
  const heroRef = useRef<HTMLDivElement | null>(null);
  const bgParallaxRef = useRef<HTMLDivElement | null>(null);
  const [weatherMap, setWeatherMap] = useState<Record<string, WeatherInfo>>({});
  const [corridorIdx, setCorridorIdx] = useState(() => new Date().getDate() % CURIOSITY_CORRIDORS.length);
  const [corridorFlipped, setCorridorFlipped] = useState(false);
  const featured = trips[0];

  const activeCorridor = CURIOSITY_CORRIDORS[corridorIdx];
  const corrFromName = corridorFlipped ? activeCorridor.to : activeCorridor.from;
  const corrToName = corridorFlipped ? activeCorridor.from : activeCorridor.to;
  const corrFrom = findKnownCity(corrFromName);
  const corrTo = findKnownCity(corrToName);
  const corrPreview =
    corrFrom && corrTo
      ? compareTransitModes(corrFrom, corrTo, "2027-01-20", "balanced")
      : null;

  const shuffleCorridor = () => {
    setCorridorFlipped(false);
    setCorridorIdx((prev) => {
      if (CURIOSITY_CORRIDORS.length <= 1) return prev;
      let next = prev;
      while (next === prev) next = Math.floor(Math.random() * CURIOSITY_CORRIDORS.length);
      return next;
    });
  };

  // Showcase all 7 bespoke editorial photography cards
  const photoDests = DESTINATIONS.filter((d) => Boolean(d.image)).slice(0, 7);

  useEffect(() => {
    let active = true;
    void fetchBulkCityWeather(photoDests).then((res) => {
      if (active) setWeatherMap(res);
    });
    return () => {
      active = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!heroRef.current || isReducedMotionPreferred()) return;
    const ctx = gsap.context(() => {
      gsap.from(".gt-hero-item", {
        y: 20,
        opacity: 0,
        duration: 0.65,
        stagger: 0.06,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });
      gsap.from(".gt-reveal-card", {
        y: 14,
        opacity: 0,
        duration: 0.5,
        delay: 0.12,
        stagger: 0.05,
        ease: "power2.out",
        clearProps: "transform,opacity",
      });
      if (bgParallaxRef.current) {
        gsap.to(bgParallaxRef.current, {
          yPercent: 12,
          ease: "none",
          scrollTrigger: {
            trigger: ".ti-hero-stage",
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });
      }
      gsap.to(".ti-hero-copy-plane", {
        yPercent: -5,
        ease: "none",
        scrollTrigger: {
          trigger: ".ti-hero-stage",
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });
      gsap.to(".ti-hero-subject-plane", {
        yPercent: -9,
        ease: "none",
        scrollTrigger: {
          trigger: ".ti-hero-stage",
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });
      // Smooth scroll-choreographed reveals for every section below the fold
      gsap.utils.toArray<HTMLElement>(".ti-scroll-section").forEach((sec) => {
        gsap.from(sec, {
          y: 28,
          opacity: 0,
          duration: 0.72,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: sec,
            start: "top 86%",
            once: true,
          },
        });
      });
    }, heroRef);
    return () => ctx.revert();
  }, []);

  return (
    <ClickSpark
      sparkColor={["#A8570E", "#0B6E99", "#fbbf24"]}
      sparkCount={7}
      sparkSize={11}
      sparkRadius={26}
      duration={360}
      layer="front"
    >
    <div ref={heroRef} className="pb-16">
      {/* 1. Full-Bleed Cinematic Multi-Scene Aerial Hero Reel + Volumetric WebGL LightRays */}
      <section className="ti-hero-stage relative overflow-hidden bg-[#0F1D2B]">
        <HeroReel wrapperRef={bgParallaxRef} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] mix-blend-screen opacity-75"
        >
          <LightRays
            raysOrigin="top-right"
            raysColor="#ffd68a"
            raysSpeed={0.65}
            lightSpread={1.1}
            rayLength={1.85}
            rayDensity={0.9}
            intensity={0.55}
            glow={0.45}
            haze={0.3}
            followMouse
            mouseInfluence={0.14}
            opacity={0.6}
            maxDevicePixelRatio={1.25}
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#071524]/88 via-[#071524]/42 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-32 bg-gradient-to-t from-[#F7F9FB] via-[#F7F9FB]/24 to-transparent"
        />

        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-8 px-4 pt-10 pb-28 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:pt-16 lg:pb-32">
          <div className="ti-hero-copy-plane lg:col-span-7">
            <h1 className="gt-hero-item max-w-[680px] font-display text-[2.25rem] font-bold leading-[1.06] tracking-[-0.025em] text-white drop-shadow-[0_2px_16px_rgba(7,21,36,0.5)] sm:text-5xl lg:text-[3.75rem]">
              Plan every city and route
              <br />
              Track every rupee in one place
            </h1>
            <p className="gt-hero-item mt-4 max-w-[680px] text-sm leading-relaxed text-slate-100/92 sm:text-lg">
              Build your trip in three simple steps, compare flights, trains &amp; buses, swap outdoor stops with Plan B, and stay covered with live SOS hospitals &amp; bill splitting.
            </p>

            <div className="gt-hero-item mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate({ view: "planner" })}
                className="ti-btn-shine inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl bg-[#D97706] px-6 text-sm font-bold text-white shadow-[0_12px_28px_-10px_rgba(200,109,24,0.65)] transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-[#B45309] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B141E]"
              >
                Plan my trip
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: "discover", tab: "globe" })}
                className="ti-glass-dark inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
              >
                <Globe2 className="h-4 w-4 text-sky-300" aria-hidden="true" />
                Open 3D Earth
              </button>
              <button
                type="button"
                onClick={onOpenCreate}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-200 underline-offset-4 transition-colors hover:text-white hover:underline"
              >
                + Blank itinerary
              </button>
            </div>

            <div className="gt-hero-item mt-5 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-medium text-slate-300/85">Trending</span>
              {["Jaipur", "Leh-Ladakh", "Tokyo", "Ubud & Bali", "Dubai"].map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => onNavigate({ view: "discover", tab: "explore" })}
                  className="cursor-pointer rounded-full border border-white/18 bg-white/10 px-2.5 py-0.5 font-medium text-white/95 backdrop-blur-sm transition-colors hover:border-amber-300/50 hover:bg-amber-400/20"
                >
                  {city}
                </button>
              ))}
            </div>
          </div>

          {/* Floating Real WebGL2 Liquid-Glass Active Trip Card over live HeroReel */}
          <div className="ti-hero-subject-plane gt-hero-item relative lg:col-span-5">
            {featured ? (
              <GlassCard
                live
                surface="frosted"
                tintAmount="clear"
                className="overflow-hidden rounded-3xl p-0"
              >
                <div
                  className="relative overflow-hidden p-5 text-white"
                  style={{ background: featured.coverGradient }}
                >
                  <img
                    src="/images/dest-udaipur.jpg"
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full object-cover opacity-60"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#071524]/88 via-[#071524]/38 to-[#071524]/30"
                  />
                  <div className="relative z-10">
                    <div className="flex items-center justify-between text-xs font-semibold text-white/95">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-black/28 px-2.5 py-0.5 backdrop-blur-sm">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
                        {featured.coverLabel}
                      </span>
                      <span className="rounded-full bg-white/22 px-2.5 py-0.5 tabular-nums backdrop-blur-sm">
                        {daysBetween(featured.startDate, featured.endDate)} days
                      </span>
                    </div>
                    <h2 className="mt-3 font-display text-2xl font-bold tracking-tight drop-shadow-xs">
                      {featured.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-white/90">{featured.subtitle}</p>

                    {/* Animated mini geodesic route graphic */}
                    <svg
                      viewBox="0 0 320 42"
                      aria-hidden="true"
                      className="mt-3 h-10 w-full overflow-visible"
                    >
                      <defs>
                        <linearGradient id="ti-hero-arc" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#7dd3fc" />
                          <stop offset="50%" stopColor="#fbbf24" />
                          <stop offset="100%" stopColor="#fde68a" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M 18 30 Q 160 -6 302 26"
                        fill="none"
                        stroke="rgba(255,255,255,0.22)"
                        strokeWidth="1.5"
                      />
                      <path
                        d="M 18 30 Q 160 -6 302 26"
                        fill="none"
                        stroke="url(#ti-hero-arc)"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        className="ti-arc-flow"
                      />
                      <circle cx="18" cy="30" r="4" fill="#38bdf8" stroke="#fff" strokeWidth="1.5" />
                      <circle cx="302" cy="26" r="4" fill="#f59e0b" stroke="#fff" strokeWidth="1.5" />
                      <text x="26" y="41" fill="rgba(255,255,255,0.9)" fontSize="9.5" fontWeight="600">
                        {featured.cities[0]?.name ?? "Start"}
                      </text>
                      <text
                        x="294"
                        y="39"
                        textAnchor="end"
                        fill="rgba(255,255,255,0.9)"
                        fontSize="9.5"
                        fontWeight="600"
                      >
                        {featured.cities[featured.cities.length - 1]?.name ?? "Destination"}
                      </text>
                    </svg>
                  </div>
                </div>

                <div className="space-y-4 p-4">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-[#F7F9FB]/85 py-2 dark:bg-white/10">
                      <p className="text-[11px] text-[#4B6075] dark:text-[#CBD5E1]">Estimated</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0F1D2B] dark:text-white">
                        {formatMoney(getTripTotalSpentUsd(featured), currency)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F7F9FB]/85 py-2 dark:bg-white/10">
                      <p className="text-[11px] text-[#4B6075] dark:text-[#CBD5E1]">Distance</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0F1D2B] dark:text-white">
                        {formatDistance(getTripRouteDistanceKm(featured), units)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F7F9FB]/85 py-2 dark:bg-white/10">
                      <p className="text-[11px] text-[#4B6075] dark:text-[#CBD5E1]">Stops</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0F1D2B] dark:text-white">
                        {featured.cities.length}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate({ view: "trip", tripId: featured.id })}
                    className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0F1D2B] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E344A]"
                  >
                    Continue planning
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </GlassCard>
            ) : null}
          </div>
        </div>
      </section>

      {/* 2. Quick Booking Search Bar + Live Trust Strip */}
      <section className="relative z-20 mx-auto -mt-10 max-w-7xl px-4 sm:px-6 lg:px-8">
        <SearchHubWidget
          compact
          defaultFrom={homeCity || "Ahmedabad"}
          defaultTo="Lucknow"
          defaultDate="2027-01-20"
          currency={currency}
          onCompareRoutes={() => onNavigate({ view: "inside", tab: "routes" })}
          onOpenPackages={() => onNavigate({ view: "community" })}
        />

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] font-semibold text-[#4B6075]">
          {TRUST_ITEMS.map((label) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              {label}
            </span>
          ))}
        </div>
      </section>

      {/* 3. Simple Guided 4-Step Workflow */}
      <section className="ti-scroll-section mx-auto max-w-7xl px-4 pt-12 pb-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F1D2B] sm:text-3xl">
              From idea to safe arrival in 4 calm steps
            </h2>
          </div>
          <p className="text-xs text-[#4B6075]">No cluttered tabs. Everything connects to one trip.</p>
        </div>

        <div className="relative mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-10 right-10 top-10 hidden h-px bg-gradient-to-r from-[#0B6E99]/10 via-[#0B6E99]/35 to-[#C86D18]/30 lg:block"
          />
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <SpotlightCard
                key={item.step}
                theme="light"
                spotlightColor="#0b6e99"
                intensity={0.18}
                borderGlow={0.55}
                spotlightSize={220}
                className="gt-reveal-card ti-rb-spotlight !rounded-2xl !p-0"
              >
                <button
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className="group relative z-10 flex h-full w-full cursor-pointer flex-col p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0B6E99] rounded-2xl"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F3F8] text-[#0B6E99]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-display text-xl font-bold tabular-nums text-[#CBD5E1] transition-colors group-hover:text-[#0B6E99]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-[#0F1D2B]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 flex-1 text-xs leading-relaxed text-[#4B6075]">
                    {item.desc}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#0B6E99] transition-transform group-hover:translate-x-0.5">
                    {item.action}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              </SpotlightCard>
            );
          })}
        </div>
      </section>

      {/* 4. Signature Bento Feature Showcase — What Zero OTAs Offer */}
      <section className="ti-scroll-section mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F1D2B] sm:text-3xl">
              Three superpowers booking sites leave out
            </h2>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Card A: Plan B Engine (wide) wrapped in react-bits BorderGlow */}
          <BorderGlow
            className="lg:col-span-6"
            backgroundColor="#0b2840"
            borderRadius={24}
            glowColor="32 90 60"
            colors={["#fbbf24", "#0ea5e9", "#c86d18"]}
            glowIntensity={0.85}
          >
          <button
            type="button"
            onClick={() => onNavigate({ view: "inside", tab: "planb" })}
            className="ti-card-sheen group relative flex h-full w-full cursor-pointer flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1B2A] via-[#0B3B56] to-[#085476] p-6 text-left text-white transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <div className="relative z-10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 backdrop-blur-sm">
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Plan B contingency engine
                </span>
                {["Rain", "40°C Heat", "+4h Delay"].map((tag) => (
                  <span key={tag} className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold text-sky-100/90 ring-1 ring-white/12">
                    {tag}
                  </span>
                ))}
              </div>
              <h3 className="mt-3.5 font-display text-2xl font-bold leading-snug">
                Rain, heatwave, or 4-hour flight delay? Switch in one click.
              </h3>
              <p className="mt-1.5 max-w-md text-xs text-slate-200/95">
                Automatically swaps outdoor stops for covered museums, cafés &amp; workshops, with one-click Undo back to Plan A.
              </p>
            </div>
            <div className="relative z-10 mt-5 grid gap-2 rounded-lg bg-white/10 p-3 text-xs ring-1 ring-white/12 backdrop-blur-sm sm:grid-cols-[1fr_auto_1fr] sm:items-center">
              <div className="rounded-lg bg-black/30 px-3 py-2">
                <span className="text-[11px] font-semibold text-red-300">Plan A · Outdoor</span>
                <p className="font-semibold line-through decoration-red-400/70">Amber Fort Walk</p>
              </div>
              <ArrowRight className="mx-auto hidden h-4 w-4 text-amber-300 transition-transform group-hover:translate-x-1 sm:block" aria-hidden="true" />
              <div className="rounded-lg bg-emerald-500/25 px-3 py-2 ring-1 ring-emerald-300/40">
                <span className="text-[11px] font-semibold text-emerald-200">Plan B · Indoor</span>
                <p className="font-semibold">Artisan Block-Printing</p>
              </div>
            </div>
          </button>
          </BorderGlow>

          {/* Card B: Safety Radar with animated concentric sonar rings */}
          <button
            type="button"
            onClick={() => onNavigate({ view: "inside", tab: "radar" })}
            className="ti-card-sheen group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border border-red-200/80 bg-gradient-to-br from-red-50 via-white to-amber-50/60 p-6 text-left shadow-[0_14px_34px_-22px_rgba(185,28,28,0.22)] transition-transform duration-300 hover:-translate-y-1 lg:col-span-3"
          >
            <svg
              viewBox="0 0 180 180"
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 h-44 w-44"
            >
              <circle cx="90" cy="90" r="32" fill="none" stroke="rgba(220,38,38,0.22)" strokeWidth="1.2" className="ti-radar-ping" />
              <circle cx="90" cy="90" r="32" fill="none" stroke="rgba(220,38,38,0.18)" strokeWidth="1.2" className="ti-radar-ping ti-radar-ping-delay" />
              <circle cx="90" cy="90" r="56" fill="none" stroke="rgba(220,38,38,0.12)" strokeWidth="1" strokeDasharray="3 4" />
            </svg>
            <div className="relative z-10">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-red-700 text-white shadow-md shadow-red-900/20">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-display text-lg font-bold text-[#0F1D2B]">
                Live Safety Radar
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4B6075]">
                Scans real OpenStreetMap hospitals, pharmacies, police, embassies &amp; EV chargers around your GPS with 1-tap SOS WhatsApp share.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {["Hospitals", "Police", "Embassies", "EV"].map((chip) => (
                  <span key={chip} className="rounded-full bg-red-100/80 px-2 py-0.5 text-[10px] font-semibold text-red-800 dark:bg-red-500/20">
                    {chip}
                  </span>
                ))}
              </div>
            </div>
            <span className="relative z-10 mt-5 inline-flex items-center gap-1 text-xs font-bold text-red-700 transition-transform group-hover:translate-x-0.5">
              Open Safety Radar
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </button>

          {/* Card C: Real-World Satellite 3D Atlas with react-bits BorderGlow + flowing GlassBadge */}
          <div className="relative lg:col-span-3">
          <GlassBadge className="absolute -top-2.5 right-4 z-20 bg-[#0B6E99] text-white">Live</GlassBadge>
          <BorderGlow
            className="h-full"
            backgroundColor="#061321"
            borderRadius={24}
            glowColor="198 92 62"
            colors={["#38bdf8", "#0b6e99", "#fbbf24"]}
            glowIntensity={0.9}
          >
          <button
            type="button"
            onClick={() => onNavigate({ view: "discover", tab: "globe" })}
            className="ti-card-sheen group relative flex h-full w-full cursor-pointer flex-col justify-between overflow-hidden rounded-3xl bg-[#061321] p-6 text-left text-white transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            {/* Atmospheric Earth-horizon & orbital flight arc graphic */}
            <svg
              viewBox="0 0 260 140"
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full opacity-75"
            >
              <defs>
                <radialGradient id="ti-earth-glow" cx="55%" cy="130%" r="85%">
                  <stop offset="0%" stopColor="rgba(56,189,248,0.52)" />
                  <stop offset="55%" stopColor="rgba(11,110,153,0.16)" />
                  <stop offset="100%" stopColor="rgba(6,19,33,0)" />
                </radialGradient>
              </defs>
              <ellipse cx="145" cy="180" rx="165" ry="110" fill="url(#ti-earth-glow)" stroke="rgba(125,211,252,0.42)" strokeWidth="1.2" />
              <path
                d="M 118 118 Q 186 42 246 92"
                fill="none"
                stroke="#fbbf24"
                strokeWidth="1.6"
                strokeLinecap="round"
                className="ti-arc-flow"
              />
              <circle cx="118" cy="118" r="2.8" fill="#38bdf8" />
              <circle cx="246" cy="92" r="2.8" fill="#fbbf24" />
            </svg>
            <div className="relative z-10">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/35 backdrop-blur-sm">
                <Globe2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-display text-lg font-bold">
                Real-World 3D Atlas
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Spin the live satellite Earth, search any real city or landmark, and zoom straight to street level.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {["Satellite", "OSM", "Terrain"].map((chip) => (
                  <span key={chip} className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200 ring-1 ring-white/15">
                    {chip}
                  </span>
                ))}
              </div>
            </div>
            <span className="relative z-10 mt-5 inline-flex items-center gap-1 text-xs font-bold text-sky-300 transition-transform group-hover:translate-x-0.5">
              Launch 3D Globe
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </button>
          </BorderGlow>
          </div>
        </div>
      </section>

      {/* Interactive Curved Route Typography Ribbon (.plugins/react-bits CurvedLoop) */}
      <div className="relative mt-6 overflow-hidden border-y border-[#E8E1D6] bg-[#FFFDF9]/85 dark:border-sky-300/15 dark:bg-[#0F1D2C]/85">
        <CurvedLoop
          marqueeText={MARQUEE_ROUTES.join("   ✦   ")}
          speed={1.05}
          curveAmount={28}
          shape="wave"
          interactive
          pauseOnHover
          scrollBoost={0.65}
          fontSize={34}
          fontWeight={700}
          color="#0B6E99"
          separator="   ✦   "
          separatorColor="#C86D18"
          edgeFade={0.18}
          className="h-[88px] sm:h-[100px]"
        />
      </div>

      {/* Interactive Corridor Curiosity Explorer — user picks, swaps or shuffles */}
      <section className="ti-scroll-section mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-[#F2FBF7] via-white to-[#F0F9FF] p-5 shadow-sm dark:border-emerald-400/20 dark:from-[#0C211C] dark:via-[#0F1D2B] dark:to-[#0C1D2E] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Pick a corridor · Who really wins?
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCorridorFlipped((v) => !v)}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#CBD5E1] bg-white px-3 text-[11px] font-semibold text-[#0F1D2B] transition-colors hover:border-[#0B6E99] dark:border-white/15 dark:bg-white/10 dark:text-white"
              >
                <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                Swap
              </button>
              <button
                type="button"
                onClick={shuffleCorridor}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-3 text-[11px] font-bold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-200"
              >
                <Shuffle className="h-3 w-3" aria-hidden="true" />
                Surprise me
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-2xl font-bold tracking-tight text-[#0F1D2B] dark:text-white sm:text-3xl">
                {corrFromName} <span className="text-[#0B6E99]">→</span> {corrToName}
              </h3>
              <p className="mt-1 text-sm text-[#4B6075] dark:text-slate-300">
                {activeCorridor.hook}
              </p>
              {corrPreview?.bestPeace ? (
                <p className="mt-2 inline-flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <span>{corrPreview.bestPeace.label} wins Peace</span>
                  <span aria-hidden="true">·</span>
                  <span>~{formatDuration(corrPreview.bestPeace.doorToDoorHours)} door-to-door</span>
                  <span aria-hidden="true">·</span>
                  <span>{corrPreview.roadKm.toLocaleString()} km</span>
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-3">
              {corrPreview?.bestPeace ? (
                <div className="flex h-16 w-16 flex-col items-center justify-center rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-200">
                  <span className="font-mono text-2xl font-bold leading-none tabular-nums">
                    {corrPreview.bestPeace.peaceScore}
                  </span>
                  <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider">
                    Peace
                  </span>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() =>
                  onNavigate({
                    view: "inside",
                    tab: "routes",
                    from: corrFromName,
                    to: corrToName,
                    nonce: Date.now(),
                  })
                }
                className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-[#0F1D2B] px-4 text-xs font-bold text-white transition-colors hover:bg-[#1E344A] dark:bg-sky-400 dark:text-[#061829] dark:hover:bg-sky-300"
              >
                Compare {corrFromName} → {corrToName}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {CURIOSITY_CORRIDORS.map((item, idx) => {
              const active = idx === corridorIdx;
              return (
                <button
                  key={`${item.from}-${item.to}`}
                  type="button"
                  onClick={() => {
                    setCorridorFlipped(false);
                    setCorridorIdx(idx);
                  }}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "border-emerald-400 bg-emerald-600 text-white"
                      : "border-[#E2E8F0] bg-white text-[#4B6075] hover:border-[#0B6E99] hover:text-[#0F1D2B] dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                  }`}
                >
                  {item.from} → {item.to}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Asymmetric Editorial 7-Photo Destination Gallery (ALL bespoke photos!) */}
      <section className="ti-scroll-section mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F1D2B] sm:text-3xl">
              Popular destinations
            </h2>
            <p className="mt-1 text-sm text-[#4B6075]">
              Live Open-Meteo temperatures &amp; ratings. Add any stop to your itinerary in one click.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate({ view: "community" })}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#4B6075] hover:bg-[#F7F9FB] hover:text-[#0F1D2B]"
            >
              Templates
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: "discover" })}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#E6F3F8] px-4 text-xs font-semibold text-[#085476] hover:bg-[#D2EBF4]"
            >
              All {DESTINATIONS.length} cities
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {photoDests.map((dest, idx) => {
            const w = weatherMap[dest.id];
            const isHeroTile = idx === 0;
            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => onNavigate({ view: "discover" })}
                className={`ti-card-sheen group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border border-[#E2E8F0] text-left text-white transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-1 hover:shadow-[0_26px_48px_-20px_rgba(15,29,43,0.38)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99] ${
                  isHeroTile ? "h-64 sm:col-span-2 lg:h-full lg:min-h-[260px]" : "h-60"
                }`}
                style={{ background: dest.gradient }}
              >
                <img
                  src={dest.image}
                  alt={`${dest.name}, ${dest.country}`}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#071524]/88 via-[#071524]/22 to-[#071524]/25"
                />
                <div className="relative z-10 flex w-full items-center justify-between p-4 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/32 px-2.5 py-0.5 backdrop-blur-md">
                    <Star className="h-3 w-3 fill-amber-300 text-amber-300" aria-hidden="true" />
                    <span className="tabular-nums">{dest.rating.toFixed(1)}</span>
                  </span>
                  {w ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/32 px-2.5 py-0.5 tabular-nums backdrop-blur-md">
                      <CloudSun className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                      {w.tempC}°C
                    </span>
                  ) : (
                    <span className="rounded-full bg-black/32 px-2.5 py-0.5 backdrop-blur-md">
                      {dest.bestSeason}
                    </span>
                  )}
                </div>
                <div className="relative z-10 flex w-full items-end justify-between gap-2 p-4">
                  <div>
                    <p className={`font-display font-bold leading-tight drop-shadow-xs ${isHeroTile ? "text-2xl sm:text-3xl" : "text-xl"}`}>
                      {dest.name}
                    </p>
                    <p className="text-xs text-white/90">{dest.country} • {formatMoney(dest.avgDailyUsd, currency)}/day</p>
                  </div>
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 backdrop-blur-md transition-transform group-hover:translate-x-0.5 group-hover:bg-[#D97706]">
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6. Compact 10-Competitor Comparison Matrix + Final CTA */}
      <section className="ti-scroll-section mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-[#0F1D2B] sm:text-2xl">
                One workspace replacing 10 travel apps
              </h2>
              <p className="mt-0.5 text-xs text-[#4B6075]">
                Stop juggling Skyscanner, TripAdvisor, Rome2rio, redBus, Booking.com, Agoda, Airbnb, EaseMyTrip, Cleartrip &amp; Goibibo.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold text-[#64748B] sm:hidden">Swipe table →</span>
              <button
                type="button"
                onClick={() => onNavigate({ view: "inside" })}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B6E99] px-4 text-xs font-semibold text-white hover:bg-[#085476]"
              >
                Try Inside Tools
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E2E8F0]">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="bg-[#F7F9FB] text-[11px] font-medium text-[#4B6075]">
                <tr>
                  <th className="sticky left-0 z-10 bg-[#F7F9FB] px-3.5 py-2.5 font-semibold">Capability</th>
                  <th className="bg-[#E6F3F8] px-2.5 py-2.5 text-center font-bold text-[#085476]">TripInside</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">Skyscanner / EMT / Clear / Goibibo</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">Booking / Agoda / Airbnb</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">Rome2rio / redBus</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">TripAdvisor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] bg-white">
                {[
                  ["Meta-search across flights, hotels, trains, buses & cabs", true, true, true, true, false],
                  ["Multi-modal route compare (Money vs Peaceful + OSRM)", true, false, false, true, false],
                  ["3-Step Blueprint Studio + Satellite/Terrain Map", true, false, false, false, false],
                  ["Plan B Engine (rain/heat/delay swaps + 1-click Undo)", true, false, false, false, false],
                  ["Trip Doctor + Hidden-cost Reality Check + Bill Split", true, false, false, false, false],
                  ["Live OSM Safety Radar (Hospitals / Police / SOS)", true, false, false, false, false],
                  ["3D Atlas Globe, Quiz, Passport Stamps & Postcards", true, false, false, false, false],
                  ["Private PNR Vault + QR Share + WhatsApp Export", true, false, false, false, false],
                ].map(([label, ti, flights, stays, transit, reviews]) => (
                  <tr key={String(label)} className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-white/[0.04]">
                    <td className="sticky left-0 z-10 bg-white px-3.5 py-2.5 font-medium text-[#0F1D2B] dark:bg-[#111E2B] dark:text-[#F1F5F9]">{label}</td>
                    {[ti, flights, stays, transit, reviews].map((has, i) => (
                      <td key={i} className={`px-2.5 py-2.5 text-center ${i === 0 ? "bg-[#E6F3F8]/45 dark:bg-[#0B6E99]/18" : ""}`}>
                        {has ? (
                          <Check
                            className={`mx-auto h-4 w-4 ${i === 0 ? "text-emerald-600" : "text-[#94A3B8]"}`}
                            aria-label="Yes"
                          />
                        ) : (
                          <Minus className="mx-auto h-4 w-4 text-slate-300" aria-label="No" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2.5 text-[11px] text-[#64748B]">
            TripInside links directly to official portals (including Skyscanner, Booking.com, Agoda, Airbnb, redBus, Rome2rio, EaseMyTrip, Cleartrip, Goibibo &amp; TripAdvisor) with zero hidden markup, so you always book at the best verified rate.
          </p>
        </div>

        {/* Hairline 3-column Trust Architecture (21st.dev + Magic UI NumberTicker) */}
        <div className="mt-6 grid divide-y divide-[#E8E1D6] overflow-hidden rounded-3xl border border-[#E8E1D6] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-white/10 dark:border-white/12 dark:bg-[#122030]">
          {[
            {
              value: 0,
              suffix: "%",
              label: "Hidden markup",
              title: "Direct official portals",
              desc: "Flights, stays, trains, and buses open straight on verified partner sites with transparent live ECB FX rates.",
            },
            {
              value: 110,
              suffix: "",
              label: "Verified places",
              title: "Real photography & routing",
              desc: "Curated city guides, live Open-Meteo weather, OSRM highway routes, and 3D MapLibre terrain with zero placeholders.",
            },
            {
              value: 19,
              suffix: "",
              label: "Country SOS guides",
              title: "Offline-first safety layer",
              desc: "Visa checks, scam alerts, Plan B disruption swaps, private PNR vault, and one-tap hospital/police radar.",
            },
          ].map((pillar) => (
            <div key={pillar.title} className="flex flex-col justify-between p-6">
              <div>
                <div className="flex items-baseline gap-2">
                  <NumberTicker
                    value={pillar.value}
                    suffix={pillar.suffix}
                    className="font-mono text-2xl font-bold tracking-tight text-[#0B6E99] dark:text-sky-400"
                  />
                  <span className="text-xs font-semibold text-[#556472] dark:text-[#9EB0C4]">
                    {pillar.label}
                  </span>
                </div>
                <h3 className="mt-3 font-display text-lg font-bold tracking-tight text-[#132230] dark:text-[#F5F2EC]">
                  {pillar.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#556472] dark:text-[#9EB0C4]">
                  {pillar.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Compact 5-degree turning ASCII globe strip (departures board removed to save space) */}
        <div className="mt-6 flex flex-col items-center justify-between gap-4 rounded-3xl border border-[#1E3A5F] bg-[#06090D] p-5 text-slate-200 sm:flex-row sm:px-7">
          <div className="space-y-1.5 text-center sm:text-left">
            <h3 className="font-display text-lg font-bold tracking-tight text-white">
              110 real places across every continent
            </h3>
            <p className="text-sm text-[#9EB0C4]">
              Compare routes, preview Plan B swaps, and check live weather worldwide.
            </p>
          </div>
          <div className="shrink-0 rounded-2xl border border-white/10 bg-[#0A0F16] px-4 py-3">
            <Ascii
              piece={earth}
              className="font-mono text-[7px] sm:text-[8px] text-emerald-300 select-none"
              style={{ lineHeight: 1.2, margin: 0 }}
            />
          </div>
        </div>

        <TaglineReveal
          lines={[
            "One workspace for every city, route, and budget.",
            "Zero hidden markup, zero scattered tabs.",
          ]}
        />

        {/* Objection-handling FAQ (landing-page-design A2 #10 & A7 AEO) */}
        <div className="mt-8 rounded-3xl border border-[#E8E1D6] bg-white p-6 sm:p-8 dark:border-white/12 dark:bg-[#122030]">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#132230] dark:text-[#F5F2EC]">
                Common questions
              </h2>
              <p className="mt-1 text-sm text-[#556472] dark:text-[#9EB0C4]">
                Clear answers before you build your first trip.
              </p>
            </div>
          </div>
          <div className="mt-5 divide-y divide-[#E8E1D6] dark:divide-white/10">
            {LANDING_FAQ.map((item) => (
              <details key={item.q} className="group py-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[#132230] dark:text-[#F5F2EC]">
                  <span>{item.q}</span>
                  <span
                    aria-hidden="true"
                    className="shrink-0 font-mono text-base text-[#0B6E99] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-open:rotate-45 dark:text-sky-400"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2 max-w-[680px] text-sm leading-relaxed text-[#556472] dark:text-[#9EB0C4]">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>

        <div className="relative mt-8 flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-3xl border border-[#1E3A5F] bg-[#071524] px-6 py-10 text-white shadow-[0_24px_56px_-22px_rgba(7,21,36,0.65)] sm:px-10 sm:py-12">
          <BorderBeam />
          {/* Interactive 3D WebGL Topographic Contour Map Background (.plugins/react-bits Topography) */}
          <div aria-hidden="true" className="absolute inset-0 z-0 opacity-85">
            <Topography
              color="#38bdf8"
              lineCount={14}
              lineWidth={1.1}
              majorLines
              elevation={1.15}
              scale={1.05}
              detail={0.62}
              speed={0.4}
              morph={0.35}
              glow={0.55}
              fog={0.55}
              opacity={0.78}
              mouseInteraction
              hoverEffect="lift"
              clickEffect="pulse"
              markers="plus"
              dpr={1.1}
            />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#071524]/88 via-[#071524]/45 to-[#071524]/65"
          />
          <div className="relative z-10 max-w-xl">
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Build your next itinerary
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Start from scratch or copy a route template. Edit any stop whenever plans change.
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ view: "community" })}
              className="ti-glass-dark inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white hover:bg-white/20"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              Templates
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: "planner" })}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#D97706] px-5 text-sm font-bold text-white hover:bg-[#B45309]"
            >
              Open Blueprint Studio
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
    </ClickSpark>
  );
}
