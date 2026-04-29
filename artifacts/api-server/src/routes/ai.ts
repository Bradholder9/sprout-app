import { Router } from "express";
import { db } from "@workspace/db";
import { plantsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { extractPlantTag } from "../ai/extract";
import { anthropic } from "@workspace/integrations-anthropic-ai";

const router = Router();

// Per-user daily cache for discover tips
const discoverCache = new Map<string, { tips: unknown; date: string }>();

router.post("/ai/extract-tag", requireAuth, async (req, res) => {
  const { imageBase64, mimeType } = req.body;
  if (!imageBase64) {
    res.status(400).json({ error: "imageBase64 is required" });
    return;
  }
  try {
    const result = await extractPlantTag(imageBase64, mimeType ?? "image/jpeg");
    res.json(result);
  } catch (err: unknown) {
    req.log.error({ err }, "Failed to extract tag");
    res.status(500).json({ error: "Something went wrong reading that tag — try searching by name instead." });
  }
});

router.post("/ai/discover", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const today = new Date().toISOString().split("T")[0];
  const cacheKey = `${user.id}-${today}`;

  const cached = discoverCache.get(cacheKey);
  if (cached && cached.date === today) {
    res.json(cached.tips);
    return;
  }

  let climateProfile = null;
  if (user.climateProfile) {
    try { climateProfile = JSON.parse(user.climateProfile); } catch {}
  }

  if (!climateProfile) {
    res.status(400).json({ error: "Climate profile required." });
    return;
  }

  const plants = await db.query.plantsTable.findMany({
    where: eq(plantsTable.userId, user.id),
    columns: { commonName: true, nickname: true },
  });
  const plantNames = plants.map((p) => p.nickname ?? p.commonName);
  const currentMonth = new Date().toLocaleString("default", { month: "long" });

  const cp = climateProfile as {
    zone?: string;
    lastFrost?: string;
    firstFrost?: string;
    growingSeasonDays?: number;
    climateDescription?: string;
  };

  // Parse lastFrost as a proper date for comparison (format is MM-DD)
  const lastFrostMMDD = cp.lastFrost ?? "";
  const currentYear = new Date().getFullYear();
  let lastFrostPassed = false;
  if (lastFrostMMDD) {
    const [mm, dd] = lastFrostMMDD.split("-").map(Number);
    const lastFrostDate = new Date(currentYear, mm - 1, dd);
    lastFrostPassed = new Date() > lastFrostDate;
  }

  try {
    const message = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 2048,
      messages: [
        {
          role: "user",
          content: `Today is ${today}. The current month is ${currentMonth}.

CRITICAL FROST DATA — use this precisely:
- Climate zone: ${cp.zone ?? "unknown"}
- Last average spring frost date: ${lastFrostMMDD ? `${lastFrostMMDD} (${lastFrostPassed ? "this date has passed this year — frost season is over" : "this date has NOT passed yet this year — frost risk remains"})` : "unknown"}
- First average fall frost date: ${cp.firstFrost ?? "unknown"}
- Growing season: ${cp.growingSeasonDays ?? "unknown"} days
- Climate description: ${cp.climateDescription ?? ""}

${plantNames.length > 0 ? `The user's plants are: ${plantNames.join(", ")}.` : ""}

Generate 5 seasonal gardening tips that are:
- Specific to this climate zone and current month
- Accurate about frost risk — ONLY say "frost has passed" or "safe to plant tender plants" if lastFrostPassed is true
- Actionable this week, not generic advice
- A mix of: things to do now, things to watch for, and one encouraging observation about the season

Return this exact JSON:
{
  "season_greeting": "A warm one-sentence observation about what's happening in the garden right now in this zone and month",
  "tips": [
    {
      "emoji": "single relevant emoji",
      "title": "Short tip title, 4-6 words",
      "body": "2-3 sentence actionable tip specific to this zone and season",
      "urgency": "one of: this_week, this_month, just_so_you_know"
    }
  ]
}`,
        },
      ],
      system:
        "You are a master gardener giving personalised seasonal advice. Return only valid JSON, no markdown, no preamble. Never state that frost risk has passed unless you have been explicitly told the last frost date has passed.",
    });

    const text = message.content[0].type === "text" ? message.content[0].text : "{}";
    const tips = JSON.parse(text);

    if (discoverCache.size > 1000) discoverCache.clear();
    discoverCache.set(cacheKey, { tips, date: today });

    res.json(tips);
  } catch (err: unknown) {
    req.log.error({ err }, "Failed to generate discover tips");
    res.status(500).json({ error: "Could not generate tips right now." });
  }
});

export default router;
