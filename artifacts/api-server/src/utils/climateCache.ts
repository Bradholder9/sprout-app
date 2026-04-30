interface CacheEntry {
  data: unknown;
  cachedAt: string;
}

const cache = new Map<string, CacheEntry>();

function normalizeKey(postalCode: string): string {
  return postalCode.trim().toUpperCase().replace(/\s/g, "");
}

export function getCached(postalCode: string): unknown | null {
  return cache.get(normalizeKey(postalCode))?.data ?? null;
}

export function setCached(postalCode: string, data: unknown): void {
  cache.set(normalizeKey(postalCode), {
    data,
    cachedAt: new Date().toISOString(),
  });
}
