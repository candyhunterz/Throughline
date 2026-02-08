import { z } from "zod";

export const curriculumSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  description: z.string().max(500).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid color"),
  icon: z.string().max(4).optional(),
  status: z.enum(["active", "paused", "complete", "archived"]).default("active"),
  startDate: z.coerce.date().optional(),
  weeklyHourGoal: z.coerce.number().min(0).max(168).optional(),
  budget: z.coerce.number().min(0).optional(),
});

export const phaseSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  description: z.string().max(1000).default(""),
  status: z.enum(["not_started", "in_progress", "complete"]).default("not_started"),
  weekStart: z.coerce.number().int().min(1),
  weekEnd: z.coerce.number().int().min(1),
  estimatedHours: z.coerce.number().min(0).default(0),
  checkpoint: z.string().max(500).optional(),
  dependencies: z.array(z.coerce.number().int()).default([]),
});

export const topicSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  courseName: z.string().max(200).optional(),
  resourceUrl: z.string().url().optional().or(z.literal("")),
  estimatedHours: z.coerce.number().min(0).optional(),
  cost: z.coerce.number().min(0).optional(),
  sortOrder: z.coerce.number().int().default(0),
  tags: z.array(z.string()).default([]),
});

export const timeLogSchema = z.object({
  date: z.coerce.date(),
  minutes: z.coerce.number().int().min(1, "Must be at least 1 minute").max(1440),
  description: z.string().max(500).optional(),
  phaseId: z.coerce.number().int().optional(),
});

export const noteSchema = z.object({
  content: z.string().min(1, "Content is required").max(10000),
});

export const achievementSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  description: z.string().max(500).optional(),
  type: z.enum(["project", "certificate", "blog_post", "contribution", "other"]).default("project"),
  url: z.string().url().optional().or(z.literal("")),
  date: z.coerce.date().optional(),
  phaseId: z.coerce.number().int().optional(),
});

export const friendRequestSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export const kudosSchema = z.object({
  activityId: z.coerce.number().int(),
  message: z.string().max(200).optional(),
});

export type CurriculumFormValues = z.infer<typeof curriculumSchema>;
export type PhaseFormValues = z.infer<typeof phaseSchema>;
export type TopicFormValues = z.infer<typeof topicSchema>;
export type TimeLogFormValues = z.infer<typeof timeLogSchema>;
export type NoteFormValues = z.infer<typeof noteSchema>;
export type AchievementFormValues = z.infer<typeof achievementSchema>;
export type FriendRequestFormValues = z.infer<typeof friendRequestSchema>;
export type KudosFormValues = z.infer<typeof kudosSchema>;
