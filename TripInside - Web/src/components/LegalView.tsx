import { ArrowLeft, Mail, MessageCircle, ShieldCheck } from "lucide-react";
import type { AppRoute, LegalPage } from "../types";
import { SITE_CONFIG } from "../config/site";

interface LegalViewProps {
  page: LegalPage;
  onNavigate: (route: AppRoute) => void;
}

const TITLES: Record<LegalPage, string> = {
  privacy: "Privacy Policy",
  terms: "Terms of Service",
  refunds: "Refunds, Bookings & Travel Disclaimer",
  contact: "Contact & Partner Desk",
};

export function LegalView({ page, onNavigate }: LegalViewProps) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => onNavigate({ view: "home" })}
        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#0B6E99] hover:text-[#085476]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to {SITE_CONFIG.name}
      </button>

      <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F3F8] px-2.5 py-0.5 text-[11px] font-semibold text-[#085476]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Trust & Transparency
        </span>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-[#0F1D2B] sm:text-3xl">
          {TITLES[page]}
        </h1>
        <p className="mt-1 text-xs text-[#64748B]">Last updated: December 2026</p>

        <div className="mt-6 space-y-4 text-sm leading-relaxed text-[#4B6075]">
          {page === "privacy" ? (
            <>
              <p>
                <strong className="text-[#0F1D2B]">{SITE_CONFIG.name}</strong> stores your itineraries, checklists, budgets, and preferences directly in your browser's local storage by default. We do not sell personal travel data or store payment card details on our servers.
              </p>
              <p>
                When you search for cities or view live weather, your browser makes direct requests to public services (OpenStreetMap Nominatim for geocoding, OpenStreetMap tiles for map display, Open-Meteo for weather). When you click an external booking or Google Maps link, that third-party site's privacy policy applies.
              </p>
              <p>
                If online payments are enabled via Razorpay, payment credentials are processed directly by Razorpay under PCI-DSS security standards and are never visible to {SITE_CONFIG.name}.
              </p>
            </>
          ) : null}

          {page === "terms" ? (
            <>
              <p>
                {SITE_CONFIG.name} provides itinerary planning, budgeting, safety references, and outbound links to third-party booking platforms (airlines, hotels, rail portals, experiences, and independent travel agents).
              </p>
              <p>
                All visa rules, fee estimates, safety advisories, and local pricing indexes are provided for general planning guidance only. Always verify official requirements with government embassies, airlines, and licensed providers before making non-refundable commitments.
              </p>
              <p>
                You retain ownership of any custom itineraries you export or share. Shared URLs contain the encoded itinerary you choose to share—avoid putting sensitive personal identifiers (passport numbers, card numbers) inside trip notes.
              </p>
            </>
          ) : null}

          {page === "refunds" ? (
            <>
              <p>
                Third-party travel bookings (flights, hotels, IRCTC rail tickets, tours) completed via outbound partner links are governed solely by that provider's cancellation, change, and refund policies.
              </p>
              <p>
                For paid {SITE_CONFIG.name} concierge service plans processed directly through our checkout, cancellations requested prior to agent assignment or booking execution qualify for review. Contact support with your payment order ID for resolution.
              </p>
              <p>
                Estimated hidden costs, forex markup comparisons, and packing suggestions are informational estimates and do not constitute financial, legal, or immigration advice.
              </p>
            </>
          ) : null}

          {page === "contact" ? (
            <>
              <p>
                Need help with a multi-city itinerary, want to list your licensed travel agency on {SITE_CONFIG.name}, or have a support question?
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                {SITE_CONFIG.supportEmail ? (
                  <a
                    href={`mailto:${SITE_CONFIG.supportEmail}`}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0B6E99] px-4 text-xs font-semibold text-white hover:bg-[#085476]"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    {SITE_CONFIG.supportEmail}
                  </a>
                ) : (
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] px-4 py-3 text-xs">
                    Direct support email and WhatsApp contact details will appear here once published by the site administrator.
                  </div>
                )}
                {SITE_CONFIG.supportWhatsapp ? (
                  <a
                    href={`https://wa.me/${SITE_CONFIG.supportWhatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    WhatsApp Support
                  </a>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
