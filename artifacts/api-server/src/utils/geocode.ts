const NOMINATIM_BASE = "https://nominatim.openstreetmap.org/search";

export interface GeoResult {
  lat: number;
  lon: number;
  displayName: string;
  city: string | null;
  region: string | null;
  country: string | null;
}

function isCanadianPostal(code: string): boolean {
  return /^[A-Za-z]\d[A-Za-z][\s]?\d[A-Za-z]\d$/.test(code.trim());
}

export async function postalCodeToCoords(postalCode: string): Promise<GeoResult> {
  const country = isCanadianPostal(postalCode) ? "Canada" : "United States";
  const query = `${postalCode}, ${country}`;
  const url = `${NOMINATIM_BASE}?q=${encodeURIComponent(query)}&format=json&limit=1&addressdetails=1`;

  const response = await fetch(url, {
    headers: {
      "User-Agent": "Sprout-PlantCareApp/1.0 (contact@sprout.app)",
    },
  });

  if (!response.ok) throw new Error(`Geocoding failed: ${response.status}`);

  const data = (await response.json()) as Array<{
    lat: string;
    lon: string;
    display_name: string;
    address?: {
      city?: string;
      town?: string;
      village?: string;
      state?: string;
      province?: string;
      country?: string;
    };
  }>;

  if (!data || data.length === 0) throw new Error("POSTAL_CODE_NOT_FOUND");

  const result = data[0];
  return {
    lat: parseFloat(result.lat),
    lon: parseFloat(result.lon),
    displayName: result.display_name,
    city:
      result.address?.city ??
      result.address?.town ??
      result.address?.village ??
      null,
    region: result.address?.state ?? result.address?.province ?? null,
    country: result.address?.country ?? null,
  };
}
