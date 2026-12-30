import { useState, type FormEvent } from "react";
import {
  Bell,
  Check,
  Copy,
  ExternalLink,
  Plus,
  Ticket,
  Trash2,
} from "lucide-react";
import type { CurrencyCode, FareWatchItem, SavedBookingRef } from "../types";
import { formatMoney, toUsd, uid } from "../lib/utils";

interface BookingsVaultTabProps {
  currency: CurrencyCode;
  bookingRefs: SavedBookingRef[];
  fareWatches: FareWatchItem[];
  onAddBookingRef: (item: SavedBookingRef) => void;
  onDeleteBookingRef: (id: string) => void;
  onAddFareWatch: (item: FareWatchItem) => void;
  onDeleteFareWatch: (id: string) => void;
}

export function BookingsVaultTab({
  currency,
  bookingRefs,
  fareWatches,
  onAddBookingRef,
  onDeleteBookingRef,
  onAddFareWatch,
  onDeleteFareWatch,
}: BookingsVaultTabProps) {
  // PNR Vault form
  const [kind, setKind] = useState<SavedBookingRef["kind"]>("flight");
  const [provider, setProvider] = useState("");
  const [pnr, setPnr] = useState("");
  const [title, setTitle] = useState("");
  const [travelDate, setTravelDate] = useState("");
  const [notes, setNotes] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Fare Watch form
  const [fwFrom, setFwFrom] = useState("Ahmedabad");
  const [fwTo, setFwTo] = useState("Lucknow");
  const [fwMode, setFwMode] = useState<FareWatchItem["mode"]>("flight");
  const [fwDate, setFwDate] = useState("2027-02-15");
  const [fwTarget, setFwTarget] = useState("4500");

  const handleSaveRef = (e: FormEvent) => {
    e.preventDefault();
    if (!pnr.trim() || !title.trim()) return;
    onAddBookingRef({
      id: uid("ref"),
      kind,
      provider: provider.trim() || "Direct",
      pnr: pnr.trim().toUpperCase(),
      title: title.trim(),
      travelDate,
      notes: notes.trim(),
    });
    setProvider("");
    setPnr("");
    setTitle("");
    setNotes("");
  };

  const handleSaveWatch = (e: FormEvent) => {
    e.preventDefault();
    if (!fwFrom.trim() || !fwTo.trim()) return;
    onAddFareWatch({
      id: uid("fw"),
      from: fwFrom.trim(),
      to: fwTo.trim(),
      mode: fwMode,
      travelDate: fwDate,
      targetCostUsd: Math.max(1, toUsd(Number(fwTarget) || 0, currency)),
      createdAt: new Date().toISOString(),
    });
  };

  const copyPnr = (id: string, val: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const liveCheckUrl = (fw: FareWatchItem) => {
    if (fw.mode === "train") {
      return `https://www.confirmtkt.com/trains/${fw.from.toLowerCase().replace(/\s+/g, "-")}-to-${fw.to.toLowerCase().replace(/\s+/g, "-")}-train-tickets`;
    }
    if (fw.mode === "bus") {
      return `https://www.redbus.in/bus-tickets/${fw.from.toLowerCase().replace(/\s+/g, "-")}-to-${fw.to.toLowerCase().replace(/\s+/g, "-")}`;
    }
    return `https://www.google.com/travel/flights?q=Flights+from+${encodeURIComponent(fw.from)}+to+${encodeURIComponent(fw.to)}${fw.travelDate ? `+on+${fw.travelDate}` : ""}`;
  };

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-12">
      {/* PNR & Booking Reference Vault */}
      <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-7">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0F1D2B]">
            <Ticket className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
            My Bookings & PNR Vault
          </h2>
          <p className="text-xs text-[#4B6075]">
            Store confirmation codes from any airline, IRCTC, hotel, or bus privately in one place. Check live PNR status in one click.
          </p>
        </div>

        <form onSubmit={handleSaveRef} className="grid gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-3 text-xs sm:grid-cols-6">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as SavedBookingRef["kind"])}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2 sm:col-span-2"
          >
            <option value="flight">Flight</option>
            <option value="train">Train (IRCTC)</option>
            <option value="hotel">Hotel</option>
            <option value="bus">Bus</option>
            <option value="cab">Cab</option>
            <option value="experience">Experience</option>
          </select>
          <input
            type="text"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            placeholder="Provider (e.g. IndiGo, IRCTC)"
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 sm:col-span-2"
          />
          <input
            type="text"
            required
            value={pnr}
            onChange={(e) => setPnr(e.target.value)}
            placeholder="PNR / Booking ID *"
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 font-mono uppercase sm:col-span-2"
          />
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Route or hotel (e.g. AMD → LKO) *"
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 sm:col-span-3"
          />
          <input
            type="date"
            value={travelDate}
            onChange={(e) => setTravelDate(e.target.value)}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 tabular-nums sm:col-span-2"
          />
          <button
            type="submit"
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0B6E99] px-3 font-semibold text-white hover:bg-[#085476] sm:col-span-1"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Save
          </button>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Seat, coach, terminal, or cancellation deadline (optional)"
            className="h-8 rounded-lg border border-[#CBD5E1] bg-white px-2.5 sm:col-span-6"
          />
        </form>

        {bookingRefs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F7F9FB] px-4 py-6 text-center text-xs text-[#4B6075]">
            No saved PNRs yet. Keep every flight, train, hotel, and cab confirmation handy even offline.
          </p>
        ) : (
          <ul className="space-y-2">
            {bookingRefs.map((ref) => (
              <li
                key={ref.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-[#E6F3F8] px-2 py-0.5 text-[10px] font-bold uppercase text-[#085476]">
                      {ref.kind}
                    </span>
                    <span className="font-bold text-[#0F1D2B]">{ref.title}</span>
                    <span className="text-[#64748B]">• {ref.provider}</span>
                    {ref.travelDate ? (
                      <span className="tabular-nums text-[#64748B]">• {ref.travelDate}</span>
                    ) : null}
                  </div>
                  {ref.notes ? <p className="mt-0.5 text-[11px] text-[#4B6075]">{ref.notes}</p> : null}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyPnr(ref.id, ref.pnr)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#CBD5E1] bg-[#F7F9FB] px-2.5 py-1 font-mono text-[11px] font-bold text-[#0F1D2B] hover:bg-[#E6F3F8]"
                  >
                    {ref.pnr}
                    {copiedId === ref.id ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3 text-[#64748B]" />
                    )}
                  </button>
                  {ref.kind === "train" ? (
                    <a
                      href="https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 rounded-lg bg-[#FEF3C7] px-2 py-1 text-[10px] font-bold text-[#92400E]"
                    >
                      Status
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onDeleteBookingRef(ref.id)}
                    aria-label={`Delete ${ref.pnr}`}
                    className="cursor-pointer rounded p-1 text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Saved Fare Watchlist */}
      <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-5">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0F1D2B]">
            <Bell className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
            Fare Watchlist
          </h2>
          <p className="text-xs text-[#4B6075]">
            Track target budgets for upcoming routes and launch live fare checks in one tap.
          </p>
        </div>

        <form onSubmit={handleSaveWatch} className="grid gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-3 text-xs sm:grid-cols-2">
          <input
            type="text"
            required
            value={fwFrom}
            onChange={(e) => setFwFrom(e.target.value)}
            placeholder="From"
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5"
          />
          <input
            type="text"
            required
            value={fwTo}
            onChange={(e) => setFwTo(e.target.value)}
            placeholder="To"
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5"
          />
          <select
            value={fwMode}
            onChange={(e) => setFwMode(e.target.value as FareWatchItem["mode"])}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2"
          >
            <option value="flight">Flight</option>
            <option value="train">Train</option>
            <option value="bus">Bus</option>
          </select>
          <input
            type="date"
            value={fwDate}
            onChange={(e) => setFwDate(e.target.value)}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2 tabular-nums"
          />
          <input
            type="number"
            min={1}
            value={fwTarget}
            onChange={(e) => setFwTarget(e.target.value)}
            placeholder={`Target fare (${currency})`}
            className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 tabular-nums"
          />
          <button
            type="submit"
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0F1D2B] font-semibold text-white hover:bg-[#1E293B]"
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            Watch Route
          </button>
        </form>

        {fareWatches.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F7F9FB] px-4 py-6 text-center text-xs text-[#4B6075]">
            No routes watched yet. Add a target budget above (e.g. Ahmedabad → Lucknow under ₹4,500).
          </p>
        ) : (
          <ul className="space-y-2">
            {fareWatches.map((fw) => (
              <li
                key={fw.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-[#0F1D2B]">
                    {fw.from} → {fw.to}
                  </p>
                  <p className="text-[11px] text-[#4B6075] tabular-nums">
                    {fw.mode.toUpperCase()} • Target ≤ {formatMoney(fw.targetCostUsd, currency)}
                    {fw.travelDate ? ` • ${fw.travelDate}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <a
                    href={liveCheckUrl(fw)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#E6F3F8] px-2.5 py-1 text-[11px] font-semibold text-[#085476] hover:bg-[#D2EBF4]"
                  >
                    Check
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onDeleteFareWatch(fw.id)}
                    aria-label={`Remove watch ${fw.from} to ${fw.to}`}
                    className="cursor-pointer rounded p-1 text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

        {/* 1-Click Airline & Rail Web Check-In Directory */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-12">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F1D2B]">
                1-Click Web Check-In & Live Status
              </h2>
              <p className="text-xs text-[#4B6075]">
                Jump straight to official airline check-in, seat selection, and Indian Railways PNR / live train status portals.
              </p>
            </div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { name: "IndiGo Web Check-In", url: "https://www.goindigo.in/web-check-in.html" },
              { name: "Air India Web Check-In", url: "https://www.airindia.com/in/en/manage/web-checkin.html" },
              { name: "Akasa Air Check-In", url: "https://www.akasaair.com/check-in" },
              { name: "SpiceJet Web Check-In", url: "https://www.spicejet.com/" },
              { name: "Emirates Online Check-In", url: "https://www.emirates.com/english/manage-booking/online-check-in/" },
              { name: "Singapore Airlines Check-In", url: "https://www.singaporeair.com/en_UK/plan-and-book/your-booking/checkin/" },
              { name: "IRCTC PNR Enquiry", url: "https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html" },
              { name: "NTES Live Train Status", url: "https://enquiry.indianrail.gov.in/mntes/" },
            ].map((item) => (
              <a
                key={item.name}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] px-3 py-2 text-xs font-semibold text-[#0F1D2B] hover:border-[#0B6E99]/40 hover:bg-[#E6F3F8] hover:text-[#085476]"
              >
                <span className="truncate">{item.name}</span>
                <ExternalLink className="h-3 w-3 shrink-0 text-[#0B6E99]" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      </div>
    );
  }
