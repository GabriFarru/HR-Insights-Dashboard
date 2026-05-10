import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const candidatesTable = pgTable("candidates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  role: text("role"),
  department: text("department"),
  officeId: integer("office_id"),
  status: text("status").notNull().default("interviewed"),
  appliedAt: timestamp("applied_at", { withTimezone: true }),
  interviewedAt: timestamp("interviewed_at", { withTimezone: true }),
  contactedAt: timestamp("contacted_at", { withTimezone: true }),
  managerRespondedAt: timestamp("manager_responded_at", { withTimezone: true }),
  hiredAt: timestamp("hired_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertCandidateSchema = createInsertSchema(candidatesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertCandidate = z.infer<typeof insertCandidateSchema>;
export type Candidate = typeof candidatesTable.$inferSelect;
