import { prisma } from "@/lib/prisma";
import type { LifeActor } from "@/lib/life/actor";
import { isHuman, provenance, readableVisibilities } from "@/lib/life/actor";
import type { ThreadStatus } from "@/lib/life/constants";
import {
  assertAgentLeavesVisibility,
  assertAgentMayDelete,
  assertDedupeTargetReadable,
  isOwnUnconfirmedClaim,
  pageArgs,
  toPage,
  type PageParams,
} from "@/lib/life/common";
import {
  assertOwnedRefs,
  assertVersion,
  changedFields,
  definedOnly,
  purgeAudit,
  purgeIdempotency,
  recordChange,
  requireFound,
  transaction,
  withIdempotency,
  type Tx,
} from "@/lib/life/db";
import { decidePatch, fileProposal } from "@/lib/life/proposals";
import type {
  GoalCreateInput,
  GoalObservationInput,
  GoalPatchInput,
  ThreadCreateInput,
  ThreadPatchInput,
} from "@/lib/life/validation";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Fields an agent may keep current without asking: they describe where things stand, not
 * what matters. currentFocus is always routine. notes and links are routine only while
 * they are empty: once there is text, an agent's edit to it is a proposal, and an agent
 * can never clear it directly (see updateThread).
 */
export const ROUTINE_THREAD_FIELDS = ["currentFocus", "notes", "links"] as const;

/** Counts and links respect what the actor may read, so a token never learns of hidden records. */
function threadInclude(actor: LifeActor) {
  const visibility = { in: readableVisibilities(actor) };
  return {
    domains: { select: { domainId: true } },
    curriculum: { select: { id: true, name: true, status: true } },
    _count: {
      select: {
        goals: { where: isHuman(actor) ? {} : { confirmation: { not: "dismissed" } } },
        outcomes: { where: { outcome: { visibility } } },
        activities: { where: { activity: { visibility } } },
        events: { where: { event: { visibility } } },
        reflections: { where: { visibility } },
      },
    },
  } satisfies Prisma.LifeThreadInclude;
}

type ThreadRow = Prisma.LifeThreadGetPayload<{ include: ReturnType<typeof threadInclude> }>;

export function serializeThread(thread: ThreadRow, actor: LifeActor) {
  return {
    id: thread.id,
    title: thread.title,
    description: thread.description,
    type: thread.type,
    status: thread.status,
    motivation: thread.motivation,
    significance: thread.significance,
    desiredOutcomes: thread.desiredOutcomes,
    currentFocus: thread.currentFocus,
    targetDate: thread.targetDate,
    notes: thread.notes,
    links: thread.links,
    visibility: thread.visibility,
    priority: thread.priority,
    confirmation: thread.confirmation,
    domainIds: thread.domains.map((link) => link.domainId),
    curriculumId: thread.curriculumId,
    /** The linked curriculum's name and status need learning:read; otherwise only its id. */
    curriculum: actor.canReadLearning ? thread.curriculum : null,
    externalId: thread.externalId,
    version: thread.version,
    source: { type: thread.sourceType, label: thread.sourceLabel },
    statusChangedAt: thread.statusChangedAt,
    lastMeaningfulAt: thread.lastMeaningfulAt,
    archivedAt: thread.archivedAt,
    createdAt: thread.createdAt,
    updatedAt: thread.updatedAt,
    counts: thread._count,
  };
}

export type ThreadView = ReturnType<typeof serializeThread>;

function threadWhere(actor: LifeActor, id: string): Prisma.LifeThreadWhereInput {
  return { id, userId: actor.userId, visibility: { in: readableVisibilities(actor) } };
}

