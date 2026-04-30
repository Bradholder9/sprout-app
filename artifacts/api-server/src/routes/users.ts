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
  const { firstName, notificationTime } = req.body;

  const [updated] = await db
    .update(usersTable)
    .set({ firstName, notificationTime })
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
  const { city, provinceOrState, country } = req.body as {
    city?: string;
    provinceOrState?: string;
    country?: string;
  };

  if (!city || city.trim().length < 2) {
    res.status(400).json({ error: "Please enter your city name." });
    return;
  }
  if (!provinceOrState) {
    res.status(400).json({ error: "Please select your province or state." });
    return;
  }
  if (!country || !["Canada", "United States"].includes(country)) {
    res.status(400).json({ error: "Please select Canada or United States." });
    return;
  }

  try {
    const profile = await generateClimateProfile(
      city.trim(),
      provinceOrState.trim(),
      country,
    );

    await db
      .update(usersTable)
      .set({
        city: profile.city,
        provinceState: profile.province,
        country: profile.country,
        locationDisplay: profile.displayName,
        climateProfile: JSON.stringify(profile),
      })
      .where(eq(usersTable.id, user.id));

    await db.insert(streaksTable).values({ userId: user.id }).onConflictDoNothing();

    res.json(profile);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    req.log.error({ err }, "Failed to generate climate profile");

    if (msg === "LOCATION_NOT_FOUND") {
      res.status(422).json({
        error: `We couldn't find ${city}, ${provinceOrState} — check the spelling and try again.`,
      });
      return;
    }
    if (msg === "GEOCODING_FAILED") {
      res.status(503).json({
        error: "We couldn't look up that location right now — please try again.",
      });
      return;
    }

    res.status(500).json({
      error: "Something went wrong building your climate profile — please try again.",
    });
  }
});

export default router;
