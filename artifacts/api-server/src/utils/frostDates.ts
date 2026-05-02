const OPEN_METEO_ARCHIVE = "https://archive-api.open-meteo.com/v1/archive";
const OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast";

export interface FrostDates {
  // Spring — when does freezing end?
  lastFrostAvg: string | null;        // p50 — 50% chance frost after this
  lastFrostPublished: string | null;  // p30 — almanac / Env Canada standard
  lastFrostSafe: string | null;       // p90 — 10% chance frost after this (safe planting)
  lastFrostEarliest: string | null;   // record earliest last spring frost
  lastFrostLatest: string | null;     // record latest last spring frost
  lastFrostRangeDays: number | null;
  // Fall — when does freezing begin?
  firstFrostAvg: string | null;       // p50
  firstFrostPublished: string | null; // p70 — almanac standard for fall
  firstFrostSafe: string | null;      // p10 — 90% of years first frost is AFTER this
  firstFrostEarliest: string | null;
  firstFrostLatest: string | null;
  firstFrostRangeDays: number | null;
  // Shared
  growingSeasonDays: number;
  yearsAnalyzed: number;
  dataSource: string;
  frostFree: boolean;
  probabilityNote?: string;
  avgAnnualMinTempC: number | null;
}

export interface FrostForecast {
  has_frost_in_forecast: boolean;
  has_light_frost_risk: boolean;
  frost_days: Array<{ date: string; min_temp: number; frost_risk: boolean; light_frost_risk: boolean; days_from_now: number }>;
  next_frost_date: string | null;
  next_frost_min_temp: number | null;
  days_until_next_frost: number | null;
  safe_to_plant_now: boolean;
  forecast_generated: string;
}

export async function getVerifiedFrostDates(lat: number, lon: number): Promise<FrostDates> {
  const url = new URL(OPEN_METEO_ARCHIVE);
  url.searchParams.set("latitude", lat.toFixed(4));
  url.searchParams.set("longitude", lon.toFixed(4));
  url.searchParams.set("start_date", "1991-01-01");
  url.searchParams.set("end_date", "2020-12-31");
  url.searchParams.set("daily", "temperature_2m_min");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("temperature_unit", "celsius");

  const response = await fetch(url.toString());
  if (!response.ok) throw new Error(`Climate API failed: ${response.status}`);

  const data = (await response.json()) as {
    daily?: { time: string[]; temperature_2m_min: (number | null)[] };
  };

  if (!data.daily?.time || !data.daily.temperature_2m_min) {
    throw new Error("CLIMATE_DATA_UNAVAILABLE");
  }

  return calculateFrostDates(data.daily.time, data.daily.temperature_2m_min);
}

export async function checkFrostForecast(lat: number, lon: number): Promise<FrostForecast> {
  const url = new URL(OPEN_METEO_FORECAST);
  url.searchParams.set("latitude", lat.toFixed(4));
  url.searchParams.set("longitude", lon.toFixed(4));
  url.searchParams.set("daily", "temperature_2m_min");
  url.searchParams.set("temperature_unit", "celsius");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "14");

  const response = await fetch(url.toString());
  if (!response.ok) throw new Error(`Forecast API failed: ${response.status}`);

  const data = (await response.json()) as {
    daily?: { time: string[]; temperature_2m_min: (number | null)[] };
  };

  if (!data.daily?.time) throw new Error("Forecast data unavailable");

  const forecastDays = data.daily.time.map((date, i) => {
    const min_temp = data.daily!.temperature_2m_min[i] ?? 99;
    return {
      date,
      min_temp,
      frost_risk: min_temp <= 0,
      light_frost_risk: min_temp > 0 && min_temp <= 2,
      days_from_now: i,
    };
  });

  const frostDays = forecastDays.filter((d) => d.frost_risk);
  const lightFrostDays = forecastDays.filter((d) => d.light_frost_risk);
  const nextFrost = frostDays[0] ?? null;

  return {
    has_frost_in_forecast: frostDays.length > 0,
    has_light_frost_risk: lightFrostDays.length > 0,
    frost_days: frostDays,
    next_frost_date: nextFrost?.date ?? null,
    next_frost_min_temp: nextFrost?.min_temp ?? null,
    days_until_next_frost: nextFrost?.days_from_now ?? null,
    safe_to_plant_now: frostDays.length === 0 && lightFrostDays.length === 0,
    forecast_generated: new Date().toISOString(),
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86_400_000);
}

