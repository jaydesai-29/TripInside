import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CloudRain,
  Crosshair,
  ExternalLink,
  Fuel,
  Hospital,
  MapPin,
  MessageCircle,
  Phone,
  Pill,
  ShieldAlert,
  Shirt,
  Wifi,
  Zap,
} from "lucide-react";
import type { EmergencyContact, Trip } from "../types";
import {
  fetch7DayForecast,
  fetchNearbyPlaces,
  googleMapsNearbyUrl,
  type DailyForecast,
  type NearbyCategory,
  type NearbyPlace,
} from "../lib/freeApis";
import { getCountryGuide } from "../data/countryGuides";
import { formatShortDate } from "../lib/utils";

interface SafetyRadarPanelProps {
  trip: Trip | null;
  contacts: EmergencyContact[];
}

const CATEGORIES: Array<{ id: NearbyCategory; label: string; query: string; icon: typeof Hospital }> = [
  { id: "hospital", label: "Hospitals", query: "hospital", icon: Hospital },
  { id: "pharmacy", label: "Pharmacies", query: "pharmacy", icon: Pill },
  { id: "police", label: "Police", query: "police station", icon: ShieldAlert },
  { id: "embassy", label: "Embassies", query: "embassy", icon: Building2 },
  { id: "fuel", label: "Fuel", query: "petrol pump fuel station", icon: Fuel },
  { id: "ev", label: "EV Chargers", query: "EV charging station", icon: Zap },
  { id: "wifi", label: "Wi-Fi Cafés", query: "cafe free wifi", icon: Wifi },
];

