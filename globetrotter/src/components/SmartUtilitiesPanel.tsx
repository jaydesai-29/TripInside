import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Clock,
  FileText,
  Luggage,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { EmergencyContact, LuggageItem, TravelDocument } from "../types";
import { WORLD_TIMEZONES } from "../lib/freeApis";
import { uid } from "../lib/utils";

interface SmartUtilitiesPanelProps {
  documents: TravelDocument[];
  luggage: LuggageItem[];
  contacts: EmergencyContact[];
  onChangeDocuments: (next: TravelDocument[]) => void;
  onChangeLuggage: (next: LuggageItem[]) => void;
  onChangeContacts: (next: EmergencyContact[]) => void;
}

function daysUntil(dateStr: string): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  if (!Number.isFinite(target)) return null;
  return Math.ceil((target - Date.now()) / 86400_000);
}

export function SmartUtilitiesPanel({
  documents,
  luggage,
  contacts,
  onChangeDocuments,
  onChangeLuggage,
  onChangeContacts,
}: SmartUtilitiesPanelProps) {
  // Document Vault state
  const [docType, setDocType] = useState<TravelDocument["docType"]>("passport");
  const [docLabel, setDocLabel] = useState("");
  const [docNum, setDocNum] = useState("");
  const [docExpiry, setDocExpiry] = useState("");

  // Luggage state
  const [bagName, setBagName] = useState("");
  const [bagKind, setBagKind] = useState<"cabin" | "checkin">("cabin");
  const [bagWeight, setBagWeight] = useState("1.5");
  const [cabinLimit, setCabinLimit] = useState(7);
  const [checkinLimit, setCheckinLimit] = useState(15);

  // Contacts state
  const [cName, setCName] = useState("");
  const [cRel, setCRel] = useState("Family");
  const [cPhone, setCPhone] = useState("");

  // Live World Clock
  const [now, setNow] = useState(() => new Date());
  const [fromTz, setFromTz] = useState("Asia/Kolkata");
  const [toTz, setToTz] = useState("Asia/Tokyo");
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const formatTz = (tz: string) =>
    new Intl.DateTimeFormat("en-IN", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(now);

  const cabinTotal = luggage
    .filter((i) => i.bag === "cabin")
    .reduce((s, i) => s + i.weightKg * i.qty, 0);
  const checkinTotal = luggage
    .filter((i) => i.bag === "checkin")
    .reduce((s, i) => s + i.weightKg * i.qty, 0);

  const handleAddDoc = (e: FormEvent) => {
    e.preventDefault();
    if (!docLabel.trim()) return;
    onChangeDocuments([
      {
        id: uid("doc"),
        docType,
        label: docLabel.trim(),
        numberMasked: docNum.trim().slice(-4) ? `••••${docNum.trim().slice(-4)}` : "Saved",
        expiryDate: docExpiry,
        notes: "",
      },
      ...documents,
    ]);
    setDocLabel("");
    setDocNum("");
    setDocExpiry("");
  };

  const handleAddLuggage = (e: FormEvent) => {
    e.preventDefault();
    const wt = Number(bagWeight);
    if (!bagName.trim() || !Number.isFinite(wt) || wt <= 0) return;
    onChangeLuggage([...luggage, { id: uid("lug"), name: bagName.trim(), bag: bagKind, weightKg: wt, qty: 1 }]);
    setBagName("");
  };

  const handleAddContact = (e: FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cPhone.trim()) return;
    onChangeContacts([...contacts, { id: uid("ec"), name: cName.trim(), relation: cRel.trim() || "Contact", phone: cPhone.trim() }]);
    setCName("");
    setCPhone("");
  };

  return (
    <div className="space-y-5">
      {/* Live World Clock & Time Zone Converter */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#0F1D2B]">Live Time Zone Converter</h2>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-4">
            <select
              value={fromTz}
              onChange={(e) => setFromTz(e.target.value)}
              aria-label="Source timezone"
              className="w-full bg-transparent text-xs font-semibold text-[#4B6075] focus:outline-none"
            >
              {WORLD_TIMEZONES.map((z) => (
                <option key={z.tz} value={z.tz}>{z.label}</option>
              ))}
            </select>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#0F1D2B]">{formatTz(fromTz)}</p>
          </div>
          <div className="rounded-xl border border-[#0B6E99]/30 bg-[#E6F3F8]/60 p-4">
            <select
              value={toTz}
              onChange={(e) => setToTz(e.target.value)}
              aria-label="Destination timezone"
              className="w-full bg-transparent text-xs font-semibold text-[#085476] focus:outline-none"
            >
              {WORLD_TIMEZONES.map((z) => (
                <option key={z.tz} value={z.tz}>{z.label}</option>
              ))}
            </select>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#085476]">{formatTz(toTz)}</p>
          </div>
        </div>
      </div>

      {/* Document & Passport Expiry Vault */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[#0F1D2B]">Passport & Document Expiry Vault</h2>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Only last 4 chars saved
          </span>
        </div>

        <form onSubmit={handleAddDoc} className="mt-3 grid gap-2 sm:grid-cols-5">
          <select value={docType} onChange={(e) => setDocType(e.target.value as TravelDocument["docType"])} className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs">
            <option value="passport">Passport</option>
            <option value="visa">Visa / e-Visa</option>
            <option value="insurance">Travel Insurance</option>
            <option value="id">Govt ID</option>
            <option value="license">Driving License</option>
          </select>
          <input value={docLabel} onChange={(e) => setDocLabel(e.target.value)} placeholder="e.g. Indian Passport" className="h-9 rounded-lg border border-[#CBD5E1] px-2.5 text-xs" />
          <input value={docNum} onChange={(e) => setDocNum(e.target.value)} placeholder="Last 4 digits" maxLength={20} className="h-9 rounded-lg border border-[#CBD5E1] px-2.5 text-xs" />
          <input type="date" value={docExpiry} onChange={(e) => setDocExpiry(e.target.value)} aria-label="Expiry date" className="h-9 rounded-lg border border-[#CBD5E1] px-2.5 text-xs" />
          <button type="submit" className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0B6E99] text-xs font-bold text-white hover:bg-[#085476]">
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>

        {documents.length === 0 ? (
          <p className="mt-3 rounded-xl bg-[#F7F9FB] px-4 py-4 text-center text-xs text-[#4B6075]">
            No documents tracked yet. Add your passport to get automatic 6-month international validity alerts.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {documents.map((doc) => {
              const d = daysUntil(doc.expiryDate);
              const urgent = d !== null && d < 180;
              return (
                <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-bold text-[#0F1D2B]">
                      {doc.label} <span className="font-normal text-[#64748B]">({doc.numberMasked})</span>
                    </p>
                    <p className="text-[11px] text-[#4B6075] capitalize">
                      {doc.docType} {doc.expiryDate ? `• Expires ${doc.expiryDate}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {d !== null ? (
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        d < 0 ? "bg-red-100 text-red-800" : urgent ? "bg-amber-100 text-amber-900" : "bg-emerald-50 text-emerald-800"
                      }`}>
                        {urgent ? <AlertTriangle className="h-3 w-3" /> : null}
                        {d < 0 ? "EXPIRED" : `${d} days left`}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onChangeDocuments(documents.filter((x) => x.id !== doc.id))}
                      aria-label={`Remove ${doc.label}`}
                      className="cursor-pointer rounded p-1 text-[#94A3B8] hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Luggage Weight Tracker + Emergency Contacts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center gap-2">
            <Luggage className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[#0F1D2B]">Luggage Weight Tracker</h2>
          </div>

          <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-3">
              <div className="flex justify-between font-semibold">
                <span>Cabin Bag</span>
                <span className={`tabular-nums ${cabinTotal > cabinLimit ? "text-red-600" : "text-[#085476]"}`}>
                  {cabinTotal.toFixed(1)} / {cabinLimit} kg
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E2E8F0]">
                <div className={`h-full transition-[width,background-color] ${cabinTotal > cabinLimit ? "bg-red-500" : "bg-[#0B6E99]"}`} style={{ width: `${Math.min(100, (cabinTotal / cabinLimit) * 100)}%` }} />
              </div>
              <select value={cabinLimit} onChange={(e) => setCabinLimit(Number(e.target.value))} className="mt-2 w-full bg-transparent text-[11px] text-[#4B6075]">
                <option value={7}>Limit: 7 kg (IndiGo / AirAsia)</option>
                <option value={10}>Limit: 10 kg (Full-service)</option>
              </select>
            </div>
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-3">
              <div className="flex justify-between font-semibold">
                <span>Check-In</span>
                <span className={`tabular-nums ${checkinTotal > checkinLimit ? "text-red-600" : "text-emerald-700"}`}>
                  {checkinTotal.toFixed(1)} / {checkinLimit} kg
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E2E8F0]">
                <div className={`h-full transition-[width,background-color] ${checkinTotal > checkinLimit ? "bg-red-500" : "bg-emerald-600"}`} style={{ width: `${Math.min(100, (checkinTotal / checkinLimit) * 100)}%` }} />
              </div>
              <select value={checkinLimit} onChange={(e) => setCheckinLimit(Number(e.target.value))} className="mt-2 w-full bg-transparent text-[11px] text-[#4B6075]">
                <option value={15}>Limit: 15 kg (Domestic IN)</option>
                <option value={20}>Limit: 20 kg (Regional)</option>
                <option value={23}>Limit: 23 kg (International)</option>
              </select>
            </div>
          </div>

          <form onSubmit={handleAddLuggage} className="mt-3 flex flex-wrap gap-2">
            <input value={bagName} onChange={(e) => setBagName(e.target.value)} placeholder="Laptop, jacket, shoes…" className="h-9 min-w-[120px] flex-1 rounded-lg border border-[#CBD5E1] px-2.5 text-xs" />
            <select value={bagKind} onChange={(e) => setBagKind(e.target.value as "cabin" | "checkin")} className="h-9 rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs">
              <option value="cabin">Cabin</option>
              <option value="checkin">Check-In</option>
            </select>
            <input type="number" step="0.1" min="0.1" value={bagWeight} onChange={(e) => setBagWeight(e.target.value)} aria-label="Weight in kg" className="h-9 w-16 rounded-lg border border-[#CBD5E1] px-2 text-xs tabular-nums" />
            <button type="submit" className="h-9 cursor-pointer rounded-lg bg-[#0B6E99] px-3 text-xs font-bold text-white">Add</button>
          </form>

          {luggage.length > 0 ? (
            <ul className="mt-2.5 max-h-44 space-y-1.5 overflow-y-auto text-xs">
              {luggage.map((item) => (
                <li key={item.id} className="flex items-center justify-between rounded-lg bg-[#F7F9FB] px-3 py-1.5">
                  <span>{item.name} <span className="text-[10px] uppercase text-[#64748B]">({item.bag})</span></span>
                  <span className="flex items-center gap-2 font-semibold tabular-nums">
                    {item.weightKg} kg
                    <button type="button" onClick={() => onChangeLuggage(luggage.filter((x) => x.id !== item.id))} className="cursor-pointer text-[#94A3B8] hover:text-red-600"><Trash2 className="h-3 w-3" /></button>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {/* Emergency Contacts */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-red-600" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[#0F1D2B]">Trusted SOS Contacts</h2>
          </div>
          <p className="mt-1 text-[11px] text-[#4B6075]">Used for 1-tap WhatsApp live location sharing in Safety Radar.</p>
          <form onSubmit={handleAddContact} className="mt-3 grid gap-2 sm:grid-cols-3">
            <input value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Name" className="h-9 rounded-lg border border-[#CBD5E1] px-2.5 text-xs" />
            <input value={cRel} onChange={(e) => setCRel(e.target.value)} placeholder="Relation" className="h-9 rounded-lg border border-[#CBD5E1] px-2.5 text-xs" />
            <input value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="+91 98..." className="h-9 rounded-lg border border-[#CBD5E1] px-2.5 text-xs" />
            <button type="submit" className="sm:col-span-3 h-9 cursor-pointer rounded-lg bg-[#0F1D2B] text-xs font-bold text-white hover:bg-[#1E293B]">Save Trusted Contact</button>
          </form>
          {contacts.length === 0 ? (
            <p className="mt-3 text-center text-xs text-[#64748B]">Add a family member or travel buddy for instant SOS sharing.</p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-xs">
              {contacts.map((c) => (
                <li key={c.id} className="flex items-center justify-between rounded-lg bg-[#F7F9FB] px-3 py-2">
                  <div>
                    <p className="font-bold text-[#0F1D2B]">{c.name} <span className="font-normal text-[#64748B]">({c.relation})</span></p>
                    <a href={`tel:${c.phone}`} className="text-[11px] font-semibold text-[#0B6E99] hover:underline">{c.phone}</a>
                  </div>
                  <button type="button" onClick={() => onChangeContacts(contacts.filter((x) => x.id !== c.id))} className="cursor-pointer text-[#94A3B8] hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
