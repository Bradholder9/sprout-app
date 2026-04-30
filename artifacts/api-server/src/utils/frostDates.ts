const OPEN_METEO_ARCHIVE = "https://archive-api.open-meteo.com/v1/archive";

export interface FrostDates {
  lastFrostAvg: string | null;
  lastFrostSafe: string | null;
  firstFrostAvg: string | null;
  growingSeasonDays: number;
  yearsAnalyzed: number;
  dataSource: string;
  frostFree: boolean;
  probabilityNote?: string;
  /** Average of each year's lowest daily min temp — used to calculate USDA hardiness zone */
  avgAnnualMinTempC: number | null;
}

export async function getVerifiedFrostDates(
  lat: number,
  lon: number,
): Promise<FrostDates> {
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
    daily?: {
      time: string[];
      temperature_2m_min: (number | null)[];
    };
  };

  if (!data.daily?.time || !data.daily.temperature_2m_min) {
    throw new Error("CLIMATE_DATA_UNAVAILABLE");
  }

  return calculateFrostDates(data.daily.time, data.daily.temperature_2m_min);
}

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

function percentile(arr: number[], p: number): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

function calculateFrostDates(
  dates: string[],
  minTemps: (number | null)[],
): FrostDates {
  const byYear: Record<
    number,
    {
      lastSpringFrost: { dayOfYear: number } | null;
      firstFallFrost: { dayOfYear: number } | null;
      annualMin: number;
    }
  > = {};

  for (let i = 0; i < dates.length; i++) {
    const date = new Date(dates[i]);
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const doy = getDayOfYear(date);
    const temp = minTemps[i];

    if (temp === null) continue;
    if (!byYear[year]) byYear[year] = { lastSpringFrost: null, firstFallFrost: null, annualMin: Infinity };

    // Track annual minimum for USDA zone calculation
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
  const springDays = yearData
    .filter((y) => y.lastSpringFrost !== null)
    .map((y) => y.lastSpringFrost!.dayOfYear);
  const fallDays = yearData
    .filter((y) => y.firstFallFrost !== null)
    .map((y) => y.firstFallFrost!.dayOfYear);

  // Average annual minimum temperature (for USDA zone calculation)
  const annualMins = yearData
    .map((y) => y.annualMin)
    .filter((v) => v !== Infinity && isFinite(v));
  const avgAnnualMinTempC = annualMins.length > 0
    ? Math.round((average(annualMins)) * 10) / 10
    : null;

  // Fewer than 5 frost years in 30 years = effectively frost-free
  if (springDays.length < 5) {
    return {
      lastFrostAvg: null,
      lastFrostSafe: null,
      firstFrostAvg: null,
      growingSeasonDays: 365,
      frostFree: true,
      yearsAnalyzed: yearData.length,
      dataSource: "ERA5-Land reanalysis 1991–2020 via Open-Meteo",
      probabilityNote: "This location rarely or never experiences frost.",
      avgAnnualMinTempC,
    };
  }

  const avgSpring = Math.round(average(springDays));
  const avgFall = fallDays.length > 0 ? Math.round(average(fallDays)) : avgSpring + 180;
  const safeSpring = Math.round(percentile(springDays, 80));

  return {
    lastFrostAvg: dayOfYearToMonthDay(avgSpring),
    lastFrostSafe: dayOfYearToMonthDay(safeSpring),
    firstFrostAvg: dayOfYearToMonthDay(avgFall),
    growingSeasonDays: avgFall - avgSpring,
    frostFree: false,
    yearsAnalyzed: yearData.length,
    dataSource: "ERA5-Land reanalysis 1991–2020 via Open-Meteo",
    avgAnnualMinTempC,
  };
}
