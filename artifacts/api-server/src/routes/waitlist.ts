import { Router } from "express";
import { db } from "@workspace/db";
import { waitlistTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

router.post("/waitlist", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const { email } = req.body;

  if (!email) {
    res.status(400).json({ error: "email is required" });
    return;
  }

  await db.insert(waitlistTable).values({
    userId: user.id,
    email,
  });

  res.json({ success: true });
});

export default router;
