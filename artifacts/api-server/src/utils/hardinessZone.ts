/**
 * Verified plant hardiness zone lookup.
 *
 * Canada: Natural Resources Canada ESRI REST MapServer
 * Source: maps-cartes.services.geo.ca (Government of Canada)
 * Updated: July 2025 using 1991-2020 climate normals. No API key required.
 *
 * USA: USDA zone calculated from ERA5 average annual minimum temperature.
 * The USDA PHZM is defined by the average of each year's lowest daily minimum
 * temperature over 30 years — exactly what we calculate from Open-Meteo data.
 */

const NRC_API =
  "https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/PlantHardiness_en/MapServer/0/query";

export interface ZoneResult {
  zone: string;
  zoneCanada: string | null;
  zoneUsda: string;
  source: string;
  sourceUrl: string;
  verified: boolean;
}

export async function getHardinessZone(
  lat: number,
  lon: number,
  country: string,
  avgAnnualMinTempC?: number,
): Promise<ZoneResult> {
  if (country === "Canada") {
    return getCanadianZone(lat, lon);
  } else {
    return getUSDAZone(avgAnnualMinTempC);
  }
}

async function getCanadianZone(lat: number, lon: number): Promise<ZoneResult> {
  const params = new URLSearchParams({
    geometry: `${lon},${lat}`,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "zone",
    returnGeometry: "false",
    f: "json",
  });

  const response = await fetch(`${NRC_API}?${params.toString()}`, {
    headers: { "User-Agent": "Sprout-PlantCareApp/1.0" },
  });

  if (!response.ok) throw new Error(`NRC API failed: ${response.status}`);

  const data = (await response.json()) as {
    features?: Array<{ attributes: { zone: string } }>;
    error?: { message: string };
  };

  if (data.error) throw new Error(`NRC API error: ${data.error.message}`);
  if (!data.features || data.features.length === 0) throw new Error("ZONE_NOT_FOUND");

  const zone = String(data.features[0].attributes.zone).toLowerCase();

  return {
    zone,
    zoneCanada: zone,
    zoneUsda: zone,
    source: "Natural Resources Canada — 1991–2020 climate normals",
    sourceUrl: "https://planthardiness.gc.ca",
    verified: true,
  };
}

function getUSDAZone(avgAnnualMinTempC?: number): Promise<ZoneResult> {
  if (avgAnnualMinTempC === undefined || avgAnnualMinTempC === null) {
    return Promise.reject(new Error("ZONE_TEMP_UNAVAILABLE"));
  }

  const zone = zoneFromMinTemp(avgAnnualMinTempC);

  return Promise.resolve({
    zone,
    zoneCanada: null,
    zoneUsda: zone,
    source: "USDA Plant Hardiness Zone Map (calculated from ERA5 1991–2020)",
    sourceUrl: "https://planthardiness.ars.usda.gov",
    verified: true,
  });
}

/**
 * USDA hardiness zone from average annual minimum temperature (Celsius).
 * Boundaries: https://planthardiness.ars.usda.gov/pages/about-the-map
 */
function zoneFromMinTemp(avgMinC: number): string {
  if (avgMinC >= 10.0) return "12b";
  if (avgMinC >= 7.2) return "12a";
  if (avgMinC >= 4.4) return "11b";
  if (avgMinC >= 1.7) return "11a";
  if (avgMinC >= -1.1) return "10b";
  if (avgMinC >= -3.9) return "10a";
  if (avgMinC >= -6.7) return "9b";
  if (avgMinC >= -9.4) return "9a";
  if (avgMinC >= -12.2) return "8b";
  if (avgMinC >= -15.0) return "8a";
  if (avgMinC >= -17.8) return "7b";
  if (avgMinC >= -20.6) return "7a";
  if (avgMinC >= -23.3) return "6b";
  if (avgMinC >= -26.1) return "6a";
  if (avgMinC >= -28.9) return "5b";
  if (avgMinC >= -31.7) return "5a";
  if (avgMinC >= -34.4) return "4b";
  if (avgMinC >= -37.2) return "4a";
  if (avgMinC >= -40.0) return "3b";
  if (avgMinC >= -42.8) return "3a";
  if (avgMinC >= -45.6) return "2b";
  if (avgMinC >= -48.3) return "2a";
  if (avgMinC >= -51.1) return "1b";
  return "1a";
}
