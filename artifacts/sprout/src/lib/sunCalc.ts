import SunCalc from "suncalc";

// ── DAILY DATA ─────────────────────────────────────────────────

export interface DailyData {
  sunrise: string;
  sunset: string;
  solar_noon: string;
  day_length_hours: number;
  day_length_formatted: string;
  is_daytime: boolean;
  sunrise_raw: Date;
  sunset_raw: Date;
}

export function getDailyData(lat: number, lon: number, date = new Date()): DailyData {
  const times = SunCalc.getTimes(date, lat, lon);
  const dayLengthMs = times.sunset.getTime() - times.sunrise.getTime();
  const dayLengthHours = dayLengthMs / (1000 * 60 * 60);
  const now = new Date();

  return {
    sunrise: formatTime(times.sunrise),
    sunset: formatTime(times.sunset),
    solar_noon: formatTime(times.solarNoon),
    day_length_hours: Math.round(dayLengthHours * 10) / 10,
    day_length_formatted: formatDayLength(dayLengthHours),
    is_daytime: now > times.sunrise && now < times.sunset,
    sunrise_raw: times.sunrise,
    sunset_raw: times.sunset,
  };
}

// ── CURRENT SUN POSITION ──────────────────────────────────────

export interface SunPosition {
  azimuth_deg: number;
  elevation_deg: number;
  direction: string;
  direction_short: string;
  is_above_horizon: boolean;
  intensity: "high" | "medium" | "low";
  rotation_deg: number;
  opacity: number;
}

export function getCurrentSunPosition(lat: number, lon: number): SunPosition {
  const pos = SunCalc.getPosition(new Date(), lat, lon);
  const azimuthDeg = ((pos.azimuth * 180) / Math.PI + 180) % 360;
  const elevationDeg = (pos.altitude * 180) / Math.PI;

  return {
    azimuth_deg: Math.round(azimuthDeg),
    elevation_deg: Math.round(elevationDeg * 10) / 10,
    direction: azimuthToCardinal(azimuthDeg),
    direction_short: azimuthToCardinalShort(azimuthDeg),
    is_above_horizon: elevationDeg > 0,
    intensity: elevationDeg > 40 ? "high" : elevationDeg > 15 ? "medium" : "low",
    rotation_deg: Math.round(azimuthDeg),
    opacity: Math.min(1, Math.max(0.3, elevationDeg / 45)),
  };
}

// ── SEASONAL ANALYSIS ─────────────────────────────────────────

export interface SeasonData {
  day_length_hours: number;
  noon_elevation_deg: number;
  noon_direction: string;
  estimated_sun_hours: number;
  sun_category: "full_sun" | "partial_sun" | "full_shade";
}

export interface SeasonalSunData {
  facing_direction: string;
  seasonal: Record<string, SeasonData>;
  summary: string;
  planting_guidance: {
    sun_category: "full_sun" | "partial_sun" | "full_shade";
    label: string;
    emoji: string;
    best_for: string[];
    watering_note: string | null;
  };
}

export function getSeasonalSunData(lat: number, lon: number, facingDirection: string): SeasonalSunData {
  const year = new Date().getFullYear();
  const seasonDates: Record<string, Date> = {
    spring: new Date(year, 2, 21),
    summer: new Date(year, 5, 21),
    fall: new Date(year, 8, 21),
    winter: new Date(year, 11, 21),
  };

  const seasonal: Record<string, SeasonData> = {};
  for (const [season, date] of Object.entries(seasonDates)) {
    const times = SunCalc.getTimes(date, lat, lon);
    const noonPos = SunCalc.getPosition(times.solarNoon, lat, lon);
    const dayHours = (times.sunset.getTime() - times.sunrise.getTime()) / 3600000;
    const noonAzimuth = ((noonPos.azimuth * 180) / Math.PI + 180) % 360;
    const noonElevation = (noonPos.altitude * 180) / Math.PI;
    const usableHours = estimateUsableSunHours(dayHours, facingDirection, season);

    seasonal[season] = {
      day_length_hours: Math.round(dayHours * 10) / 10,
      noon_elevation_deg: Math.round(noonElevation),
      noon_direction: azimuthToCardinal(noonAzimuth),
      estimated_sun_hours: usableHours,
      sun_category: usableHours >= 6 ? "full_sun" : usableHours >= 3 ? "partial_sun" : "full_shade",
    };
  }

  return {
    facing_direction: facingDirection,
    seasonal,
    summary: buildSeasonalSummary(seasonal, facingDirection),
    planting_guidance: buildPlantingGuidance(seasonal, facingDirection),
  };
}

