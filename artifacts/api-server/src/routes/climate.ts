import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { checkFrostForecast } from "../utils/frostDates";

const router = Router();

// GET /api/climate/frost-forecast
// Returns 14-day frost forecast for the user's saved location.
// Cached by the client — forecast data changes every few hours at most.
router.get("/climate/frost-forecast", requireAuth, async (req, res) => {
  const user = req.dbUser!;

  if (!user.climateProfile) {
    res.status(400).json({ error: "Location not set" });
    return;
  }

  let profile: { lat?: number; lon?: number } = {};
  try {
    profile = JSON.parse(user.climateProfile) as { lat?: number; lon?: number };
  } catch {
    res.status(400).json({ error: "Invalid climate profile" });
    return;
  }

  const lat = profile.lat;
  const lon = profile.lon;

  if (!lat || !lon) {
    res.status(400).json({ error: "Coordinates not saved in climate profile" });
    return;
  }

  try {
    const forecast = await checkFrostForecast(lat, lon);
    // 3-hour cache — forecasts don't change minute to minute
    res.set("Cache-Control", "max-age=10800");
    res.json({ frost_forecast: forecast });
  } catch (err) {
    req.log.error({ err }, "Frost forecast failed");
    res.status(500).json({ error: "Could not retrieve frost forecast" });
  }
});

export default router;
