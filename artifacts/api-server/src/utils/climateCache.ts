interface CacheEntry {
  data: unknown;
  cachedAt: string;
}

const cache = new Map<string, CacheEntry>();

function buildKey(city: string, provinceOrState: string, country: string): string {
  return `${city.trim().toLowerCase()}_${provinceOrState.trim().toLowerCase()}_${country.trim().toLowerCase()}`
    .replace(/\s+/g, "_");
}

export function getCached(city: string, provinceOrState: string, country: string): unknown | null {
  return cache.get(buildKey(city, provinceOrState, country))?.data ?? null;
}

export function setCached(city: string, provinceOrState: string, country: string, data: unknown): void {
  cache.set(buildKey(city, provinceOrState, country), {
    data,
    cachedAt: new Date().toISOString(),
  });
}
