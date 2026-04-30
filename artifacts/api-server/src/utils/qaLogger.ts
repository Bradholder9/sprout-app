import { db } from "@workspace/db";
import { scheduleQaLogTable } from "@workspace/db";

interface QALogEntry {
  plant_name: string;
  location: string;
  attempt: number;
  result: {
    passed: boolean;
    schema?: { errors?: string[]; warnings?: unknown[] };
    guardrails?: { critical_errors?: unknown[]; warnings?: unknown[] };
    consistency?: { critical_conflicts?: unknown[]; warning_conflicts?: unknown[] };
  };
  schedule_summary: string;
}

export async function logScheduleQA(data: QALogEntry): Promise<void> {
  try {
    const warningCount =
      (data.result.schema?.warnings?.length ?? 0) +
      (data.result.guardrails?.warnings?.length ?? 0) +
      (data.result.consistency?.warning_conflicts?.length ?? 0);

    await db.insert(scheduleQaLogTable).values({
      plantName: data.plant_name,
      location: data.location,
      attemptNumber: data.attempt,
      qaPassed: data.result.passed,
      schemaErrors: JSON.stringify(data.result.schema?.errors ?? []),
      guardrailErrors: JSON.stringify(data.result.guardrails?.critical_errors ?? []),
      consistencyConflicts: JSON.stringify(data.result.consistency?.critical_conflicts ?? []),
      warningCount,
      scheduleSummary: data.schedule_summary,
    });
  } catch {
    // QA logging must not crash the main flow
  }
}
