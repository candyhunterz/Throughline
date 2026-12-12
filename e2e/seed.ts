/**
 * Builders for fictional test data, written straight to the E2E database.
 *
 * Every person, place and project here is invented. Defaults match the Prisma schema, so a
 * builder only needs the fields a test cares about.
 */
import { json, type Row, type TestDb } from "./db";

type Id = { id: string };

const DAY = 86_400_000;
export const daysAgo = (days: number, from = new Date()) => new Date(from.getTime() - days * DAY);

/** A date in a given year, at noon UTC so it stays in that year and month in any time zone. */
export const on = (year: number, month = 6, day = 15) => new Date(Date.UTC(year, month - 1, day, 12));

export async function seedSettings(db: TestDb, userId: string, settings: Row = {}) {
  return db.insert<Id>("LifeSettings", { userId, ...settings });
}

export async function seedDomain(
  db: TestDb,
  userId: string,
  { name, color = "#14b8a6", icon = null, sortOrder = 0, description = null }: { name: string; color?: string; icon?: string | null; sortOrder?: number; description?: string | null },
) {
  return db.insert<Id & { name: string }>("LifeDomain", { userId, name, color, icon, sortOrder, description });
}

export async function seedCurriculum(
  db: TestDb,
  userId: string,
  { name, description = null, icon = null, color = "#14b8a6" }: { name: string; description?: string | null; icon?: string | null; color?: string },
) {
  return db.insert<{ id: number; name: string }>("Curriculum", { userId, name, description, icon, color, startDate: daysAgo(30) });
}

export async function seedPhase(
  db: TestDb,
  curriculumId: number,
  { name, phaseNumber = 1, description = "", status = "in_progress" }: { name: string; phaseNumber?: number; description?: string; status?: string },
) {
  return db.insert<{ id: number; name: string }>("Phase", { curriculumId, name, phaseNumber, description, status, estimatedHours: 10 });
}

export async function seedTimeLog(
  db: TestDb,
  { curriculumId, phaseId = null, minutes, date = new Date(), description = null }: { curriculumId: number; phaseId?: number | null; minutes: number; date?: Date; description?: string | null },
) {
  return db.insert<{ id: number }>("TimeLog", { curriculumId, phaseId, minutes, date, description });
}

export type ThreadSeed = {
  title: string;
  type?: string;
  status?: string;
  description?: string | null;
  motivation?: string | null;
  significance?: string | null;
  currentFocus?: string | null;
  notes?: string | null;
  links?: { label: string; url: string }[];
  visibility?: string;
  priority?: boolean;
  confirmation?: string;
  curriculumId?: number | null;
  sourceType?: string;
  sourceLabel?: string | null;
  createdAt?: Date;
  statusChangedAt?: Date;
  lastMeaningfulAt?: Date | null;
  targetDate?: Date | null;
  domainIds?: string[];
};

export async function seedThread(db: TestDb, userId: string, seed: ThreadSeed) {
  const { domainIds = [], links = [], createdAt = new Date(), ...fields } = seed;
  const thread = await db.insert<Id & { title: string }>("LifeThread", {
    userId,
    type: "open_ended",
    status: "active",
    ...fields,
    links: json(links),
    createdAt,
    statusChangedAt: seed.statusChangedAt ?? createdAt,
  });
  for (const domainId of domainIds) await db.insert("LifeThreadDomain", { threadId: thread.id, domainId });
  return thread;
}

export async function seedGoal(
  db: TestDb,
  userId: string,
  threadId: string,
  goal: {
    title: string;
    kind?: "goal" | "milestone";
    status?: string;
    successDescription?: string | null;
    targetValue?: number | null;
    currentValue?: number | null;
    baselineValue?: number | null;
    unit?: string | null;
    targetDate?: Date | null;
    achievedAt?: Date | null;
    sortOrder?: number;
  },
) {
  return db.insert<Id>("LifeGoal", { userId, threadId, kind: "goal", status: "open", ...goal });
}

export type OutcomeSeed = {
  title: string;
  status?: "planned" | "reported" | "confirmed" | "verified" | "dismissed";
  category?: string;
  occurredAt?: Date;
  datePrecision?: string;
  description?: string | null;
  significance?: string | null;
  contribution?: string;
  impactKind?: string | null;
  impactValue?: number | null;
  impactUnit?: string | null;
  visibility?: string;
  sourceType?: string;
  sourceLabel?: string | null;
  dedupeKey?: string | null;
  corroborations?: number;
  confirmedAt?: Date | null;
  createdAt?: Date;
  threadIds?: string[];
  domainIds?: string[];
  evidence?: { kind?: string; title?: string; url?: string; description?: string }[];
};

