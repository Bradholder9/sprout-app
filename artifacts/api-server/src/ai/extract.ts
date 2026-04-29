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
            text: `Look at this plant tag image and return only valid JSON with no markdown:
{
  "commonName": "string or null",
  "scientificName": "string or null",
  "plantType": "one of: annual, perennial, shrub, tree, vegetable, herb, fruit, houseplant, succulent, fern, other",
  "sunRequirements": "one of: full_sun, partial_sun, full_shade",
  "waterNeeds": "one of: low, medium, high",
  "matureHeightCm": number or null,
  "careNotes": "any specific notes from the tag as a string, or null",
  "confidence": "one of: high, medium, low"
}

Rules:
- Extract commonName, scientificName, plantType, matureHeightCm and careNotes only from what is clearly printed on the tag.
- For sunRequirements and waterNeeds: first check if they are shown on the tag (icons or text). If not shown, use your expert knowledge of the identified plant species to provide the correct value — never leave these null if you can identify the plant.
- Only set sunRequirements or waterNeeds to null if you cannot identify the plant at all.
- Set confidence to "high" if you clearly identified the plant, "medium" if you made a reasonable inference, "low" if very uncertain.`,
          },
        ],
      },
    ],
    system:
      "You are a plant identification and care expert. Extract information from plant tag images and supplement with your botanical knowledge. For sun requirements and water needs specifically, always provide a value based on the plant species if you can identify it — these are well-established facts, not guesses. Return only valid JSON, no markdown.",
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

    const needsFallback = data.confidence === "low" || nullCount >= 3;
    return { ...data, needsFallback };
  } catch {
    throw new Error("Failed to parse tag extraction response");
  }
}
