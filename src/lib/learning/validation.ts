import { z } from "zod";
import { API_TOKEN_SCOPES } from "@/lib/api/scopes";

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);
const dateString = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), "Invalid date")
    .optional(),
);

export const curriculumStatusSchema = z.enum(["active", "paused", "complete", "archived"]);
export const phaseStatusSchema = z.enum(["not_started", "in_progress", "complete"]);

export const curriculumCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).optional().nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  icon: z.string().max(16).optional().nullable(),
  status: curriculumStatusSchema.optional(),
  startDate: dateString,
  weeklyHourGoal: z.number().min(0).max(168).optional().nullable(),
  budget: z.number().min(0).optional().nullable(),
});

export const curriculumPatchSchema = curriculumCreateSchema.partial().omit({ name: true }).extend({
  name: z.string().trim().min(1).max(100).optional(),
});

export const phaseCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(1000).optional().nullable(),
  status: phaseStatusSchema.optional(),
  phaseNumber: z.number().int().positive().optional(),
  weekStart: z.number().int().positive().optional(),
  weekEnd: z.number().int().positive().optional(),
  estimatedHours: z.number().min(0).optional(),
  checkpoint: z.string().max(500).optional().nullable(),
});

export const phasePatchSchema = phaseCreateSchema.partial();

export const topicCreateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  courseName: z.string().max(200).optional().nullable(),
  resourceUrl: z.string().url().optional().nullable().or(z.literal("")),
  estimatedHours: z.number().min(0).optional().nullable(),
  cost: z.number().min(0).optional().nullable(),
  completed: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const topicPatchSchema = topicCreateSchema.partial();

export const topicCompleteSchema = z.object({
  completed: z.boolean(),
});

export const timeLogCreateSchema = z.object({
  curriculumId: z.number().int().positive(),
  phaseId: z.number().int().positive().optional().nullable(),
  date: dateString,
  minutes: z.number().int().positive(),
  description: z.string().max(500).optional().nullable(),
});

export const noteCreateSchema = z.object({
  content: z.string().trim().min(1).max(10000),
});

export const notePatchSchema = noteCreateSchema;

export const curriculumImportSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(200).optional(),
  curriculum: curriculumCreateSchema,
  phases: z
    .array(
      phaseCreateSchema.extend({
        topics: z.array(topicCreateSchema).optional(),
      }),
    )
    .default([]),
});

export const apiTokenCreateSchema = z.object({
  label: z.string().trim().min(1).max(100),
  scopes: z.array(z.enum(API_TOKEN_SCOPES)).min(1).default(["learning:read"]),
});
