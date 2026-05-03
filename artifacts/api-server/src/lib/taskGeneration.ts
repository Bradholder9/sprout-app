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

function buildWateringTitle(waterNeeds?: string | null): string {
  if (waterNeeds === "low") return "Check soil before watering";
  if (waterNeeds === "high") return "Water today — high moisture needed";
  return "Time to water";
}

function buildWateringDetail(schedule: PlantSchedule, _season: string): string | null {
  const technique = schedule.watering?.technique;
  const seasonalNotes = schedule.watering?.seasonal_notes;
  let parts: string[] = [];
  if (technique) parts.push(technique.split(".")[0] + ".");
  if (seasonalNotes) parts.push(seasonalNotes.split(".")[0] + ".");
  return parts.length > 0 ? parts.join(" ") : null;
}

function buildFertilizerTitle(phase: { npk?: string | null; product_type?: string }): string {
  if (phase.npk) return `Feed with ${phase.npk}`;
  if (phase.product_type) return `Feed — ${phase.product_type}`;
  return "Time to fertilize";
}

function buildFertilizerDetail(phase: { amount_per_plant?: string | null; application_method?: string; rationale?: string }): string | null {
  const parts: string[] = [];
  if (phase.amount_per_plant) parts.push(`${phase.amount_per_plant} per plant.`);
  if (phase.application_method) parts.push(phase.application_method.split(".")[0] + ".");
  if (phase.rationale) parts.push(phase.rationale);
  return parts.length > 0 ? parts.join(" ").trim() : null;
}

function buildWeekSummaryText(task: { description?: string; task?: string; frost_related?: boolean }, plantNickname: string, climateProfile?: ClimateProfile | null): string {
  const desc = task.description ?? task.task ?? "";
  if (task.frost_related && climateProfile?.firstFrost) {
    return `${plantNickname} — ${desc}. First frost avg: ${climateProfile.firstFrost}.`;
  }
  return `${plantNickname} — ${desc}`;
}

export async function generateTasksForPlant(
  plantId: number,
  userId: number,
  schedule: PlantSchedule,
  climateProfile?: ClimateProfile | null,
  locationType?: string | null,
  waterNeeds?: string | null,
  plantNickname?: string | null
) {
  await db.delete(tasksTable).where(
    and(eq(tasksTable.plantId, plantId), eq(tasksTable.userId, userId))
  );

  const today = new Date();
  const ninetyDaysOut = addDays(today, 90);
  const season = getCurrentSeason(climateProfile);
  const tasksToInsert: (typeof tasksTable.$inferInsert)[] = [];
  const nickname = plantNickname ?? "plant";

  // Watering tasks — stagger start date by plantId so plants water on different days
  const wateringDays: Record<string, number> = {
    spring: schedule.watering.spring_frequency_days ?? schedule.watering.spring_days ?? 7,
    summer: schedule.watering.summer_frequency_days ?? schedule.watering.summer_days ?? 5,
    fall: schedule.watering.fall_frequency_days ?? schedule.watering.fall_days ?? 7,
    winter: schedule.watering.winter_frequency_days ?? schedule.watering.winter_days ?? 14,
  };

  const waterFrequency = wateringDays[season] ?? wateringDays.summer ?? 7;
  const wateringDetail = buildWateringDetail(schedule, season);
  // Offset start by plantId % frequency so different plants land on different days
  const staggerOffset = plantId % Math.max(1, waterFrequency);
  let waterDate = addDays(today, staggerOffset);
  while (waterDate <= ninetyDaysOut) {
    tasksToInsert.push({
      plantId,
      userId,
      taskType: "watering",
      taskTitle: buildWateringTitle(waterNeeds),
      taskDetail: wateringDetail,
      dueDate: toDateStr(waterDate),
    });
    waterDate = addDays(waterDate, waterFrequency);
  }

  // Fertilizer tasks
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
          taskTitle: buildFertilizerTitle(phase),
          taskDetail: buildFertilizerDetail(phase),
          npkNote: phase.npk ? `NPK: ${phase.npk}` : null,
          dueDate: toDateStr(fertDate),
        });
        fertDate = addDays(fertDate, freqDays);
      }
    }
  }

  // Pruning tasks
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
      const isMilestone = (task.priority === "critical" || task.priority === "high") ? 1 : 0;
      tasksToInsert.push({
        plantId,
        userId,
        taskType: "seasonal",
        taskTitle: task.task,
        taskDetail: task.description ?? null,
        isMilestone,
        weekSummaryText: isMilestone ? buildWeekSummaryText(task, nickname, climateProfile) : null,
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
        taskTitle: `⚠️ Frost risk — protect ${nickname}`,
        taskDetail: schedule.frost_action,
        isMilestone: 1,
        weekSummaryText: `${nickname} — ${schedule.frost_action}`,
        dueDate: toDateStr(alertDate),
      });
    }
  }

  if (tasksToInsert.length > 0) {
    await db.insert(tasksTable).values(tasksToInsert);
  }
}
