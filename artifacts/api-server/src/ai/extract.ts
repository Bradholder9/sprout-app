import { anthropic } from "@workspace/integrations-anthropic-ai";

export interface ExtractedPlantData {
  commonName: string | null;
  scientificName: string | null;
  cultivarName: string | null;
  plantType: string | null;
  sunRequirements: string | null;
  waterNeeds: string | null;
  matureHeightCm: string | null;
  matureSpread: string | null;
  spacing: string | null;
  hardinessZoneOnTag: string | null;
  bloomTime: string | null;
  bloomColour: string | null;
  fruitingSeason: string | null;
  daysToHarvest: string | null;
  specialFeatures: string | null;
  diseaseResistance: string | null;
  fertilizerOnTag: string | null;
  soilNotes: string | null;
  plantingDepth: string | null;
  plantingInstructions: string | null;
  growerNotes: string | null;
  allOtherText: string | null;
  careNotes: string | null;
  confidence: "high" | "medium" | "low";
  unreadableFields: string[];
  needsFallback: boolean;
}

const EXTRACTION_PROMPT = `Extract ALL horticultural information from this plant tag.
If both front and back images are provided, combine information from both into a single complete JSON response. Do not duplicate fields. Information from the back (watering schedule, fertilizer, spacing) should populate the relevant structured fields, not just allOtherText.

Return this exact JSON — set any unreadable field to null, never guess:
{
  "commonName": "string or null",
  "scientificName": "full scientific name e.g. Lavandula angustifolia, or null",
  "cultivarName": "variety name only e.g. Hidcote Blue — without species, or null",
  "plantType": "annual/perennial/shrub/tree/vegetable/herb/fruit/houseplant/succulent/fern/grass/bulb/other",
  "sunRequirements": "full_sun/partial_sun/full_shade or null",
  "waterNeeds": "low/medium/high or null",
  "matureHeightCm": "exact string as printed e.g. 30-60cm, or null",
  "matureSpread": "exact string as printed, or null",
  "spacing": "exact spacing instruction as printed, or null",
  "hardinessZoneOnTag": "zone info if printed on tag, or null",
  "bloomTime": "exact string as printed, or null",
  "bloomColour": "string or null",
  "fruitingSeason": "for edibles — harvest time as printed, or null",
  "daysToHarvest": "for vegetables — days to harvest if printed, or null",
  "specialFeatures": "bullet points or features from tag as a single string, or null",
  "diseaseResistance": "any disease resistance claims, or null",
  "fertilizerOnTag": "EXACT fertilizer instructions verbatim, or null",
  "soilNotes": "EXACT soil instructions verbatim, or null",
  "plantingDepth": "planting depth if printed, or null",
  "plantingInstructions": "any planting instructions verbatim, or null",
  "growerNotes": "any additional care tips verbatim, or null",
  "allOtherText": "any remaining text not captured above, verbatim, or null",
  "confidence": "high/medium/low",
  "unreadableFields": ["array of field names that were partially visible but unreadable"]
}

Rules:
- Extract all fields only from what is clearly printed on the tag.
- For sunRequirements and waterNeeds: first check if they are shown on the tag. If not shown, use your expert knowledge of the identified plant species — never leave these null if you can identify the plant.
- Set confidence to "high" if you clearly identified the plant, "medium" if you made a reasonable inference, "low" if very uncertain.

BILINGUAL TAG HANDLING:
Many Canadian plant tags include both English and French text.
Extract care information from ENGLISH text ONLY.

DISCARD entirely (do not include in any field):
- French translations of English words already captured
  e.g. "Pivoine" (= Peony), "Vivace" (= Perennial), "Soleil" (= Sun)
  e.g. "Resiste aux chevreuils" (= Deer resistant)
  e.g. "Grandes fleurs" (= Large blooms), "En talies" (= Clumping)
- Lines that are purely "French word / English word" pairs
- Parenthetical translations like "(French for Perennial)"

KEEP always (even if they look French):
- Proper cultivar names like "Monsieur Jules Elie" — these are names, not translations
- Scientific Latin names like "Paeonia lactiflora"
- Any English-language care instruction, dimension, or feature description

The goal: a Canadian gardener reading the extracted data should see only useful English-language horticultural information.`;

export async function extractPlantTag(
  imageBase64: string,
  mimeType: string = "image/jpeg",
  backImageBase64?: string
): Promise<ExtractedPlantData> {
  const content: Parameters<typeof anthropic.messages.create>[0]["messages"][0]["content"] = [];

  content.push({
    type: "image",
    source: {
      type: "base64",
      media_type: mimeType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
      data: imageBase64,
    },
  });
  content.push({ type: "text", text: "FRONT of tag:" });

  if (backImageBase64) {
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: mimeType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
        data: backImageBase64,
      },
    });
    content.push({
      type: "text",
      text: "BACK of tag — extract all additional care information visible here, especially watering schedules, fertilizer types and timing, and spacing requirements.",
    });
  }

  content.push({ type: "text", text: EXTRACTION_PROMPT });

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 8192,
    messages: [{ role: "user", content }],
    system:
      "You are a plant identification and care expert. Extract information from plant tag images and supplement with your botanical knowledge. For sun requirements and water needs, always provide a value based on the plant species if you can identify it. Return only valid JSON, no markdown.",
  });

  const text = message.content[0].type === "text" ? message.content[0].text : "";
  try {
    const data = JSON.parse(text.replace(/```json|```/g, "").trim()) as Omit<ExtractedPlantData, "needsFallback">;
    const nullCount = [
      data.commonName,
      data.plantType,
      data.sunRequirements,
      data.waterNeeds,
    ].filter((v) => v === null).length;

    const needsFallback = data.confidence === "low" || nullCount >= 3;
    return { ...data, careNotes: data.growerNotes ?? data.allOtherText ?? null, needsFallback };
  } catch {
    throw new Error("Failed to parse tag extraction response");
  }
}
