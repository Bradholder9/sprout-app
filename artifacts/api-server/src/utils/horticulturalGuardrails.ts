import { ClimateProfile } from "../ai/climate";

export interface GuardrailResult {
  valid: boolean;
  critical_errors: Array<{ rule: string; message: string }>;
  warnings: Array<{ rule: string; message: string }>;
  layer: string;
}

export function validateHorticulturalGuardrails(
  schedule: Record<string, unknown>,
  plantData: Record<string, unknown>,
  climateProfile: ClimateProfile,
  locationType: string
): GuardrailResult {
  const criticalErrors: Array<{ rule: string; message: string }> = [];
  const warnings: Array<{ rule: string; message: string }> = [];

  const isOutdoor = ["outdoor", "raised_bed", "container"].includes(locationType);
  const firstFrostMonth = parseInt(
    String(climateProfile.firstFrost ?? "10-01").split("-")[0], 10
  );
  const safePlantMonth = parseInt(
    String(climateProfile.lastFrostSafe ?? "05-01").split("-")[0], 10
  );
  const winterLow = climateProfile.winterLowAvgC ?? -15;

  const verifiedSources = schedule._verified_sources as Record<string, unknown> | undefined;
  const trefleData = verifiedSources?.trefle as Record<string, unknown> | undefined;
  const perenualData = verifiedSources?.perenual as Record<string, unknown> | undefined;
  const minSurvivalTemp = trefleData?.minimum_temperature_degC as number | undefined;

  const plantType = plantData?.plant_type as string | undefined ?? plantData?.plantType as string | undefined;
  const isAnnual = plantType === "annual"
    || (trefleData?.duration as string[] | undefined)?.includes("Annual")
    || perenualData?.cycle === "Annual";

  const watering = schedule.watering as Record<string, unknown> | undefined;

  if (isOutdoor && isAnnual) {
    const winterDays = watering?.winter_frequency_days as number | undefined;
    if (winterDays && winterDays > 0) {
      criticalErrors.push({
        rule: "ANNUAL_WINTER_WATERING",
        message: "Annual outdoor plants do not need winter watering — they are not alive.",
      });
    }
  }

  const sw = watering?.summer_frequency_days as number | undefined;
  if (sw !== null && sw !== undefined) {
    if (sw < 1) criticalErrors.push({ rule: "WATERING_TOO_FREQUENT", message: `Summer watering of ${sw} days is not possible.` });
    if (isOutdoor && sw > 21) criticalErrors.push({ rule: "WATERING_TOO_INFREQUENT", message: `Summer watering every ${sw} days is too infrequent for outdoor plants.` });
  }

  if (isOutdoor && schedule.frost_sensitive && !schedule.frost_action) {
    criticalErrors.push({ rule: "MISSING_FROST_ACTION", message: "Frost-sensitive outdoor plant has no frost_action specified." });
  }

  if (minSurvivalTemp !== null && minSurvivalTemp !== undefined && isOutdoor) {
    if (winterLow < minSurvivalTemp) {
      const hasColdRisk = (schedule.survival_risks as Array<{ risk: string }> | undefined)?.some(
        r => /winter|cold|frost|temperature/i.test(r.risk)
      );
      if (!hasColdRisk) {
        criticalErrors.push({
          rule: "MISSING_COLD_SURVIVAL_RISK",
          message: `Min survival ${minSurvivalTemp}°C but winter low ${winterLow}°C. Cold survival risk required.`,
        });
      }
    }
  }

  const fertScheduleRaw = (schedule.fertilizer as Record<string, unknown> | undefined);
  const stopDate = fertScheduleRaw?.stop_date as string | undefined;
  if (stopDate) {
    const stopMonth = parseInt(stopDate.split("-")[0], 10);
    if (stopMonth > firstFrostMonth) {
      criticalErrors.push({ rule: "FERTILIZER_AFTER_FROST", message: `Fertilizer stop date month ${stopMonth} is after first frost month ${firstFrostMonth}.` });
    }
  }

  const safePlantingDate = schedule.safe_planting_date as string | undefined;
  if (schedule.frost_sensitive && safePlantingDate) {
    const scheduledMonth = parseInt(safePlantingDate.split("-")[0], 10);
    if (scheduledMonth < safePlantMonth) {
      criticalErrors.push({ rule: "PLANTING_BEFORE_SAFE_DATE", message: `Safe planting date month ${scheduledMonth} is before climate safe date month ${safePlantMonth}.` });
    }
  }

  const isEdible = ["vegetable", "fruit", "herb"].includes(plantType ?? "")
    || (trefleData?.edible === true);
  if (isEdible && !schedule.harvest_guidance) {
    warnings.push({ rule: "MISSING_HARVEST_GUIDANCE", message: "Edible plant has no harvest_guidance." });
  }

  if (schedule.schedule_summary && climateProfile.city) {
    if (!String(schedule.schedule_summary).includes(climateProfile.city)) {
      warnings.push({ rule: "SCHEDULE_NOT_LOCALISED", message: "Schedule summary does not mention the user's city." });
    }
  }

  return { valid: criticalErrors.length === 0, critical_errors: criticalErrors, warnings, layer: "horticultural" };
}
