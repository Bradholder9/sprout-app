import SunCalc from "suncalc";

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
    const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return {
      month: months[i],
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

function formatTime(date: Date): string {
  if (!date || isNaN(date.getTime())) return "--";
  return date.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", hour12: true });
}

function formatDayLength(hours: number): string {
  return `${Math.floor(hours)}h ${Math.round((hours % 1) * 60)}m`;
}
