import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, StyleSpecification } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";

// Point MapLibre v6 to Vite's bundled worker so GeoJSON great-circle arcs load cleanly in dev & prod.
maplibregl.setWorkerUrl(maplibreWorkerUrl);
import {
  CloudSun,
  Compass,
  ExternalLink,
  Globe2,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Satellite,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { DESTINATIONS } from "../data/destinations";
import type { CurrencyCode, DestinationTemplate, Trip, WeatherInfo } from "../types";
import { streetViewUrl } from "../lib/freeApis";
import { fetchCityWeather } from "../lib/services";
import { formatMoney } from "../lib/utils";

interface GlobeAtlasProps {
  trips: Trip[];
  currency: CurrencyCode;
  onSelectDestination?: (dest: DestinationTemplate) => void;
}

type LayerKey = "satellite" | "atlas" | "terrain";

interface InspectedPlace {
  kind: "curated" | "world";
  id: string;
  name: string;
  subtitle: string;
  address?: string;
  lat: number;
  lng: number;
  dest?: DestinationTemplate;
}

interface SearchHit {
  id: string;
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
  zoom: number;
  kind: "curated" | "world";
  dest?: DestinationTemplate;
}

const DEFAULT_CENTER: [number, number] = [74.5, 22.0];
const DEFAULT_ZOOM = 2.05;

function buildGlobeStyle(layer: LayerKey): StyleSpecification {
  const baseSource =
    layer === "satellite"
      ? {
          type: "raster" as const,
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
        }
      : layer === "terrain"
        ? {
            type: "raster" as const,
            tiles: ["https://a.tile.opentopomap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 17,
            attribution: "© OpenTopoMap (CC-BY-SA), © OpenStreetMap",
          }
        : {
            type: "raster" as const,
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 19,
            attribution: "© OpenStreetMap contributors",
          };

  const sources: StyleSpecification["sources"] = {
    base: baseSource,
  };

  const layers: StyleSpecification["layers"] = [
    {
      id: "space-bg",
      type: "background",
      paint: { "background-color": layer === "satellite" ? "#050d18" : "#0b1929" },
    },
    {
      id: "base-raster",
      type: "raster",
      source: "base",
      minzoom: 0,
      maxzoom: 22,
    },
  ];

  // Overlay real-world country borders & accurate place labels onto satellite imagery
  if (layer === "satellite") {
    sources.labels = {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: "Boundaries & labels © Esri",
    };
    layers.push({
      id: "world-labels",
      type: "raster",
      source: "labels",
      minzoom: 0,
      maxzoom: 22,
    });
  }

  return {
    version: 8,
    projection: { type: "globe" },
    sky: {
      "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.85, 5, 0.75, 7, 0],
    },
    sources,
    layers,
  };
}

/**
 * Computes great-circle spherical interpolation segments between two real WGS84 points,
 * splitting cleanly at the ±180° antimeridian so Pacific flights never wrap flat.
 */
function greatCircleSegments(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  steps = 48
): Array<Array<[number, number]>> {
  const toRad = Math.PI / 180;
  const toDeg = 180 / Math.PI;
  const lat1 = from.lat * toRad;
  const lon1 = from.lng * toRad;
  const lat2 = to.lat * toRad;
  const lon2 = to.lng * toRad;

  const v1 = [Math.cos(lat1) * Math.cos(lon1), Math.cos(lat1) * Math.sin(lon1), Math.sin(lat1)];
  const v2 = [Math.cos(lat2) * Math.cos(lon2), Math.cos(lat2) * Math.sin(lon2), Math.sin(lat2)];
  const dot = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
  const omega = Math.acos(dot);

  const segments: Array<Array<[number, number]>> = [];
  let current: Array<[number, number]> = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let x: number;
    let y: number;
    let z: number;
    if (omega < 1e-4) {
      x = v1[0];
      y = v1[1];
      z = v1[2];
    } else {
      const s = Math.sin(omega);
      const a = Math.sin((1 - t) * omega) / s;
      const b = Math.sin(t * omega) / s;
      x = a * v1[0] + b * v2[0];
      y = a * v1[1] + b * v2[1];
      z = a * v1[2] + b * v2[2];
    }
    const lat = Math.asin(Math.max(-1, Math.min(1, z))) * toDeg;
    const lng = Math.atan2(y, x) * toDeg;

    if (current.length > 0 && Math.abs(lng - current[current.length - 1][0]) > 180) {
      segments.push(current);
      current = [];
    }
    current.push([lng, lat]);
  }
  if (current.length > 1) segments.push(current);
  return segments;
}

function buildTripRoutesGeoJson(trips: Trip[]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  trips.forEach((trip) => {
    for (let i = 0; i < trip.cities.length - 1; i++) {
      const a = trip.cities[i];
      const b = trip.cities[i + 1];
      if (!Number.isFinite(a.lat) || !Number.isFinite(a.lng) || !Number.isFinite(b.lat) || !Number.isFinite(b.lng)) {
        continue;
      }
      const segments = greatCircleSegments(a, b, 48);
      segments.forEach((coords, segIdx) => {
        features.push({
          type: "Feature",
          properties: { id: `${trip.id}-${i}-${segIdx}`, title: `${a.name} → ${b.name}` },
          geometry: { type: "LineString", coordinates: coords },
        });
      });
    }
  });
  return { type: "FeatureCollection", features };
}

function formatCoord(lat: number, lng: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lng).toFixed(4)}° ${ew}`;
}

function googleMapsPlaceUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/**
 * Real-world WebGL 3D Atlas powered by MapLibre GL JS native globe projection.
 * Uses real Esri World Imagery satellite tiles + country borders/place labels,
 * OpenStreetMap streets, and OpenTopoMap terrain — zero API keys, zero fake continents.
 */
export function GlobeAtlas({ trips, currency, onSelectDestination }: GlobeAtlasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const customMarkerRef = useRef<maplibregl.Marker | null>(null);
  const autoSpinRef = useRef(false);
  const interactingRef = useRef(false);
  const tripsRef = useRef(trips);
  tripsRef.current = trips;

  const [layer, setLayer] = useState<LayerKey>("satellite");
  const [autoSpin, setAutoSpin] = useState(false);
  const [showPins, setShowPins] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const [selected, setSelected] = useState<InspectedPlace>(() => ({
    kind: "curated",
    id: DESTINATIONS[0].id,
    name: DESTINATIONS[0].name,
    subtitle: `${DESTINATIONS[0].country} • Best: ${DESTINATIONS[0].bestSeason}`,
    lat: DESTINATIONS[0].lat,
    lng: DESTINATIONS[0].lng,
    dest: DESTINATIONS[0],
  }));
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [reverseLoading, setReverseLoading] = useState(false);

  // Real-world search (Nominatim + curated)
  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

  // Helper to ensure trip route source + layers exist after initial load or style swap
  const syncTripRoutes = (map: maplibregl.Map, currentTrips: Trip[]) => {
    const data = buildTripRoutesGeoJson(currentTrips);
    const existing = map.getSource("trip-routes") as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
      return;
    }
    if (!map.isStyleLoaded()) return;
    map.addSource("trip-routes", { type: "geojson", data });
    map.addLayer({
      id: "trip-routes-glow",
      type: "line",
      source: "trip-routes",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#f59e0b",
        "line-width": 6,
        "line-opacity": 0.28,
        "line-blur": 3,
      },
    });
    map.addLayer({
      id: "trip-routes-line",
      type: "line",
      source: "trip-routes",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#fbbf24",
        "line-width": 2.4,
        "line-dasharray": [2, 1.5],
      },
    });
  };

  // Fetch live Open-Meteo weather whenever inspected location changes
  useEffect(() => {
    let active = true;
    setWeather(null);
    void fetchCityWeather(selected.lat, selected.lng).then((info) => {
      if (active) setWeather(info);
    });
    return () => {
      active = false;
    };
  }, [selected.lat, selected.lng]);

  // Initialize MapLibre 3D Globe once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: el,
        style: buildGlobeStyle("satellite"),
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        minZoom: 1.15,
        maxZoom: 17,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        attributionControl: { compact: true },
        canvasContextAttributes: { antialias: true },
      });
    } catch {
      setWebglError("WebGL 3D rendering is unavailable in this browser context.");
      return;
    }

    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

    map.on("error", (ev: { error?: { message?: string } }) => {
      // Only surface fatal initialization errors, ignore transient tile hiccups
      if (ev.error && /webgl/i.test(String(ev.error.message || ""))) {
        setWebglError("WebGL failed to initialize for the 3D globe.");
      }
    });

    map.on("style.load", () => {
      try {
        map.setProjection({ type: "globe" });
      } catch {
        // Projection already set via style spec
      }
      el.classList.toggle("ti-globe-zoomed", map.getZoom() >= 4.2);
      syncTripRoutes(map, tripsRef.current);
      setReady(true);
    });

    map.on("zoom", () => {
      el.classList.toggle("ti-globe-zoomed", map.getZoom() >= 4.2);
    });

    const onInteractStart = () => {
      interactingRef.current = true;
    };
    const onInteractEnd = () => {
      interactingRef.current = false;
    };
    map.on("mousedown", onInteractStart);
    map.on("touchstart", onInteractStart);
    map.on("dragstart", onInteractStart);
    map.on("mouseup", onInteractEnd);
    map.on("touchend", onInteractEnd);
    map.on("dragend", onInteractEnd);

    // Click anywhere on the real Earth to reverse-geocode accurate place name + weather
    map.on("click", async (e: maplibregl.MapMouseEvent) => {
      // Ignore clicks that originated on a curated destination marker button
      const target = e.originalEvent.target as HTMLElement | null;
      if (target?.closest(".ti-globe-pin")) return;

      setAutoSpin(false);
      const lat = e.lngLat.lat;
      const lng = Math.max(-180, Math.min(180, ((e.lngLat.lng + 540) % 360) - 180));

      // Place temporary marker immediately
      if (customMarkerRef.current) customMarkerRef.current.remove();
      const pin = document.createElement("div");
      pin.className = "ti-globe-custom-pin";
      customMarkerRef.current = new maplibregl.Marker({ element: pin, anchor: "center" })
        .setLngLat([lng, lat])
        .addTo(map);

      setReverseLoading(true);
      setSelected({
        kind: "world",
        id: `pin-${lat.toFixed(4)}-${lng.toFixed(4)}`,
        name: "Locating place...",
        subtitle: formatCoord(lat, lng),
        lat,
        lng,
      });

      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&addressdetails=1&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`,
          { headers: { Accept: "application/json" } }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            name?: string;
            display_name?: string;
            error?: string;
            address?: {
              city?: string;
              town?: string;
              village?: string;
              county?: string;
              state?: string;
              country?: string;
              ocean?: string;
              sea?: string;
            };
          };
          const addr = data.address;
          const label =
            data.name ||
            addr?.city ||
            addr?.town ||
            addr?.village ||
            addr?.state ||
            addr?.ocean ||
            addr?.sea ||
            (data.error ? "Open Ocean / Remote Area" : data.display_name?.split(",")[0]) ||
            "Selected Location";
          const regionSub = [addr?.state, addr?.country].filter(Boolean).join(", ") || "Real-world WGS84 point";
          setSelected({
            kind: "world",
            id: `pin-${lat.toFixed(4)}-${lng.toFixed(4)}`,
            name: label,
            subtitle: regionSub,
            address: data.display_name,
            lat,
            lng,
          });
        } else {
          setSelected({
            kind: "world",
            id: `pin-${lat.toFixed(4)}-${lng.toFixed(4)}`,
            name: "Pinned Location",
            subtitle: formatCoord(lat, lng),
            lat,
            lng,
          });
        }
      } catch {
        setSelected({
          kind: "world",
          id: `pin-${lat.toFixed(4)}-${lng.toFixed(4)}`,
          name: "Pinned Location",
          subtitle: formatCoord(lat, lng),
          lat,
          lng,
        });
      } finally {
        setReverseLoading(false);
      }
    });

    // Smooth optional globe rotation (stops immediately when user drags or zooms in)
    let raf = 0;
    let last = performance.now();
    const spinLoop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      if (autoSpinRef.current && !interactingRef.current && map.getZoom() < 4.5) {
        const c = map.getCenter();
        map.jumpTo({ center: [c.lng + dt * 0.006, c.lat] });
      }
      raf = requestAnimationFrame(spinLoop);
    };
    raf = requestAnimationFrame(spinLoop);

    return () => {
      cancelAnimationFrame(raf);
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      if (customMarkerRef.current) {
        customMarkerRef.current.remove();
        customMarkerRef.current = null;
      }
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch between Satellite, Atlas (OSM), and Terrain (OpenTopoMap)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setStyle(buildGlobeStyle(layer));
  }, [layer]);

  // Keep active trip great-circle arcs synced
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    syncTripRoutes(map, trips);
  }, [trips, ready]);

  // Plot accurate WGS84 markers for curated destinations
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current.clear();
    if (!showPins) return;

    DESTINATIONS.forEach((dest) => {
      const isSelected = selected.kind === "curated" && selected.id === dest.id;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `ti-globe-pin ${isSelected ? "ti-globe-pin-active" : ""}`;
      btn.setAttribute("aria-label", `${dest.name}, ${dest.country}`);
      btn.title = `${dest.name}, ${dest.country}`;

      const dot = document.createElement("span");
      dot.className = "ti-globe-pin-dot";
      btn.appendChild(dot);

      const label = document.createElement("span");
      label.className = "ti-globe-pin-label";
      label.textContent = dest.name;
      btn.appendChild(label);

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        setAutoSpin(false);
        if (customMarkerRef.current) {
          customMarkerRef.current.remove();
          customMarkerRef.current = null;
        }
        setSelected({
          kind: "curated",
          id: dest.id,
          name: dest.name,
          subtitle: `${dest.country} • Best: ${dest.bestSeason}`,
          lat: dest.lat,
          lng: dest.lng,
          dest,
        });
        map.flyTo({
          center: [dest.lng, dest.lat],
          zoom: Math.max(map.getZoom(), 5.5),
          speed: 1.25,
          curve: 1.3,
          essential: true,
        });
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: "left" })
        .setLngLat([dest.lng, dest.lat])
        .addTo(map);
      markersRef.current.set(dest.id, marker);
    });
  }, [ready, showPins, selected.id, selected.kind]);

  // Debounced live Nominatim search for ANY real-world location on Earth
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchHits([]);
      setSearchLoading(false);
      return;
    }

    const ql = q.toLowerCase();
    const localHits: SearchHit[] = DESTINATIONS.filter(
      (d) => d.name.toLowerCase().includes(ql) || d.country.toLowerCase().includes(ql)
    )
      .slice(0, 4)
      .map((d) => ({
        id: `curated-${d.id}`,
        name: d.name,
        subtitle: `${d.country} • Curated guide`,
        lat: d.lat,
        lng: d.lng,
        zoom: 7.5,
        kind: "curated",
        dest: d,
      }));

    setSearchHits(localHits);
    if (q.length < 3) {
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    setSearchLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(q)}`,
          { signal: controller.signal, headers: { Accept: "application/json" } }
        );
        if (!res.ok) return;
        const data = (await res.json()) as Array<{
          place_id: number;
          name?: string;
          display_name?: string;
          lat: string;
          lon: string;
          addresstype?: string;
          address?: { country?: string; state?: string; city?: string; town?: string };
        }>;
        const osmHits = data
          .map((item): SearchHit | null => {
            const lat = Number(item.lat);
            const lng = Number(item.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const kindZoom =
              item.addresstype === "country"
                ? 4.2
                : item.addresstype === "state"
                  ? 6
                  : item.addresstype === "city" || item.addresstype === "town"
                    ? 10.5
                    : 13.5;
            return {
              id: `osm-${item.place_id}`,
              name: item.name || item.display_name?.split(",")[0] || q,
              subtitle: item.display_name || "",
              lat,
              lng,
              zoom: kindZoom,
              kind: "world",
            };
          })
          .filter((x): x is SearchHit => x !== null);

        const seen = new Set(localHits.map((h) => `${h.lat.toFixed(1)},${h.lng.toFixed(1)}`));
        const merged = [...localHits];
        for (const h of osmHits) {
          const key = `${h.lat.toFixed(1)},${h.lng.toFixed(1)}`;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(h);
          }
        }
        setSearchHits(merged.slice(0, 7));
      } catch {
        // abort or network issue — keep local curated matches
      } finally {
        setSearchLoading(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const selectSearchHit = (hit: SearchHit) => {
    const map = mapRef.current;
    setSearchOpen(false);
    setSearchQuery(hit.name);
    setAutoSpin(false);

    if (hit.kind === "curated" && hit.dest) {
      if (customMarkerRef.current) {
        customMarkerRef.current.remove();
        customMarkerRef.current = null;
      }
      setSelected({
        kind: "curated",
        id: hit.dest.id,
        name: hit.dest.name,
        subtitle: `${hit.dest.country} • Best: ${hit.dest.bestSeason}`,
        lat: hit.dest.lat,
        lng: hit.dest.lng,
        dest: hit.dest,
      });
    } else {
      if (map) {
        if (customMarkerRef.current) customMarkerRef.current.remove();
        const pin = document.createElement("div");
        pin.className = "ti-globe-custom-pin";
        customMarkerRef.current = new maplibregl.Marker({ element: pin, anchor: "center" })
          .setLngLat([hit.lng, hit.lat])
          .addTo(map);
      }
      setSelected({
        kind: "world",
        id: hit.id,
        name: hit.name,
        subtitle: hit.subtitle.split(",").slice(1, 3).join(",").trim() || "OpenStreetMap verified",
        address: hit.subtitle,
        lat: hit.lat,
        lng: hit.lng,
      });
    }

    map?.flyTo({
      center: [hit.lng, hit.lat],
      zoom: hit.zoom,
      speed: 1.35,
      curve: 1.35,
      essential: true,
    });
  };

  const resetGlobe = () => {
    setAutoSpin(false);
    mapRef.current?.flyTo({
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      pitch: 0,
      bearing: 0,
      speed: 1.2,
    });
  };

  const zoomCloser = () => {
    setAutoSpin(false);
    mapRef.current?.flyTo({
      center: [selected.lng, selected.lat],
      zoom: 12.5,
      pitch: 32,
      speed: 1.3,
    });
  };

  return (
    <div className="grid gap-4 rounded-3xl border border-[#1E3A5F] bg-[#071524] p-4 text-white lg:grid-cols-12 lg:p-5">
      <div className="relative min-h-[430px] overflow-hidden rounded-2xl border border-white/10 bg-[#050d18] sm:min-h-[520px] lg:col-span-8">
        {webglError ? (
          <div className="flex h-full min-h-[430px] flex-col items-center justify-center gap-3 p-6 text-center">
            <Globe2 className="h-10 w-10 text-sky-400" aria-hidden="true" />
            <p className="font-display text-lg font-bold text-white">Real-World 3D Globe Unavailable</p>
            <p className="max-w-sm text-xs text-slate-300">{webglError}</p>
            <a
              href={googleMapsPlaceUrl(selected.lat, selected.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0B6E99] px-4 text-xs font-bold text-white hover:bg-[#0D82B5]"
            >
              Open in Google Maps
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        ) : (
          <div ref={containerRef} className="h-full min-h-[430px] w-full sm:min-h-[520px]" />
        )}

        {/* Top-left live real-world place search */}
        <div className="absolute left-3 top-3 z-20 w-[calc(100%-1.5rem)] max-w-xs sm:w-72">
          <div className="relative flex items-center rounded-xl border border-white/20 bg-[#071524]/88 shadow-lg backdrop-blur-md">
            <Search className="ml-3 h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search any real city or landmark..."
              aria-label="Search real-world places on 3D Atlas"
              className="h-9 w-full bg-transparent px-2.5 text-xs text-white placeholder:text-slate-400 focus:outline-none"
            />
            {searchLoading ? (
              <Loader2 className="mr-2.5 h-3.5 w-3.5 animate-spin text-sky-300" aria-hidden="true" />
            ) : searchQuery ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery("");
                  setSearchHits([]);
                }}
                className="mr-2 cursor-pointer rounded p-0.5 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {searchOpen && searchHits.length > 0 ? (
            <ul className="mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-white/15 bg-[#071524]/95 p-1 shadow-2xl backdrop-blur-md">
              {searchHits.map((hit) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    onClick={() => selectSearchHit(hit)}
                    className="flex w-full cursor-pointer items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/10"
                  >
                    <MapPin
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        hit.kind === "curated" ? "text-amber-400" : "text-sky-400"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">{hit.name}</p>
                      <p className="truncate text-[10px] text-slate-400">{hit.subtitle}</p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {/* Top-right real-world map layer switcher */}
        <div className="absolute right-3 top-3 z-20 hidden items-center gap-1 rounded-xl border border-white/20 bg-[#071524]/88 p-1 shadow-lg backdrop-blur-md sm:flex">
          {(
            [
              { id: "satellite", label: "Satellite", icon: Satellite },
              { id: "atlas", label: "Atlas", icon: Layers },
              { id: "terrain", label: "Terrain", icon: Mountain },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setLayer(id)}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                layer === id ? "bg-[#0B6E99] text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {/* Bottom-left quick controls */}
        <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowPins((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md transition-colors ${
              showPins
                ? "border-sky-400/40 bg-[#0B6E99]/80 text-white"
                : "border-white/20 bg-[#071524]/85 text-slate-300 hover:text-white"
            }`}
          >
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {showPins ? "Curated Pins" : "Pins Hidden"}
          </button>
          <button
            type="button"
            onClick={resetGlobe}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-[#071524]/85 px-2.5 py-1 text-[11px] font-semibold text-slate-200 backdrop-blur-md hover:bg-white/15"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Globe View
          </button>
          <button
            type="button"
            onClick={() => setAutoSpin((s) => !s)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-[#071524]/85 px-2.5 py-1 text-[11px] font-semibold text-slate-200 backdrop-blur-md hover:bg-white/15"
          >
            {autoSpin ? <Pause className="h-3 w-3" aria-hidden="true" /> : <Play className="h-3 w-3" aria-hidden="true" />}
            {autoSpin ? "Pause" : "Spin"}
          </button>
        </div>

        {/* Mobile layer toggle strip */}
        <div className="absolute left-3 top-14 z-10 flex items-center gap-1 rounded-xl border border-white/20 bg-[#071524]/88 p-1 backdrop-blur-md sm:hidden">
          {(["satellite", "atlas", "terrain"] as const).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setLayer(id)}
              className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-semibold capitalize ${
                layer === id ? "bg-[#0B6E99] text-white" : "text-slate-300"
              }`}
            >
              {id}
            </button>
          ))}
        </div>
      </div>

      {/* Right-hand accurate location inspector */}
      <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.04] p-5 lg:col-span-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              {selected.kind === "curated" ? (
                <Sparkles className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Compass className="h-3 w-3" aria-hidden="true" />
              )}
              {selected.kind === "curated" ? selected.dest?.region : "Real-World Pin"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              {layer === "satellite" ? "Live Satellite" : layer === "terrain" ? "OpenTopoMap" : "OpenStreetMap"}
            </span>
          </div>

          <h3 className="mt-2.5 flex items-center gap-2 font-display text-2xl font-bold leading-tight text-white">
            {reverseLoading ? <Loader2 className="h-5 w-5 animate-spin text-sky-300" aria-hidden="true" /> : null}
            {selected.name}
          </h3>
          <p className="mt-0.5 text-xs text-sky-200">{selected.subtitle}</p>
          <p className="mt-1 font-mono text-[11px] text-slate-400">{formatCoord(selected.lat, selected.lng)}</p>

          {selected.kind === "curated" && selected.dest ? (
            <p className="mt-3 text-xs leading-relaxed text-slate-300">{selected.dest.tagline}</p>
          ) : selected.address ? (
            <p className="mt-3 text-xs leading-relaxed text-slate-300">{selected.address}</p>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              Click any city, landmark, mountain, or ocean anywhere on the globe to inspect its real name, coordinates, and live weather.
            </p>
          )}

          {/* Live Open-Meteo weather readout */}
          <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-sky-200">
                <CloudSun className="h-4 w-4" aria-hidden="true" />
                Live Weather
              </span>
              <span className="text-[10px] text-slate-400">Open-Meteo</span>
            </div>
            {weather ? (
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="font-display text-xl font-bold tabular-nums text-white">{weather.tempC}°C</span>
                <span className="text-[11px] text-slate-300">
                  {weather.label} • {weather.windKmh} km/h
                </span>
              </div>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-400">Fetching live conditions...</p>
            )}
          </div>

          {selected.kind === "curated" && selected.dest ? (
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-white/[0.05] p-2.5">
                <p className="text-[10px] text-slate-400">Est. Daily</p>
                <p className="font-bold tabular-nums text-white">
                  {formatMoney(selected.dest.avgDailyUsd, currency)}
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.05] p-2.5">
                <p className="text-[10px] text-slate-400">Ideal Stay</p>
                <p className="font-bold tabular-nums text-white">{selected.dest.suggestedDays} days</p>
              </div>
            </div>
          ) : null}

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={zoomCloser}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#C86D18] text-xs font-bold text-white transition-colors hover:bg-[#A8570E]"
            >
              <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
              Zoom to Street Level
            </button>

            {selected.kind === "curated" && selected.dest && onSelectDestination ? (
              <button
                type="button"
                onClick={() => onSelectDestination(selected.dest!)}
                className="h-10 cursor-pointer rounded-xl bg-[#0B6E99] text-xs font-bold text-white transition-colors hover:bg-[#0D82B5]"
              >
                Inspect Insider Guide
              </button>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <a
                href={streetViewUrl(selected.lat, selected.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/[0.05] text-[11px] font-semibold text-white hover:bg-white/10"
              >
                360° View
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a
                href={googleMapsPlaceUrl(selected.lat, selected.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/[0.05] text-[11px] font-semibold text-white hover:bg-white/10"
              >
                Google Maps
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        <p className="mt-4 text-[10px] leading-relaxed text-slate-400">
          Real WGS84 Earth imagery & borders (Esri, OpenStreetMap, OpenTopoMap). Dashed amber arcs show great-circle routes for your active trips.
        </p>
      </div>
    </div>
  );
}
