import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { saveBase64Image } from "../lib/storage";

const router = Router();

router.post("/upload/tag-photo", requireAuth, async (req, res) => {
  const { imageBase64, mimeType } = req.body;

  if (!imageBase64) {
    res.status(400).json({ error: "imageBase64 is required" });
    return;
  }

  try {
    const url = await saveBase64Image(imageBase64, mimeType ?? "image/jpeg");
    res.json({ url });
  } catch (err: unknown) {
    req.log.error({ err }, "Failed to save image");
    res.status(500).json({ error: "Something went wrong — please try again." });
  }
});

router.post("/upload/plant-photo", requireAuth, async (req, res) => {
  const { imageBase64, mimeType } = req.body;

  if (!imageBase64) {
    res.status(400).json({ error: "imageBase64 is required" });
    return;
  }

  try {
    const url = await saveBase64Image(imageBase64, mimeType ?? "image/jpeg");
    res.json({ url });
  } catch (err: unknown) {
    req.log.error({ err }, "Failed to save image");
    res.status(500).json({ error: "Something went wrong — please try again." });
  }
});

export default router;
