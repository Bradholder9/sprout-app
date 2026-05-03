import { Router } from "express";
import { db } from "@workspace/db";
import { tasksTable, plantsTable, streaksTable } from "@workspace/db";
import { eq, and, desc, asc, lte, isNull, gte, or, isNotNull } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

router.get("/tasks", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const { date, plantId, completed, limit, dateFrom, dateTo } = req.query;
  const limitNum = limit ? parseInt(limit as string) : 50;
  const today = new Date().toISOString().split("T")[0];
  const hasRange = !!(dateFrom || dateTo);

  const tasks = await db.query.tasksTable.findMany({
    where: and(
      eq(tasksTable.userId, user.id),
      plantId ? eq(tasksTable.plantId, parseInt(plantId as string)) : undefined,
      date ? lte(tasksTable.dueDate, date as string) : undefined,
      dateFrom ? gte(tasksTable.dueDate, dateFrom as string) : undefined,
      dateTo ? lte(tasksTable.dueDate, dateTo as string) : undefined,
      completed === "true" ? isNotNull(tasksTable.completedAt) : isNull(tasksTable.completedAt),
      !hasRange && !date ? or(isNull(tasksTable.snoozedUntil), lte(tasksTable.snoozedUntil, today)) : undefined,
    ),
    orderBy: [asc(tasksTable.dueDate)],
    limit: limitNum,
  });

  const tasksWithPlant = await Promise.all(
    tasks.map(async (task) => {
      const plant = await db.query.plantsTable.findFirst({
        where: eq(plantsTable.id, task.plantId),
      });
      return {
        ...task,
        plantName: plant ? plant.nickname ?? plant.commonName : null,
        plantLocationType: plant?.locationType ?? null,
        plantDisplayPhotoUrl: plant ? plant.plantPhotoUrl ?? plant.tagPhotoUrl ?? null : null,
      };
    })
  );

  res.json(tasksWithPlant);
});

router.post("/tasks/:taskId/complete", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const taskId = parseInt(req.params.taskId as string);

  const task = await db.query.tasksTable.findFirst({
    where: and(eq(tasksTable.id, taskId), eq(tasksTable.userId, user.id)),
  });

  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  const [updatedTask] = await db
    .update(tasksTable)
    .set({ completedAt: new Date() })
    .where(eq(tasksTable.id, taskId))
    .returning();

  const streak = await updateStreak(user.id);

  const plant = await db.query.plantsTable.findFirst({
    where: eq(plantsTable.id, task.plantId),
  });

  res.json({
    task: {
      ...updatedTask,
      plantName: plant ? plant.nickname ?? plant.commonName : null,
      plantLocationType: plant?.locationType ?? null,
      plantDisplayPhotoUrl: plant ? plant.plantPhotoUrl ?? plant.tagPhotoUrl ?? null : null,
    },
    streak,
  });
});

router.post("/tasks/:taskId/snooze", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const taskId = parseInt(req.params.taskId as string);
  const { snoozedUntil } = req.body;

  const [updated] = await db
    .update(tasksTable)
    .set({ snoozedUntil })
    .where(and(eq(tasksTable.id, taskId), eq(tasksTable.userId, user.id)))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  const plant = await db.query.plantsTable.findFirst({
    where: eq(plantsTable.id, updated.plantId),
  });

  res.json({
    ...updated,
    plantName: plant ? plant.nickname ?? plant.commonName : null,
    plantLocationType: plant?.locationType ?? null,
    plantDisplayPhotoUrl: plant ? plant.plantPhotoUrl ?? plant.tagPhotoUrl ?? null : null,
  });
});

router.get("/streak", requireAuth, async (req, res) => {
  const user = req.dbUser!;

  let streak = await db.query.streaksTable.findFirst({
    where: eq(streaksTable.userId, user.id),
  });

  if (!streak) {
    const [s] = await db.insert(streaksTable).values({ userId: user.id }).returning();
    streak = s;
  }

  const weeklyActivity = await getWeeklyActivity(user.id);

  res.json({
    currentStreak: streak.currentStreak,
    longestStreak: streak.longestStreak,
    lastActivityDate: streak.lastActivityDate,
    weeklyActivity,
  });
});

router.get("/dashboard/summary", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const today = new Date().toISOString().split("T")[0];

  const allTasks = await db.query.tasksTable.findMany({
    where: and(eq(tasksTable.userId, user.id), isNull(tasksTable.completedAt)),
    orderBy: [asc(tasksTable.dueDate)],
  });

  const todayTaskCount = allTasks.filter((t) => t.dueDate === today).length;
  const overdueCount = allTasks.filter((t) => t.dueDate < today).length;

  const plants = await db.query.plantsTable.findMany({
    where: eq(plantsTable.userId, user.id),
  });

  const completedToday = await db.query.tasksTable.findMany({
    where: and(
      eq(tasksTable.userId, user.id),
      isNotNull(tasksTable.completedAt),
    ),
  });

  const completedTodayCount = completedToday.filter((t) => {
    if (!t.completedAt) return false;
    return new Date(t.completedAt).toISOString().split("T")[0] === today;
  }).length;

  const weeklyActivity = await getWeeklyActivity(user.id);

  res.json({
    todayTaskCount,
    overdueCount,
    plantCount: plants.length,
    completedTodayCount,
    weeklyActivity,
  });
});

async function updateStreak(userId: number) {
  const today = new Date().toISOString().split("T")[0];
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split("T")[0];

  let streak = await db.query.streaksTable.findFirst({
    where: eq(streaksTable.userId, userId),
  });

  if (!streak) {
    const [s] = await db.insert(streaksTable).values({ userId }).returning();
    streak = s;
  }

  if (streak.lastActivityDate === today) {
    return {
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      lastActivityDate: streak.lastActivityDate,
    };
  }

  let newStreak = 1;
  if (streak.lastActivityDate === yesterdayStr) {
    newStreak = streak.currentStreak + 1;
  }

  const newLongest = Math.max(newStreak, streak.longestStreak);

  const [updated] = await db
    .update(streaksTable)
    .set({
      currentStreak: newStreak,
      longestStreak: newLongest,
      lastActivityDate: today,
    })
    .where(eq(streaksTable.userId, userId))
    .returning();

  return {
    currentStreak: updated.currentStreak,
    longestStreak: updated.longestStreak,
    lastActivityDate: updated.lastActivityDate,
  };
}

async function getWeeklyActivity(userId: number) {
  const activity = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];

    const dayTasks = await db.query.tasksTable.findMany({
      where: and(eq(tasksTable.userId, userId), eq(tasksTable.dueDate, dateStr)),
    });

    const completed = dayTasks.filter((t) => t.completedAt !== null).length;

    activity.push({
      date: dateStr,
      completed: completed > 0,
      taskCount: dayTasks.length,
    });
  }
  return activity;
}

export default router;
