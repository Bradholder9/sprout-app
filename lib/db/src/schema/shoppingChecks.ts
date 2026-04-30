import { pgTable, serial, text, integer, timestamp, unique, boolean } from "drizzle-orm/pg-core";

export const shoppingChecksTable = pgTable("shopping_checks", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  itemId: text("item_id").notNull(),
  checked: boolean("checked").default(false),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [unique().on(t.userId, t.itemId)]);

export type ShoppingCheck = typeof shoppingChecksTable.$inferSelect;
