import { anthropic } from "@workspace/integrations-anthropic-ai";
import { ClimateProfile } from "./climate";

export interface WateringSchedule {
  spring_days: number;
  summer_days: number;
  fall_days: number;
  winter_days: number;
  notes: string;
}

export interface FertilizerPhase {
  phase: string;
  months: string;
  product_type: string;
  npk: string;
  frequency: string;
  application: string;
  why: string;
}

export interface PruningTask {
  task: string;
  timing: string;
  notes: string;
}

export interface SeasonalTask {
  task: string;
  month: string;
  priority: "high" | "medium" | "low";
  outdoor_only: boolean;
}

export interface PlantSchedule {
  schedule_summary: string;
  watering: WateringSchedule;
  fertilizer: {
    schedule: FertilizerPhase[];
    organic_alternatives: string[];
    climate_note: string;
    signs_of_overfeeding: string;
    signs_of_underfeeding: string;
  };
  pruning: PruningTask[];
  seasonal_tasks: SeasonalTask[];
  frost_sensitive: boolean;
  frost_action: string | null;
  climate_warnings: string[];
}

function getCurrentSeason(climateProfile: ClimateProfile): string {
  const now = new Date();
  const month = now.getMonth() + 1;
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "fall";
  return "winter";
}

export async function generateSchedule(
  plantData: Record<string, unknown>,
  locationType: string,
  climateProfile: ClimateProfile
): Promise<PlantSchedule> {
  const today = new Date().toISOString().split("T")[0];
  const currentSeason = getCurrentSeason(climateProfile);

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 8192,
    messages: [
      {
        role: "user",
        content: `Generate a complete care schedule for this plant in this climate.

Plant data: ${JSON.stringify(plantData)}
Location type: ${locationType}
Climate profile: ${JSON.stringify(climateProfile)}
Current date: ${today}
Current season: ${currentSeason}

Return this exact structure with no markdown or preamble:
{
  "schedule_summary": "2-sentence plain English description of this plant's needs in this specific climate",
  "watering": {
    "spring_days": number,
    "summer_days": number,
    "fall_days": number,
    "winter_days": number,
    "notes": "specific watering technique note"
  },
  "fertilizer": {
    "schedule": [
      {
        "phase": "phase name",
        "months": "month range",
        "product_type": "product type",
        "npk": "e.g. 10-10-10",
        "frequency": "e.g. Every 4 weeks",
        "application": "how to apply",
        "why": "one sentence explaining why this NPK ratio at this stage"
      }
    ],
    "organic_alternatives": ["array of organic product alternatives"],
    "climate_note": "specific fertilizer timing note for this climate zone",
    "signs_of_overfeeding": "what to watch for",
    "signs_of_underfeeding": "what to watch for"
  },
  "pruning": [
    {
      "task": "task description",
      "timing": "month range",
      "notes": "technique note"
    }
  ],
  "seasonal_tasks": [
    {
      "task": "task description",
      "month": "MM",
      "priority": "high, medium, or low",
      "outdoor_only": boolean
    }
  ],
  "frost_sensitive": boolean,
  "frost_action": "what to do before frost if applicable, or null",
  "climate_warnings": ["array of specific warnings for this plant in this climate, or empty array"]
}`,
      },
    ],
    system:
      "You are a master horticulturalist creating precise, actionable care schedules tailored to specific climates. Return only valid JSON, no markdown, no preamble. Always generate at least 4 seasonal_tasks entries for every plant, even low-maintenance ones. Seasonal tasks are critical for outdoor plants — include planting dates, dormancy prep, frost protection, and feeding windows specific to the climate zone.",
  });

  const text = message.content[0].type === "text" ? message.content[0].text : "";
  try {
    return JSON.parse(text) as PlantSchedule;
  } catch {
    throw new Error("Failed to parse schedule response");
  }
}
