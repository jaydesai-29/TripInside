import { useEffect, useState, type FormEvent } from "react";
import { Check, Download, LogOut, ShieldCheck, Trash2 } from "lucide-react";
import type { AuthUser, CurrencyCode, DistanceUnit, UserSettings } from "../types";
import { CURRENCY_RATES } from "../lib/utils";
import {
  deleteAccount,
  exportAccountArchive,
  fetchApiHealth,
  fetchAuditLogs,
  logoutAllDevices,
  type AuditEvent,
  type HealthStatus,
} from "../lib/apiClient";

interface SettingsViewProps {
  settings: UserSettings;
  authUser: AuthUser | null;
  onSave: (next: UserSettings) => void;
  onOpenAuth: () => void;
  onAuthCleared: () => void;
}

const CONSENT_KEY = "tripinside_privacy_consent_v1";

export function SettingsView({
  settings,
  authUser,
  onSave,
  onOpenAuth,
  onAuthCleared,
}: SettingsViewProps) {
  const [name, setName] = useState(settings.name);
  const [homeCity, setHomeCity] = useState(settings.homeCity);
  const [currency, setCurrency] = useState<CurrencyCode>(settings.currency);
  const [units, setUnits] = useState<DistanceUnit>(settings.units);
  const [saved, setSaved] = useState(false);

  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [largeFont, setLargeFont] = useState(() => {
    try { return localStorage.getItem("ti_pref_large_font") === "1"; } catch { return document.documentElement.dataset.font === "large"; }
  });
  const [reducedMotion, setReducedMotion] = useState(() => {
    try { return localStorage.getItem("ti_pref_reduced_motion") === "1"; } catch { return document.documentElement.dataset.motion === "reduced"; }
  });
  const [secMsg, setSecMsg] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.dataset.font = largeFont ? "large" : "";
    try { localStorage.setItem("ti_pref_large_font", largeFont ? "1" : "0"); } catch { /* ignore */ }
  }, [largeFont]);

  useEffect(() => {
    document.documentElement.dataset.motion = reducedMotion ? "reduced" : "";
    try { localStorage.setItem("ti_pref_reduced_motion", reducedMotion ? "1" : "0"); } catch { /* ignore */ }
  }, [reducedMotion]);

  useEffect(() => {
    void fetchApiHealth().then(setHealth);
  }, []);

  const toggleLargeFont = (val: boolean) => setLargeFont(val);

  const toggleReducedMotion = (val: boolean) => setReducedMotion(val);
  const [delPwd, setDelPwd] = useState("");
  const [delConfirmOpen, setDelConfirmOpen] = useState(false);
  const [consentLocalOnly, setConsentLocalOnly] = useState(() => {
    try {
      return localStorage.getItem(CONSENT_KEY) === "local-only";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!authUser) {
      setAuditEvents([]);
      return;
    }
    let active = true;
    void fetchAuditLogs().then((events) => {
      if (active) setAuditEvents(events);
    });
    return () => {
      active = false;
    };
  }, [authUser?.id]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      name: name.trim() || "Traveler",
      homeCity: homeCity.trim() || "Ahmedabad",
      currency,
      units,
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  const handleExportAccount = async () => {
    const data = await exportAccountArchive();
    if (!data) {
      setSecMsg("Sign in to export your cloud account archive.");
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tripinside-account-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSecMsg("Account data archive downloaded.");
  };

  const handleLogoutAll = async () => {
    const ok = await logoutAllDevices();
    if (ok) {
      setSecMsg("Signed out of all active devices.");
      onAuthCleared();
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    const res = await deleteAccount(delPwd);
    if (!res.ok) {
      setSecMsg(res.error || "Could not delete account.");
      return;
    }
    setDelConfirmOpen(false);
    setDelPwd("");
    onAuthCleared();
    setSecMsg("Your cloud account and synced data have been permanently deleted.");
  };

  const toggleConsent = (val: boolean) => {
    setConsentLocalOnly(val);
    try {
      localStorage.setItem(CONSENT_KEY, val ? "local-only" : "standard");
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#0F1D2B]">Settings</h1>
        <p className="mt-1 text-sm text-[#4B6075]">
          Manage your traveler profile, display units, account security, and privacy controls.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 text-sm">
        <label className="block font-medium text-[#0F1D2B]">
          Traveler name
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 block h-11 w-full rounded-xl border border-[#CBD5E1] px-3.5 focus:border-[#0B6E99] focus:outline-none"
          />
        </label>

        <label className="block font-medium text-[#0F1D2B]">
          Home city
          <input
            type="text"
            value={homeCity}
            onChange={(e) => setHomeCity(e.target.value)}
            className="mt-1.5 block h-11 w-full rounded-xl border border-[#CBD5E1] px-3.5 focus:border-[#0B6E99] focus:outline-none"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block font-medium text-[#0F1D2B]">
            Default currency
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="mt-1.5 block h-11 w-full cursor-pointer rounded-xl border border-[#CBD5E1] bg-white px-3"
            >
              {(Object.keys(CURRENCY_RATES) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {CURRENCY_RATES[code].label}
                </option>
              ))}
            </select>
          </label>

          <label className="block font-medium text-[#0F1D2B]">
            Distance units
            <select
              value={units}
              onChange={(e) => setUnits(e.target.value as DistanceUnit)}
              className="mt-1.5 block h-11 w-full cursor-pointer rounded-xl border border-[#CBD5E1] bg-white px-3"
            >
              <option value="km">Metric (km)</option>
              <option value="mi">Imperial (mi)</option>
            </select>
          </label>
        </div>

        <button
          type="submit"
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#0B6E99] px-5 text-sm font-semibold text-white hover:bg-[#085476]"
        >
          {saved ? <Check className="h-4 w-4" /> : null}
          {saved ? "Saved" : "Save changes"}
        </button>
      </form>

      {/* Security & Privacy Control Center */}
      <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-[#0F1D2B]">Security & Privacy Center</h2>
        </div>

        <ul className="grid gap-2 text-xs text-[#334155] sm:grid-cols-2">
          <li className="rounded-xl bg-[#F7F9FB] px-3 py-2">• PBKDF2-SHA256 (100k rounds) + random salt</li>
          <li className="rounded-xl bg-[#F7F9FB] px-3 py-2">• HttpOnly cookies (Web) · Keystore Bearer (Android)</li>
          <li className="rounded-xl bg-[#F7F9FB] px-3 py-2">• CSRF origin guard on auth &amp; sync mutations</li>
          <li className="rounded-xl bg-[#F7F9FB] px-3 py-2">• Zero raw card storage & masked document digits</li>
        </ul>

        {/* Live API Health Status */}
        {health ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
            <strong>API Health: Online</strong>
            <span>• Runtime: {health.runtime}</span>
            <span>• DB: {health.database}</span>
            <span>• Payments: {health.paymentsConfigured ? "Configured" : "Pending"}</span>
          </div>
        ) : null}

        {/* Accessibility Settings */}
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs">
            <input type="checkbox" checked={largeFont} onChange={(e) => toggleLargeFont(e.target.checked)} className="h-4 w-4 accent-[#0B6E99]" />
            <span className="font-semibold text-[#0F1D2B]">Larger text (112%)</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs">
            <input type="checkbox" checked={reducedMotion} onChange={(e) => toggleReducedMotion(e.target.checked)} className="h-4 w-4 accent-[#0B6E99]" />
            <span className="font-semibold text-[#0F1D2B]">Reduce animations</span>
          </label>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E2E8F0] p-3 text-xs">
          <input
            type="checkbox"
            checked={consentLocalOnly}
            onChange={(e) => toggleConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#0B6E99]"
          />
          <span>
            <strong className="text-[#0F1D2B]">Keep data local-only</strong>
            <span className="block text-[#4B6075]">Opt out of optional cloud telemetry / keep preferences restricted to this device.</span>
          </span>
        </label>

        {secMsg ? (
          <p className="rounded-xl border border-[#0B6E99]/30 bg-[#E6F3F8] px-3.5 py-2 text-xs font-medium text-[#085476]">
            {secMsg}
          </p>
        ) : null}

        {authUser ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportAccount}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
              >
                <Download className="h-3.5 w-3.5 text-[#0B6E99]" aria-hidden="true" />
                Export My Data (JSON)
              </button>
              <button
                type="button"
                onClick={handleLogoutAll}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Log Out All Devices
              </button>
              <button
                type="button"
                onClick={() => setDelConfirmOpen((v) => !v)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete Account
              </button>
            </div>

            {delConfirmOpen ? (
              <form onSubmit={handleDeleteAccount} className="space-y-2 rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs">
                <p className="font-bold text-red-900">Permanent deletion — enter your password to confirm:</p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    required
                    value={delPwd}
                    onChange={(e) => setDelPwd(e.target.value)}
                    placeholder="Current password"
                    className="h-9 flex-1 rounded-lg border border-red-300 bg-white px-3 focus:outline-none"
                  />
                  <button type="submit" className="h-9 cursor-pointer rounded-lg bg-red-700 px-3.5 font-bold text-white hover:bg-red-800">
                    Confirm Delete
                  </button>
                </div>
              </form>
            ) : null}

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#4B6075]">
                Recent Security Activity (Redacted)
              </h3>
              {auditEvents.length === 0 ? (
                <p className="mt-1.5 text-xs text-[#64748B]">No recent audit events logged.</p>
              ) : (
                <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto text-xs">
                  {auditEvents.map((ev) => (
                    <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F7F9FB] px-3 py-2">
                      <span>
                        <strong className="text-[#0F1D2B]">{ev.event}</strong> — {ev.detail}
                      </span>
                      <span className="text-[10px] tabular-nums text-[#64748B]">
                        {ev.ip_hint ? `${ev.ip_hint} • ` : ""}{new Date(ev.created_at).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F7F9FB] p-4 text-xs">
            <span className="text-[#4B6075]">Sign in to view your security audit log, export cloud data, or remotely log out devices.</span>
            <button
              type="button"
              onClick={onOpenAuth}
              className="cursor-pointer rounded-lg bg-[#0B6E99] px-3.5 py-2 font-semibold text-white hover:bg-[#085476]"
            >
              Sign In / Create Account
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
