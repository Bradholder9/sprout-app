import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const plantsTable = pgTable("plants", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  commonName: text("common_name").notNull(),
  scientificName: text("scientific_name"),
  nickname: text("nickname"),
  plantType: text("plant_type"),
  locationType: text("location_type"),
  sunRequirements: text("sun_requirements"),
  waterNeeds: text("water_needs"),
  careNotes: text("care_notes"),
  schedule: text("schedule"),
  tagPhotoUrl: text("tag_photo_url"),
  plantPhotoUrl: text("plant_photo_url"),
  addedAt: timestamp("added_at").defaultNow().notNull(),
  lastUpdated: timestamp("last_updated").defaultNow().notNull(),
  // Extended tag extraction fields
  cultivarName: text("cultivar_name"),
  bloomTime: text("bloom_time"),
  bloomColour: text("bloom_colour"),
  matureSpread: text("mature_spread"),
  spacing: text("spacing"),
  hardinessZoneOnTag: text("hardiness_zone_on_tag"),
  fruitingSeason: text("fruiting_season"),
  daysToHarvest: text("days_to_harvest"),
  specialFeatures: text("special_features"),
  diseaseResistance: text("disease_resistance"),
  fertilizerOnTag: text("fertilizer_on_tag"),
  soilNotes: text("soil_notes"),
  plantingDepth: text("planting_depth"),
  plantingInstructions: text("planting_instructions"),
  growerNotes: text("grower_notes"),
  allOtherText: text("all_other_text"),
  unreadableFields: text("unreadable_fields"),
  matureHeightCm: text("mature_height_cm"),
});

export const insertPlantSchema = createInsertSchema(plantsTable).omit({ id: true, addedAt: true, lastUpdated: true });
export type InsertPlant = z.infer<typeof insertPlantSchema>;
export type Plant = typeof plantsTable.$inferSelect;
