import { anthropic } from "@workspace/integrations-anthropic-ai";
import { postalCodeToCoords } from "../utils/geocode";
import { getVerifiedFrostDates } from "../utils/frostDates";
import { getCached, setCached } from "../utils/climateCache";

export interface ClimateProfile {
  zone: string;
  zoneCanada?: string | null;
  zoneUsda: string;
  koppen: string;
  climateType?: string;
  climateDescription: string;
  // Frost dates — MM-DD format (backward compat field names)
  firstFrost: string;
  lastFrost: string;
  lastFrostSafe?: string;
  // Other data
  summerHighAvgC: number;
  winterLowAvgC: number;
  annualRainfallMm: number;
  growingSeasonDays: number;
  // Provenance
  climateDataVerified?: boolean;
  dataSource?: string;
  // Location
  lat?: number;
  lon?: number;
  city?: string;
  region?: string;
}

export async function generateClimateProfile(
  postalCode: string,
): Promise<ClimateProfile> {
  // Cache check — climate normals don't change
  const cached = getCached(postalCode);
  if (cached) return cached as ClimateProfile;

  // ── Step 1: Geocode ──────────────────────────────────────────────────────
  let coords: Awaited<ReturnType<typeof postalCodeToCoords>>;
  try {
    coords = await postalCodeToCoords(postalCode);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "POSTAL_CODE_NOT_FOUND") throw new Error("POSTAL_CODE_NOT_FOUND");
    throw new Error("GEOCODING_FAILED");
  }

  // ── Step 2: Verified frost dates from 30-year ERA5 climate data ──────────
  let frostData: Awaited<ReturnType<typeof getVerifiedFrostDates>> | null = null;
  try {
    frostData = await getVerifiedFrostDates(coords.lat, coords.lon);
  } catch {
    // Fall through — Claude will estimate instead
    frostData = null;
  }

  // ── Step 3: Claude for zone + narrative only ─────────────────────────────
  const frostContext = frostData
    ? `Verified frost dates from 30-year ERA5 reanalysis (1991–2020):
- Average last spring frost: ${frostData.lastFrostAvg} (50% probability)
- Safe planting date (80% confidence, only 20% frost chance): ${frostData.lastFrostSafe}
- Average first fall frost: ${frostData.firstFrostAvg}
- Growing season: ~${frostData.growingSeasonDays} days
Use EXACTLY these dates in your response. Do not adjust or replace them.`
    : `Frost date API unavailable. Provide your best estimate from training data.`;

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1000,
    messages: [
      {
        role: "user",
        content: `Generate a climate profile for this location:

Location: ${coords.city ?? ""}, ${coords.region ?? ""}, ${coords.country ?? ""}
Coordinates: ${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}
Postal/ZIP: ${postalCode}

${frostContext}

Return this exact JSON:
{
  "zone": "zone to display to users — use Canadian NRC zone for Canadian locations, USDA zone for US",
  "zoneCanada": "Canadian NRC hardiness zone e.g. 6a, or null for US locations",
  "zoneUsda": "USDA hardiness zone e.g. 6a",
  "koppen": "Köppen code e.g. Dfb",
  "climateType": "plain English e.g. Humid Continental",
  "climateDescription": "2–3 sentences mentioning the city/region by name, what the climate means for a gardener",
  "firstFrost": "${frostData ? frostData.firstFrostAvg : "MM-DD your estimate"}",
  "lastFrost": "${frostData ? frostData.lastFrostAvg : "MM-DD your estimate"}",
  "lastFrostSafe": "${frostData ? frostData.lastFrostSafe : "MM-DD approx 2 weeks after lastFrost"}",
  "summerHighAvgC": number,
  "winterLowAvgC": number,
  "annualRainfallMm": number,
  "growingSeasonDays": ${frostData ? String(frostData.growingSeasonDays) : "number"},
  "climateDataVerified": ${frostData ? "true" : "false"}
}`,
      },
    ],
    system:
      "You are a horticultural climate expert with deep knowledge of Canadian and North American growing conditions. Return only valid JSON, no markdown, no preamble. Canadian NRC hardiness zones differ from USDA zones — do not conflate them. Never override frost dates provided as verified data.",
  });

  const text =
    message.content[0].type === "text" ? message.content[0].text : "{}";
  let profile: ClimateProfile;
  try {
    profile = JSON.parse(text.replace(/```json|```/g, "").trim()) as ClimateProfile;
  } catch {
    throw new Error("Failed to parse climate profile response");
  }

  // ── Step 4: Merge verified data, overriding Claude if needed ─────────────
  if (frostData) {
    profile.firstFrost = frostData.firstFrostAvg;
    profile.lastFrost = frostData.lastFrostAvg;
    profile.lastFrostSafe = frostData.lastFrostSafe;
    profile.growingSeasonDays = frostData.growingSeasonDays;
    profile.climateDataVerified = true;
    profile.dataSource = frostData.dataSource;
  } else {
    profile.climateDataVerified = false;
    profile.dataSource = "Claude estimate — climate API unavailable";
  }

  // Ensure zone display falls back cleanly
  if (!profile.zone) {
    profile.zone = profile.zoneCanada ?? profile.zoneUsda ?? "";
  }

  profile.lat = coords.lat;
  profile.lon = coords.lon;
  profile.city = coords.city ?? undefined;
  profile.region = coords.region ?? undefined;

  setCached(postalCode, profile);
  return profile;
}
