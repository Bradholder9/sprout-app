import { generateSchedule, PlantSchedule } from "./schedule";
import { validateScheduleSchema } from "../utils/validateSchedule";
import { validateHorticulturalGuardrails } from "../utils/horticulturalGuardrails";
import { checkConsistency } from "../utils/consistencyCheck";
import { logScheduleQA } from "../utils/qaLogger";
import { ClimateProfile } from "./climate";
import { VerifiedPlantData, gatherVerifiedPlantData } from "./plantLookup";

const MAX_RETRIES = 1;

interface QAResult {
  attempt: number;
  passed: boolean;
  schema?: ReturnType<typeof validateScheduleSchema>;
  guardrails?: ReturnType<typeof validateHorticulturalGuardrails>;
  consistency?: ReturnType<typeof checkConsistency>;
}

function buildCorrectionContext(lastResult: QAResult): string | null {
  const issues: string[] = [
    ...(lastResult.schema?.errors ?? []).map(e => `SCHEMA ERROR: ${e}`),
    ...(lastResult.guardrails?.critical_errors ?? []).map(e => `HORTICULTURAL ERROR (${e.rule}): ${e.message}`),
    ...(lastResult.consistency?.critical_conflicts ?? []).map(e => `CONSISTENCY ERROR (${e.type}): ${e.message}`),
  ];
  if (!issues.length) return null;
  return `\nIMPORTANT: Fix these errors from your previous response:\n${issues.map((e, i) => `${i + 1}. ${e}`).join("\n")}\n`;
}

export async function generateValidatedSchedule(
  plantData: Record<string, unknown>,
  climateProfile: ClimateProfile,
  locationType: string
): Promise<PlantSchedule> {
  let lastResult: QAResult | null = null;
  let lastSchedule: PlantSchedule | null = null;

  const scientificName = (plantData.scientificName ?? plantData.scientific_name) as string | null | undefined;
  const commonName = (plantData.commonName ?? plantData.common_name) as string | null | undefined;
  const preloadedVerifiedData = await gatherVerifiedPlantData(scientificName, commonName);

  for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt++) {
    const correctionContext = attempt > 1 && lastResult ? buildCorrectionContext(lastResult) : null;

    try {
      lastSchedule = await generateSchedule(plantData, locationType, climateProfile, correctionContext, preloadedVerifiedData);
    } catch (err) {
      if (attempt > MAX_RETRIES) throw err;
      continue;
    }

    lastSchedule._climate = climateProfile;

    const schemaResult = validateScheduleSchema(lastSchedule as unknown as Record<string, unknown>);
    const guardrailResult = validateHorticulturalGuardrails(
      lastSchedule as unknown as Record<string, unknown>,
      plantData,
      climateProfile,
      locationType
    );
    const consistencyResult = checkConsistency(
      lastSchedule as unknown as Record<string, unknown>,
      plantData,
      lastSchedule._verified_sources as VerifiedPlantData | undefined
    );

    lastResult = {
      attempt,
      schema: schemaResult,
      guardrails: guardrailResult,
      consistency: consistencyResult,
      passed: schemaResult.valid && guardrailResult.valid && consistencyResult.consistent,
    };

    await logScheduleQA({
      plant_name: String(plantData.commonName ?? plantData.common_name ?? "Unknown"),
      location: `${climateProfile.city ?? ""}, ${climateProfile.province ?? ""}`,
      attempt,
      result: lastResult,
      schedule_summary: lastSchedule.schedule_summary ?? "",
    });

    if (lastResult.passed) {
      lastSchedule._qa = {
        passed: true,
        attempts: attempt,
        warnings: [
          ...(schemaResult.warnings ?? []),
          ...(guardrailResult.warnings ?? []),
          ...(consistencyResult.warning_conflicts ?? []),
        ],
        confirmations: consistencyResult.confirmations,
      };
      return lastSchedule;
    }

    if (attempt > MAX_RETRIES) break;
  }

  if (lastSchedule) {
    lastSchedule._qa = { passed: false, attempts: MAX_RETRIES + 1, degraded: true };
    if (lastSchedule.data_confidence) {
      lastSchedule.data_confidence.overall = "low";
    }
  }

  return lastSchedule!;
}
