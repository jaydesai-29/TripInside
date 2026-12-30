import type { CityStop } from "../types";
import { addDays, daysBetween, haversineKm } from "./utils";

export interface RouteOptimizationResult {
  originalKm: number;
  optimizedKm: number;
  savedKm: number;
  improved: boolean;
  orderedCities: CityStop[];
}

function pathDistance(cities: CityStop[]): number {
  let total = 0;
  for (let i = 0; i < cities.length - 1; i++) {
    total += haversineKm(cities[i].lat, cities[i].lng, cities[i + 1].lat, cities[i + 1].lng);
  }
  return Math.round(total);
}

/**
 * Open-path Multi-City Route Sequencer (Nearest-Neighbor + 2-opt refinement).
 * Anchors the first city as the departure hub and minimizes total travel km.
 * Re-dates each stop seamlessly preserving each city's stay duration.
 */
export function optimizeCitySequence(cities: CityStop[], tripStartDate: string): RouteOptimizationResult {
  if (cities.length <= 2) {
    const d = pathDistance(cities);
    return { originalKm: d, optimizedKm: d, savedKm: 0, improved: false, orderedCities: cities };
  }

  const originalKm = pathDistance(cities);

  // Nearest-neighbor starting from cities[0]
  const remaining = cities.slice(1);
  const route: CityStop[] = [cities[0]];
  while (remaining.length > 0) {
    const cur = route[route.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const dist = haversineKm(cur.lat, cur.lng, remaining[i].lat, remaining[i].lng);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    route.push(remaining.splice(bestIdx, 1)[0]);
  }

  // 2-opt open-path refinement (index 0 stays fixed)
  let improvedSwap = true;
  let guard = 0;
  while (improvedSwap && guard < 20) {
    improvedSwap = false;
    guard++;
    for (let i = 1; i < route.length - 1; i++) {
      for (let j = i + 1; j < route.length; j++) {
        const candidate = [
          ...route.slice(0, i),
          ...route.slice(i, j + 1).reverse(),
          ...route.slice(j + 1),
        ];
        if (pathDistance(candidate) < pathDistance(route)) {
          route.splice(0, route.length, ...candidate);
          improvedSwap = true;
        }
      }
    }
  }

  const optimizedKm = pathDistance(route);
  const savedKm = Math.max(0, originalKm - optimizedKm);
  if (savedKm <= 5) {
    return { originalKm, optimizedKm: originalKm, savedKm: 0, improved: false, orderedCities: cities };
  }

  // Reflow dates preserving original length of stay per city
  let cursor = tripStartDate;
  const redated = route.map((city) => {
    const stayDays = Math.max(1, daysBetween(city.arrivalDate, city.departureDate));
    const arrivalDate = cursor;
    const departureDate = addDays(cursor, stayDays - 1);
    cursor = addDays(departureDate, 1);
    return { ...city, arrivalDate, departureDate };
  });

  return { originalKm, optimizedKm, savedKm, improved: true, orderedCities: redated };
}
