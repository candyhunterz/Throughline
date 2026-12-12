/**
 * Structured, descriptive summaries for people and agents: what happened, what moved,
 * what rested. Never scores, streaks or judgements. A quiet period is reported as quiet.
 */
import { prisma } from "@/lib/prisma";
import type { LifeActor } from "@/lib/life/actor";
import { readableVisibilities } from "@/lib/life/actor";
import {
  ACCOMPLISHED_OUTCOME_STATUSES,
  ACTIVITY_CLASSIFICATIONS,
  ANNUAL_REVIEW_PROMPTS,
  CURRENT_THREAD_STATUSES,
  type ActivityClassification,
} from "@/lib/life/constants";
import { getLifeSettings } from "@/lib/life/common";
import { daysAgo, periodBounds, type Period } from "@/lib/life/time";

type Range = { start: Date; end: Date };

/* ------------------------------------------------------------- AI usage */

type ActivityEffort = {
  classification: string;
  humanMinutes: number | null;
  humanMinutesEstimate: boolean;
  aiRuntimeMinutes: number | null;
  agentCount: number | null;
  tokenCount: number | null;
  aiInvolvement: string;
};

const ALLOCATED = ["production", "optimization", "exploration"] as const;

function sumKnown(values: (number | null)[]) {
  const known = values.filter((value): value is number => value !== null);
  return { total: known.length ? known.reduce((sum, value) => sum + value, 0) : null, known: known.length, unknown: values.length - known.length };
}

/**
 * Describes AI-assisted effort. Human minutes, AI runtime, parallel agents and tokens are
 * reported separately and never added together; a missing value stays unknown (null)
 * rather than becoming zero.
 */
export function describeAiEffort(
  activities: ActivityEffort[],
  allocation: { enabled: boolean; production: number; optimization: number; exploration: number },
) {
  const byClassification = Object.fromEntries(
    ACTIVITY_CLASSIFICATIONS.map((classification) => {
      const rows = activities.filter((activity) => activity.classification === classification);
      const human = sumKnown(rows.map((row) => row.humanMinutes));
      return [
        classification,
        {
          activities: rows.length,
          humanMinutes: human.total,
          humanMinutesUnknownCount: human.unknown,
          humanMinutesEstimatedCount: rows.filter((row) => row.humanMinutes !== null && row.humanMinutesEstimate).length,
          aiRuntimeMinutes: sumKnown(rows.map((row) => row.aiRuntimeMinutes)).total,
          agentRuns: sumKnown(rows.map((row) => row.agentCount)).total,
          tokens: sumKnown(rows.map((row) => row.tokenCount)).total,
        },
      ];
    }),
  ) as Record<ActivityClassification, {
    activities: number;
    humanMinutes: number | null;
    humanMinutesUnknownCount: number;
    humanMinutesEstimatedCount: number;
    aiRuntimeMinutes: number | null;
    agentRuns: number | null;
    tokens: number | null;
  }>;

  const allocatedCount = ALLOCATED.reduce((sum, key) => sum + byClassification[key].activities, 0);
  const minuteTotals = ALLOCATED.map((key) => byClassification[key].humanMinutes);
  const allMinutesKnown = ALLOCATED.every((key) => byClassification[key].humanMinutesUnknownCount === 0);
  const minutesTotal = minuteTotals.reduce<number>((sum, value) => sum + (value ?? 0), 0);

  const actual = {
    basis: "activities" as const,
    byActivityCount:
      allocatedCount === 0
        ? null
        : Object.fromEntries(
            ALLOCATED.map((key) => [key, Math.round((byClassification[key].activities / allocatedCount) * 100)]),
          ),
    /** Only when every classified activity has a human-minutes value; otherwise null. */
    byHumanMinutes:
      allocatedCount === 0 || !allMinutesKnown || minutesTotal === 0
        ? null
        : Object.fromEntries(
            ALLOCATED.map((key) => [key, Math.round(((byClassification[key].humanMinutes ?? 0) / minutesTotal) * 100)]),
          ),
  };

  return {
    byClassification,
    allocation: allocation.enabled
      ? {
          described: { production: allocation.production, optimization: allocation.optimization, exploration: allocation.exploration },
          actual,
          excluded: { enjoyment: byClassification.enjoyment.activities, unclassified: byClassification.unclassified.activities },
          note: "Your allocation describes a preference. Enjoyment is excluded and nothing here is a score.",
        }
      : null,
    notes: [
      "Human minutes, AI runtime, agent runs and tokens are separate measures and are never added together.",
      "A blank value means unknown, not zero.",
    ],
  };
}

