import fs from "fs";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import sharp from "sharp";

const UPLOADS_DIR = path.join(process.cwd(), "uploads");

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export async function saveBase64Image(
  imageBase64: string,
  mimeType: string = "image/jpeg"
): Promise<string> {
  const buffer = Buffer.from(imageBase64, "base64");
  const ext = mimeType.includes("png") ? "png" : "jpg";
  const filename = `${uuidv4()}.${ext}`;
  const filePath = path.join(UPLOADS_DIR, filename);

  let processedBuffer = await sharp(buffer)
    .resize(800, 800, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();

  fs.writeFileSync(filePath.replace(/\.\w+$/, ".jpg"), processedBuffer);

  return `/api/uploads/${filename.replace(/\.\w+$/, ".jpg")}`;
}

export function serveUploads(app: import("express").Express) {
  app.use("/api/uploads", (req: import("express").Request, res: import("express").Response) => {
    const filename = req.path.replace(/^\//, "");
    const filePath = path.join(UPLOADS_DIR, filename);
    if (fs.existsSync(filePath)) {
      res.sendFile(filePath);
    } else {
      res.status(404).json({ error: "File not found" });
    }
  });
}
