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
  const { imageBase64, mimeType, backImageBase64 } = req.body;
  if (!imageBase64) {
    res.status(400).json({ error: "imageBase64 is required" });
    return;
  }
  try {
    const result = await extractPlantTag(imageBase64, mimeType ?? "image/jpeg", backImageBase64 ?? undefined);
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

// Per-user weekly cache for home summary
const homeSummaryCache = new Map<string, { data: unknown; week: string }>();

function getISOWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${week}`;
}

router.post("/ai/home-summary", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const weekKey = getISOWeek(new Date());
  const cacheKey = `${user.id}-${weekKey}`;

  const cached = homeSummaryCache.get(cacheKey);
  if (cached && cached.week === weekKey) {
    res.json(cached.data);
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
  const now = new Date();
  const monthName = now.toLocaleString("default", { month: "long" });
  const monthIndex = now.getMonth();
  const season = [2, 3, 4].includes(monthIndex) ? "spring"
    : [5, 6, 7].includes(monthIndex) ? "summer"
    : [8, 9, 10].includes(monthIndex) ? "fall" : "winter";

  const cp = climateProfile as {
    zone?: string;
    displayName?: string;
    country?: string;
    growingSeasonDays?: number;
    climateDescription?: string;
  };
  const city = cp.displayName ?? "your area";

  try {
    const message = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 512,
      messages: [{
        role: "user",
        content: `Garden: ${plantNames.length > 0 ? plantNames.join(", ") : "no plants yet"}
Zone: ${cp.zone ?? "unknown"}. City: ${city}. Season: ${season}. Month: ${monthName}. Date: ${now.toISOString().split("T")[0]}.

Return this exact JSON — no markdown, no preamble:
{
  "weekly_summary": "2-3 sentence weekly garden summary. Warm, knowledgeable friend tone. Mention specific plant names. Max 45 words. No generic advice.",
  "seasonal_headline": "1 sentence: what's happening in the garden right now. Max 15 words.",
  "seasonal_subtext": "1 sentence actionable care note. Max 15 words.",
  "season": "${season}"
}`,
      }],
      system: "You are a master gardener. Return only valid JSON matching the exact schema provided.",
    });

    const text = message.content[0].type === "text" ? message.content[0].text : "{}";
    const data = JSON.parse(text);

    if (homeSummaryCache.size > 500) homeSummaryCache.clear();
    homeSummaryCache.set(cacheKey, { data, week: weekKey });
    res.json(data);
  } catch (err: unknown) {
    req.log.error({ err }, "Failed to generate home summary");
    res.status(500).json({ error: "Could not generate summary." });
  }
});

export default router;
