import { anthropic } from "@workspace/integrations-anthropic-ai";
import { cityToCoords } from "../utils/geocode";
import { getVerifiedFrostDates } from "../utils/frostDates";
import { getHardinessZone } from "../utils/hardinessZone";
import { getCached, setCached } from "../utils/climateCache";

export interface ClimateProfile {
  zone: string;
  zoneCanada?: string | null;
  zoneUsda: string;
  koppen: string;
  climateType?: string;
  climateDescription: string;
  // Frost dates — MM-DD format (null for frost-free locations)
  firstFrost: string | null;           // avg first fall frost (p50)
  firstFrostPublished?: string | null; // almanac date (p70)
  firstFrostSafe?: string | null;      // 90% years frost comes after this (p10)
  firstFrostEarliest?: string | null;
  firstFrostLatest?: string | null;
  firstFrostRangeDays?: number | null;
  lastFrost: string | null;            // avg last spring frost (p50)
  lastFrostPublished?: string | null;  // almanac date (p30)
  lastFrostSafe?: string | null;       // safe planting — 10% chance frost after (p90)
  lastFrostEarliest?: string | null;
  lastFrostLatest?: string | null;
  lastFrostRangeDays?: number | null;
  yearsAnalyzed?: number;
  // Other data
  summerHighAvgC: number;
  winterLowAvgC: number;
  annualRainfallMm: number;
  growingSeasonDays: number;
  // Provenance — frost data
  climateDataVerified?: boolean;
  dataSource?: string;
  frostFree?: boolean;
  // Provenance — zone data
  zoneDataVerified?: boolean;
  zoneSource?: string;
  // Location
  lat?: number;
  lon?: number;
  city?: string;
  province?: string;
  country?: string;
  displayName?: string;
  formattedAddress?: string;
}