export async function getAiUsage(actor: LifeActor, range: Range) {
  const settings = await getLifeSettings(actor.userId);
  const visible = { in: readableVisibilities(actor) };
  const [activities, outcomes] = await Promise.all([
    prisma.lifeActivity.findMany({
      where: {
        userId: actor.userId,
        visibility: visible,
        occurredAt: { gte: range.start, lt: range.end },
        OR: [{ aiInvolvement: { notIn: ["none"] } }, { classification: { not: "unclassified" } }],
      },
      select: {
        classification: true,
        humanMinutes: true,
        humanMinutesEstimate: true,
        aiRuntimeMinutes: true,
        agentCount: true,
        tokenCount: true,
        aiInvolvement: true,
      },
    }),
    prisma.lifeOutcome.findMany({
      where: {
        userId: actor.userId,
        visibility: visible,
        occurredAt: { gte: range.start, lt: range.end },
        contribution: { in: ["collaborative", "ai_assisted", "ai"] },
        status: { not: "dismissed" },
      },
      select: {
        id: true,
        title: true,
        status: true,
        contribution: true,
        impactKind: true,
        impactValue: true,
        impactUnit: true,
        impactIsEstimate: true,
        impactIsProjected: true,
      },
    }),
  ]);

  type ImpactGroup = { kind: string; unit: string | null; actual: number | null; projected: number | null; estimated: boolean; outcomes: number };
  const impact = new Map<string, ImpactGroup>();
  for (const outcome of outcomes) {
    if (!outcome.impactKind) continue;
    const key = `${outcome.impactKind}|${outcome.impactUnit ?? ""}`;
    const group = impact.get(key) ?? { kind: outcome.impactKind, unit: outcome.impactUnit, actual: null, projected: null, estimated: false, outcomes: 0 };
    group.outcomes += 1;
    if (outcome.impactValue !== null) {
      if (outcome.impactIsProjected) group.projected = (group.projected ?? 0) + outcome.impactValue;
      else group.actual = (group.actual ?? 0) + outcome.impactValue;
    }
    group.estimated ||= outcome.impactIsEstimate;
    impact.set(key, group);
  }

  return {
    enabled: settings.aiUsageEnabled,
    range,
    timeZone: settings.timeZone,
    ...describeAiEffort(activities, {
      enabled: settings.allocationEnabled,
      production: settings.allocationProduction,
      optimization: settings.allocationOptimization,
      exploration: settings.allocationExploration,
    }),
    outcomes: {
      total: outcomes.length,
      confirmed: outcomes.filter((outcome) => ACCOMPLISHED_OUTCOME_STATUSES.includes(outcome.status as "confirmed")).length,
      reported: outcomes.filter((outcome) => outcome.status === "reported").length,
      planned: outcomes.filter((outcome) => outcome.status === "planned").length,
      impact: [...impact.values()],
    },
  };
}

/* ------------------------------------------------------------ summaries */

