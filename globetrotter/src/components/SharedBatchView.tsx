import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Copy,
  Eye,
  GraduationCap,
  IndianRupee,
  TrainFront,
  Users,
} from "lucide-react";

interface SharedBatchPlan {
  title: string;
  destination: string;
  currency: string;
  calc: {
    groupSize: number;
    nights: number;
    distanceKm: number;
    overnight: boolean;
    railTier: string;
  };
  estimate: {
    railLabel: string;
    perStudentUsd: number;
    totalBatchUsd: number;
    recommendedTier: string;
    recommendationReason: string;
  };
  settlement: {
    totalLocal: number;
    perHeadLocal: number;
    transfers: Array<{ from: string; to: string; amountLocal: number }>;
  };
  members: string[];
  expenses: Array<{ id: string; label: string; paidBy: string; amountLocal: number }>;
  checks: Array<{ id: string; label: string; done: boolean }>;
}

const SYM: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };

export function SharedBatchView({
  token,
  onClose,
}: {
  token: string;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    title: string;
    destination: string;
    viewCount: number;
    expiresAt: string | null;
    plan: SharedBatchPlan;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    void fetch(`/api/student/shares/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          error?: string;
          title?: string;
          destination?: string;
          viewCount?: number;
          expiresAt?: string | null;
          plan?: SharedBatchPlan;
        };
        if (!alive) return;
        if (!res.ok || !json.plan) {
          setError(json.error || "Batch share link not found or expired.");
        } else {
          setData({
            title: json.title || "College Batch Trip",
            destination: json.destination || "",
            viewCount: json.viewCount ?? 1,
            expiresAt: json.expiresAt ?? null,
            plan: json.plan,
          });
        }
        setLoading(false);
      })
      .catch(() => {
        if (alive) {
          setError("Could not reach server to load this batch trip.");
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [token]);

  const sym = SYM[data?.plan.currency ?? "INR"] ?? "₹";

  const copyTransfers = () => {
    if (!data) return;
    const lines = [
      `${data.title} — Batch Split`,
      `Total: ${sym}${data.plan.settlement.totalLocal.toLocaleString()} (${sym}${data.plan.settlement.perHeadLocal.toLocaleString()}/student)`,
      ...(data.plan.settlement.transfers.length > 0
        ? data.plan.settlement.transfers.map((t) => `• ${t.from} → ${t.to}: ${sym}${t.amountLocal.toLocaleString()}`)
        : ["• Everyone is even!"]),
    ];
    void navigator.clipboard?.writeText(lines.join("\n"));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
      <button
        type="button"
        onClick={onClose}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0F1D2B] hover:border-[#0B6E99] dark:border-white/15 dark:bg-white/5 dark:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to TripInside
      </button>

      {loading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#4B6075] dark:border-white/10 dark:bg-[#0F1D2B] dark:text-slate-300">
          Loading shared college batch plan…
        </div>
      ) : error || !data ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-400/25 dark:bg-red-950/30">
          <p className="text-sm font-bold text-red-700 dark:text-red-300">{error || "Link unavailable"}</p>
          <p className="mt-1 text-xs text-red-600/80 dark:text-red-200/70">
            The coordinator may have revoked this link or it may have expired.
          </p>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-amber-300/40 bg-gradient-to-br from-[#0F1D2B] via-[#0B334E] to-[#085476] p-6 text-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
                <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                Live Shared Batch Plan
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 font-mono text-[11px] text-sky-100">
                <Eye className="h-3 w-3" aria-hidden="true" />
                {data.viewCount} views
              </span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold sm:text-3xl">{data.title}</h1>
            <p className="mt-1 text-xs text-sky-100/90 sm:text-sm">
              {data.destination ? `${data.destination} · ` : ""}
              {data.plan.calc.groupSize} students · {data.plan.calc.nights} night{data.plan.calc.nights > 1 ? "s" : ""} · ~{data.plan.calc.distanceKm} km · {data.plan.estimate.railLabel}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B]">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0F1D2B] dark:text-white">
                  <IndianRupee className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  UPI Settlement (Verified)
                </h2>
                <button
                  type="button"
                  onClick={copyTransfers}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-white/15 dark:text-emerald-300 dark:hover:bg-white/5"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-emerald-50 p-3 dark:bg-emerald-400/10">
                <div>
                  <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Total Logged</p>
                  <p className="font-mono text-xl font-bold text-[#0F1D2B] dark:text-white">
                    {sym}{data.plan.settlement.totalLocal.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Per Student</p>
                  <p className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-300">
                    {sym}{data.plan.settlement.perHeadLocal.toLocaleString()}
                  </p>
                </div>
              </div>
              <div className="mt-3 space-y-1.5 text-xs">
                {data.plan.settlement.transfers.length === 0 ? (
                  <p className="text-[#4B6075] dark:text-slate-300">Everyone is settled!</p>
                ) : (
                  data.plan.settlement.transfers.map((t, i) => (
                    <div key={i} className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 font-mono font-bold text-[#0F1D2B] dark:bg-white/5 dark:text-white">
                      <span>{t.from} → {t.to}</span>
                      <span className="text-emerald-700 dark:text-emerald-300">{sym}{t.amountLocal.toLocaleString()}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B]">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0F1D2B] dark:text-white">
                  <TrainFront className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
                  Rail Recommendation
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#4B6075] dark:text-slate-300">
                  {data.plan.estimate.recommendationReason}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B]">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0F1D2B] dark:text-white">
                  <Users className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
                  Batch Checklist
                </h2>
                <div className="mt-2.5 space-y-1.5">
                  {data.plan.checks.map((c) => (
                    <div key={c.id} className="flex items-start gap-2 text-xs">
                      {c.done ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                      )}
                      <span className={c.done ? "text-[#64748B] line-through dark:text-slate-500" : "text-[#0F1D2B] dark:text-slate-200"}>
                        {c.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