function dayOfYearToMonthDay(dayOfYear: number): string {
  const d = new Date(2001, 0, dayOfYear);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}-${dd}`;
}

function average(arr: number[]): number {
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function pct(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo));
}

function calculateFrostDates(dates: string[], minTemps: (number | null)[]): FrostDates {
  const byYear: Record<number, {
    lastSpringFrost: { dayOfYear: number } | null;
    firstFallFrost: { dayOfYear: number } | null;
    annualMin: number;
  }> = {};

  for (let i = 0; i < dates.length; i++) {
    const date = new Date(dates[i]);
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const doy = getDayOfYear(date);
    const temp = minTemps[i];

    if (temp === null) continue;
    if (!byYear[year]) byYear[year] = { lastSpringFrost: null, firstFallFrost: null, annualMin: Infinity };

    if (temp < byYear[year].annualMin) byYear[year].annualMin = temp;

    if (month >= 1 && month <= 6 && temp <= 0) {
      if (!byYear[year].lastSpringFrost || doy > byYear[year].lastSpringFrost!.dayOfYear) {
        byYear[year].lastSpringFrost = { dayOfYear: doy };
      }
    }

    if (month >= 7 && month <= 12 && temp <= 0) {
      if (!byYear[year].firstFallFrost || doy < byYear[year].firstFallFrost!.dayOfYear) {
        byYear[year].firstFallFrost = { dayOfYear: doy };
      }
    }
  }

  const yearData = Object.values(byYear);
  const springDoys = [...yearData.filter((y) => y.lastSpringFrost !== null).map((y) => y.lastSpringFrost!.dayOfYear)].sort((a, b) => a - b);
  const fallDoys = [...yearData.filter((y) => y.firstFallFrost !== null).map((y) => y.firstFallFrost!.dayOfYear)].sort((a, b) => a - b);

  const annualMins = yearData.map((y) => y.annualMin).filter((v) => v !== Infinity && isFinite(v));
  const avgAnnualMinTempC = annualMins.length > 0 ? Math.round(average(annualMins) * 10) / 10 : null;

  if (springDoys.length < 5) {
    return {
      lastFrostAvg: null, lastFrostPublished: null, lastFrostSafe: null,
      lastFrostEarliest: null, lastFrostLatest: null, lastFrostRangeDays: null,
      firstFrostAvg: null, firstFrostPublished: null, firstFrostSafe: null,
      firstFrostEarliest: null, firstFrostLatest: null, firstFrostRangeDays: null,
      growingSeasonDays: 365, frostFree: true,
      yearsAnalyzed: yearData.length,
      dataSource: "ERA5-Land reanalysis 1991–2020 via Open-Meteo",
      probabilityNote: "This location rarely or never experiences frost.",
      avgAnnualMinTempC,
    };
  }

  const avgSpring = Math.round(average(springDoys));
  const avgFall = fallDoys.length > 0 ? Math.round(average(fallDoys)) : avgSpring + 180;

  return {
    // Spring — safe = p90 (only 10% of years have frost after this)
    lastFrostAvg: dayOfYearToMonthDay(pct(springDoys, 50)),
    lastFrostPublished: dayOfYearToMonthDay(pct(springDoys, 30)),
    lastFrostSafe: dayOfYearToMonthDay(pct(springDoys, 90)),
    lastFrostEarliest: dayOfYearToMonthDay(springDoys[0]),
    lastFrostLatest: dayOfYearToMonthDay(springDoys[springDoys.length - 1]),
    lastFrostRangeDays: springDoys[springDoys.length - 1] - springDoys[0],
    // Fall — safe = p10 (90% of years, first fall frost comes AFTER this)
    firstFrostAvg: dayOfYearToMonthDay(pct(fallDoys, 50)),
    firstFrostPublished: dayOfYearToMonthDay(pct(fallDoys, 70)),
    firstFrostSafe: fallDoys.length > 0 ? dayOfYearToMonthDay(pct(fallDoys, 10)) : null,
    firstFrostEarliest: fallDoys.length > 0 ? dayOfYearToMonthDay(fallDoys[0]) : null,
    firstFrostLatest: fallDoys.length > 0 ? dayOfYearToMonthDay(fallDoys[fallDoys.length - 1]) : null,
    firstFrostRangeDays: fallDoys.length > 0 ? fallDoys[fallDoys.length - 1] - fallDoys[0] : null,
    growingSeasonDays: avgFall - avgSpring,
    frostFree: false,
    yearsAnalyzed: yearData.length,
    dataSource: "ERA5-Land reanalysis 1991–2020 via Open-Meteo",
    avgAnnualMinTempC,
  };
}
