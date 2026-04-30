import { Router } from "express";
import { db } from "@workspace/db";
import { plantsTable, shoppingChecksTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { generateShoppingList } from "../utils/shoppingList";
import { ClimateProfile } from "../ai/climate";

const router = Router();

router.get("/shopping", requireAuth, async (req, res) => {
  const user = req.dbUser!;

  const plants = await db.query.plantsTable.findMany({
    where: eq(plantsTable.userId, user.id),
    orderBy: (t, { asc }) => [asc(t.addedAt)],
  });

  if (!plants.length) {
    res.json({ shopping_list: null });
    return;
  }

  const plantsWithSchedules = plants.map(p => ({
    id: p.id,
    commonName: p.commonName,
    nickname: p.nickname,
    schedule: p.schedule ? (() => { try { return JSON.parse(p.schedule!); } catch { return null; } })() : null,
  }));

  let climateProfile: ClimateProfile | null = null;
  if (user.climateProfile) {
    try { climateProfile = JSON.parse(user.climateProfile); } catch {}
  }

  const shoppingList = generateShoppingList(plantsWithSchedules, climateProfile);

  // Merge in checked state from DB
  const checks = await db.query.shoppingChecksTable.findMany({
    where: eq(shoppingChecksTable.userId, user.id),
  });
  const checkedIds = new Set(checks.filter(c => c.checked).map(c => c.itemId));

  const mergeChecked = (items: ReturnType<typeof generateShoppingList>["sections"]["buy_now"]) =>
    items.map(item => ({ ...item, checked: checkedIds.has(item.id) }));

  shoppingList.sections.buy_now = mergeChecked(shoppingList.sections.buy_now);
  shoppingList.sections.buy_soon = mergeChecked(shoppingList.sections.buy_soon);
  shoppingList.sections.plan_ahead = mergeChecked(shoppingList.sections.plan_ahead);

  res.json({ shopping_list: shoppingList });
});

router.patch("/shopping/check", requireAuth, async (req, res) => {
  const user = req.dbUser!;
  const { item_id, checked } = req.body as { item_id: string; checked: boolean };

  if (!item_id) {
    res.status(400).json({ error: "item_id required" });
    return;
  }

  await db
    .insert(shoppingChecksTable)
    .values({ userId: user.id, itemId: item_id, checked })
    .onConflictDoUpdate({
      target: [shoppingChecksTable.userId, shoppingChecksTable.itemId],
      set: { checked, updatedAt: new Date() },
    });

  res.json({ success: true });
});

export default router;