export function SafetyRadarPanel({ trip, contacts }: SafetyRadarPanelProps) {
  const defaultCity = trip?.cities[0];
  const [coords, setCoords] = useState<{ lat: number; lng: number; label: string }>({
    lat: defaultCity?.lat ?? 26.9124,
    lng: defaultCity?.lng ?? 75.7873,
    label: defaultCity?.name ?? "Jaipur",
  });
  const [category, setCategory] = useState<NearbyCategory>("hospital");
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forecast, setForecast] = useState<DailyForecast[]>([]);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  useEffect(() => {
    if (defaultCity) {
      setCoords({ lat: defaultCity.lat, lng: defaultCity.lng, label: defaultCity.name });
    }
  }, [defaultCity?.id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void fetchNearbyPlaces(coords.lat, coords.lng, category).then((res) => {
      if (!active) return;
      setPlaces(res.places);
      setError(res.error ?? null);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [coords.lat, coords.lng, category]);

  useEffect(() => {
    let active = true;
    void fetch7DayForecast(coords.lat, coords.lng).then((res) => {
      if (active) setForecast(res);
    });
    return () => {
      active = false;
    };
  }, [coords.lat, coords.lng]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsMessage("GPS is not supported in this browser.");
      return;
    }
    setGpsMessage("Getting your live coordinates…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setCoords({ lat, lng, label: "My Live GPS Location" });
        setGpsMessage(`GPS locked: ${lat}, ${lng}`);
      },
      () => setGpsMessage("Location permission denied — showing selected trip city instead.")
    );
  };

  const activeCatMeta = CATEGORIES.find((c) => c.id === category)!;
  const guide = getCountryGuide(defaultCity?.country ?? "India");
  const sosMapsLink = `https://www.google.com/maps?q=${coords.lat},${coords.lng}`;
  const sosWaText = encodeURIComponent(
    `SOS / TripInside Check-In: I am currently near ${coords.label}.\nLive pin: ${sosMapsLink}\nEmergency: ${guide.emergency.police}`
  );
  const primaryContactPhone = contacts[0]?.phone?.replace(/\D/g, "") ?? "";

  return (
    <div className="space-y-5">
      {/* Live SOS Banner */}
      <div className="rounded-2xl border border-red-200 bg-gradient-to-r from-[#7F1D1D] to-[#991B1B] p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-100">
              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
              Live Emergency Radar • OpenStreetMap Overpass
            </span>
            <h2 className="mt-2 font-display text-xl font-bold">
              Instant nearby help, road services & 1-tap GPS SOS.
            </h2>
            <p className="mt-1 text-xs text-red-100/90">
              Center: <strong>{coords.label}</strong> ({coords.lat.toFixed(3)}, {coords.lng.toFixed(3)}) • Local Emergency: <strong>{guide.emergency.police}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUseGps}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-white/15 px-3.5 text-xs font-bold text-white ring-1 ring-white/30 hover:bg-white/25"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              Use My GPS
            </button>
            <a
              href={`https://wa.me/${primaryContactPhone}?text=${sosWaText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-red-800 shadow-sm hover:bg-red-50"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Share SOS Pin
            </a>
          </div>
        </div>
        {gpsMessage ? <p className="mt-2 text-[11px] font-medium text-amber-200">{gpsMessage}</p> : null}
      </div>

      {/* Trip city quick switcher */}
      {trip && trip.cities.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-[#4B6075]">Scan around:</span>
          {trip.cities.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCoords({ lat: c.lat, lng: c.lng, label: c.name })}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                coords.label === c.name
                  ? "bg-[#0B6E99] text-white"
                  : "border border-[#E2E8F0] bg-white text-[#4B6075] hover:bg-[#F1F5F9]"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      ) : null}

      {/* Nearby Finder (OSM Overpass) */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-[#0F1D2B]">
            Nearby {activeCatMeta.label} (Free Live OpenStreetMap Data)
          </h3>
          <a
            href={googleMapsNearbyUrl(activeCatMeta.query, coords.lat, coords.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6E99] hover:text-[#085476]"
          >
            Open in Google Maps
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#0F1D2B] text-white"
                    : "border border-[#E2E8F0] bg-[#F7F9FB] text-[#4B6075] hover:bg-[#E2E8F0]/60"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {cat.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <p className="mt-4 text-xs text-[#4B6075]">Scanning live OpenStreetMap Overpass around {coords.label}…</p>
        ) : error ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <span>{error}</span>
            <a
              href={googleMapsNearbyUrl(activeCatMeta.query, coords.lat, coords.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold underline"
            >
              Search Google Maps ↗
            </a>
          </div>
        ) : places.length === 0 ? (
          <p className="mt-4 rounded-xl bg-[#F7F9FB] px-4 py-5 text-center text-xs text-[#4B6075]">
            No {activeCatMeta.label.toLowerCase()} mapped within search radius on OSM. Try opening Google Maps above.
          </p>
        ) : (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {places.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-3 text-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-[#0F1D2B]">{p.name}</p>
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#085476] ring-1 ring-[#CBD5E1]">
                      {p.distanceKm} km
                    </span>
                  </div>
                  {p.address ? <p className="mt-1 text-[11px] text-[#4B6075]">{p.address}</p> : null}
                  {p.phone ? (
                    <a
                      href={`tel:${p.phone}`}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      <Phone className="h-3 w-3" aria-hidden="true" />
                      {p.phone}
                    </a>
                  ) : null}
                </div>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#0B6E99] hover:text-[#085476]"
                >
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  Navigate ↗
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 7-Day Weather Alerts & Clothing Suggestions */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-center gap-2">
          <CloudRain className="h-4 w-4 text-[#0B6E99]" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-[#0F1D2B]">
            7-Day Weather Alerts & Clothing Guide — {coords.label}
          </h3>
        </div>
        {forecast.length === 0 ? (
          <p className="mt-3 text-xs text-[#4B6075]">Loading live Open-Meteo 7-day forecast…</p>
        ) : (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {forecast.slice(0, 7).map((day) => (
              <div
                key={day.date}
                className={`rounded-xl border p-3 text-xs ${
                  day.alert ? "border-amber-300 bg-amber-50/70" : "border-[#E2E8F0] bg-[#F7F9FB]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F1D2B]">{formatShortDate(day.date)}</span>
                  <span className="font-bold tabular-nums text-[#085476]">
                    {day.minC}° / {day.maxC}°C
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#4B6075] tabular-nums">
                  Rain {day.rainProb}% • Wind {day.windMaxKmh} km/h
                </p>
                {day.alert ? (
                  <p className="mt-1.5 inline-flex items-center gap-1 rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    {day.alert}
                  </p>
                ) : null}
                <p className="mt-2 flex items-start gap-1 text-[11px] text-[#334155]">
                  <Shirt className="mt-0.5 h-3 w-3 shrink-0 text-[#0B6E99]" aria-hidden="true" />
                  {day.clothing}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Printable Emergency Wallet Card */}
      <div className="rounded-2xl border-2 border-dashed border-red-300 bg-red-50/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-red-800">Emergency Wallet Card</p>
            <h3 className="font-display text-base font-bold text-[#0F1D2B]">
              {defaultCity ? `${defaultCity.name}, ${defaultCity.country}` : "Travel Safety Card"}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print cursor-pointer rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100"
          >
            Print Card
          </button>
        </div>
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
          <div className="rounded-xl bg-white p-3">
            <p className="text-[10px] font-bold uppercase text-[#64748B]">Police / SOS</p>
            <p className="font-display text-lg font-bold tabular-nums text-red-700">{guide.emergency.police}</p>
          </div>
          <div className="rounded-xl bg-white p-3">
            <p className="text-[10px] font-bold uppercase text-[#64748B]">Ambulance</p>
            <p className="font-display text-lg font-bold tabular-nums text-[#0F1D2B]">{guide.emergency.ambulance}</p>
          </div>
          <div className="rounded-xl bg-white p-3">
            <p className="text-[10px] font-bold uppercase text-[#64748B]">Trusted Contact</p>
            <p className="truncate font-bold text-[#0F1D2B]">{contacts[0]?.name || "Add in Utilities"}</p>
            <p className="text-[11px] text-[#4B6075]">{contacts[0]?.phone || "—"}</p>
          </div>
        </div>
      </div>

      {/* Lost Passport Quick Guide */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <h3 className="font-display text-base font-bold text-[#0F1D2B]">Lost Passport Recovery Protocol</h3>
        <ol className="mt-2.5 grid gap-2 text-xs text-[#334155] sm:grid-cols-2">
          <li className="rounded-xl bg-[#F7F9FB] p-3"><strong>1. File Police Report:</strong> Request a stamped FIR/loss receipt immediately (required for embassy & insurance).</li>
          <li className="rounded-xl bg-[#F7F9FB] p-3"><strong>2. Contact Nearest Embassy:</strong> Use the <em>Embassies</em> filter above to navigate directly and request an Emergency Certificate.</li>
          <li className="rounded-xl bg-[#F7F9FB] p-3"><strong>3. Show Digital Backup:</strong> Keep masked passport number & scan copy inside <em>Tools → Utilities → Document Vault</em>.</li>
          <li className="rounded-xl bg-[#F7F9FB] p-3"><strong>4. Notify Airline & Insurer:</strong> Freeze outgoing check-ins and file claim with police receipt + boarding passes.</li>
        </ol>
      </div>
    </div>
  );
}
