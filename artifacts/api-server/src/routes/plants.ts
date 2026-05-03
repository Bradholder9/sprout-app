import { Router } from "express";
import { db } from "@workspace/db";
import { plantsTable, tasksTable } from "@workspace/db";
import { eq, and, desc, asc, lte, isNull, or } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { generateValidatedSchedule } from "../ai/scheduleWithQA";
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
    commonName, scientificName, cultivarName, nickname, plantType,
    locationType, sunRequirements, waterNeeds, careNotes,
    tagPhotoUrl, plantPhotoUrl,
    // Extended extract fields
    bloomTime, bloomColour, matureSpread, spacing, hardinessZoneOnTag,
    fruitingSeason, daysToHarvest, specialFeatures, diseaseResistance,
    fertilizerOnTag, soilNotes, plantingDepth, plantingInstructions,
    growerNotes, allOtherText, unreadableFields, matureHeightCm,
  } = req.body;

  // Ensure plants always have a usable name — never store null/empty names
  function capitalizeFirst(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }
  const resolvedCommonName = commonName?.trim()
    || nickname?.trim()
    || (scientificName ? capitalizeFirst(scientificName.split(" ").slice(0, 2).join(" ")) : null)
    || "My plant";
  const resolvedNickname = (nickname?.trim()) || resolvedCommonName;

  const [plant] = await db.insert(plantsTable).values({
    userId: user.id,
    commonName: resolvedCommonName,
    scientificName,
    cultivarName,
    nickname: resolvedNickname,
    plantType,
    locationType,
    sunRequirements,
    waterNeeds,
    careNotes,
    tagPhotoUrl,
    plantPhotoUrl,
    bloomTime,
    bloomColour,
    matureSpread,
    spacing,
    hardinessZoneOnTag,
    fruitingSeason,
    daysToHarvest,
    specialFeatures,
    diseaseResistance,
    fertilizerOnTag,
    soilNotes,
    plantingDepth,
    plantingInstructions,
    growerNotes,
    allOtherText,
    unreadableFields: unreadableFields ? JSON.stringify(unreadableFields) : null,
    matureHeightCm: matureHeightCm ? String(matureHeightCm) : null,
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
    commonName, scientificName, cultivarName, nickname, plantType,
    locationType, sunRequirements, waterNeeds,
    tagPhotoUrl, plantPhotoUrl,
  } = req.body;

  const [updated] = await db
    .update(plantsTable)
    .set({
      commonName, scientificName, cultivarName, nickname, plantType,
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

router.post("/plants/:plantId/duplicate", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const plantId = parseInt(req.params.plantId as string);

  if (!user.isPremium) {
    const existing = await db.query.plantsTable.findMany({
      where: eq(plantsTable.userId, user.id),
    });
    if (existing.length >= FREE_PLANT_LIMIT) {
      res.status(403).json({ error: "You've reached the free plan limit of 5 plants.", upgradeRequired: true });
      return;
    }
  }

  const source = await db.query.plantsTable.findFirst({
    where: and(eq(plantsTable.id, plantId), eq(plantsTable.userId, user.id)),
  });
  if (!source) { res.status(404).json({ error: "Plant not found" }); return; }

  const sameSpecies = await db.query.plantsTable.findMany({
    where: and(eq(plantsTable.userId, user.id), eq(plantsTable.commonName, source.commonName)),
  });
  const base = source.commonName;
  let maxNum = 1;
  for (const p of sameSpecies) {
    const m = (p.nickname ?? "").match(/\s(\d+)$/);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1]));
  }
  const newNickname = `${base} ${maxNum + 1}`;

  const [duplicate] = await db.insert(plantsTable).values({
    userId: user.id,
    commonName: source.commonName,
    scientificName: source.scientificName,
    cultivarName: source.cultivarName,
    nickname: newNickname,
    plantType: source.plantType,
    locationType: source.locationType,
    sunRequirements: source.sunRequirements,
    waterNeeds: source.waterNeeds,
    careNotes: source.careNotes,
    tagPhotoUrl: source.tagPhotoUrl,
    plantPhotoUrl: source.plantPhotoUrl,
    bloomTime: source.bloomTime,
    bloomColour: source.bloomColour,
    matureSpread: source.matureSpread,
    spacing: source.spacing,
    hardinessZoneOnTag: source.hardinessZoneOnTag,
    fruitingSeason: source.fruitingSeason,
    daysToHarvest: source.daysToHarvest,
    specialFeatures: source.specialFeatures,
    diseaseResistance: source.diseaseResistance,
    fertilizerOnTag: source.fertilizerOnTag,
    soilNotes: source.soilNotes,
    plantingDepth: source.plantingDepth,
    plantingInstructions: source.plantingInstructions,
    growerNotes: source.growerNotes,
    allOtherText: source.allOtherText,
    unreadableFields: source.unreadableFields,
    matureHeightCm: source.matureHeightCm,
    schedule: source.schedule,
  }).returning();

  if (source.schedule) {
    try {
      let climateProfile = null;
      if (user.climateProfile) { try { climateProfile = JSON.parse(user.climateProfile); } catch {} }
      const schedule = JSON.parse(source.schedule);
      if (climateProfile) {
        await generateTasksForPlant(duplicate.id, user.id, schedule, climateProfile, source.locationType, source.waterNeeds, source.nickname ?? source.commonName);
      }
    } catch { /* non-fatal */ }
  }

  const displayPhotoUrl = computeDisplayPhoto(duplicate);
  res.status(201).json({ ...duplicate, displayPhotoUrl, nextTask: null });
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
      cultivarName: plant.cultivarName,
      plantType: plant.plantType,
      sunRequirements: plant.sunRequirements,
      waterNeeds: plant.waterNeeds,
      bloomTime: plant.bloomTime,
      specialFeatures: plant.specialFeatures,
      fertilizerOnTag: plant.fertilizerOnTag,
      soilNotes: plant.soilNotes,
      growerNotes: plant.growerNotes,
      allOtherText: plant.allOtherText,
      careNotes: plant.careNotes,
      daysToHarvest: plant.daysToHarvest,
      fruitingSeason: plant.fruitingSeason,
    };

    const schedule = await generateValidatedSchedule(
      plantData,
      climateProfile,
      plant.locationType ?? "outdoor"
    );

    const [updated] = await db
      .update(plantsTable)
      .set({ schedule: JSON.stringify(schedule), lastUpdated: new Date() })
      .where(eq(plantsTable.id, plantId))
      .returning();

    await generateTasksForPlant(plantId, user.id, schedule, climateProfile, plant.locationType, plant.waterNeeds, plant.nickname ?? plant.commonName);

    const nextTask = await getNextTask(updated.id, user.id);
    const displayPhotoUrl = computeDisplayPhoto(updated);

    res.json({
      ...updated,
      schedule,
      displayPhotoUrl,
      nextTask,
      data_confidence: schedule.data_confidence,
      qa_passed: schedule._qa?.passed ?? true,
      qa_degraded: schedule._qa?.degraded ?? false,
    });
  } catch (err: unknown) {
    req.log.error({ err }, "Failed to generate schedule");
    res.status(500).json({ error: "We couldn't build your schedule right now — tap to retry." });
  }
});

export default router;
