import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { ExternalLink, Globe2, Map as MapIcon, MapPin, Navigation } from "lucide-react";
import type { CityStop, DistanceUnit } from "../types";
import { formatDistance, formatShortDate, haversineKm, isReducedMotionPreferred } from "../lib/utils";
import { googleMapsEmbedUrl, googleMapsRouteUrl } from "../data/services";

interface RouteMapProps {
  cities: CityStop[];
  activeCityId: string | null;
  units: DistanceUnit;
  onSelectCity: (cityId: string) => void;
  heightClass?: string;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function RouteMap({
  cities,
  activeCityId,
  units,
  onSelectCity,
  heightClass = "h-[480px] lg:h-[calc(100vh-140px)]",
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [tileError, setTileError] = useState(false);
  const [mode, setMode] = useState<"leaflet" | "google">("leaflet");
  const [baseLayer, setBaseLayer] = useState<"standard" | "satellite" | "terrain">("standard");

  // Initialize Leaflet map when in leaflet mode; cleanly tear down when toggled to google mode
  useEffect(() => {
    if (mode !== "leaflet" || !containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      zoomControl: false,
      scrollWheelZoom: true,
    }).setView([25.5, 75.0], 5);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const tileUrl =
      baseLayer === "satellite"
        ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        : baseLayer === "terrain"
          ? "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
          : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
    const attribution =
      baseLayer === "satellite"
        ? "Tiles &copy; Esri"
        : baseLayer === "terrain"
          ? "&copy; OpenTopoMap"
          : "&copy; OpenStreetMap contributors";

    const tileLayer = L.tileLayer(tileUrl, { attribution, maxZoom: baseLayer === "terrain" ? 17 : 19 });

    let failedTiles = 0;
    tileLayer.on("tileerror", () => {
      failedTiles++;
      if (failedTiles >= 4) setTileError(true);
    });
    tileLayer.on("tileload", () => {
      setTileError(false);
    });

    tileLayer.addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [mode, baseLayer]);

  // Update markers & route polylines whenever cities, selection, or mode change
  useEffect(() => {
    if (mode !== "leaflet") return;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (cities.length === 0) return;

    const coords: L.LatLngExpression[] = cities.map((c) => [c.lat, c.lng]);

    if (cities.length >= 2) {
      L.polyline(coords, {
        color: "#0B6E99",
        weight: 3,
        opacity: 0.78,
        dashArray: "7 7",
      }).addTo(group);
    }

    cities.forEach((city, idx) => {
      const isSelected = city.id === activeCityId;
      const icon = L.divIcon({
        className: "",
        html: `<div class="gt-pin ${isSelected ? "gt-pin-active" : ""}">${idx + 1}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      const marker = L.marker([city.lat, city.lng], { icon }).addTo(group);
      marker.bindTooltip(
        `<div style="font-weight:600;color:#0F1D2B">${idx + 1}. ${escapeHtml(city.name)}</div><div style="font-size:11px;color:#4B6075">${escapeHtml(formatShortDate(city.arrivalDate))} – ${escapeHtml(formatShortDate(city.departureDate))}</div>`,
        { direction: "top", offset: [0, -14] }
      );
      marker.on("click", () => onSelectCity(city.id));
    });

    const size = map.getSize();
    if (size.x === 0 || size.y === 0) return;

    const animate = !isReducedMotionPreferred();
    const active = cities.find((c) => c.id === activeCityId);
    try {
      map.invalidateSize();
      if (active && Number.isFinite(active.lat) && Number.isFinite(active.lng)) {
        map.flyTo([active.lat, active.lng], Math.max(map.getZoom(), 6), {
          animate,
          duration: 0.6,
        });
      } else if (coords.length === 1) {
        map.setView(coords[0], 7, { animate });
      } else {
        const bounds = L.latLngBounds(coords);
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [48, 48], animate, duration: 0.6 });
        }
      }
    } catch {
      // ignore transient resize/visibility errors
    }
  }, [cities, activeCityId, onSelectCity, mode]);

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || cities.length === 0) return;
    const animate = !isReducedMotionPreferred();
    if (cities.length === 1) {
      map.flyTo([cities[0].lat, cities[0].lng], 7, { animate, duration: 0.5 });
    } else {
      map.fitBounds(
        L.latLngBounds(cities.map((c) => [c.lat, c.lng])),
        { padding: [48, 48], animate, duration: 0.5 }
      );
    }
  };

  let totalKm = 0;
  for (let i = 1; i < cities.length; i++) {
    totalKm += haversineKm(cities[i - 1].lat, cities[i - 1].lng, cities[i].lat, cities[i].lng);
  }

  const embedCity = cities.find((c) => c.id === activeCityId) ?? cities[0] ?? null;

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#E6F3F8] ${heightClass}`}>
      {mode === "leaflet" ? (
        <div ref={containerRef} className="h-full w-full" aria-label="Interactive route map" />
      ) : embedCity ? (
        <div className="relative h-full w-full bg-[#E6F3F8]">
          {/* Fallback shown beneath iframe while loading or if embed is blocked by network/adblocker */}
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <Globe2 className="h-8 w-8 text-[#0B6E99]" aria-hidden="true" />
            <p className="mt-2 font-display text-sm font-bold text-[#0F1D2B]">
              Loading Google Maps for {embedCity.name}…
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#4B6075]">
              If your browser or network blocks embedded Google Maps, open it directly in a new tab.
            </p>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${embedCity.lat},${embedCity.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0B6E99] px-4 py-2 text-xs font-semibold text-white hover:bg-[#085476]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open {embedCity.name} in Google Maps
            </a>
          </div>
          <iframe
            key={embedCity.id}
            title={`Google Maps view of ${embedCity.name}, ${embedCity.country}`}
            src={googleMapsEmbedUrl(embedCity)}
            className="relative z-10 h-full w-full border-0 bg-transparent"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      ) : null}

      {/* Top translucent control bar */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/92 px-3 py-1.5 text-[11px] font-semibold text-[#0F1D2B] shadow-sm backdrop-blur-md">
          <MapPin className="h-3.5 w-3.5 text-[#0B6E99]" aria-hidden="true" />
          {mode === "leaflet" ? (
            <>
              <span className="tabular-nums">
                {cities.length} {cities.length === 1 ? "Stop" : "Stops"}
              </span>
              {cities.length >= 2 ? (
                <>
                  <span className="text-[#CBD5E1]">|</span>
                  <span className="tabular-nums text-[#4B6075]">{formatDistance(totalKm, units)}</span>
                </>
              ) : null}
            </>
          ) : (
            <span className="max-w-[140px] truncate">{embedCity?.name ?? "Google Maps"}</span>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          {/* Leaflet / Google Maps Toggle */}
          <div
            role="group"
            aria-label="Map provider"
            className="inline-flex items-center rounded-full border border-white/80 bg-white/92 p-0.5 shadow-sm backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => setMode("leaflet")}
              aria-pressed={mode === "leaflet"}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                mode === "leaflet" ? "bg-[#0B6E99] text-white" : "text-[#4B6075] hover:text-[#0F1D2B]"
              }`}
            >
              <MapIcon className="h-3 w-3" aria-hidden="true" />
              Route
            </button>
            <button
              type="button"
              onClick={() => setMode("google")}
              aria-pressed={mode === "google"}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                mode === "google" ? "bg-[#0B6E99] text-white" : "text-[#4B6075] hover:text-[#0F1D2B]"
              }`}
            >
              <Globe2 className="h-3 w-3" aria-hidden="true" />
              Google Maps
            </button>
          </div>

          {mode === "leaflet" ? (
            <div
              role="group"
              aria-label="Map layer"
              className="hidden items-center rounded-full border border-white/80 bg-white/92 p-0.5 shadow-sm backdrop-blur-md sm:inline-flex"
            >
              {(["standard", "satellite", "terrain"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setBaseLayer(l)}
                  className={`cursor-pointer rounded-full px-2 py-1 text-[10px] font-semibold capitalize transition-colors ${
                    baseLayer === l ? "bg-[#0F1D2B] text-white" : "text-[#4B6075] hover:text-[#0F1D2B]"
                  }`}
                >
                  {l === "standard" ? "Map" : l}
                </button>
              ))}
            </div>
          ) : null}

          {mode === "leaflet" && cities.length > 0 ? (
            <button
              type="button"
              onClick={handleFitAll}
              title="Fit all stops"
              aria-label="Fit all stops"
              className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-full border border-white/80 bg-white/92 px-2.5 py-1 text-[11px] font-semibold text-[#085476] shadow-sm backdrop-blur-md transition-colors hover:bg-white"
            >
              <Navigation className="h-3 w-3" aria-hidden="true" />
              Fit
            </button>
          ) : null}

          {cities.length > 0 ? (
            <a
              href={googleMapsRouteUrl(cities)}
              target="_blank"
              rel="noopener noreferrer"
              title="Open multi-city directions in Google Maps"
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-white/80 bg-[#0F1D2B]/90 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md transition-colors hover:bg-[#0F1D2B]"
            >
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              Directions
            </a>
          ) : null}
        </div>
      </div>

      {/* Offline tile fallback */}
      {mode === "leaflet" && tileError ? (
        <div className="absolute inset-x-4 bottom-4 z-[400] rounded-xl border border-amber-200 bg-white/95 p-3 text-xs text-[#0F1D2B] shadow-md">
          <p className="font-semibold text-amber-800">Map tiles unavailable offline</p>
          <p className="mt-0.5 text-[#4B6075]">
            Your ordered route stops are still interactive below:
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {cities.map((c, idx) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCity(c.id)}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium ${
                  c.id === activeCityId
                    ? "bg-[#D97706] text-white"
                    : "bg-[#E6F3F8] text-[#085476]"
                }`}
              >
                {idx + 1}. {c.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {cities.length === 0 ? (
        <div className="absolute inset-0 z-[300] flex flex-col items-center justify-center bg-[#E6F3F8]/90 px-6 text-center">
          <MapPin className="h-8 w-8 text-[#0B6E99]" aria-hidden="true" />
          <p className="mt-2 font-display text-base font-semibold text-[#0F1D2B]">
            Add your first city stop
          </p>
          <p className="mt-1 max-w-xs text-xs text-[#4B6075]">
            Pins, geodesic routes, and Google Maps embeds appear here automatically.
          </p>
        </div>
      ) : null}
    </div>
  );
}