// ── LIVE SUN ARROW DATA ───────────────────────────────────────

export type LiveSunArrow =
  | { visible: false; message: string }
  | {
      visible: true;
      azimuth_deg: number;
      elevation_deg: number;
      direction: string;
      direction_short: string;
      intensity: "high" | "medium" | "low";
      rotation_deg: number;
      opacity: number;
      sunrise: string;
      sunset: string;
      day_length_formatted: string;
      message: string;
    };

export function getLiveSunArrow(lat: number, lon: number): LiveSunArrow {
  const pos = getCurrentSunPosition(lat, lon);
  const daily = getDailyData(lat, lon);

  if (!pos.is_above_horizon) {
    return {
      visible: false,
      message: `Sun sets at ${daily.sunset} · Rises tomorrow at ${daily.sunrise}`,
    };
  }

  return {
    visible: true,
    azimuth_deg: pos.azimuth_deg,
    elevation_deg: pos.elevation_deg,
    direction: pos.direction,
    direction_short: pos.direction_short,
    intensity: pos.intensity,
    rotation_deg: pos.rotation_deg,
    opacity: pos.opacity,
    sunrise: daily.sunrise,
    sunset: daily.sunset,
    day_length_formatted: daily.day_length_formatted,
    message: `Sun is ${pos.direction_short} at ${pos.elevation_deg}° above the horizon`,
  };
}

// ── MONTHLY DAY LENGTH (for Memory tab chart) ─────────────────

export interface MonthData {
  month: string;
  month_index: number;
  hours: number;
  season: "spring" | "summer" | "fall" | "winter";
}

export function getMonthlyDayLengths(lat: number, lon: number): MonthData[] {
  const year = new Date().getFullYear();
  return Array.from({ length: 12 }, (_, i) => {
    const date = new Date(year, i, 21);
    const times = SunCalc.getTimes(date, lat, lon);
    const hours = (times.sunset.getTime() - times.sunrise.getTime()) / 3600000;
    return {
      month: date.toLocaleString("en-CA", { month: "short" }),
      month_index: i,
      hours: Math.round(hours * 10) / 10,
      season: ([2, 3, 4].includes(i)
        ? "spring"
        : [5, 6, 7].includes(i)
        ? "summer"
        : [8, 9, 10].includes(i)
        ? "fall"
        : "winter") as "spring" | "summer" | "fall" | "winter",
    };
  });
}

// ── SUN MATCH FOR PLANT PROFILE ───────────────────────────────

export interface SunMatch {
  icon: string;
  label: string;
  type: "good" | "warning";
}

export function assessSunMatch(
  plantSunNeeds: string | null | undefined,
  zoneSunCategory: string | null | undefined,
): SunMatch | null {
  if (!plantSunNeeds || !zoneSunCategory) return null;
  const plant = plantSunNeeds.toLowerCase().replace(/ /g, "_");
  const zone = zoneSunCategory.toLowerCase().replace(/ /g, "_");
  if (plant === zone) {
    return { icon: "✓", label: "Great match for this zone", type: "good" };
  }
  const compatible = [
    ["full_sun", "partial_sun"],
    ["partial_sun", "full_sun"],
    ["partial_sun", "full_shade"],
  ];
  if (compatible.some(([a, b]) => a === plant && b === zone)) {
    return { icon: "⚠", label: "May need extra attention in this zone", type: "warning" };
  }
  return { icon: "⚠", label: "Sun levels may not be ideal — monitor closely", type: "warning" };
}

