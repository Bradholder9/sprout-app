import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";

export const scheduleQaLogTable = pgTable("schedule_qa_log", {
  id: serial("id").primaryKey(),
  plantName: text("plant_name"),
  location: text("location"),
  attemptNumber: integer("attempt_number"),
  qaPassed: boolean("qa_passed").default(false),
  schemaErrors: text("schema_errors"),
  guardrailErrors: text("guardrail_errors"),
  consistencyConflicts: text("consistency_conflicts"),
  warningCount: integer("warning_count").default(0),
  scheduleSummary: text("schedule_summary"),
  loggedAt: timestamp("logged_at").defaultNow().notNull(),
});

export type ScheduleQaLog = typeof scheduleQaLogTable.$inferSelect;