async function periodFacts(actor: LifeActor, range: Range) {
  const visible = { in: readableVisibilities(actor) };
  const within = { gte: range.start, lt: range.end };
  const userId = actor.userId;
  const [outcomes, activities, events, reflections, goals, statusChanges, newThreads, timeLogs, topics, reviews] =
    await Promise.all([
      prisma.lifeOutcome.findMany({
        where: { userId, visibility: visible, occurredAt: within, status: { not: "dismissed" } },
        orderBy: { occurredAt: "asc" },
        select: {
          id: true,
          title: true,
          category: true,
          status: true,
          contribution: true,
          occurredAt: true,
          significance: true,
          threads: { select: { threadId: true } },
          domains: { select: { domainId: true } },
        },
      }),
      prisma.lifeActivity.findMany({
        where: { userId, visibility: visible, occurredAt: within },
        select: { id: true, classification: true, humanMinutes: true, humanMinutesEstimate: true, threads: { select: { threadId: true } } },
      }),
      prisma.lifeEvent.findMany({
        where: { userId, visibility: visible, startDate: within, confirmation: { not: "dismissed" } },
        orderBy: { startDate: "asc" },
        select: { id: true, title: true, eventType: true, timeframe: true, startDate: true, datePrecision: true, confirmation: true },
      }),
      prisma.lifeReflection.findMany({
        where: { userId, visibility: visible, createdAt: within, status: "active" },
        orderBy: { createdAt: "asc" },
        select: { id: true, body: true, kind: true, authorType: true, important: true, threadId: true, createdAt: true },
      }),
      prisma.lifeChange.findMany({
        where: { userId, entityType: "goal", createdAt: within, action: { startsWith: "status:" } },
        select: { entityId: true, action: true, createdAt: true },
      }),
      prisma.lifeChange.findMany({
        where: { userId, entityType: "thread", createdAt: within, action: { startsWith: "status:" } },
        orderBy: { createdAt: "asc" },
        select: { entityId: true, action: true, createdAt: true },
      }),
      prisma.lifeThread.findMany({
        where: { userId, visibility: visible, createdAt: within, confirmation: { not: "dismissed" } },
        select: { id: true, title: true, type: true, status: true, createdAt: true },
      }),
      prisma.timeLog.findMany({
        where: { curriculum: { userId }, date: within },
        select: { minutes: true, curriculumId: true },
      }),
      prisma.topic.count({ where: { phase: { curriculum: { userId } }, completed: true, updatedAt: within } }),
      prisma.lifeReview.findMany({
        where: { userId, visibility: visible, periodStart: { lt: range.end }, periodEnd: { gt: range.start } },
        select: { id: true, period: true, title: true, authorType: true, sourceLabel: true, createdAt: true },
      }),
    ]);

  const goalIds = [...new Set(goals.map((change) => change.entityId))];
  const threadIds = [...new Set(statusChanges.map((change) => change.entityId))];
  const [goalRows, threadRows] = await Promise.all([
    prisma.lifeGoal.findMany({
      where: { userId, id: { in: goalIds }, thread: { visibility: visible } },
      select: { id: true, title: true, status: true, threadId: true },
    }),
    prisma.lifeThread.findMany({ where: { userId, id: { in: threadIds }, visibility: visible }, select: { id: true, title: true } }),
  ]);
  const goalById = new Map(goalRows.map((goal) => [goal.id, goal]));
  const threadById = new Map(threadRows.map((thread) => [thread.id, thread]));

  const minutes = activities.map((activity) => activity.humanMinutes);
  const knownMinutes = minutes.filter((value): value is number => value !== null);

  return {
    outcomes: {
      accomplished: outcomes.filter((outcome) => ACCOMPLISHED_OUTCOME_STATUSES.includes(outcome.status as "confirmed")),
      reported: outcomes.filter((outcome) => outcome.status === "reported"),
      planned: outcomes.filter((outcome) => outcome.status === "planned"),
    },
    activities: {
      count: activities.length,
      humanMinutes: knownMinutes.length ? knownMinutes.reduce((sum, value) => sum + value, 0) : null,
      humanMinutesUnknownCount: minutes.length - knownMinutes.length,
      humanMinutesEstimatedCount: activities.filter((activity) => activity.humanMinutes !== null && activity.humanMinutesEstimate).length,
      byClassification: Object.fromEntries(
        ACTIVITY_CLASSIFICATIONS.map((key) => [key, activities.filter((activity) => activity.classification === key).length]),
      ),
    },
    events: {
      happened: events.filter((event) => event.timeframe === "historical"),
      planned: events.filter((event) => event.timeframe === "planned"),
    },
    reflections: {
      yours: reflections.filter((reflection) => reflection.authorType === "user"),
      agentInterpretations: reflections.filter((reflection) => reflection.authorType === "agent"),
    },
    goals: goals
      .map((change) => {
        const goal = goalById.get(change.entityId);
        return goal ? { id: goal.id, title: goal.title, threadId: goal.threadId, status: change.action.slice(7), at: change.createdAt } : null;
      })
      .filter(Boolean),
    threads: {
      started: newThreads,
      statusChanges: statusChanges
        .map((change) => {
          const thread = threadById.get(change.entityId);
          return thread ? { id: thread.id, title: thread.title, status: change.action.slice(7), at: change.createdAt } : null;
        })
        .filter(Boolean),
      touched: [
        ...new Set([
          ...outcomes.flatMap((outcome) => outcome.threads.map((link) => link.threadId)),
          ...activities.flatMap((activity) => activity.threads.map((link) => link.threadId)),
          ...reflections.map((reflection) => reflection.threadId).filter((id): id is string => !!id),
        ]),
      ],
    },
    learning: {
      minutesLogged: timeLogs.reduce((sum, log) => sum + log.minutes, 0),
      curriculumsTouched: new Set(timeLogs.map((log) => log.curriculumId)).size,
      topicsCompleted: topics,
      topicsCompletedNote: "Counted by when a completed topic was last updated, which is approximate.",
    },
    savedReviews: reviews,
  };
}