export async function listThreads(
  actor: LifeActor,
  filters: { status?: string[]; domainId?: string; type?: string; q?: string; includeArchived?: boolean },
  page: PageParams,
) {
  const where: Prisma.LifeThreadWhereInput = {
    userId: actor.userId,
    visibility: { in: readableVisibilities(actor) },
    ...(filters.status?.length
      ? { status: { in: filters.status } }
      : filters.includeArchived
        ? {}
        : { status: { not: "archived" } }),
    ...(filters.domainId ? { domains: { some: { domainId: filters.domainId } } } : {}),
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.q ? { title: { contains: filters.q, mode: "insensitive" } } : {}),
    ...(isHuman(actor) ? {} : { confirmation: { not: "dismissed" } }),
  };
  const rows = await prisma.lifeThread.findMany({
    where,
    include: threadInclude(actor),
    orderBy: [{ priority: "desc" }, { updatedAt: "desc" }, { id: "desc" }],
    ...pageArgs(page),
  });
  const { items, nextCursor } = toPage(rows, page);
  return { items: items.map((row) => serializeThread(row, actor)), nextCursor };
}

export async function getThread(actor: LifeActor, id: string) {
  const thread = requireFound(
    await prisma.lifeThread.findFirst({ where: threadWhere(actor, id), include: threadInclude(actor) }),
    "Thread",
  );
  return serializeThread(thread, actor);
}

