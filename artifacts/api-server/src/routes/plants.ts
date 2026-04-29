import { Router } from "express";
import { db } from "@workspace/db";
import { plantsTable, tasksTable } from "@workspace/db";
import { eq, and, desc, asc, lte, isNull, or } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { generateSchedule } from "../ai/schedule";
import { generateTasksForPlant } from "../lib/taskGeneration";

const router = Router();

const FREE_PLANT_LIMIT = 5;

function computeDisplayPhoto(plant: typeof plantsTable.$inferSelect) {
  return plant.plantPhotoUrl ?? plant.tagPhotoUrl ?? null;
}

async function getNextTask(plantId: number, userId: number) {
  const today = new Date().toISOString().split("T")[0];
  const task = await db.query.tasksTable.findFirst({
    where: and(
      eq(tasksTable.plantId, plantId),
      eq(tasksTable.userId, userId),
      isNull(tasksTable.completedAt),
      or(isNull(tasksTable.snoozedUntil), lte(tasksTable.snoozedUntil, today))
    ),
    orderBy: [asc(tasksTable.dueDate)],
  });
  return task ?? null;
}

router.get("/plants", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const { locationType, needsAttention } = req.query;

  const plants = await db.query.plantsTable.findMany({
    where: eq(plantsTable.userId, user.id),
    orderBy: [desc(plantsTable.addedAt)],
  });

  const today = new Date().toISOString().split("T")[0];

  const plantsWithTasks = await Promise.all(
    plants
      .filter((p) => !locationType || p.locationType === locationType)
      .map(async (plant) => {
        const nextTask = await getNextTask(plant.id, user.id);
        const isOverdue = nextTask && nextTask.dueDate < today;
        const displayPhotoUrl = computeDisplayPhoto(plant);
        return { ...plant, displayPhotoUrl, nextTask };
      })
  );

  const result = needsAttention === "true"
    ? plantsWithTasks.filter((p) => p.nextTask && p.nextTask.dueDate <= today)
    : plantsWithTasks;

  res.json(result);
});

router.post("/plants", requireAuth, async (req, res) => {
  const user = req.dbUser!;

  if (!user.isPremium) {
    const count = await db.query.plantsTable.findMany({
      where: eq(plantsTable.userId, user.id),
    });
    if (count.length >= FREE_PLANT_LIMIT) {
      res.status(403).json({
        error: "You've reached the free plan limit of 5 plants.",
        upgradeRequired: true,
      });
      return;
    }
  }

  const {
    commonName, scientificName, nickname, plantType,
    locationType, sunRequirements, waterNeeds, careNotes,
    tagPhotoUrl, plantPhotoUrl,
  } = req.body;

  const [plant] = await db.insert(plantsTable).values({
    userId: user.id,
    commonName,
    scientificName,
    nickname,
    plantType,
    locationType,
    sunRequirements,
    waterNeeds,
    careNotes,
    tagPhotoUrl,
    plantPhotoUrl,
  }).returning();

  const displayPhotoUrl = computeDisplayPhoto(plant);
  res.status(201).json({ ...plant, displayPhotoUrl, nextTask: null });
});

router.get("/plants/:plantId", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const plantId = parseInt(req.params.plantId as string);

  const plant = await db.query.plantsTable.findFirst({
    where: and(eq(plantsTable.id, plantId), eq(plantsTable.userId, user.id)),
  });

  if (!plant) {
    res.status(404).json({ error: "Plant not found" });
    return;
  }

  const nextTask = await getNextTask(plant.id, user.id);
  const displayPhotoUrl = computeDisplayPhoto(plant);
  let schedule = null;
  if (plant.schedule) {
    try { schedule = JSON.parse(plant.schedule); } catch {}
  }

  res.json({ ...plant, schedule, displayPhotoUrl, nextTask });
});

router.patch("/plants/:plantId", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const plantId = parseInt(req.params.plantId as string);

  const plant = await db.query.plantsTable.findFirst({
    where: and(eq(plantsTable.id, plantId), eq(plantsTable.userId, user.id)),
  });

  if (!plant) {
    res.status(404).json({ error: "Plant not found" });
    return;
  }

  const {
    commonName, scientificName, nickname, plantType,
    locationType, sunRequirements, waterNeeds,
    tagPhotoUrl, plantPhotoUrl,
  } = req.body;

  const [updated] = await db
    .update(plantsTable)
    .set({
      commonName, scientificName, nickname, plantType,
      locationType, sunRequirements, waterNeeds,
      tagPhotoUrl, plantPhotoUrl,
      lastUpdated: new Date(),
    })
    .where(and(eq(plantsTable.id, plantId), eq(plantsTable.userId, user.id)))
    .returning();

  const nextTask = await getNextTask(updated.id, user.id);
  const displayPhotoUrl = computeDisplayPhoto(updated);
  res.json({ ...updated, displayPhotoUrl, nextTask });
});

router.delete("/plants/:plantId", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const plantId = parseInt(req.params.plantId as string);

  await db
    .delete(plantsTable)
    .where(and(eq(plantsTable.id, plantId), eq(plantsTable.userId, user.id)));

  res.status(204).send();
});

router.post("/plants/:plantId/schedule", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const plantId = parseInt(req.params.plantId as string);

  const plant = await db.query.plantsTable.findFirst({
    where: and(eq(plantsTable.id, plantId), eq(plantsTable.userId, user.id)),
  });

  if (!plant) {
    res.status(404).json({ error: "Plant not found" });
    return;
  }

  let climateProfile = null;
  if (user.climateProfile) {
    try { climateProfile = JSON.parse(user.climateProfile); } catch {}
  }

  if (!climateProfile) {
    res.status(400).json({ error: "Climate profile required. Please set your location first." });
    return;
  }

  try {
    const plantData = {
      commonName: plant.commonName,
      scientificName: plant.scientificName,
      plantType: plant.plantType,
      sunRequirements: plant.sunRequirements,
      waterNeeds: plant.waterNeeds,
    };

    const schedule = await generateSchedule(
      plantData,
      plant.locationType ?? "outdoor",
      climateProfile
    );

    const [updated] = await db
      .update(plantsTable)
      .set({ schedule: JSON.stringify(schedule), lastUpdated: new Date() })
      .where(eq(plantsTable.id, plantId))
      .returning();

    await generateTasksForPlant(plantId, user.id, schedule, climateProfile, plant.locationType);

    const nextTask = await getNextTask(updated.id, user.id);
    const displayPhotoUrl = computeDisplayPhoto(updated);

    res.json({ ...updated, schedule, displayPhotoUrl, nextTask });
  } catch (err: unknown) {
    req.log.error({ err }, "Failed to generate schedule");
    res.status(500).json({ error: "We couldn't build your schedule right now — tap to retry." });
  }
});

export default router;