export async function generateClimateProfile(
  city: string,
  provinceOrState: string,
  country: string,
): Promise<ClimateProfile> {
  // Cache check — climate normals don't change
  const cached = getCached(city, provinceOrState, country);
  if (cached) return cached as ClimateProfile;

  // ── Step 1: Geocode via Geocodio ──────────────────────────────────────────
  let coords: Awaited<ReturnType<typeof cityToCoords>>;
  try {
    coords = await cityToCoords(city, provinceOrState, country);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "LOCATION_NOT_FOUND") throw new Error("LOCATION_NOT_FOUND");
    throw new Error("GEOCODING_FAILED");
  }

  // ── Step 2: Verified frost dates from 30-year ERA5 climate data ──────────
  let frostData: Awaited<ReturnType<typeof getVerifiedFrostDates>> | null = null;
  try {
    frostData = await getVerifiedFrostDates(coords.lat, coords.lon);
  } catch {
    frostData = null;
  }

  // ── Step 3: Verified hardiness zone from government APIs ─────────────────
  // Canada → NRC MapServer (authoritative, July 2025 normals)
  // USA → USDA zone table calculated from ERA5 annual minimum temp
  let zoneData: Awaited<ReturnType<typeof getHardinessZone>> | null = null;
  try {
    zoneData = await getHardinessZone(
      coords.lat,
      coords.lon,
      country,
      frostData?.avgAnnualMinTempC ?? undefined,
    );
  } catch {
    zoneData = null;
  }

  // ── Step 4: Claude for narrative + climate stats only ────────────────────
  const isFrostFree = frostData?.frostFree === true;
  const frostContext = frostData
    ? isFrostFree
      ? `This location is effectively frost-free. ERA5 data shows fewer than 5 frost
events across 30 years. Set frost dates to null and growing_season_days to 365.`
      : `Verified frost dates from 30-year ERA5 reanalysis (1991–2020):
- Average last spring frost: ${frostData.lastFrostAvg} (50% probability)
- Safe planting date (80% confidence, only 20% frost chance): ${frostData.lastFrostSafe}
- Average first fall frost: ${frostData.firstFrostAvg}
- Growing season: ~${frostData.growingSeasonDays} days
Use EXACTLY these dates. Do not adjust or replace them.`
    : `Frost date API unavailable. Provide your best estimate from training data.`;

  const zoneContext = zoneData
    ? `The verified plant hardiness zone for this exact location, from the official ${
        country === "Canada" ? "Natural Resources Canada (July 2025)" : "USDA"
      } hardiness zone map, is Zone ${zoneData.zone}. Use EXACTLY this zone value in your response. Do not estimate or override it.`
    : `Determine the hardiness zone from the location and climate data. The zone_data_verified field should be false.`;

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1000,
    messages: [
      {
        role: "user",
        content: `Generate a climate profile for this location:

Location: ${coords.city}, ${coords.province}, ${coords.country}
Coordinates: ${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}

${zoneContext}

${frostContext}

Return this exact JSON:
{
  "zone": "${zoneData ? zoneData.zone : "determine from location — Canadian NRC zone for CA, USDA for US"}",
  "zoneCanada": ${zoneData?.zoneCanada ? `"${zoneData.zoneCanada}"` : country === "Canada" ? '"determine"' : "null"},
  "zoneUsda": "${zoneData ? zoneData.zoneUsda : "determine USDA zone"}",
  "koppen": "Köppen code e.g. Dfb",
  "climateType": "plain English e.g. Humid Continental",
  "climateDescription": "2–3 sentences mentioning ${coords.city} by name, what the climate means for a gardener in ${coords.city}",
  "firstFrost": ${frostData && !isFrostFree ? `"${frostData.firstFrostAvg}"` : isFrostFree ? "null" : '"MM-DD your estimate"'},
  "lastFrost": ${frostData && !isFrostFree ? `"${frostData.lastFrostAvg}"` : isFrostFree ? "null" : '"MM-DD your estimate"'},
  "lastFrostSafe": ${frostData && !isFrostFree ? `"${frostData.lastFrostSafe}"` : isFrostFree ? "null" : '"MM-DD approx 2 weeks after lastFrost"'},
  "summerHighAvgC": number,
  "winterLowAvgC": number,
  "annualRainfallMm": number,
  "growingSeasonDays": ${frostData ? String(frostData.growingSeasonDays) : "number"},
  "climateDataVerified": ${frostData ? "true" : "false"},
  "frostFree": ${isFrostFree ? "true" : "false"}
}`,
      },
    ],
    system:
      "You are a horticultural climate expert. Return only valid JSON, no markdown, no preamble. Never override zone or frost date values that have been provided as verified data — those are facts, not estimates.",
  });

  const text =
    message.content[0].type === "text" ? message.content[0].text : "{}";
  let profile: ClimateProfile;
  try {
    profile = JSON.parse(text.replace(/```json|```/g, "").trim()) as ClimateProfile;
  } catch {
    throw new Error("Failed to parse climate profile response");
  }

  // ── Step 5: Overwrite all verified data — Claude cannot change these ──────
  if (zoneData) {
    profile.zone = zoneData.zone;
    profile.zoneCanada = zoneData.zoneCanada;
    profile.zoneUsda = zoneData.zoneUsda;
    profile.zoneDataVerified = true;
    profile.zoneSource = zoneData.source;
  } else {
    profile.zoneDataVerified = false;
    profile.zoneSource = "Claude estimate — zone API unavailable";
  }

  if (frostData) {
    profile.firstFrost = frostData.firstFrostAvg;
    profile.firstFrostPublished = frostData.firstFrostPublished;
    profile.firstFrostSafe = frostData.firstFrostSafe;
    profile.firstFrostEarliest = frostData.firstFrostEarliest;
    profile.firstFrostLatest = frostData.firstFrostLatest;
    profile.firstFrostRangeDays = frostData.firstFrostRangeDays;
    profile.lastFrost = frostData.lastFrostAvg;
    profile.lastFrostPublished = frostData.lastFrostPublished;
    profile.lastFrostSafe = frostData.lastFrostSafe;
    profile.lastFrostEarliest = frostData.lastFrostEarliest;
    profile.lastFrostLatest = frostData.lastFrostLatest;
    profile.lastFrostRangeDays = frostData.lastFrostRangeDays;
    profile.yearsAnalyzed = frostData.yearsAnalyzed;
    profile.growingSeasonDays = frostData.growingSeasonDays;
    profile.frostFree = frostData.frostFree;
    profile.climateDataVerified = true;
    profile.dataSource = frostData.dataSource;
  } else {
    profile.climateDataVerified = false;
    profile.dataSource = "Claude estimate — climate API unavailable";
  }

  profile.lat = coords.lat;
  profile.lon = coords.lon;
  profile.city = coords.city;
  profile.province = coords.province;
  profile.country = coords.country;
  profile.displayName = coords.displayName;
  profile.formattedAddress = coords.formattedAddress;

  setCached(city, provinceOrState, country, profile);
  return profile;
}