/** Everything associated with one thread, for its page and for agents that focus on it. */
export async function getThreadDetail(actor: LifeActor, id: string) {
  const thread = await getThread(actor, id);
  const visible = { in: readableVisibilities(actor) };
  const [goals, outcomes, activities, events, reflections, history] = await Promise.all([
    listGoals(actor, id),
    prisma.lifeOutcome.findMany({
      where: { userId: actor.userId, visibility: visible, threads: { some: { threadId: id } } },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      take: 50,
      select: { id: true, title: true, category: true, status: true, occurredAt: true, contribution: true },
    }),
    prisma.lifeActivity.findMany({
      where: { userId: actor.userId, visibility: visible, threads: { some: { threadId: id } } },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      take: 50,
      select: { id: true, summary: true, occurredAt: true, classification: true, humanMinutes: true },
    }),
    prisma.lifeEvent.findMany({
      where: { userId: actor.userId, visibility: visible, threads: { some: { threadId: id } } },
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      take: 50,
      select: { id: true, title: true, eventType: true, timeframe: true, startDate: true, datePrecision: true },
    }),
    prisma.lifeReflection.findMany({
      where: { userId: actor.userId, visibility: visible, threadId: id, status: "active" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: { id: true, body: true, kind: true, authorType: true, createdAt: true, sourceLabel: true },
    }),
    prisma.lifeChange.findMany({
      where: { userId: actor.userId, entityType: "thread", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, action: true, fields: true, summary: true, actorType: true, actorLabel: true, createdAt: true },
    }),
  ]);
  return { thread, goals, outcomes, activities, events, reflections, history };
}

async function loadThread(actor: LifeActor, id: string) {
  const thread = await prisma.lifeThread.findFirst({ where: { id, userId: actor.userId }, include: threadInclude(actor) });
  return thread ? serializeThread(thread, actor) : null;
}

async function createThreadInner(actor: LifeActor, input: ThreadCreateInput, idempotencyKey?: string) {
  const key = input.idempotencyKey ?? idempotencyKey;

  // Idempotency first: a retry replays, and a reused key with a different body is a 409.
  const { value, replayed } = await withIdempotency({
    actor,
    endpoint: "life:threads:create",
    key,
    body: input,
    resourceType: "thread",
    load: async (id) => {
      const thread = await loadThread(actor, id);
      return thread ? { thread, deduplicated: false } : null;
    },
    create: async (tx) => {
      if (input.externalId) {
        const existing = await tx.lifeThread.findUnique({
          where: { userId_externalId: { userId: actor.userId, externalId: input.externalId } },
          include: threadInclude(actor),
        });
        if (existing) {
          assertDedupeTargetReadable(actor, existing);
          return { id: existing.id, value: { thread: serializeThread(existing, actor), deduplicated: true } };
        }
      }
      await assertOwnedRefs(tx, actor, { domainIds: input.domainIds, curriculumId: input.curriculumId });
      const thread = await tx.lifeThread.create({
        data: {
          userId: actor.userId,
          title: input.title,
          description: input.description ?? null,
          type: input.type ?? (input.curriculumId ? "learning" : "open_ended"),
          status: input.status ?? "active",
          motivation: input.motivation ?? null,
          significance: input.significance ?? null,
          desiredOutcomes: input.desiredOutcomes ?? null,
          currentFocus: input.currentFocus ?? null,
          targetDate: input.targetDate ?? null,
          notes: input.notes ?? null,
          links: input.links ?? [],
          visibility: input.visibility ?? "standard",
          priority: input.priority ?? false,
          curriculumId: input.curriculumId ?? null,
          confirmation: isHuman(actor) ? "confirmed" : "proposed",
          externalId: input.externalId ?? null,
          ...provenance(actor, input.sourceLabel),
          domains: input.domainIds?.length
            ? { create: [...new Set(input.domainIds)].map((domainId) => ({ domainId })) }
            : undefined,
        },
        include: threadInclude(actor),
      });
      await recordChange(tx, actor, "thread", thread.id, "created");
      return { id: thread.id, value: { thread: serializeThread(thread, actor), deduplicated: false } };
    },
  });
  return { thread: value.thread, created: !replayed && !value.deduplicated, deduplicated: value.deduplicated, replayed };
}

/** Two simultaneous posts with one externalId yield one thread. */
export async function createThread(actor: LifeActor, input: ThreadCreateInput, idempotencyKey?: string) {
  try {
    return await createThreadInner(actor, input, idempotencyKey);
  } catch (error) {
    const unique = typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
    if (!unique || !input.externalId) throw error;
    const existing = await prisma.lifeThread.findUnique({
      where: { userId_externalId: { userId: actor.userId, externalId: input.externalId } },
      include: threadInclude(actor),
    });
    if (!existing) throw error;
    assertDedupeTargetReadable(actor, existing);
    return { thread: serializeThread(existing, actor), created: false, deduplicated: true, replayed: false };
  }
}

async function applyThreadPatch(tx: Tx, actor: LifeActor, current: { id: string; status: string }, patch: ThreadPatchInput) {
  const { domainIds, expectedVersion: _v, propose: _p, reason: _r, changeNote, ...fields } = patch;
  await assertOwnedRefs(tx, actor, { domainIds, curriculumId: fields.curriculumId ?? undefined });
  const statusChanged = fields.status !== undefined && fields.status !== current.status;
  if (domainIds) {
    await tx.lifeThreadDomain.deleteMany({ where: { threadId: current.id } });
    if (domainIds.length) {
      await tx.lifeThreadDomain.createMany({
        data: [...new Set(domainIds)].map((domainId) => ({ threadId: current.id, domainId })),
      });
    }
  }
  const updated = await tx.lifeThread.update({
    where: { id: current.id },
    data: {
      ...definedOnly(fields),
      ...(fields.links ? { links: fields.links } : {}),
      ...(statusChanged
        ? { statusChangedAt: new Date(), archivedAt: fields.status === "archived" ? new Date() : null }
        : {}),
      version: { increment: 1 },
    },
    include: threadInclude(actor),
  });
  const changed = changedFields(patch);
  await recordChange(
    tx,
    actor,
    "thread",
    current.id,
    statusChanged ? `status:${fields.status as ThreadStatus}` : "updated",
    changed,
    changeNote ?? undefined,
  );
  return serializeThread(updated, actor);
}

const isBlank = (value: string | null | undefined) => !value || value.trim() === "";
const hasNoLinks = (value: unknown) => !Array.isArray(value) || value.length === 0;

export async function updateThread(actor: LifeActor, id: string, patch: ThreadPatchInput) {
  return transaction(async (tx) => {
    const current = requireFound(await tx.lifeThread.findFirst({ where: threadWhere(actor, id) }), "Thread");
    assertVersion(current, patch.expectedVersion);
    assertAgentLeavesVisibility(actor, patch, "a thread");
    const fields = changedFields(patch, ["domainIds"]).concat(patch.domainIds ? ["domainIds"] : []);
    // notes and links are routine only while empty, so an agent fills them in but never
    // overwrites the person's text; clearing text that is there is always a proposal.
    const routineFields: string[] = ["currentFocus"];
    if (isBlank(current.notes)) routineFields.push("notes");
    if (hasNoLinks(current.links)) routineFields.push("links");
    const clearsText =
      (patch.notes !== undefined && isBlank(patch.notes) && !isBlank(current.notes)) ||
      (patch.links !== undefined && patch.links.length === 0 && !hasNoLinks(current.links));
    const decision = await decidePatch({
      tx,
      actor,
      fields,
      routineFields,
      ownUnconfirmed: isOwnUnconfirmedClaim(actor, current, current.confirmation === "proposed"),
      forcePropose: patch.propose,
      protect: clearsText ? "always" : undefined,
    });
    if (decision === "propose") {
      const { expectedVersion: _v, propose: _p, reason, ...proposed } = patch;
      const proposal = await fileProposal(tx, actor, "thread", id, proposed, reason, current.version);
      return { applied: false as const, proposal };
    }
    return { applied: true as const, thread: await applyThreadPatch(tx, actor, current, patch) };
  });
}

export { applyThreadPatch };

export async function deleteThread(actor: LifeActor, id: string) {
  return transaction(async (tx) => {
    const current = requireFound(await tx.lifeThread.findFirst({ where: threadWhere(actor, id) }), "Thread");
    assertAgentMayDelete(actor, current, current.confirmation === "proposed");
    const goals = await tx.lifeGoal.findMany({
      where: { threadId: id },
      select: { id: true, evidence: { select: { id: true } }, observations: { select: { id: true } } },
    });
    await tx.lifeThread.delete({ where: { id } });
    await purgeAudit(tx, actor.userId, "thread", [id]);
    await purgeAudit(tx, actor.userId, "goal", goals.map((goal) => goal.id));
    await purgeAudit(tx, actor.userId, "evidence", goals.flatMap((goal) => goal.evidence.map((item) => item.id)));
    await purgeIdempotency(tx, actor.userId, goals.flatMap((goal) => goal.observations.map((item) => item.id)));
    return { id, deleted: true };
  });
}

/* ------------------------------------------------------------------ goals */

const goalInclude = {
  observations: { orderBy: { observedAt: "desc" }, take: 20 },
  evidence: { orderBy: { capturedAt: "desc" }, take: 20 },
} satisfies Prisma.LifeGoalInclude;

type GoalRow = Prisma.LifeGoalGetPayload<{ include: typeof goalInclude }>;

/**
 * Progress is a percentage only when it means something: a numeric target with a known
 * current value. Qualitative goals report null rather than an invented number.
 */
export function goalProgress(goal: { targetValue: number | null; currentValue: number | null; baselineValue: number | null }) {
  if (goal.targetValue === null || goal.currentValue === null) return null;
  const baseline = goal.baselineValue ?? 0;
  const span = goal.targetValue - baseline;
  if (span === 0) return null;
  const ratio = (goal.currentValue - baseline) / span;
  return Math.max(0, Math.min(1, Math.round(ratio * 1000) / 1000));
}

export function serializeGoal(goal: GoalRow) {
  return {
    id: goal.id,
    threadId: goal.threadId,
    kind: goal.kind,
    title: goal.title,
    successDescription: goal.successDescription,
    measurable: goal.targetValue !== null,
    targetValue: goal.targetValue,
    currentValue: goal.currentValue,
    baselineValue: goal.baselineValue,
    unit: goal.unit,
    progress: goalProgress(goal),
    targetDate: goal.targetDate,
    status: goal.status,
    statusNote: goal.statusNote,
    achievedAt: goal.achievedAt,
    sortOrder: goal.sortOrder,
    confirmation: goal.confirmation,
    version: goal.version,
    source: { type: goal.sourceType, label: goal.sourceLabel },
    observations: goal.observations.map((observation) => ({
      id: observation.id,
      value: observation.value,
      note: observation.note,
      isEstimate: observation.isEstimate,
      observedAt: observation.observedAt,
      source: { type: observation.sourceType, label: observation.sourceLabel },
    })),
    evidence: goal.evidence.map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      url: item.url,
      description: item.description,
      capturedAt: item.capturedAt,
    })),
    createdAt: goal.createdAt,
    updatedAt: goal.updatedAt,
  };
}

