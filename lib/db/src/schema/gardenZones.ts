import { pgTable, serial, text, integer, real, timestamp, unique } from "drizzle-orm/pg-core";

export const gardenZonesTable = pgTable("garden_zones", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  name: text("name").notNull(),
  canvasType: text("canvas_type").default("none"),
  photoUrl: text("photo_url"),
  sketchData: text("sketch_data"),
  facingDirection: text("facing_direction"),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const plantPositionsTable = pgTable("plant_positions", {
  id: serial("id").primaryKey(),
  plantId: integer("plant_id").notNull(),
  zoneId: integer("zone_id").notNull(),
  xPercent: real("x_percent").notNull(),
  yPercent: real("y_percent").notNull(),
  instanceNumber: integer("instance_number").default(1).notNull(),
  placedAt: timestamp("placed_at").defaultNow().notNull(),
}, (t) => [unique().on(t.plantId, t.zoneId, t.instanceNumber)]);

export const zoneAssignmentsTable = pgTable("zone_assignments", {
  id: serial("id").primaryKey(),
  plantId: integer("plant_id").notNull(),
  zoneId: integer("zone_id").notNull(),
}, (t) => [unique().on(t.plantId, t.zoneId)]);

export type GardenZone = typeof gardenZonesTable.$inferSelect;
export type PlantPosition = typeof plantPositionsTable.$inferSelect;