export async function seedOutcome(db: TestDb, userId: string, seed: OutcomeSeed) {
  const { threadIds = [], domainIds = [], evidence = [], occurredAt = new Date(), ...fields } = seed;
  const status = fields.status ?? "confirmed";
  const outcome = await db.insert<Id & { title: string }>("LifeOutcome", {
    userId,
    category: "personal_milestone",
    ...fields,
    status,
    occurredAt,
    confirmedAt: fields.confirmedAt ?? (status === "confirmed" || status === "verified" ? occurredAt : null),
  });
  for (const threadId of threadIds) await db.insert("LifeOutcomeThread", { outcomeId: outcome.id, threadId });
  for (const domainId of domainIds) await db.insert("LifeOutcomeDomain", { outcomeId: outcome.id, domainId });
  for (const item of evidence) {
    await db.insert("LifeEvidence", {
      userId,
      outcomeId: outcome.id,
      kind: item.kind ?? "url",
      title: item.title ?? null,
      url: item.url ?? null,
      description: item.description ?? null,
      sourceType: fields.sourceType ?? "user",
      sourceLabel: fields.sourceLabel ?? null,
    });
  }
  return outcome;
}

export type ActivitySeed = {
  summary: string;
  occurredAt?: Date;
  humanMinutes?: number | null;
  aiRuntimeMinutes?: number | null;
  agentCount?: number | null;
  tokenCount?: number | null;
  humanInvolvement?: string;
  aiInvolvement?: string;
  classification?: string;
  sourceType?: string;
  sourceLabel?: string | null;
  threadIds?: string[];
  outcomeIds?: string[];
};

export async function seedActivity(db: TestDb, userId: string, seed: ActivitySeed) {
  const { threadIds = [], outcomeIds = [], occurredAt = new Date(), ...fields } = seed;
  const activity = await db.insert<Id>("LifeActivity", { userId, ...fields, occurredAt });
  for (const threadId of threadIds) await db.insert("LifeActivityThread", { activityId: activity.id, threadId });
  for (const outcomeId of outcomeIds) await db.insert("LifeActivityOutcome", { activityId: activity.id, outcomeId });
  return activity;
}

export type EventSeed = {
  title: string;
  startDate: Date;
  endDate?: Date | null;
  eventType?: string;
  timeframe?: "historical" | "planned";
  datePrecision?: string;
  location?: string | null;
  people?: string[];
  description?: string | null;
  reflection?: string | null;
  confirmation?: string;
  sourceType?: string;
  sourceLabel?: string | null;
  threadIds?: string[];
  domainIds?: string[];
};

export async function seedEvent(db: TestDb, userId: string, seed: EventSeed) {
  const { threadIds = [], domainIds = [], people = [], ...fields } = seed;
  const event = await db.insert<Id & { title: string }>("LifeEvent", {
    userId,
    eventType: "memory",
    timeframe: "historical",
    ...fields,
    people,
    mediaLinks: json([]),
  });
  for (const threadId of threadIds) await db.insert("LifeEventThread", { eventId: event.id, threadId });
  for (const domainId of domainIds) await db.insert("LifeEventDomain", { eventId: event.id, domainId });
  return event;
}

export async function seedReflection(
  db: TestDb,
  userId: string,
  seed: {
    body: string;
    kind?: string;
    authorType?: "user" | "agent";
    threadId?: string | null;
    domainId?: string | null;
    important?: boolean;
    sourceLabel?: string | null;
    createdAt?: Date;
  },
) {
  const agent = seed.authorType === "agent";
  return db.insert<Id>("LifeReflection", {
    userId,
    kind: "observation",
    authorType: "user",
    ...seed,
    sourceType: agent ? "agent" : "user",
  });
}

export async function seedReview(
  db: TestDb,
  userId: string,
  seed: { period: "weekly" | "monthly" | "annual"; periodStart: Date; periodEnd: Date; title?: string | null; body: string; answers?: Record<string, string> },
) {
  const { answers = {}, ...fields } = seed;
  return db.insert<Id>("LifeReview", { userId, ...fields, answers: json(answers) });
}

export async function seedProposal(
  db: TestDb,
  userId: string,
  seed: { entityType: string; entityId: string; patch: Record<string, unknown>; reason?: string | null; baseVersion?: number; sourceLabel?: string | null },
) {
  const { patch, ...fields } = seed;
  return db.insert<Id>("LifeChangeProposal", { userId, ...fields, patch: json(patch) });
}

/** An audit row, so a thread's History panel has something to show. Stores field names only. */
export async function seedChange(
  db: TestDb,
  userId: string,
  seed: { entityType: string; entityId: string; action: string; fields?: string[]; summary?: string | null; actorType?: "user" | "agent"; actorLabel?: string | null; createdAt?: Date },
) {
  return db.insert<Id>("LifeChange", { userId, actorType: "user", fields: [], ...seed });
}
