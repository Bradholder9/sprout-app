import { anthropic } from "@workspace/integrations-anthropic-ai";

export interface ClimateProfile {
  zone: string;
  koppen: string;
  climateDescription: string;
  firstFrost: string;
  lastFrost: string;
  summerHighAvgC: number;
  winterLowAvgC: number;
  annualRainfallMm: number;
  growingSeasonDays: number;
}

export async function generateClimateProfile(postalCode: string): Promise<ClimateProfile> {
  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 8192,
    messages: [
      {
        role: "user",
        content: `Given the postal/zip code ${postalCode}, return exactly this JSON structure with no markdown or preamble:
{
  "zone": "hardiness zone string e.g. 6b",
  "koppen": "Köppen climate code e.g. Dfb",
  "climateDescription": "2-sentence plain English description of this climate for a gardener",
  "firstFrost": "average first frost date as MM-DD",
  "lastFrost": "average last frost date as MM-DD",
  "summerHighAvgC": number,
  "winterLowAvgC": number,
  "annualRainfallMm": number,
  "growingSeasonDays": number
}`,
      },
    ],
    system: "You are a horticultural climate expert. Return only valid JSON, no markdown, no preamble.",
  });

  const text = message.content[0].type === "text" ? message.content[0].text : "";
  try {
    return JSON.parse(text) as ClimateProfile;
  } catch {
    throw new Error("Failed to parse climate profile response");
  }
}