export async function listGoals(actor: LifeActor, threadId: string) {
  const goals = await prisma.lifeGoal.findMany({
    where: {
      userId: actor.userId,
      threadId,
      thread: { visibility: { in: readableVisibilities(actor) } },
      ...(isHuman(actor) ? {} : { confirmation: { not: "dismissed" } }),
    },
    include: goalInclude,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return goals.map(serializeGoal);
}

async function findGoal(tx: Tx | typeof prisma, actor: LifeActor, id: string) {
  return requireFound(
    await tx.lifeGoal.findFirst({
      where: { id, userId: actor.userId, thread: { visibility: { in: readableVisibilities(actor) } } },
      include: goalInclude,
    }),
    "Goal",
  );
}

export async function getGoal(actor: LifeActor, id: string) {
  return serializeGoal(await findGoal(prisma, actor, id));
}

/** A goal an agent adds is a suggestion: "proposed" until the person confirms it in the review queue. */
export async function createGoal(actor: LifeActor, threadId: string, input: GoalCreateInput, idempotencyKey?: string) {
  await getThread(actor, threadId);
  const { value, replayed } = await withIdempotency({
    actor,
    endpoint: `life:goals:create:${threadId}`,
    key: input.idempotencyKey ?? idempotencyKey,
    body: input,
    resourceType: "goal",
    load: async (id) => serializeGoal(await findGoal(prisma, actor, id)),
    create: async (tx) => {
      const count = await tx.lifeGoal.count({ where: { threadId } });
      const goal = await tx.lifeGoal.create({
        data: {
          userId: actor.userId,
          threadId,
          kind: input.kind ?? "goal",
          title: input.title,
          successDescription: input.successDescription ?? null,
          targetValue: input.targetValue ?? null,
          currentValue: input.currentValue ?? null,
          baselineValue: input.baselineValue ?? null,
          unit: input.unit ?? null,
          targetDate: input.targetDate ?? null,
          sortOrder: input.sortOrder ?? count,
          confirmation: isHuman(actor) ? "confirmed" : "proposed",
          ...provenance(actor, input.sourceLabel),
        },
        include: goalInclude,
      });
      await recordChange(tx, actor, "goal", goal.id, "created");
      return { id: goal.id, value: serializeGoal(goal) };
    },
  });
  return { goal: value, created: !replayed, replayed };
}

async function applyGoalPatch(tx: Tx, actor: LifeActor, current: { id: string; status: string; achievedAt: Date | null }, patch: GoalPatchInput) {
  const { expectedVersion: _v, propose: _p, reason: _r, ...fields } = patch;
  const statusChanged = fields.status !== undefined && fields.status !== current.status;
  await tx.lifeGoal.update({
    where: { id: current.id },
    data: {
      ...definedOnly(fields),
      ...(statusChanged ? { achievedAt: fields.status === "achieved" ? (current.achievedAt ?? new Date()) : null } : {}),
      version: { increment: 1 },
    },
  });
  await recordChange(tx, actor, "goal", current.id, statusChanged ? `status:${fields.status}` : "updated", changedFields(patch));
  return serializeGoal(await findGoal(tx, actor, current.id));
}

export { applyGoalPatch };

/**
 * Status changes keep their history in the audit trail: revising or letting go of a goal
 * is a normal part of life, never recorded as failure. An agent's change to a goal the
 * person set becomes a proposal.
 */
export async function updateGoal(actor: LifeActor, id: string, patch: GoalPatchInput) {
  return transaction(async (tx) => {
    const current = await findGoal(tx, actor, id);
    assertVersion(current, patch.expectedVersion);
    const fields = changedFields(patch);
    // Saying a goal was achieved is the person's call, even for a goal the agent suggested,
    // unless they let agents update directly.
    const achieves = patch.status === "achieved" && current.status !== "achieved";
    const decision = await decidePatch({
      tx,
      actor,
      fields,
      routineFields: ["currentValue"],
      ownUnconfirmed: !achieves && isOwnUnconfirmedClaim(actor, current, current.confirmation === "proposed"),
      forcePropose: patch.propose,
      protect: achieves ? "unlessAllowed" : undefined,
    });
    if (decision === "propose") {
      const { expectedVersion: _v, propose: _p, reason, ...proposed } = patch;
      return { applied: false as const, proposal: await fileProposal(tx, actor, "goal", id, proposed, reason, current.version) };
    }
    return { applied: true as const, goal: await applyGoalPatch(tx, actor, current, patch) };
  });
}

/** Records a progress observation; retry-safe with an idempotency key (body or header). */
export async function observeGoal(actor: LifeActor, goalId: string, input: GoalObservationInput, idempotencyKey?: string) {
  await findGoal(prisma, actor, goalId);
  const { idempotencyKey: bodyKey, ...observation } = input;
  const { value, replayed } = await withIdempotency({
    actor,
    endpoint: `life:goals:observe:${goalId}`,
    key: bodyKey ?? idempotencyKey,
    body: observation,
    resourceType: "goal_observation",
    // The resource is the observation; a replay answers with its goal as it is now.
    load: async (observationId) => {
      const row = await prisma.lifeGoalObservation.findFirst({
        where: { id: observationId, goal: { userId: actor.userId } },
        select: { goalId: true },
      });
      return row ? serializeGoal(await findGoal(prisma, actor, row.goalId)) : null;
    },
    create: async (tx) => {
      const goal = await findGoal(tx, actor, goalId);
      const created = await tx.lifeGoalObservation.create({
        data: {
          goalId,
          value: observation.value ?? null,
          note: observation.note ?? null,
          isEstimate: observation.isEstimate ?? false,
          observedAt: observation.observedAt ?? new Date(),
          sourceType: actor.actorType,
          sourceLabel: observation.sourceLabel ?? actor.label,
        },
      });
      const latest = await tx.lifeGoalObservation.findFirst({
        where: { goalId, value: { not: null } },
        orderBy: { observedAt: "desc" },
      });
      if (latest && latest.value !== goal.currentValue) {
        await tx.lifeGoal.update({ where: { id: goalId }, data: { currentValue: latest.value, version: { increment: 1 } } });
      }
      await recordChange(tx, actor, "goal", goalId, "observed", ["currentValue"]);
      return { id: created.id, value: serializeGoal(await findGoal(tx, actor, goalId)) };
    },
  });
  return { goal: value, created: !replayed, replayed };
}

/** The goal after a new observation (the web app's form). */
export async function addGoalObservation(actor: LifeActor, goalId: string, input: GoalObservationInput) {
  return (await observeGoal(actor, goalId, input)).goal;
}

export async function deleteGoal(actor: LifeActor, id: string) {
  return transaction(async (tx) => {
    const goal = await findGoal(tx, actor, id);
    assertAgentMayDelete(actor, goal, goal.confirmation === "proposed");
    const [evidence, observations] = await Promise.all([
      tx.lifeEvidence.findMany({ where: { goalId: id }, select: { id: true } }),
      tx.lifeGoalObservation.findMany({ where: { goalId: id }, select: { id: true } }),
    ]);
    await tx.lifeGoal.delete({ where: { id } });
    await purgeAudit(tx, actor.userId, "goal", [id]);
    await purgeAudit(tx, actor.userId, "evidence", evidence.map((item) => item.id));
    await purgeIdempotency(tx, actor.userId, observations.map((item) => item.id));
    return { id, deleted: true };
  });
}
