import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable, streaksTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { generateClimateProfile } from "../ai/climate";

const router = Router();

router.get("/users/me", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  let climateProfile = null;
  if (user.climateProfile) {
    try {
      climateProfile = JSON.parse(user.climateProfile);
    } catch {}
  }
  res.json({ ...user, climateProfile });
});

router.patch("/users/me", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const { firstName, postalCode, notificationTime } = req.body;

  const [updated] = await db
    .update(usersTable)
    .set({ firstName, postalCode, notificationTime })
    .where(eq(usersTable.id, user.id))
    .returning();

  let climateProfile = null;
  if (updated.climateProfile) {
    try {
      climateProfile = JSON.parse(updated.climateProfile);
    } catch {}
  }
  res.json({ ...updated, climateProfile });
});

router.post("/users/me/toggle-premium", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const [updated] = await db
    .update(usersTable)
    .set({ isPremium: !user.isPremium })
    .where(eq(usersTable.id, user.id))
    .returning();
  res.json({ isPremium: updated.isPremium });
});

router.post("/users/me/climate", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const { postalCode } = req.body;

  if (!postalCode) {
    res.status(400).json({ error: "postalCode is required" });
    return;
  }

  try {
    const profile = await generateClimateProfile(postalCode);

    await db
      .update(usersTable)
      .set({
        postalCode,
        climateProfile: JSON.stringify(profile),
      })
      .where(eq(usersTable.id, user.id));

    await db.insert(streaksTable).values({ userId: user.id }).onConflictDoNothing();

    res.json(profile);
  } catch (err: unknown) {
    req.log.error({ err }, "Failed to generate climate profile");
    res.status(400).json({ error: "We didn't recognise that postal code — double-check it and try again." });
  }
});

export default router;
