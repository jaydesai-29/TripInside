import { useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, X } from "lucide-react";
import type { Trip } from "../types";
import { daysBetween, encodeShareTrip, formatShortDate } from "../lib/utils";
import { googleMapsRouteUrl } from "../data/services";

interface ShareModalProps {
  trip: Trip;
  onClose: () => void;
  onTogglePublic: (isPublic: boolean) => void;
  onPreviewShared: (encoded: string) => void;
}

function formatWhatsAppItinerary(trip: Trip, shareUrl: string): string {
  const lines: string[] = [
    `*${trip.title}*`,
    `${formatShortDate(trip.startDate)} – ${formatShortDate(trip.endDate)} (${daysBetween(trip.startDate, trip.endDate)} days · ${trip.travelers} travelers)`,
    trip.cities.length ? `Route: ${trip.cities.map((c) => c.name).join(" → ")}` : "",
    "",
  ];
  trip.cities.forEach((city, idx) => {
    lines.push(`*Stop ${idx + 1}: ${city.name}, ${city.country}*`);
    const acts = trip.activities
      .filter((a) => a.cityId === city.id)
      .sort((a, b) => a.dayIndex - b.dayIndex || a.startTime.localeCompare(b.startTime));
    acts.slice(0, 6).forEach((a) => {
      lines.push(`• Day ${a.dayIndex} (${a.startTime}) ${a.title}`);
    });
    if (acts.length > 6) lines.push(`• +${acts.length - 6} more stops`);
    lines.push("");
  });
  if (trip.cities.length >= 2) {
    lines.push(`Google Maps Route: ${googleMapsRouteUrl(trip.cities)}`);
  }
  lines.push(`Full interactive plan: ${shareUrl}`);
  return lines.filter((l, i, arr) => l !== "" || arr[i - 1] !== "").join("\n");
}

export function ShareModal({ trip, onClose, onTogglePublic, onPreviewShared }: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const encoded = encodeShareTrip(trip);
  const url = `${window.location.origin}${window.location.pathname}?share=${encoded}`;
  const waText = formatWhatsAppItinerary(trip, url);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleCopyWa = async () => {
    try {
      await navigator.clipboard.writeText(waText);
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 2000);
    } catch {
      setCopiedWa(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1D2B]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Share trip itinerary"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F1D2B]">
              Share "{trip.title}"
            </h2>
            <p className="mt-1 text-xs text-[#4B6075]">
              Send a clean read-only link or a formatted itinerary straight to your WhatsApp group.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#4B6075] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="mt-5 flex cursor-pointer items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] px-4 py-3 text-sm">
          <span className="font-medium text-[#0F1D2B]">Show in Community templates</span>
          <input
            type="checkbox"
            checked={trip.isPublic}
            onChange={(e) => onTogglePublic(e.target.checked)}
            className="h-4 w-4 accent-[#0B6E99]"
          />
        </label>

        <div className="mt-4 flex gap-2">
          <input
            type="text"
            readOnly
            value={url}
            aria-label="Shareable itinerary URL"
            className="h-10 min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-3 text-xs text-[#4B6075]"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B6E99] px-4 text-xs font-semibold text-white hover:bg-[#085476]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>

        {/* One-tap WhatsApp group export */}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Send to WhatsApp
          </a>
          <button
            type="button"
            onClick={() => void handleCopyWa()}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
          >
            {copiedWa ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedWa ? "Summary copied!" : "Copy WhatsApp text"}
          </button>
        </div>

        {/* Scannable QR Code for instant mobile handoff */}
        <div className="mt-4 flex items-center gap-4 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-3">
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(url)}`}
            alt={`QR code for ${trip.title}`}
            width={88}
            height={88}
            className="h-[88px] w-[88px] shrink-0 rounded-lg border border-[#CBD5E1] bg-white p-1"
          />
          <div className="text-xs">
            <p className="font-bold text-[#0F1D2B]">Scan on your phone</p>
            <p className="mt-0.5 text-[#4B6075]">
              Point any phone camera at this QR code to open the read-only trip offline or share with travel buddies in seconds.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-[#E2E8F0] pt-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onPreviewShared(encoded);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#0B6E99] hover:text-[#085476]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Preview shared view
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-[#CBD5E1] px-4 py-1.5 text-xs font-semibold text-[#0F1D2B]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
