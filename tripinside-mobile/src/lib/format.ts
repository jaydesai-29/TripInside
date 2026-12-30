import type { CurrencyCode } from "../types";

export const FX: Record<CurrencyCode, { symbol: string; rate: number }> = {
  INR: { symbol: "₹", rate: 84.5 },
  USD: { symbol: "$", rate: 1 },
  EUR: { symbol: "€", rate: 0.92 },
  GBP: { symbol: "£", rate: 0.79 },
};

export function money(usd: number, currency: CurrencyCode): string {
  const { symbol, rate } = FX[currency];
  const val = Math.round(usd * rate);
  return `${symbol}${val.toLocaleString(currency === "INR" ? "en-IN" : "en-US")}`;
}

export function fmtHours(h: number): string {
  const hrs = Math.floor(h);
  const mins = Math.round((h - hrs) * 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

/**
 * Hydrates live daily ECB FX rates via Frankfurter (free, key-less).
 * Keeps offline reference rates cleanly if unreachable.
 */
export async function syncLiveFxRates(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch("https://api.frankfurter.app/latest?from=USD&to=INR,EUR,GBP", {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = (await res.json()) as { rates?: Partial<Record<CurrencyCode, number>> };
    const r = data.rates;
    if (!r) return false;
    if (typeof r.INR === "number") FX.INR.rate = r.INR;
    if (typeof r.EUR === "number") FX.EUR.rate = r.EUR;
    if (typeof r.GBP === "number") FX.GBP.rate = r.GBP;
    return true;
  } catch {
    return false;
  }
}