// ── HELPERS ───────────────────────────────────────────────────

function estimateUsableSunHours(dayHours: number, facing: string, season: string): number {
  const fractions: Record<string, Record<string, number>> = {
    south: { spring: 0.8, summer: 0.75, fall: 0.8, winter: 0.7 },
    north: { spring: 0.25, summer: 0.35, fall: 0.25, winter: 0.1 },
    east: { spring: 0.55, summer: 0.5, fall: 0.55, winter: 0.45 },
    west: { spring: 0.55, summer: 0.55, fall: 0.5, winter: 0.4 },
    mixed: { spring: 0.55, summer: 0.55, fall: 0.5, winter: 0.4 },
  };
  const key = (facing || "mixed").toLowerCase();
  const fraction = fractions[key]?.[season] ?? fractions.mixed[season];
  return Math.round(dayHours * fraction * 10) / 10;
}

function buildSeasonalSummary(seasonal: Record<string, SeasonData>, facing: string): string {
  const sh = seasonal.summer?.estimated_sun_hours ?? 0;
  const wh = seasonal.winter?.estimated_sun_hours ?? 0;
  const dir = (facing || "mixed").toLowerCase();
  if (dir === "south") return `South-facing zones get the most sun — approximately ${sh}h in summer, ${wh}h in winter. Ideal for sun-loving plants.`;
  if (dir === "north") return `North-facing zones receive limited direct sun — approximately ${sh}h in summer, as little as ${wh}h in winter. Best for shade-tolerant plants.`;
  if (dir === "east") return `East-facing zones get morning sun and afternoon shade — approximately ${sh}h in summer. Great for plants that prefer bright light without harsh afternoon heat.`;
  if (dir === "west") return `West-facing zones receive afternoon sun — approximately ${sh}h in summer. Good for heat-tolerant plants; afternoon sun increases water needs.`;
  return `This area receives approximately ${sh}h of sun in summer and ${wh}h in winter, depending on obstructions.`;
}

function buildPlantingGuidance(seasonal: Record<string, SeasonData>, facing: string): SeasonalSunData["planting_guidance"] {
  const category = seasonal.summer?.sun_category ?? "partial_sun";
  return {
    sun_category: category,
    label: category === "full_sun" ? "Full sun" : category === "partial_sun" ? "Partial sun" : "Shade",
    emoji: category === "full_sun" ? "☀️" : category === "partial_sun" ? "🌤️" : "🌥️",
    best_for:
      category === "full_sun"
        ? ["Tomatoes", "Lavender", "Roses", "Basil", "Peppers", "Dahlias"]
        : category === "partial_sun"
        ? ["Hostas", "Astilbe", "Lettuce", "Spinach", "Impatiens", "Mint"]
        : ["Hostas", "Ferns", "Hellebores", "Coral bells", "Astilbe"],
    watering_note:
      facing === "west" || facing === "south"
        ? "Afternoon sun increases water demand — check soil more frequently in summer."
        : facing === "north"
        ? "Shade reduces evaporation — water less frequently and watch for overwatering."
        : null,
  };
}

function azimuthToCardinal(deg: number): string {
  const d = ["North","NNE","Northeast","ENE","East","ESE","Southeast","SSE",
             "South","SSW","Southwest","WSW","West","WNW","Northwest","NNW"];
  return d[Math.round(deg / 22.5) % 16];
}

function azimuthToCardinalShort(deg: number): string {
  const d = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
  return d[Math.round(deg / 22.5) % 16];
}

function formatTime(date: Date): string {
  if (!date || isNaN(date.getTime())) return "--";
  return date.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", hour12: true });
}

function formatDayLength(hours: number): string {
  return `${Math.floor(hours)}h ${Math.round((hours % 1) * 60)}m`;
}
