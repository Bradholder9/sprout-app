import { db } from "@workspace/db";
import { tasksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { PlantSchedule } from "../ai/schedule";
import { ClimateProfile } from "../ai/climate";

function getCurrentSeason(_climateProfile?: ClimateProfile | null): string {
  const month = new Date().getMonth() + 1;
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "fall";
  return "winter";
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function toDateStr(date: Date): string {
  return date.toISOString().split("T")[0];
}

export async function generateTasksForPlant(
  plantId: number,
  userId: number,
  schedule: PlantSchedule,
  climateProfile?: ClimateProfile | null,
  locationType?: string | null
) {
  await db.delete(tasksTable).where(
    and(eq(tasksTable.plantId, plantId), eq(tasksTable.userId, userId))
  );

  const today = new Date();
  const ninetyDaysOut = addDays(today, 90);
  const season = getCurrentSeason(climateProfile);
  const tasksToInsert: (typeof tasksTable.$inferInsert)[] = [];

  // Watering tasks — use new field names (with fallback to legacy aliases)
  const wateringDays: Record<string, number> = {
    spring: schedule.watering.spring_frequency_days ?? schedule.watering.spring_days ?? 7,
    summer: schedule.watering.summer_frequency_days ?? schedule.watering.summer_days ?? 5,
    fall: schedule.watering.fall_frequency_days ?? schedule.watering.fall_days ?? 7,
    winter: schedule.watering.winter_frequency_days ?? schedule.watering.winter_days ?? 14,
  };

  const waterFrequency = wateringDays[season] ?? wateringDays.summer ?? 7;
  let waterDate = new Date(today);
  while (waterDate <= ninetyDaysOut) {
    tasksToInsert.push({
      plantId,
      userId,
      taskType: "watering",
      taskTitle: "Time to water",
      taskDetail: schedule.watering.technique || schedule.watering.notes || null,
      dueDate: toDateStr(waterDate),
    });
    waterDate = addDays(waterDate, waterFrequency);
  }

  // Fertilizer tasks — use new months_start/months_end fields
  if (schedule.fertilizer?.schedule?.length > 0) {
    for (const phase of schedule.fertilizer.schedule) {
      const startMonth = parseInt(String(phase.months_start ?? "1"), 10);
      const endMonth = parseInt(String(phase.months_end ?? startMonth), 10);

      const freqMatch = (phase.frequency ?? "").match(/\d+/);
      const freqDays = freqMatch ? parseInt(freqMatch[0]) * 7 : 28;

      let fertDate = new Date(today.getFullYear(), startMonth - 1, 1);
      if (fertDate < today) fertDate = new Date(today);

      const endDate = new Date(today.getFullYear(), endMonth, 0);
      if (endDate > ninetyDaysOut) endDate.setTime(ninetyDaysOut.getTime());

      while (fertDate <= endDate) {
        tasksToInsert.push({
          plantId,
          userId,
          taskType: "fertilizing",
          taskTitle: `Feed with ${phase.product_type ?? "fertilizer"}`,
          taskDetail: `${phase.rationale ?? ""} ${phase.application_method ?? ""}`.trim(),
          npkNote: phase.npk ? `NPK: ${phase.npk}` : null,
          dueDate: toDateStr(fertDate),
        });
        fertDate = addDays(fertDate, freqDays);
      }
    }
  }

  // Pruning tasks — use timing_months array
  for (const pruning of schedule.pruning ?? []) {
    const timingMonths = pruning.timing_months ?? [];
    for (const monthStr of timingMonths) {
      const monthNum = parseInt(String(monthStr), 10);
      if (!isNaN(monthNum)) {
        const pruneDate = new Date(today.getFullYear(), monthNum - 1, 15);
        if (pruneDate >= today && pruneDate <= ninetyDaysOut) {
          tasksToInsert.push({
            plantId,
            userId,
            taskType: "pruning",
            taskTitle: pruning.task,
            taskDetail: pruning.climate_consideration || pruning.rationale || null,
            dueDate: toDateStr(pruneDate),
          });
        }
      }
    }
  }

  // Seasonal tasks
  for (const task of schedule.seasonal_tasks ?? []) {
    if (task.outdoor_only && locationType === "indoor") continue;
    const taskMonth = parseInt(task.month);
    if (isNaN(taskMonth)) continue;
    const taskDate = new Date(today.getFullYear(), taskMonth - 1, 1);
    if (taskDate >= today && taskDate <= ninetyDaysOut) {
      tasksToInsert.push({
        plantId,
        userId,
        taskType: "seasonal",
        taskTitle: task.task,
        taskDetail: `${task.description ?? ""} (Priority: ${task.priority})`.trim(),
        dueDate: toDateStr(taskDate),
      });
    }
  }

  // Frost alert task
  if (schedule.frost_sensitive && climateProfile?.firstFrost && schedule.frost_action) {
    const parts = climateProfile.firstFrost.split("-").map(Number);
    const frostMonth = parts[0] ?? 10;
    const frostDay = parts[1] ?? 1;
    const frostDate = new Date(today.getFullYear(), frostMonth - 1, frostDay);
    const alertDate = addDays(frostDate, -14);
    if (alertDate >= today && alertDate <= ninetyDaysOut) {
      tasksToInsert.push({
        plantId,
        userId,
        taskType: "frost_alert",
        taskTitle: "Frost protection needed soon",
        taskDetail: schedule.frost_action,
        dueDate: toDateStr(alertDate),
      });
    }
  }

  if (tasksToInsert.length > 0) {
    await db.insert(tasksTable).values(tasksToInsert);
  }
}
