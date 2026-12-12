/**
 * Compact context for agents. Each section says what kind of knowledge it holds, so an
 * agent never mistakes an interpretation or an unconfirmed claim for a fact.
 */
import { prisma } from "@/lib/prisma";
import type { ApiUser } from "@/lib/api/auth";
import { getAgentContext } from "@/lib/learning/agent-context-service";
import type { LifeActor } from "@/lib/life/actor";
import { isHuman, readableVisibilities } from "@/lib/life/actor";
import { CURRENT_THREAD_STATUSES } from "@/lib/life/constants";
import { getLifeSettings, pastEventWhere, plannedEventWhere, visibleLinks, visibleThreadId } from "@/lib/life/common";
import { validationError } from "@/lib/api/errors";
import { goalProgress } from "@/lib/life/threads";
import { serializeSettings } from "@/lib/life/settings";
import { daysAgo } from "@/lib/life/time";

export type ContextOptions = {
  /** Days of history to include (default 30, max 365). */
  windowDays: number;
  /** Maximum items per section (default 20, max 100). */
  limit: number;
  /** Return audit changes since this instant, for agents that keep a snapshot. */
  since?: Date;
  /** Continue the change feed from a previous response's changesSince.nextCursor. Wins over since. */
  changesCursor?: string;
};

type ChangeCursor = { createdAt: Date; id: string };

/**
 * An opaque position in the change feed: the (createdAt, id) of the last row read. An empty
 * id means "strictly after createdAt", which is where a plain `since` starts.
 */
function encodeChangeCursor(cursor: ChangeCursor) {
  return Buffer.from(`${cursor.createdAt.toISOString()}|${cursor.id}`, "utf8").toString("base64url");
}

export function decodeChangeCursor(value: string): ChangeCursor {
  const text = /^[A-Za-z0-9_-]+$/.test(value) ? Buffer.from(value, "base64url").toString("utf8") : "";
  const separator = text.indexOf("|");
  const createdAt = separator > 0 ? new Date(text.slice(0, separator)) : new Date(Number.NaN);
  const id = separator > 0 ? text.slice(separator + 1) : "";
  if (Number.isNaN(createdAt.getTime()) || !/^[A-Za-z0-9_-]{0,64}$/.test(id)) {
    throw validationError("Invalid changesCursor. Pass back changesSince.nextCursor unchanged.");
  }
  return { createdAt, id };
}

const ENTITY_TABLES = {
  thread: "lifeThread",
  outcome: "lifeOutcome",
  activity: "lifeActivity",
  event: "lifeEvent",
  reflection: "lifeReflection",
  review: "lifeReview",
} as const;

/**
 * Change entries name records and fields only; entries about records the actor cannot see
 * are dropped. Paging runs over the raw feed, before that filtering: nextCursor is the
 * position of the last raw row read and hasMore says whether raw rows remain, so a page in
 * which every entry was hidden still moves the cursor forward instead of stalling.
 */
async function changesSince(actor: LifeActor, start: { since?: Date; cursor?: string }, limit: number) {
  const position: ChangeCursor = start.cursor ? decodeChangeCursor(start.cursor) : { createdAt: start.since!, id: "" };
  const after = position.id
    ? { OR: [{ createdAt: { gt: position.createdAt } }, { createdAt: position.createdAt, id: { gt: position.id } }] }
    : { createdAt: { gt: position.createdAt } };
  const raw = await prisma.lifeChange.findMany({
    where: { userId: actor.userId, ...after },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    select: { id: true, entityType: true, entityId: true, action: true, fields: true, actorType: true, actorLabel: true, createdAt: true },
  });
  const hasMore = raw.length > limit;
  const changes = raw.slice(0, limit);
  const last = changes.at(-1);
  const nextCursor = encodeChangeCursor(last ? { createdAt: last.createdAt, id: last.id } : position);
  const hidden = new Set<string>();
  const visible = readableVisibilities(actor);
  for (const [entityType, table] of Object.entries(ENTITY_TABLES)) {
    const ids = changes.filter((change) => change.entityType === entityType).map((change) => change.entityId);
    if (!ids.length) continue;
    // Each table has the same id/userId/visibility columns.
    const delegate = prisma[table] as unknown as {
      findMany(args: unknown): Promise<{ id: string }[]>;
    };
    const rows = await delegate.findMany({
      where: { userId: actor.userId, id: { in: ids }, visibility: { notIn: visible } },
      select: { id: true },
    });
    rows.forEach((row) => hidden.add(`${entityType}:${row.id}`));
  }
  const goalIds = changes.filter((change) => change.entityType === "goal").map((change) => change.entityId);
  if (goalIds.length) {
    const hiddenGoals = await prisma.lifeGoal.findMany({
      where: { userId: actor.userId, id: { in: goalIds }, thread: { visibility: { notIn: visible } } },
      select: { id: true },
    });
    hiddenGoals.forEach((goal) => hidden.add(`goal:${goal.id}`));
  }
  const evidenceIds = changes.filter((change) => change.entityType === "evidence").map((change) => change.entityId);
  if (evidenceIds.length) {
    // Evidence takes the visibility of the outcome (or the goal's thread) it belongs to.
    const hiddenEvidence = await prisma.lifeEvidence.findMany({
      where: {
        userId: actor.userId,
        id: { in: evidenceIds },
        OR: [{ outcome: { visibility: { notIn: visible } } }, { goal: { thread: { visibility: { notIn: visible } } } }],
      },
      select: { id: true },
    });
    hiddenEvidence.forEach((item) => hidden.add(`evidence:${item.id}`));
  }
  const proposalIds = changes.filter((change) => change.entityType === "proposal").map((change) => change.entityId);
  if (proposalIds.length && !isHuman(actor)) {
    // An agent hears about its own proposals only.
    const rows = await prisma.lifeChangeProposal.findMany({
      where: { userId: actor.userId, id: { in: proposalIds } },
      select: { id: true, sourceTokenId: true },
    });
    const own = new Set(rows.filter((row) => row.sourceTokenId && row.sourceTokenId === actor.tokenId).map((row) => row.id));
    proposalIds.filter((id) => !own.has(id)).forEach((id) => hidden.add(`proposal:${id}`));
  }
  return {
    since: start.cursor ? null : (start.since ?? null),
    hasMore,
    nextCursor,
    items: changes.filter((change) => !hidden.has(`${change.entityType}:${change.entityId}`)),
    note:
      "Field names only. Fetch the record to see current values. Deleted records are not listed. " +
      "Pass nextCursor back as changesCursor to continue; keep polling with it while hasMore is false.",
  };
}

