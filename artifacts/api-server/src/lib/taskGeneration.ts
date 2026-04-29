import { db } from "@workspace/db";
import { tasksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { PlantSchedule } from "../ai/schedule";
import { ClimateProfile } from "../ai/climate";

function getCurrentSeason(climateProfile?: ClimateProfile | null): string {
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

  const wateringDays: Record<string, number> = {
    spring: schedule.watering.spring_days,
    summer: schedule.watering.summer_days,
    fall: schedule.watering.fall_days,
    winter: schedule.watering.winter_days,
  };

  const waterFrequency = wateringDays[season] ?? wateringDays.summer ?? 7;
  let waterDate = new Date(today);
  while (waterDate <= ninetyDaysOut) {
    tasksToInsert.push({
      plantId,
      userId,
      taskType: "watering",
      taskTitle: "Time to water",
      taskDetail: schedule.watering.notes || null,
      dueDate: toDateStr(waterDate),
    });
    waterDate = addDays(waterDate, waterFrequency);
  }

  if (schedule.fertilizer?.schedule?.length > 0) {
    const currentMonth = today.getMonth() + 1;
    for (const phase of schedule.fertilizer.schedule) {
      const monthRange = phase.months ?? "";
      const monthNames: Record<string, number> = {
        january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
        july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
        jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8,
        sep: 9, oct: 10, nov: 11, dec: 12,
      };

      const monthMatches = monthRange.toLowerCase().match(/\b([a-z]+)\b/g) ?? [];
      const monthNums = monthMatches
        .map((m) => monthNames[m])
        .filter((n) => n !== undefined) as number[];

      const startMonth = monthNums[0] ?? currentMonth;
      const endMonth = monthNums[monthNums.length - 1] ?? startMonth;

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
          taskDetail: `${phase.why ?? ""} ${phase.application ?? ""}`.trim(),
          npkNote: phase.npk ? `Switch to ${phase.npk} this month` : null,
          dueDate: toDateStr(fertDate),
        });
        fertDate = addDays(fertDate, freqDays);
      }
    }
  }

  for (const pruning of schedule.pruning ?? []) {
    const timing = pruning.timing ?? "";
    const monthNames: Record<string, number> = {
      january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
      july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
      jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8,
      sep: 9, oct: 10, nov: 11, dec: 12,
    };
    const monthMatches = timing.toLowerCase().match(/\b([a-z]+)\b/g) ?? [];
    const monthNum = monthMatches
      .map((m) => monthNames[m])
      .find((n) => n !== undefined);

    if (monthNum) {
      const pruneDate = new Date(today.getFullYear(), monthNum - 1, 15);
      if (pruneDate >= today && pruneDate <= ninetyDaysOut) {
        tasksToInsert.push({
          plantId,
          userId,
          taskType: "pruning",
          taskTitle: pruning.task,
          taskDetail: pruning.notes || null,
          dueDate: toDateStr(pruneDate),
        });
      }
    }
  }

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
        taskDetail: `Priority: ${task.priority}`,
        dueDate: toDateStr(taskDate),
      });
    }
  }

  if (schedule.frost_sensitive && climateProfile?.firstFrost && schedule.frost_action) {
    const [frostMonth, frostDay] = climateProfile.firstFrost.split("-").map(Number);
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
