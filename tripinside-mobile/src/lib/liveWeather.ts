// Key-less live weather via Open-Meteo (with lightweight in-memory cache & graceful offline fallback)

export interface LiveWeather {
  tempC: number;
  windKmh: number;
  label: string;
}

const CACHE = new Map<string, { at: number; data: LiveWeather }>();

function wmoLabel(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 3) return "Partly cloudy";
  if (code <= 48) return "Mist / Fog";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Showers";
  if (code >= 95) return "Storm";
  return "Cloudy";
}

export async function fetchLiveWeather(lat: number, lng: number): Promise<LiveWeather | null> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.at < 15 * 60_000) return hit.data;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,wind_speed_10m`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number };
    };
    const c = json.current;
    if (typeof c?.temperature_2m !== "number") return null;
    const data: LiveWeather = {
      tempC: Math.round(c.temperature_2m),
      windKmh: Math.round(c.wind_speed_10m ?? 0),
      label: wmoLabel(Number(c.weather_code ?? 0)),
    };
    CACHE.set(key, { at: Date.now(), data });
    return data;
  } catch {
    return null;
  }
}
