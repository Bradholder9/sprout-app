import { PerenualData } from "./perenual";
import { TrefleData } from "./trefle";

export interface ConsistencyResult {
  consistent: boolean;
  critical_conflicts: Array<{ type: string; severity: string; message: string }>;
  warning_conflicts: Array<{ type: string; severity: string; message: string }>;
  confirmations: string[];
  layer: string;
}

export function checkConsistency(
  schedule: Record<string, unknown>,
  plantData: Record<string, unknown>,
  verifiedSources: { perenual: PerenualData | null; trefle: TrefleData | null } | undefined
): ConsistencyResult {
  const conflicts: Array<{ type: string; severity: string; message: string }> = [];
  const confirmations: string[] = [];

  const perenual = verifiedSources?.perenual;
  const trefle = verifiedSources?.trefle;
  const watering = schedule.watering as Record<string, unknown> | undefined;

  if (perenual?.watering_general_benchmark?.value) {
    const parts = String(perenual.watering_general_benchmark.value).split("-").map(Number);
    const benchmarkAvg = parts.reduce((a, b) => a + b, 0) / parts.length;
    const scheduleSummer = watering?.summer_frequency_days as number | undefined;
    if (scheduleSummer && Math.abs(scheduleSummer - benchmarkAvg) > benchmarkAvg * 0.8) {
      conflicts.push({
        type: "WATERING_DEVIATION", severity: "warning",
        message: `Perenual benchmark: ${perenual.watering_general_benchmark.value} days. Schedule: ${scheduleSummer} days. Significant deviation.`,
      });
    } else if (scheduleSummer) {
      confirmations.push(`Watering (${scheduleSummer}d) consistent with Perenual benchmark`);
    }
  }

  const waterNeeds = plantData?.water_needs as string | undefined ?? plantData?.waterNeeds as string | undefined;
  if (waterNeeds) {
    const ranges: Record<string, [number, number]> = { low: [7, 30], medium: [3, 10], high: [1, 4] };
    const range = ranges[waterNeeds];
    const sw = watering?.summer_frequency_days as number | undefined;
    if (range && sw && (sw < range[0] || sw > range[1])) {
      conflicts.push({
        type: "WATER_NEEDS_MISMATCH", severity: "warning",
        message: `Tag says "${waterNeeds}" (expected ${range[0]}–${range[1]}d) but schedule says ${sw}d in summer.`,
      });
    }
  }

  if (trefle?.minimum_temperature_degC !== null && trefle?.minimum_temperature_degC !== undefined) {
    const minTemp = trefle.minimum_temperature_degC;
    if (minTemp <= -10 && schedule.frost_sensitive) {
      conflicts.push({ type: "FROST_SENSITIVITY_CONFLICT", severity: "warning", message: `Trefle: survives to ${minTemp}°C but schedule marks frost_sensitive. Verify for this cultivar.` });
    } else if (minTemp > -5 && !schedule.frost_sensitive) {
      conflicts.push({ type: "FROST_SENSITIVITY_MISSING", severity: "critical", message: `Trefle: minimum survival ${minTemp}°C but not marked frost_sensitive.` });
    } else {
      confirmations.push(`Frost sensitivity consistent with Trefle min temp (${minTemp}°C)`);
    }
  }

  if (perenual?.hardiness?.min && perenual?.hardiness?.max) {
    const climate = schedule._climate as Record<string, unknown> | undefined;
    const userZone = parseInt(String(climate?.zone ?? "6").replace(/[ab]$/, ""), 10);
    const minZone = parseInt(String(perenual.hardiness.min), 10);
    const maxZone = parseInt(String(perenual.hardiness.max), 10);
    if (!isNaN(userZone) && !isNaN(minZone) && !isNaN(maxZone)) {
      if (userZone < minZone || userZone > maxZone) {
        conflicts.push({ type: "HARDINESS_ZONE_OUT_OF_RANGE", severity: "critical", message: `Perenual: hardy in Zones ${minZone}-${maxZone} but user is Zone ${userZone}. survival_risks must address this.` });
      } else {
        confirmations.push(`Zone ${userZone} within Perenual range (${minZone}-${maxZone})`);
      }
    }
  }

  const criticalConflicts = conflicts.filter(c => c.severity === "critical");
  return {
    consistent: criticalConflicts.length === 0,
    critical_conflicts: criticalConflicts,
    warning_conflicts: conflicts.filter(c => c.severity !== "critical"),
    confirmations,
    layer: "consistency",
  };
}