async function restingThreads(actor: LifeActor, inactiveDays: number) {
  const cutoff = daysAgo(inactiveDays);
  return prisma.lifeThread.findMany({
    where: {
      userId: actor.userId,
      visibility: { in: readableVisibilities(actor) },
      status: { in: CURRENT_THREAD_STATUSES },
      confirmation: "confirmed",
      OR: [{ lastMeaningfulAt: { lt: cutoff } }, { lastMeaningfulAt: null, createdAt: { lt: cutoff } }],
    },
    orderBy: { lastMeaningfulAt: "asc" },
    take: 20,
    select: { id: true, title: true, status: true, lastMeaningfulAt: true, createdAt: true },
  });
}

export async function getPeriodSummary(actor: LifeActor, period: Period, anchor: Date) {
  const settings = await getLifeSettings(actor.userId);
  const range = periodBounds(period, anchor, settings.timeZone);
  const facts = await periodFacts(actor, range);
  const resting = await restingThreads(actor, settings.inactiveThreadDays);
  const quiet =
    facts.outcomes.accomplished.length === 0 &&
    facts.activities.count === 0 &&
    facts.events.happened.length === 0 &&
    facts.reflections.yours.length === 0 &&
    facts.learning.minutesLogged === 0;

  const summary = {
    period,
    timeZone: settings.timeZone,
    start: range.start,
    end: range.end,
    quiet,
    quietNote: quiet ? "A quiet stretch is part of a life too. Nothing here needs catching up." : null,
    ...facts,
    resting: {
      threads: resting,
      note: `Threads with nothing meaningful recorded in ${settings.inactiveThreadDays} days. Resting is fine; you can pause or archive them if they no longer matter.`,
    },
    aiUsage: settings.aiUsageEnabled ? await getAiUsage(actor, range) : null,
  };

  if (period !== "annual") return summary;

  const [currentThreads, closedThreads, importantReflections, upcoming] = await Promise.all([
    prisma.lifeThread.findMany({
      where: { userId: actor.userId, visibility: { in: readableVisibilities(actor) }, status: { in: CURRENT_THREAD_STATUSES }, confirmation: "confirmed" },
      select: { id: true, title: true, status: true, priority: true },
      take: 50,
    }),
    prisma.lifeThread.findMany({
      where: {
        userId: actor.userId,
        visibility: { in: readableVisibilities(actor) },
        status: { in: ["paused", "completed", "archived"] },
        statusChangedAt: { gte: range.start, lt: range.end },
      },
      select: { id: true, title: true, status: true, statusChangedAt: true },
      take: 50,
    }),
    prisma.lifeReflection.findMany({
      where: {
        userId: actor.userId,
        visibility: { in: readableVisibilities(actor) },
        important: true,
        status: "active",
        createdAt: { gte: range.start, lt: range.end },
      },
      select: { id: true, body: true, kind: true, createdAt: true },
      take: 50,
    }),
    prisma.lifeEvent.findMany({
      where: { userId: actor.userId, visibility: { in: readableVisibilities(actor) }, timeframe: "planned", confirmation: { not: "dismissed" } },
      select: { id: true, title: true, startDate: true, datePrecision: true },
      take: 20,
    }),
  ]);

  const creative = new Set(["creative_work", "software", "professional"]);
  const learned = new Set(["skill", "capability"]);
  const hints: Record<(typeof ANNUAL_REVIEW_PROMPTS)[number]["key"], unknown> = {
    created: facts.outcomes.accomplished.filter((outcome) => creative.has(outcome.category)),
    learned: {
      outcomes: facts.outcomes.accomplished.filter((outcome) => learned.has(outcome.category)),
      learning: facts.learning,
    },
    experienced: facts.events.happened,
    changed: facts.threads.statusChanges,
    becameImportant: facts.threads.started,
    stoppedBeingImportant: closedThreads,
    proudOf: [
      ...facts.outcomes.accomplished.filter((outcome) => outcome.significance),
      ...importantReflections,
    ],
    carryForward: { threads: currentThreads, planned: upcoming },
  };

  return {
    ...summary,
    prompts: ANNUAL_REVIEW_PROMPTS.map((prompt) => ({ ...prompt, related: hints[prompt.key] })),
  };
}

