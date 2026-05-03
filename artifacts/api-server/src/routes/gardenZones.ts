import { Router } from "express";
import { db } from "@workspace/db";
import { gardenZonesTable, plantPositionsTable, zoneAssignmentsTable, plantsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

// GET /zones — list user's zones with plant positions
router.get("/zones", requireAuth, async (req, res) => {
  const user = req.dbUser!;

  const zones = await db.query.gardenZonesTable.findMany({
    where: eq(gardenZonesTable.userId, user.id),
    orderBy: (t, { asc }) => [asc(t.sortOrder), asc(t.createdAt)],
  });

  const userZoneIds = new Set(zones.map(z => z.id));

  const allPositions = zones.length
    ? await db.query.plantPositionsTable.findMany()
    : [];

  const userPositions = allPositions.filter(p => userZoneIds.has(p.zoneId));

  const userPlants = await db.query.plantsTable.findMany({
    where: eq(plantsTable.userId, user.id),
  });
  const plantMap = new Map(userPlants.map(p => [p.id, p]));

  const zonesWithPlants = zones.map(zone => ({
    ...zone,
    positions: userPositions
      .filter(p => p.zoneId === zone.id)
      .map(p => ({
        id: p.id,
        plantId: p.plantId,
        zoneId: p.zoneId,
        xPercent: p.xPercent,
        yPercent: p.yPercent,
        instanceNumber: p.instanceNumber,
        placedAt: p.placedAt,
        plant: plantMap.get(p.plantId) ? {
          id: plantMap.get(p.plantId)!.id,
          commonName: plantMap.get(p.plantId)!.commonName,
          nickname: plantMap.get(p.plantId)!.nickname,
          displayPhotoUrl: plantMap.get(p.plantId)!.plantPhotoUrl ?? plantMap.get(p.plantId)!.tagPhotoUrl,
        } : null,
      })),
  }));

  res.json(zonesWithPlants);
});

// POST /zones — create zone
router.post("/zones", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const { name, canvas_type, facing_direction } = req.body as {
    name: string;
    canvas_type?: string;
    facing_direction?: string;
  };

  if (!name) {
    res.status(400).json({ error: "Zone name is required" });
    return;
  }

  const [zone] = await db.insert(gardenZonesTable).values({
    userId: user.id,
    name,
    canvasType: canvas_type ?? "none",
    facingDirection: facing_direction ?? null,
  }).returning();

  res.status(201).json({ ...zone, positions: [] });
});

// PATCH /zones/:id — update zone (name, photo, sketch_data)
router.patch("/zones/:id", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const zoneId = parseInt(String(req.params.id));

  const zone = await db.query.gardenZonesTable.findFirst({
    where: and(eq(gardenZonesTable.id, zoneId), eq(gardenZonesTable.userId, user.id)),
  });
  if (!zone) { res.status(404).json({ error: "Zone not found" }); return; }

  const { name, canvas_type, photo_url, sketch_data, facing_direction } = req.body as Record<string, string | undefined>;

  const [updated] = await db
    .update(gardenZonesTable)
    .set({
      name: name ?? zone.name,
      canvasType: canvas_type ?? zone.canvasType,
      photoUrl: photo_url ?? zone.photoUrl,
      sketchData: sketch_data ?? zone.sketchData,
      facingDirection: facing_direction ?? zone.facingDirection,
    })
    .where(and(eq(gardenZonesTable.id, zoneId), eq(gardenZonesTable.userId, user.id)))
    .returning();

  res.json(updated);
});

// DELETE /zones/:id
router.delete("/zones/:id", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const zoneId = parseInt(String(req.params.id));

  await db.delete(gardenZonesTable)
    .where(and(eq(gardenZonesTable.id, zoneId), eq(gardenZonesTable.userId, user.id)));

  res.status(204).send();
});

// POST /zones/:id/plants — stamp a new plant instance at position
router.post("/zones/:id/plants", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const zoneId = parseInt(String(req.params.id));
  const { plant_id, x_percent, y_percent } = req.body as {
    plant_id: number;
    x_percent: number;
    y_percent: number;
  };

  const zone = await db.query.gardenZonesTable.findFirst({
    where: and(eq(gardenZonesTable.id, zoneId), eq(gardenZonesTable.userId, user.id)),
  });
  if (!zone) { res.status(404).json({ error: "Zone not found" }); return; }

  // Find the next available instance number for this plant in this zone
  const existingPositions = await db.query.plantPositionsTable.findMany({
    where: and(eq(plantPositionsTable.plantId, plant_id), eq(plantPositionsTable.zoneId, zoneId)),
  });
  const usedInstances = new Set(existingPositions.map(p => p.instanceNumber));
  let instanceNumber = 1;
  while (usedInstances.has(instanceNumber)) instanceNumber++;

  const [position] = await db
    .insert(plantPositionsTable)
    .values({ plantId: plant_id, zoneId, xPercent: x_percent, yPercent: y_percent, instanceNumber })
    .returning();

  // Track zone assignment (one entry per plant regardless of instances)
  await db.insert(zoneAssignmentsTable)
    .values({ plantId: plant_id, zoneId })
    .onConflictDoNothing();

  res.status(201).json(position);
});

// PATCH /zones/:id/plants/:positionId — update a specific instance position
router.patch("/zones/:id/plants/:positionId", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const zoneId = parseInt(String(req.params.id));
  const positionId = parseInt(String(req.params.positionId));
  const { x_percent, y_percent } = req.body as { x_percent: number; y_percent: number };

  const zone = await db.query.gardenZonesTable.findFirst({
    where: and(eq(gardenZonesTable.id, zoneId), eq(gardenZonesTable.userId, user.id)),
  });
  if (!zone) { res.status(404).json({ error: "Zone not found" }); return; }

  const [updated] = await db
    .update(plantPositionsTable)
    .set({ xPercent: x_percent, yPercent: y_percent })
    .where(and(eq(plantPositionsTable.id, positionId), eq(plantPositionsTable.zoneId, zoneId)))
    .returning();

  res.json(updated);
});

// DELETE /zones/:id/plants/:positionId — remove a specific instance
router.delete("/zones/:id/plants/:positionId", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const zoneId = parseInt(String(req.params.id));
  const positionId = parseInt(String(req.params.positionId));

  const zone = await db.query.gardenZonesTable.findFirst({
    where: and(eq(gardenZonesTable.id, zoneId), eq(gardenZonesTable.userId, user.id)),
  });
  if (!zone) { res.status(404).json({ error: "Zone not found" }); return; }

  await db.delete(plantPositionsTable)
    .where(and(eq(plantPositionsTable.id, positionId), eq(plantPositionsTable.zoneId, zoneId)));

  res.status(204).send();
});

export default router;
