import { z } from "zod";
import {
  ACTIVITY_CLASSIFICATIONS,
  CONTRIBUTIONS,
  DATE_PRECISIONS,
  EVENT_TIMEFRAMES,
  EVENT_TYPES,
  EVIDENCE_KINDS,
  GOAL_KINDS,
  GOAL_STATUSES,
  IMPACT_KINDS,
  INVOLVEMENT_LEVELS,
  OUTCOME_CATEGORIES,
  OUTCOME_STATUSES,
  REFLECTION_KINDS,
  REVIEW_PERIODS,
  THREAD_STATUSES,
  THREAD_TYPES,
  VISIBILITIES,
} from "@/lib/life/constants";
import { parseLifeDate } from "@/lib/life/time";

const cuid = z.string().regex(/^[a-z0-9]{20,40}$/i, "Invalid id");
const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  z.preprocess((value) => (value === "" ? null : value), z.string().trim().max(max).nullable().optional());

/** Only http(s) links are stored, so nothing like javascript: can ever be rendered. */
export const safeUrl = z
  .string()
  .trim()
  .max(2000)
  .url()
  .refine((value) => /^https?:\/\//i.test(value), "Only http and https links are allowed");

/*
 * Dates are read in the person's time zone. Zod transforms cannot take arguments, so
 * parseInTimeZone() sets the zone for the duration of one synchronous parse (JavaScript
 * runs it to completion, so concurrent requests cannot see each other's zone). Outside
 * it, offset-less values keep JavaScript's own reading.
 */
let parseTimeZone: string | null = null;

/** Dates parsed from a calendar value ("2026-12-07", "2026-12", "2026"), not an instant or wall-clock time. */
const calendarDates = new WeakSet<Date>();

/** True when the date came from a calendar value such as "2026-12-07" rather than a timestamp. */
export function isCalendarDateInput(date: Date) {
  return calendarDates.has(date);
}

/** Parses `data` with `schema`, reading offset-less and date-only strings in `timeZone`. */
export function parseInTimeZone<T>(schema: z.ZodType<T>, data: unknown, timeZone: string) {
  const previous = parseTimeZone;
  parseTimeZone = timeZone;
  try {
    return schema.safeParse(data);
  } finally {
    parseTimeZone = previous;
  }
}

const isoDate = z
  .string()
  .trim()
  .max(40)
  .transform((value, context) => {
    const parsed = parseLifeDate(value, parseTimeZone);
    if (!parsed) {
      context.addIssue({ code: "custom", message: "Invalid date. Use ISO 8601, e.g. 2026-11-03 or 2026-11-03T18:30:00-08:00" });
      return z.NEVER;
    }
    if (parsed.kind === "calendar") calendarDates.add(parsed.date);
    return parsed.date;
  });
const optionalIsoDate = z.preprocess((value) => (value === "" ? null : value), isoDate.nullable().optional());

const ids = (max = 20) => z.array(cuid).max(max);

export const linkSchema = z.object({
  label: text(120).min(1),
  url: safeUrl,
});

/** Fields an agent or integration may send to describe where a record came from. */
export const provenanceSchema = z.object({
  idempotencyKey: text(200).min(1).optional(),
  externalId: text(200).min(1).optional(),
  sourceLabel: text(80).min(1).optional(),
});

export const dedupeSchema = z.object({
  dedupeKey: text(300).min(1).optional(),
});

/* ----------------------------------------------------------------- domains */

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a #RRGGBB color");

export const domainCreateSchema = z.object({
  name: text(80).min(1),
  description: optionalText(500),
  color: hexColor.optional(),
  icon: optionalText(16),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

export const domainPatchSchema = domainCreateSchema.partial().extend({
  archived: z.boolean().optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const domainReorderSchema = z.object({
  domainIds: z.array(cuid).min(1).max(100),
});

export const domainSeedSchema = z.object({
  names: z.array(text(80).min(1)).max(20).optional(),
});

/* ----------------------------------------------------------------- threads */

export const threadCreateSchema = provenanceSchema.extend({
  title: text(160).min(1),
  description: optionalText(4000),
  type: z.enum(THREAD_TYPES).optional(),
  status: z.enum(THREAD_STATUSES).optional(),
  motivation: optionalText(2000),
  significance: optionalText(2000),
  desiredOutcomes: optionalText(2000),
  currentFocus: optionalText(500),
  targetDate: optionalIsoDate,
  notes: optionalText(20_000),
  links: z.array(linkSchema).max(30).optional(),
  visibility: z.enum(VISIBILITIES).optional(),
  priority: z.boolean().optional(),
  domainIds: ids().optional(),
  curriculumId: z.number().int().positive().nullable().optional(),
});

export const threadPatchSchema = threadCreateSchema
  .omit({ idempotencyKey: true, externalId: true, sourceLabel: true })
  .partial()
  .extend({
    expectedVersion: z.number().int().positive().optional(),
    /** Agents: always file this change as a proposal for the human to review. */
    propose: z.boolean().optional(),
    reason: optionalText(500),
    changeNote: optionalText(500),
  });

/* ------------------------------------------------------------------- goals */

export const goalCreateSchema = z.object({
  kind: z.enum(GOAL_KINDS).optional(),
  title: text(200).min(1),
  successDescription: optionalText(2000),
  targetValue: z.number().finite().nullable().optional(),
  baselineValue: z.number().finite().nullable().optional(),
  currentValue: z.number().finite().nullable().optional(),
  unit: optionalText(40),
  targetDate: optionalIsoDate,
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  idempotencyKey: text(200).min(1).optional(),
  sourceLabel: text(80).min(1).optional(),
});

export const goalPatchSchema = goalCreateSchema
  .omit({ idempotencyKey: true, sourceLabel: true })
  .partial()
  .extend({
    status: z.enum(GOAL_STATUSES).optional(),
    statusNote: optionalText(1000),
    expectedVersion: z.number().int().positive().optional(),
    propose: z.boolean().optional(),
    reason: optionalText(500),
  });

export const goalObservationSchema = z.object({
  value: z.number().finite().nullable().optional(),
  note: optionalText(1000),
  isEstimate: z.boolean().optional(),
  observedAt: optionalIsoDate,
  sourceLabel: text(80).min(1).optional(),
  idempotencyKey: text(200).min(1).optional(),
});

/* ---------------------------------------------------------------- evidence */

const evidenceFields = z.object({
  kind: z.enum(EVIDENCE_KINDS).optional(),
  title: optionalText(200),
  url: safeUrl.nullable().optional(),
  description: optionalText(2000),
  capturedAt: optionalIsoDate,
  sourceLabel: text(80).min(1).optional(),
});

const hasEvidenceContent = (value: z.infer<typeof evidenceFields>) =>
  Boolean(value.url || value.title || value.description || value.kind === "user_confirmation");
const evidenceContentMessage = { message: "Evidence needs a link, a title or a description" };

/** Evidence attached to an outcome as it is reported. */
export const evidenceCreateSchema = evidenceFields.refine(hasEvidenceContent, evidenceContentMessage);

/** POST /outcomes/:id/evidence and /goals/:id/evidence, which take an idempotency key. */
export const evidencePostSchema = evidenceFields
  .extend({ idempotencyKey: text(200).min(1).optional() })
  .refine(hasEvidenceContent, evidenceContentMessage);

/* ---------------------------------------------------------------- outcomes */

export const outcomeCreateSchema = provenanceSchema.merge(dedupeSchema).extend({
  title: text(200).min(1),
  description: optionalText(4000),
  category: z.enum(OUTCOME_CATEGORIES).optional(),
  occurredAt: isoDate,
  occurredEndAt: optionalIsoDate,
  datePrecision: z.enum(DATE_PRECISIONS).optional(),
  significance: optionalText(2000),
  reflection: optionalText(4000),
  /** Agents may only send planned or reported. Humans may send any status. */
  status: z.enum(OUTCOME_STATUSES).optional(),
  contribution: z.enum(CONTRIBUTIONS).optional(),
  impactValue: z.number().finite().nullable().optional(),
  impactUnit: optionalText(40),
  impactKind: z.enum(IMPACT_KINDS).nullable().optional(),
  impactIsEstimate: z.boolean().optional(),
  impactIsProjected: z.boolean().optional(),
  visibility: z.enum(VISIBILITIES).optional(),
  threadIds: ids().optional(),
  domainIds: ids().optional(),
  activityIds: ids(50).optional(),
  evidence: z.array(evidenceCreateSchema).max(20).optional(),
});

export const outcomePatchSchema = outcomeCreateSchema
  .omit({ idempotencyKey: true, externalId: true, sourceLabel: true, dedupeKey: true, evidence: true })
  .partial()
  .extend({
    expectedVersion: z.number().int().positive().optional(),
    propose: z.boolean().optional(),
    reason: optionalText(500),
  });

/* -------------------------------------------------------------- activities */

export const activityCreateSchema = provenanceSchema.merge(dedupeSchema).extend({
  summary: text(300).min(1),
  details: optionalText(4000),
  occurredAt: isoDate,
  humanMinutes: z.number().int().min(0).max(100_000).nullable().optional(),
  humanMinutesEstimate: z.boolean().optional(),
  aiRuntimeMinutes: z.number().int().min(0).max(1_000_000).nullable().optional(),
  agentCount: z.number().int().min(0).max(10_000).nullable().optional(),
  tokenCount: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  humanInvolvement: z.enum(INVOLVEMENT_LEVELS).optional(),
  aiInvolvement: z.enum(INVOLVEMENT_LEVELS).optional(),
  classification: z.enum(ACTIVITY_CLASSIFICATIONS).optional(),
  reflection: optionalText(2000),
  evidenceUrl: safeUrl.nullable().optional(),
  visibility: z.enum(VISIBILITIES).optional(),
  threadIds: ids().optional(),
  outcomeIds: ids(50).optional(),
});

export const activityPatchSchema = activityCreateSchema
  .omit({ idempotencyKey: true, externalId: true, sourceLabel: true, dedupeKey: true })
  .partial()
  .extend({ expectedVersion: z.number().int().positive().optional() });

/* ------------------------------------------------------------------ events */

export const eventCreateSchema = provenanceSchema.merge(dedupeSchema).extend({
  title: text(200).min(1),
  description: optionalText(4000),
  eventType: z.enum(EVENT_TYPES).optional(),
  timeframe: z.enum(EVENT_TIMEFRAMES).optional(),
  startDate: isoDate,
  endDate: optionalIsoDate,
  datePrecision: z.enum(DATE_PRECISIONS).optional(),
  location: optionalText(200),
  people: z.array(text(120).min(1)).max(30).optional(),
  mediaLinks: z.array(linkSchema).max(30).optional(),
  reflection: optionalText(4000),
  visibility: z.enum(VISIBILITIES).optional(),
  threadIds: ids().optional(),
  domainIds: ids().optional(),
});

export const eventPatchSchema = eventCreateSchema
  .omit({ idempotencyKey: true, externalId: true, sourceLabel: true, dedupeKey: true })
  .partial()
  .extend({
    expectedVersion: z.number().int().positive().optional(),
    propose: z.boolean().optional(),
    reason: optionalText(500),
  });

/* ------------------------------------------------------------- reflections */

export const reflectionCreateSchema = provenanceSchema.extend({
  body: text(20_000).min(1),
  kind: z.enum(REFLECTION_KINDS).optional(),
  threadId: cuid.nullable().optional(),
  domainId: cuid.nullable().optional(),
  periodStart: optionalIsoDate,
  periodEnd: optionalIsoDate,
  important: z.boolean().optional(),
  visibility: z.enum(VISIBILITIES).optional(),
});

export const reflectionPatchSchema = reflectionCreateSchema
  .omit({ idempotencyKey: true, externalId: true, sourceLabel: true })
  .partial()
  .extend({ expectedVersion: z.number().int().positive().optional() });

/* ----------------------------------------------------------------- reviews */

export const reviewCreateSchema = z.object({
  period: z.enum(REVIEW_PERIODS),
  periodStart: isoDate,
  periodEnd: optionalIsoDate,
  title: optionalText(200),
  body: text(50_000).min(1),
  answers: z.record(z.string().max(60), z.string().max(10_000)).optional(),
  visibility: z.enum(VISIBILITIES).optional(),
  idempotencyKey: text(200).min(1).optional(),
  sourceLabel: text(80).min(1).optional(),
});

export const reviewPatchSchema = reviewCreateSchema
  .omit({ idempotencyKey: true, sourceLabel: true, period: true, periodStart: true, periodEnd: true })
  .partial()
  .extend({ expectedVersion: z.number().int().positive().optional() });

/* ------------------------------------------------------- human resolutions */

export const resolveSchema = z.object({
  entityType: z.enum(["thread", "goal", "domain", "outcome", "event", "reflection", "proposal"]),
  id: cuid,
  action: z.enum(["confirm", "verify", "dismiss", "accept", "reject", "correct"]),
  /** For "correct" on a reflection: the user's own words replacing the interpretation. */
  correction: optionalText(20_000),
});

/* ---------------------------------------------------------------- settings */

export const lifeSettingsPatchSchema = z
  .object({
    aiUsageEnabled: z.boolean().optional(),
    allocationEnabled: z.boolean().optional(),
    /** null clears a value; enabling the allocation needs all three, adding up to 100. */
    allocationProduction: z.number().int().min(0).max(100).nullable().optional(),
    allocationOptimization: z.number().int().min(0).max(100).nullable().optional(),
    allocationExploration: z.number().int().min(0).max(100).nullable().optional(),
    reviewsEnabled: z.boolean().optional(),
    inactiveThreadDays: z.number().int().min(7).max(3650).optional(),
    agentsMayDirectlyUpdate: z.boolean().optional(),
    timeZone: z
      .string()
      .max(64)
      .refine((value) => isValidTimeZone(value), "Unknown time zone")
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Request body must include at least one field");

export function isValidTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------- batch */

export const BATCH_MAX_ITEMS = 100;
export const BATCH_MAX_BYTES = 1024 * 1024;

export const batchSchema = z.object({
  idempotencyKey: text(200).min(1).optional(),
  sourceLabel: text(80).min(1).optional(),
  items: z
    .array(
      z.discriminatedUnion("type", [
        z.object({ type: z.literal("outcome"), data: outcomeCreateSchema }),
        z.object({ type: z.literal("activity"), data: activityCreateSchema }),
        z.object({ type: z.literal("event"), data: eventCreateSchema }),
        z.object({ type: z.literal("reflection"), data: reflectionCreateSchema }),
      ]),
    )
    .min(1)
    .max(BATCH_MAX_ITEMS),
});

export type ThreadCreateInput = z.infer<typeof threadCreateSchema>;
export type ThreadPatchInput = z.infer<typeof threadPatchSchema>;
export type GoalCreateInput = z.infer<typeof goalCreateSchema>;
export type GoalPatchInput = z.infer<typeof goalPatchSchema>;
export type OutcomeCreateInput = z.infer<typeof outcomeCreateSchema>;
export type OutcomePatchInput = z.infer<typeof outcomePatchSchema>;
export type ActivityCreateInput = z.infer<typeof activityCreateSchema>;
export type ActivityPatchInput = z.infer<typeof activityPatchSchema>;
export type EventCreateInput = z.infer<typeof eventCreateSchema>;
export type EventPatchInput = z.infer<typeof eventPatchSchema>;
export type ReflectionCreateInput = z.infer<typeof reflectionCreateSchema>;
export type ReflectionPatchInput = z.infer<typeof reflectionPatchSchema>;
export type ReviewCreateInput = z.infer<typeof reviewCreateSchema>;
export type EvidenceCreateInput = z.infer<typeof evidenceCreateSchema>;
export type EvidencePostInput = z.infer<typeof evidencePostSchema>;
export type GoalObservationInput = z.infer<typeof goalObservationSchema>;
export type DomainCreateInput = z.infer<typeof domainCreateSchema>;
export type DomainPatchInput = z.infer<typeof domainPatchSchema>;
export type LifeSettingsPatchInput = z.infer<typeof lifeSettingsPatchSchema>;
export type BatchInput = z.infer<typeof batchSchema>;
