import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { extractPlantTag } from "../ai/extract";

const router = Router();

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

export default router;
