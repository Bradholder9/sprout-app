import { anthropic } from "@workspace/integrations-anthropic-ai";

export interface ExtractedPlantData {
  commonName: string | null;
  scientificName: string | null;
  plantType: string | null;
  sunRequirements: string | null;
  waterNeeds: string | null;
  matureHeightCm: number | null;
  careNotes: string | null;
  confidence: "high" | "medium" | "low";
  needsFallback: boolean;
}

export async function extractPlantTag(
  imageBase64: string,
  mimeType: string = "image/jpeg"
): Promise<ExtractedPlantData> {
  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 8192,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mimeType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
              data: imageBase64,
            },
          },
          {
            type: "text",
            text: `Extract from this plant tag image and return only valid JSON with no markdown:
{
  "commonName": "string or null",
  "scientificName": "string or null",
  "plantType": "one of: annual, perennial, shrub, tree, vegetable, herb, fruit, houseplant, succulent, fern, other",
  "sunRequirements": "one of: full_sun, partial_sun, full_shade, or null",
  "waterNeeds": "one of: low, medium, high, or null",
  "matureHeightCm": number or null,
  "careNotes": "any specific notes from the tag as a string, or null",
  "confidence": "one of: high, medium, low"
}`,
          },
        ],
      },
    ],
    system:
      "You are a plant identification expert. Extract information from plant tag images. Return only valid JSON, no markdown. If any field is unclear or unreadable, set it to null — never guess or hallucinate a value.",
  });

  const text = message.content[0].type === "text" ? message.content[0].text : "";
  try {
    const data = JSON.parse(text) as Omit<ExtractedPlantData, "needsFallback">;
    const nullCount = [
      data.commonName,
      data.scientificName,
      data.plantType,
      data.sunRequirements,
      data.waterNeeds,
    ].filter((v) => v === null).length;

    const needsFallback = data.confidence === "low" || nullCount >= 2;
    return { ...data, needsFallback };
  } catch {
    throw new Error("Failed to parse tag extraction response");
  }
}
