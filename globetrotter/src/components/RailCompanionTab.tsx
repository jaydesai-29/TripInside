import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Bell,
  BellOff,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  Search,
  TrainFront,
} from "lucide-react";
import {
  buildOfficialRailUrls,
  COACH_CLASSES,
  haversineKm,
  lookupBerth,
  MAJOR_STATIONS,
  RAKE_PRESETS,
  searchStations,
  type CoachClassId,
  type RakeCoach,
} from "../lib/railTools";

const RECENT_KEY = "ti_rail_recent_v1";

const COACH_STYLE: Record<RakeCoach["kind"], string> = {
  eng: "bg-[#0F1D2B] text-white border-[#0F1D2B] dark:bg-slate-200 dark:text-[#0F1D2B]",
  ur: "bg-amber-400 text-[#061829] border-amber-500 font-extrabold ring-2 ring-amber-300/60",
  sl: "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/40",
  "3a": "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-400/40",
  "2a": "bg-violet-100 text-violet-900 border-violet-300 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-400/40",
  "1a": "bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/40",
  pc: "bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-400/40",
  slr: "bg-slate-200 text-slate-700 border-slate-300 dark:bg-white/10 dark:text-slate-300 dark:border-white/20",
};

interface RecentRail {
  pnrs: string[];
  trains: string[];
}

