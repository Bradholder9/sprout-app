export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  layer: string;
}

function getVal(obj: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => {
    if (o != null && typeof o === "object") return (o as Record<string, unknown>)[k];
    return undefined;
  }, obj);
}

export function validateScheduleSchema(schedule: Record<string, unknown>): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const required = [
    "schedule_summary",
    "watering",
    "watering.spring_frequency_days",
    "watering.summer_frequency_days",
    "watering.fall_frequency_days",
    "watering.technique",
    "fertilizer",
    "fertilizer.schedule",
    "seasonal_tasks",
    "frost_sensitive",
    "data_confidence",
  ];

  for (const field of required) {
    const val = getVal(schedule, field);
    if (val === undefined || val === null) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  const ranges: Record<string, [number, number]> = {
    "watering.spring_frequency_days": [1, 30],
    "watering.summer_frequency_days": [1, 21],
    "watering.fall_frequency_days": [1, 30],
  };

  for (const [field, [min, max]] of Object.entries(ranges)) {
    const v = getVal(schedule, field);
    if (v !== null && v !== undefined) {
      if (typeof v !== "number") errors.push(`${field} must be a number`);
      else if (v < min || v > max) errors.push(`${field} value ${v} outside range [${min}, ${max}]`);
    }
  }

  const fertSchedule = getVal(schedule, "fertilizer.schedule") as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(fertSchedule)) {
    for (const [i, phase] of fertSchedule.entries()) {
      if (phase.npk && phase.npk !== null) {
        if (!/^\d+\s*-\s*\d+\s*-\s*\d+$/.test(String(phase.npk).trim())) {
          errors.push(`fertilizer.schedule[${i}].npk "${phase.npk}" not in N-P-K format`);
        }
      }
      if (!phase.phase) errors.push(`fertilizer.schedule[${i}] missing phase name`);
      if (!phase.months_start) errors.push(`fertilizer.schedule[${i}] missing months_start`);
      if (!phase.months_end) errors.push(`fertilizer.schedule[${i}] missing months_end`);
    }
  }

  const seasonalTasks = getVal(schedule, "seasonal_tasks") as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(seasonalTasks)) {
    for (const [i, task] of seasonalTasks.entries()) {
      if (!task.task) errors.push(`seasonal_tasks[${i}] missing task`);
      if (!task.month) errors.push(`seasonal_tasks[${i}] missing month`);
    }
  }

  return { valid: errors.length === 0, errors, warnings, layer: "schema" };
}