export async function getLifeContext(actor: LifeActor, apiUser: ApiUser | null, options: ContextOptions) {
  const userId = actor.userId;
  const visible = { in: readableVisibilities(actor) };
  const windowStart = daysAgo(options.windowDays);
  const take = options.limit;
  const now = new Date();
  const settings = await getLifeSettings(userId);

  const [
    domains,
    currentThreads,
    recentOutcomes,
    pastEvents,
    completedThreads,
    userValues,
    interpretations,
    reportedOutcomes,
    proposedThreads,
    proposedEvents,
    proposedGoals,
    proposedDomains,
    pendingProposals,
    plannedOutcomes,
    plannedEvents,
    latestReview,
  ] = await Promise.all([
    prisma.lifeDomain.findMany({
      where: { userId, archivedAt: null, confirmation: "confirmed" },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, description: true, color: true, icon: true },
    }),
    prisma.lifeThread.findMany({
      where: { userId, visibility: visible, status: { in: CURRENT_THREAD_STATUSES }, confirmation: "confirmed" },
      orderBy: [{ priority: "desc" }, { updatedAt: "desc" }],
      take,
      select: {
        id: true,
        title: true,
        type: true,
        status: true,
        priority: true,
        currentFocus: true,
        motivation: true,
        targetDate: true,
        lastMeaningfulAt: true,
        visibility: true,
        version: true,
        externalId: true,
        curriculumId: true,
        domains: { select: { domainId: true } },
        goals: {
          where: { status: "open", confirmation: "confirmed" },
          orderBy: { sortOrder: "asc" },
          take: 10,
          select: { id: true, kind: true, title: true, targetValue: true, currentValue: true, baselineValue: true, unit: true, targetDate: true },
        },
      },
    }),
    prisma.lifeOutcome.findMany({
      where: { userId, visibility: visible, status: { in: ["confirmed", "verified"] }, occurredAt: { gte: windowStart } },
      orderBy: { occurredAt: "desc" },
      take,
      select: { id: true, title: true, category: true, status: true, occurredAt: true, contribution: true, threads: visibleLinks(actor).threads },
    }),
    prisma.lifeEvent.findMany({
      where: { userId, visibility: visible, ...pastEventWhere(now), confirmation: "confirmed", startDate: { gte: windowStart } },
      orderBy: { startDate: "desc" },
      take,
      select: { id: true, title: true, eventType: true, startDate: true, datePrecision: true },
    }),
    prisma.lifeThread.findMany({
      where: { userId, visibility: visible, status: "completed", statusChangedAt: { gte: windowStart } },
      orderBy: { statusChangedAt: "desc" },
      take,
      select: { id: true, title: true, statusChangedAt: true },
    }),
    prisma.lifeReflection.findMany({
      where: { userId, visibility: visible, authorType: "user", status: "active", kind: { in: ["values", "motivation", "decision"] } },
      orderBy: { createdAt: "desc" },
      take,
      select: { id: true, body: true, kind: true, threadId: true, thread: { select: { visibility: true } }, createdAt: true },
    }),
    prisma.lifeReflection.findMany({
      where: { userId, visibility: visible, authorType: "agent", status: "active", createdAt: { gte: windowStart } },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        body: true,
        kind: true,
        threadId: true,
        thread: { select: { visibility: true } },
        sourceLabel: true,
        reviewedAt: true,
        createdAt: true,
      },
    }),
    prisma.lifeOutcome.findMany({
      where: { userId, visibility: visible, status: "reported" },
      orderBy: { createdAt: "desc" },
      take,
      select: { id: true, title: true, occurredAt: true, sourceLabel: true, dedupeKey: true, corroborations: true },
    }),
    prisma.lifeThread.findMany({
      where: { userId, visibility: visible, confirmation: "proposed" },
      take,
      select: { id: true, title: true, sourceLabel: true, externalId: true },
    }),
    prisma.lifeEvent.findMany({
      where: { userId, visibility: visible, confirmation: "proposed" },
      take,
      select: { id: true, title: true, startDate: true, sourceLabel: true, dedupeKey: true },
    }),
    prisma.lifeGoal.findMany({
      where: { userId, confirmation: "proposed", thread: { visibility: visible } },
      take,
      select: { id: true, threadId: true, title: true, status: true, sourceLabel: true },
    }),
    prisma.lifeDomain.findMany({
      where: { userId, confirmation: "proposed" },
      take,
      select: { id: true, name: true, description: true, sourceLabel: true },
    }),
    prisma.lifeChangeProposal.findMany({
      where: { userId, status: "pending", ...(actor.actorType === "agent" ? { sourceTokenId: actor.tokenId } : {}) },
      take,
      select: { id: true, entityType: true, entityId: true, reason: true, createdAt: true },
    }),
    prisma.lifeOutcome.findMany({
      where: { userId, visibility: visible, status: "planned" },
      orderBy: { occurredAt: "asc" },
      take,
      select: { id: true, title: true, occurredAt: true, datePrecision: true },
    }),
    prisma.lifeEvent.findMany({
      where: { userId, visibility: visible, ...plannedEventWhere(now), confirmation: { not: "dismissed" } },
      orderBy: { startDate: "asc" },
      take,
      select: { id: true, title: true, eventType: true, startDate: true, datePrecision: true },
    }),
    prisma.lifeReview.findFirst({
      where: { userId, visibility: visible },
      orderBy: { periodStart: "desc" },
      select: { id: true, period: true, periodStart: true, periodEnd: true, title: true, authorType: true, sourceLabel: true, body: true },
    }),
  ]);

  const upcomingGoals = currentThreads.flatMap((thread) =>
    thread.goals
      .filter((goal) => goal.targetDate && goal.targetDate > now)
      .map((goal) => ({ id: goal.id, threadId: thread.id, title: goal.title, targetDate: goal.targetDate })),
  );

  let learning: unknown = null;
  if (actor.canReadLearning && apiUser) {
    const context = await getAgentContext(apiUser);
    learning = { activeCurriculums: context.activeCurriculums, pausedCurriculums: context.pausedCurriculums, summary: context.summary };
  }

  return {
    snapshotAt: now,
    window: { days: options.windowDays, start: windowStart, limitPerSection: take },
    timeZone: settings.timeZone,
    guide: {
      currentFacts: "Confirmed by the person and current.",
      historicalFacts: "Confirmed by the person; in the past.",
      userPreferences: "Settings and the person's own statements of values, motivation and decisions.",
      agentInterpretations: "Written by agents. Interpretations, not facts.",
      unconfirmedClaims: "Reported or proposed by agents and not yet confirmed by the person.",
      futurePlans: "Intentions. They have not happened.",
    },
    domains,
    currentFacts: {
      threads: currentThreads.map(({ domains: links, goals, curriculumId, ...thread }) => ({
        ...thread,
        ...(actor.canReadLearning || isHuman(actor) ? { curriculumId } : {}),
        domainIds: links.map((link) => link.domainId),
        openGoals: goals.map((goal) => ({ ...goal, progress: goalProgress(goal) })),
      })),
    },
    historicalFacts: { outcomes: recentOutcomes.map(({ threads, ...outcome }) => ({ ...outcome, threadIds: threads.map((link) => link.threadId) })), events: pastEvents, completedThreads },
    userPreferences: { settings: serializeSettings(settings), statements: userValues.map((row) => withVisibleThread(actor, row)) },
    agentInterpretations: interpretations.map((row) => withVisibleThread(actor, row)),
    unconfirmedClaims: {
      outcomes: reportedOutcomes,
      threads: proposedThreads,
      events: proposedEvents,
      goals: proposedGoals,
      domains: proposedDomains,
      proposals: pendingProposals,
    },
    futurePlans: { outcomes: plannedOutcomes, events: plannedEvents, goals: upcomingGoals },
    latestReview: latestReview
      ? { ...latestReview, body: latestReview.body.length > 2000 ? `${latestReview.body.slice(0, 2000)}...` : latestReview.body }
      : null,
    changesSince:
      options.since || options.changesCursor
        ? await changesSince(actor, { since: options.since, cursor: options.changesCursor }, Math.max(take, 50))
        : null,
    learning,
  };
}

function withVisibleThread<T extends { threadId: string | null; thread: { visibility: string } | null }>(actor: LifeActor, row: T) {
  const { thread: _thread, ...rest } = row;
  return { ...rest, threadId: visibleThreadId(actor, row) };
}