export function RailCompanionTab({
  onUseStationDest,
  onOpenRoutes,
}: {
  onUseStationDest?: (city: string) => void;
  onOpenRoutes?: (from: string, to: string) => void;
}) {
  const [pnr, setPnr] = useState("");
  const [trainNo, setTrainNo] = useState("");
  const [recent, setRecent] = useState<RecentRail>({ pnrs: [], trains: [] });
  const [copied, setCopied] = useState<string | null>(null);

  // Coach position rake
  const [rakeKey, setRakeKey] = useState<keyof typeof RAKE_PRESETS>("lhb_express");
  const [flipEngine, setFlipEngine] = useState(false);

  // Berth finder
  const [coachClass, setCoachClass] = useState<CoachClassId>("SL");
  const [seatInput, setSeatInput] = useState("23");

  // Station directory
  const [stQuery, setStQuery] = useState("");

  // Destination alarm (foreground GPS + countdown timer)
  const [alarmStationCode, setAlarmStationCode] = useState("UDZ");
  const [alarmRadiusKm, setAlarmRadiusKm] = useState(25);
  const [timerMin, setTimerMin] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [gpsDistKm, setGpsDistKm] = useState<number | null>(null);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const [alarmFired, setAlarmFired] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      if (raw) setRecent(JSON.parse(raw) as RecentRail);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (secondsLeft === null) return;
    if (secondsLeft <= 0) {
      setSecondsLeft(null);
      setAlarmFired(true);
      return;
    }
    timerRef.current = window.setTimeout(() => setSecondsLeft((s) => (s === null ? null : s - 1)), 1000);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [secondsLeft]);

  const saveRecent = (next: RecentRail) => {
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const flashCopy = (key: string, val: string) => {
    void navigator.clipboard?.writeText(val);
    setCopied(key);
    window.setTimeout(() => setCopied(null), 1500);
  };

  const urls = useMemo(() => buildOfficialRailUrls({ pnr, trainNo }), [pnr, trainNo]);
  const berth = useMemo(() => lookupBerth(coachClass, Number(seatInput)), [coachClass, seatInput]);
  const stations = useMemo(() => searchStations(stQuery), [stQuery]);
  const rake = RAKE_PRESETS[rakeKey];
  const displayCoaches = flipEngine ? [...rake.coaches].reverse() : rake.coaches;
  const targetStation = MAJOR_STATIONS.find((s) => s.code === alarmStationCode) ?? MAJOR_STATIONS[0];

  const handleOpenPnr = () => {
    if (urls.validPnr) {
      void navigator.clipboard?.writeText(urls.cleanPnr);
      saveRecent({ ...recent, pnrs: [urls.cleanPnr, ...recent.pnrs.filter((x) => x !== urls.cleanPnr)].slice(0, 4) });
    }
    window.open(urls.pnrUrl, "_blank", "noopener,noreferrer");
  };

  const handleOpenTrain = () => {
    if (urls.validTrain) {
      saveRecent({ ...recent, trains: [urls.cleanTrain, ...recent.trains.filter((x) => x !== urls.cleanTrain)].slice(0, 4) });
    }
    window.open(urls.googleTrainUrl, "_blank", "noopener,noreferrer");
  };

  const checkGpsDistance = () => {
    if (!navigator.geolocation) {
      setGpsMsg("Geolocation unavailable in this browser.");
      return;
    }
    setGpsMsg("Checking GPS position…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const km = haversineKm(pos.coords.latitude, pos.coords.longitude, targetStation.lat, targetStation.lng);
        setGpsDistKm(km);
        if (km <= alarmRadiusKm) {
          setAlarmFired(true);
          setGpsMsg(`Inside ${alarmRadiusKm} km radius of ${targetStation.name}!`);
        } else {
          setGpsMsg(`About ${km} km away from ${targetStation.name} (${targetStation.code}).`);
        }
      },
      () => setGpsMsg("Allow location permission to measure live distance to station."),
      { enableHighAccuracy: false, timeout: 9000 }
    );
  };

  const startTimer = (mins: number) => {
    setAlarmFired(false);
    setTimerMin(mins);
    setSecondsLeft(mins * 60);
  };

  const fmtLeft = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`;
  };

  return (
    <div className="space-y-4">
      {/* Honest Benchmark Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BAE6FD] bg-gradient-to-r from-[#E0F2FE] via-white to-[#FEF3C7]/60 p-4 dark:border-sky-400/25 dark:from-[#0C2538] dark:via-[#0F1D2B] dark:to-[#241C0E]">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#0369A1] dark:text-sky-300">
            <TrainFront className="h-3.5 w-3.5" aria-hidden="true" />
            Rail Companion · Built for Students &amp; UR Riders
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#334155] dark:text-slate-200">
            Offline coach rake guide, berth finder, 40-station code directory &amp; GPS wake-up alarm — paired with honest 1-tap links to <strong>official NTES, IRCTC PNR &amp; UTS on Mobile</strong> (we never fake live train GPS positions).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={urls.ntesUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-xl bg-[#0B6E99] px-3 py-2 text-xs font-bold text-white hover:bg-[#085476]"
          >
            NTES Live <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
          <a
            href="tel:139"
            className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200"
          >
            <Phone className="h-3 w-3" aria-hidden="true" /> RailMadad 139
          </a>
        </div>
      </div>

      {/* Row 1: PNR / Live Train Launcher + Destination Alarm */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B] lg:col-span-7">
          <h3 className="font-display text-sm font-bold text-[#0F1D2B] dark:text-white">
            PNR Status &amp; Train Live Status Launcher
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-semibold text-[#4B6075] dark:text-slate-300">
                10-digit PNR Number (auto-copied on launch)
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  value={pnr}
                  onChange={(e) => setPnr(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="e.g. 2418923410"
                  inputMode="numeric"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 font-mono text-xs text-[#0F1D2B] dark:border-white/15 dark:bg-[#0B141E] dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleOpenPnr}
                  className="cursor-pointer rounded-lg bg-[#0B6E99] px-3 text-xs font-bold text-white hover:bg-[#085476]"
                >
                  Check
                </button>
              </div>
              {recent.pnrs.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {recent.pnrs.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPnr(p)}
                      className="cursor-pointer rounded-md bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#334155] hover:bg-[#E2E8F0] dark:bg-white/10 dark:text-slate-200"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[#4B6075] dark:text-slate-300">
                5-digit Train No. (Live running status)
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  value={trainNo}
                  onChange={(e) => setTrainNo(e.target.value.replace(/\D/g, "").slice(0, 5))}
                  placeholder="e.g. 12957"
                  inputMode="numeric"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 font-mono text-xs text-[#0F1D2B] dark:border-white/15 dark:bg-[#0B141E] dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleOpenTrain}
                  className="cursor-pointer rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Spot
                </button>
              </div>
              {recent.trains.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {recent.trains.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTrainNo(t)}
                      className="cursor-pointer rounded-md bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#334155] hover:bg-[#E2E8F0] dark:bg-white/10 dark:text-slate-200"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {/* Official 1-tap links */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              { label: "UTS Unreserved", url: urls.utsUrl },
              { label: "IRCTC 2S / SL", url: urls.irctcUrl },
              { label: "NTES Official", url: urls.ntesUrl },
              { label: "RailMadad", url: urls.railMadadUrl },
            ].map((lk) => (
              <a
                key={lk.label}
                href={lk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#085476] hover:border-[#0B6E99]/40 dark:border-white/15 dark:bg-white/5 dark:text-sky-300"
              >
                {lk.label} <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>

        {/* Destination Wake-Up Alarm */}
        <div className={`rounded-2xl border p-5 lg:col-span-5 ${alarmFired ? "border-amber-400 bg-amber-50 dark:bg-amber-950/35" : "border-[#E2E8F0] bg-white dark:border-white/10 dark:bg-[#0F1D2B]"}`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#0F1D2B] dark:text-white">
              <Bell className={`h-4 w-4 ${alarmFired ? "text-amber-600" : "text-[#0B6E99]"}`} aria-hidden="true" />
              Station Wake-Up Alarm
            </h3>
            {alarmFired || secondsLeft !== null ? (
              <button
                type="button"
                onClick={() => {
                  setAlarmFired(false);
                  setSecondsLeft(null);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10.5px] font-bold text-rose-700"
              >
                <BellOff className="h-3 w-3" aria-hidden="true" /> Stop
              </button>
            ) : null}
          </div>

          <div className="mt-2.5 flex gap-2">
            <select
              value={alarmStationCode}
              onChange={(e) => setAlarmStationCode(e.target.value)}
              className="h-8 min-w-0 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs font-semibold text-[#0F1D2B] dark:border-white/15 dark:bg-[#0B141E] dark:text-white"
            >
              {MAJOR_STATIONS.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} — {s.city}
                </option>
              ))}
            </select>
            <select
              value={alarmRadiusKm}
              onChange={(e) => setAlarmRadiusKm(Number(e.target.value))}
              className="h-8 rounded-lg border border-[#CBD5E1] bg-white px-2 font-mono text-xs font-bold text-[#0F1D2B] dark:border-white/15 dark:bg-[#0B141E] dark:text-white"
            >
              {[10, 25, 50].map((km) => (
                <option key={km} value={km}>{km} km</option>
              ))}
            </select>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={checkGpsDistance}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0B6E99] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#085476]"
            >
              <Navigation className="h-3 w-3" aria-hidden="true" /> Check GPS Distance
            </button>
            {[30, 60, 120].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => startTimer(m)}
                className={`cursor-pointer rounded-lg border px-2 py-1.5 font-mono text-[11px] font-bold ${
                  secondsLeft !== null && timerMin === m
                    ? "border-amber-500 bg-amber-400 text-[#061829]"
                    : "border-[#CBD5E1] bg-[#F8FAFC] text-[#334155] dark:border-white/15 dark:bg-white/5 dark:text-slate-200"
                }`}
              >
                {m >= 60 ? `${m / 60}h` : `${m}m`}
              </button>
            ))}
          </div>

          {alarmFired ? (
            <p className="mt-2 text-xs font-bold text-amber-800 dark:text-amber-200">
              Wake up! Approaching {targetStation.name} ({targetStation.code}) — gather luggage now.
            </p>
          ) : secondsLeft !== null ? (
            <p className="mt-2 font-mono text-xs font-bold text-[#0B6E99] dark:text-sky-300">
              Timer active · {fmtLeft(secondsLeft)} left
            </p>
          ) : gpsMsg ? (
            <p className="mt-2 text-[11px] text-[#4B6075] dark:text-slate-300">
              {gpsMsg} {gpsDistKm !== null ? `(~${Math.max(0.2, gpsDistKm / 65).toFixed(1)}h rail est.)` : ""}
            </p>
          ) : (
            <p className="mt-2 text-[11px] text-[#64748B] dark:text-slate-400">
              Foreground GPS check &amp; sleep timer (keep tab open for timer alert).
            </p>
          )}
        </div>
      </div>

      {/* Row 2: Platform Coach Rake Position Guide (highlights GS/UR!) */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[#0F1D2B] dark:text-white">
              Platform Coach Position Guide (UR / GS Highlighted)
            </h3>
            <p className="text-[11px] text-[#4B6075] dark:text-slate-300">
              {rake.note}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(RAKE_PRESETS) as Array<keyof typeof RAKE_PRESETS>).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setRakeKey(k)}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                  rakeKey === k
                    ? "border-[#0B6E99] bg-[#0B6E99] text-white"
                    : "border-[#CBD5E1] bg-[#F8FAFC] text-[#4B6075] dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                }`}
              >
                {RAKE_PRESETS[k].label.split(" (")[0]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setFlipEngine((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-400 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-950 dark:bg-amber-400/20 dark:text-amber-200"
            >
              <ArrowLeftRight className="h-3 w-3" aria-hidden="true" /> Flip Engine
            </button>
          </div>
        </div>
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-2">
          {displayCoaches.map((c, idx) => (
            <div
              key={`${c.code}-${idx}`}
              className={`flex h-11 min-w-[44px] shrink-0 flex-col items-center justify-center rounded-lg border font-mono text-[11px] font-bold ${COACH_STYLE[c.kind]}`}
            >
              <span>{c.code}</span>
              <span className="text-[8.5px] opacity-75">#{idx + 1}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Row 3: Interactive Seat & Berth Map + Offline Station Code Directory */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B] lg:col-span-5">
          <h3 className="font-display text-sm font-bold text-[#0F1D2B] dark:text-white">
            Offline Seat &amp; Berth Finder
          </h3>
          <div className="mt-2.5 flex flex-wrap gap-1">
            {COACH_CLASSES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCoachClass(c.id);
                  if (Number(seatInput) > c.maxSeats) setSeatInput(String(c.maxSeats));
                }}
                className={`cursor-pointer rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold ${
                  coachClass === c.id
                    ? "border-[#0B6E99] bg-[#0B6E99] text-white"
                    : "border-[#CBD5E1] bg-[#F8FAFC] text-[#4B6075] dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                }`}
              >
                {c.id}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <label className="text-xs font-semibold text-[#4B6075] dark:text-slate-300">
              Seat # (1–{berth.maxSeats})
            </label>
            <input
              type="number"
              min={1}
              max={berth.maxSeats}
              value={seatInput}
              onChange={(e) => setSeatInput(e.target.value)}
              className="h-9 w-24 rounded-lg border border-[#CBD5E1] bg-white px-2.5 font-mono text-sm font-bold text-[#0F1D2B] dark:border-white/15 dark:bg-[#0B141E] dark:text-white"
            />
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-mono text-xs font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200">
              Bay {berth.bay} · {berth.code}
            </span>
          </div>
          <p className="mt-2 font-display text-base font-bold text-[#0F1D2B] dark:text-white">
            {berth.label} <span className="text-xs font-medium text-[#4B6075] dark:text-slate-300">({berth.side})</span>
          </p>
          <p className="mt-0.5 text-xs text-[#4B6075] dark:text-slate-300">{berth.tip}</p>

          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {berth.baySeats.map((bs) => (
              <button
                key={bs.seat}
                type="button"
                onClick={() => setSeatInput(String(bs.seat))}
                className={`cursor-pointer rounded-lg border py-1.5 text-center font-mono text-[11px] font-bold transition-colors ${
                  bs.isTarget
                    ? "border-amber-500 bg-amber-400 text-[#061829]"
                    : bs.isSide
                      ? "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-200"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                }`}
              >
                <div>{bs.seat}</div>
                <div className="text-[9px] opacity-80">{bs.code}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Offline Station Code Directory */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#0F1D2B] dark:text-white">
              <MapPin className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
              Offline Station Code Directory ({MAJOR_STATIONS.length} Hubs)
            </h3>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
              <input
                value={stQuery}
                onChange={(e) => setStQuery(e.target.value)}
                placeholder="Code or city (e.g. ADI, JP)"
                className="h-8 w-48 rounded-lg border border-[#CBD5E1] bg-white pl-8 pr-2 text-xs text-[#0F1D2B] dark:border-white/15 dark:bg-[#0B141E] dark:text-white"
              />
            </div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {stations.map((s) => (
              <div
                key={s.code}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 dark:border-white/10 dark:bg-white/5"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5">
                    <span className="rounded bg-[#0F1D2B] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-sky-400 dark:text-[#061829]">
                      {s.code}
                    </span>
                    <span className="truncate text-xs font-bold text-[#0F1D2B] dark:text-white">{s.name}</span>
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-[#64748B] dark:text-slate-400">{s.city}, {s.state}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => flashCopy(s.code, s.code)}
                    aria-label={`Copy ${s.code}`}
                    className="cursor-pointer rounded-md border border-[#CBD5E1] bg-white p-1 text-[#085476] hover:bg-[#F0F9FF] dark:border-white/15 dark:bg-white/10 dark:text-sky-300"
                  >
                    {copied === s.code ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  </button>
                  {onUseStationDest ? (
                    <button
                      type="button"
                      onClick={() => onUseStationDest(s.city)}
                      className="cursor-pointer rounded-md bg-[#0B6E99] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#085476]"
                    >
                      Use
                    </button>
                  ) : null}
                  {onOpenRoutes && s.city !== "Ahmedabad" ? (
                    <button
                      type="button"
                      onClick={() => onOpenRoutes("Ahmedabad", s.city)}
                      className="cursor-pointer rounded-md border border-[#0B6E99]/30 bg-white px-1.5 py-1 text-[10px] font-bold text-[#085476] hover:bg-[#E6F3F8] dark:border-sky-400/30 dark:bg-transparent dark:text-sky-300"
                    >
                      Route
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
