import { pgTable, serial, text, integer, timestamp, date } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const tasksTable = pgTable("tasks", {
  id: serial("id").primaryKey(),
  plantId: integer("plant_id").notNull(),
  userId: integer("user_id").notNull(),
  taskType: text("task_type").notNull(),
  taskTitle: text("task_title").notNull(),
  taskDetail: text("task_detail"),
  npkNote: text("npk_note"),
  dueDate: date("due_date").notNull(),
  completedAt: timestamp("completed_at"),
  snoozedUntil: date("snoozed_until"),
  isMilestone: integer("is_milestone").default(0),
  weekSummaryText: text("week_summary_text"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertTaskSchema = createInsertSchema(tasksTable).omit({ id: true, createdAt: true });
export type InsertTask = z.infer<typeof insertTaskSchema>;
export type Task = typeof tasksTable.$inferSelect;
