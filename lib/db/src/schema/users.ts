import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  clerkUserId: text("clerk_user_id").unique().notNull(),
  email: text("email").unique().notNull(),
  firstName: text("first_name"),
  postalCode: text("postal_code"),
  city: text("city"),
  provinceState: text("province_state"),
  country: text("country"),
  locationDisplay: text("location_display"),
  climateProfile: text("climate_profile"),
  isPremium: boolean("is_premium").default(false).notNull(),
  notificationTime: text("notification_time").default("08:00").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({ id: true, createdAt: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