/* ------------------------------------------------------------- timeline */

export type TimelineItem = {
  id: string;
  kind: "outcome" | "event" | "thread_started" | "thread_status" | "goal" | "reflection";
  title: string;
  date: Date;
  endDate: Date | null;
  datePrecision: string;
  status: string | null;
  subtype: string | null;
  threadIds: string[];
  domainIds: string[];
  future: boolean;
  source: { type: string; label: string | null };
};

export const TIMELINE_KINDS = ["outcome", "event", "thread_started", "thread_status", "goal", "reflection"] as const;

function encodeCursor(item: TimelineItem) {
  return Buffer.from(`${item.date.toISOString()}|${item.kind}:${item.id}`).toString("base64url");
}

function decodeCursor(cursor: string | undefined) {
  if (!cursor) return null;
  try {
    const [iso, key] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
    const date = new Date(iso);
    if (Number.isNaN(date.getTime()) || !key) return null;
    return { date, key };
  } catch {
    return null;
  }
}

/**
 * A long-term view across outcomes, life events, thread milestones, achieved goals and
 * important reflections, newest first. Filter by year, domain, thread or kind.
 */
export async function getTimeline(
  actor: LifeActor,
  filters: { year?: number; domainId?: string; threadId?: string; kinds?: string[]; eventType?: string; includeFuture?: boolean },
  page: { limit: number; cursor?: string },
) {
  const settings = await getLifeSettings(actor.userId);
  const visible = { in: readableVisibilities(actor) };
  const cursor = decodeCursor(page.cursor);
  const yearRange = filters.year
    ? periodBounds("annual", new Date(Date.UTC(filters.year, 6, 1)), settings.timeZone)
    : null;
  const dateFilter = (field: string) => {
    const range: { gte?: Date; lt?: Date; lte?: Date } = {};
    if (yearRange) {
      range.gte = yearRange.start;
      range.lt = yearRange.end;
    }
    if (cursor) range.lte = cursor.date;
    return Object.keys(range).length ? { [field]: range } : {};
  };
  const kinds = new Set(filters.kinds?.length ? filters.kinds : TIMELINE_KINDS);
  const take = page.limit + 25;
  const now = new Date();
  const userId = actor.userId;
  const domainThreadFilter = filters.domainId ? { domains: { some: { domainId: filters.domainId } } } : {};
  const threadFilter = filters.threadId ? { threads: { some: { threadId: filters.threadId } } } : {};

  const [outcomes, events, threads, threadChanges, goals, reflections] = await Promise.all([
    kinds.has("outcome")
      ? prisma.lifeOutcome.findMany({
          where: {
            userId,
            visibility: visible,
            status: filters.includeFuture ? { not: "dismissed" } : { notIn: ["dismissed", "planned"] },
            ...domainThreadFilter,
            ...threadFilter,
            ...dateFilter("occurredAt"),
            // Without plans, outcomes dated in the future stay off the timeline too.
            ...(filters.includeFuture ? {} : { AND: [{ occurredAt: { lte: now } }] }),
          },
          orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
          take,
          include: { threads: { select: { threadId: true } }, domains: { select: { domainId: true } } },
        })
      : [],
    kinds.has("event")
      ? prisma.lifeEvent.findMany({
          where: {
            userId,
            visibility: visible,
            confirmation: { not: "dismissed" },
            ...(filters.eventType ? { eventType: filters.eventType } : {}),
            ...(filters.includeFuture ? {} : { timeframe: "historical" }),
            ...domainThreadFilter,
            ...threadFilter,
            ...dateFilter("startDate"),
          },
          orderBy: [{ startDate: "desc" }, { id: "desc" }],
          take,
          include: { threads: { select: { threadId: true } }, domains: { select: { domainId: true } } },
        })
      : [],
    kinds.has("thread_started")
      ? prisma.lifeThread.findMany({
          where: {
            userId,
            visibility: visible,
            confirmation: { not: "dismissed" },
            ...(filters.threadId ? { id: filters.threadId } : {}),
            ...domainThreadFilter,
            ...dateFilter("createdAt"),
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take,
          include: { domains: { select: { domainId: true } } },
        })
      : [],
    kinds.has("thread_status")
      ? prisma.lifeChange.findMany({
          where: {
            userId,
            entityType: "thread",
            action: { in: ["status:completed", "status:paused", "status:archived", "status:active", "status:ongoing"] },
            ...(filters.threadId ? { entityId: filters.threadId } : {}),
            ...dateFilter("createdAt"),
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take,
        })
      : [],
    kinds.has("goal")
      ? prisma.lifeGoal.findMany({
          where: {
            userId,
            status: "achieved",
            achievedAt: { not: null },
            thread: { visibility: visible, ...(filters.domainId ? { domains: { some: { domainId: filters.domainId } } } : {}) },
            ...(filters.threadId ? { threadId: filters.threadId } : {}),
            ...dateFilter("achievedAt"),
          },
          orderBy: [{ achievedAt: "desc" }, { id: "desc" }],
          take,
        })
      : [],
    kinds.has("reflection")
      ? prisma.lifeReflection.findMany({
          where: {
            userId,
            visibility: visible,
            status: "active",
            important: true,
            ...(filters.threadId ? { threadId: filters.threadId } : {}),
            ...(filters.domainId ? { domainId: filters.domainId } : {}),
            ...dateFilter("createdAt"),
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take,
        })
      : [],
  ]);

  // Thread status changes only for threads the actor can see.
  const statusThreadIds = [...new Set(threadChanges.map((change) => change.entityId))];
  const visibleThreads = statusThreadIds.length
    ? await prisma.lifeThread.findMany({
        where: { userId, id: { in: statusThreadIds }, visibility: visible, ...domainThreadFilter },
        select: { id: true, title: true, domains: { select: { domainId: true } } },
      })
    : [];
  const threadById = new Map(visibleThreads.map((thread) => [thread.id, thread]));

  const items: TimelineItem[] = [
    ...outcomes.map((outcome) => ({
      id: outcome.id,
      kind: "outcome" as const,
      title: outcome.title,
      date: outcome.occurredAt,
      endDate: outcome.occurredEndAt,
      datePrecision: outcome.datePrecision,
      status: outcome.status,
      subtype: outcome.category,
      threadIds: outcome.threads.map((link) => link.threadId),
      domainIds: outcome.domains.map((link) => link.domainId),
      future: outcome.status === "planned" || outcome.occurredAt > now,
      source: { type: outcome.sourceType, label: outcome.sourceLabel },
    })),
    ...events.map((event) => ({
      id: event.id,
      kind: "event" as const,
      title: event.title,
      date: event.startDate,
      endDate: event.endDate,
      datePrecision: event.datePrecision,
      status: event.confirmation,
      subtype: event.eventType,
      threadIds: event.threads.map((link) => link.threadId),
      domainIds: event.domains.map((link) => link.domainId),
      future: event.timeframe === "planned",
      source: { type: event.sourceType, label: event.sourceLabel },
    })),
    ...threads.map((thread) => ({
      id: thread.id,
      kind: "thread_started" as const,
      title: thread.title,
      date: thread.createdAt,
      endDate: null,
      datePrecision: "day",
      status: thread.status,
      subtype: thread.type,
      threadIds: [thread.id],
      domainIds: thread.domains.map((link) => link.domainId),
      future: false,
      source: { type: thread.sourceType, label: thread.sourceLabel },
    })),
    ...threadChanges
      .filter((change) => threadById.has(change.entityId))
      .map((change) => {
        const thread = threadById.get(change.entityId)!;
        return {
          id: change.id,
          kind: "thread_status" as const,
          title: thread.title,
          date: change.createdAt,
          endDate: null,
          datePrecision: "day",
          status: change.action.slice(7),
          subtype: null,
          threadIds: [thread.id],
          domainIds: thread.domains.map((link) => link.domainId),
          future: false,
          source: { type: change.actorType === "user" ? "user" : "agent", label: change.actorLabel },
        };
      }),
    ...goals.map((goal) => ({
      id: goal.id,
      kind: "goal" as const,
      title: goal.title,
      date: goal.achievedAt!,
      endDate: null,
      datePrecision: "day",
      status: goal.status,
      subtype: goal.kind,
      threadIds: [goal.threadId],
      domainIds: [],
      future: false,
      source: { type: goal.sourceType, label: goal.sourceLabel },
    })),
    ...reflections.map((reflection) => ({
      id: reflection.id,
      kind: "reflection" as const,
      title: reflection.body.length > 140 ? `${reflection.body.slice(0, 137)}...` : reflection.body,
      date: reflection.createdAt,
      endDate: null,
      datePrecision: "day",
      status: reflection.authorType,
      subtype: reflection.kind,
      threadIds: reflection.threadId ? [reflection.threadId] : [],
      domainIds: reflection.domainId ? [reflection.domainId] : [],
      future: false,
      source: { type: reflection.sourceType, label: reflection.sourceLabel },
    })),
  ];

  const sortKey = (item: TimelineItem) => `${item.kind}:${item.id}`;
  items.sort((a, b) => b.date.getTime() - a.date.getTime() || (sortKey(a) < sortKey(b) ? 1 : -1));
  const afterCursor = cursor
    ? items.filter(
        (item) => item.date < cursor.date || (item.date.getTime() === cursor.date.getTime() && sortKey(item) < cursor.key),
      )
    : items;
  const pageItems = afterCursor.slice(0, page.limit);
  const hasMore = afterCursor.length > page.limit;
  return {
    timeZone: settings.timeZone,
    items: pageItems,
    nextCursor: hasMore && pageItems.length ? encodeCursor(pageItems[pageItems.length - 1]) : null,
  };
}
