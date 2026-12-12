/**
 * Activities, life events, reflections and reviews. Each follows the same rules as
 * threads and outcomes: owner-scoped, visibility-filtered, idempotent, audited.
 */
import { prisma } from "@/lib/prisma";
import { forbidden, validationError } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { isHuman, provenance, readableVisibilities, requireHuman, visibilityFilter } from "@/lib/life/actor";
import {
  assertAgentLeavesVisibility,
  assertAgentMayDelete,
  assertDedupeTargetReadable,
  assertThreadVisible,
  bumpMeaningful,
  dateRangeWhere,
  effectiveTimeframe,
  isOwnUnconfirmedClaim,
  pageArgs,
  pastEventWhere,
  plannedEventWhere,
  timeframeFor,
  toPage,
  visibleLinks,
  visibleThreadId,
  type PageParams,
} from "@/lib/life/common";
import {
  assertOwnedRefs,
  assertVersion,
  changedFields,
  definedOnly,
  purgeAudit,
  recordChange,
  requireFound,
  transaction,
  withIdempotency,
  type Tx,
} from "@/lib/life/db";
import { decidePatch, fileProposal } from "@/lib/life/proposals";
import type {
  ActivityCreateInput,
  ActivityPatchInput,
  EventCreateInput,
  EventPatchInput,
  ReflectionCreateInput,
  ReflectionPatchInput,
  ReviewCreateInput,
} from "@/lib/life/validation";
import type { Prisma } from "@/generated/prisma/client";

const isUnique = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "P2002";

/* -------------------------------------------------------------- activities */

/** Linked thread and outcome ids leave out records the actor cannot see. */
function activityInclude(actor: LifeActor) {
  const links = visibleLinks(actor);
  return { threads: links.threads, outcomes: links.outcomes } satisfies Prisma.LifeActivityInclude;
}
type ActivityRow = Prisma.LifeActivityGetPayload<{ include: ReturnType<typeof activityInclude> }>;

export function serializeActivity(activity: ActivityRow) {
  return {
    id: activity.id,
    summary: activity.summary,
    details: activity.details,
    occurredAt: activity.occurredAt,
    effort: {
      humanMinutes: activity.humanMinutes,
      humanMinutesEstimate: activity.humanMinutesEstimate,
      aiRuntimeMinutes: activity.aiRuntimeMinutes,
      agentCount: activity.agentCount,
      tokenCount: activity.tokenCount,
      humanInvolvement: activity.humanInvolvement,
      aiInvolvement: activity.aiInvolvement,
    },
    classification: activity.classification,
    reflection: activity.reflection,
    evidenceUrl: activity.evidenceUrl,
    visibility: activity.visibility,
    threadIds: activity.threads.map((link) => link.threadId),
    outcomeIds: activity.outcomes.map((link) => link.outcomeId),
    externalId: activity.externalId,
    dedupeKey: activity.dedupeKey,
    version: activity.version,
    source: { type: activity.sourceType, label: activity.sourceLabel },
    createdAt: activity.createdAt,
    updatedAt: activity.updatedAt,
  };
}

export async function listActivities(
  actor: LifeActor,
  filters: { threadId?: string; classification?: string; from?: Date; to?: Date },
  page: PageParams,
) {
  await assertThreadVisible(actor, filters.threadId);
  const rows = await prisma.lifeActivity.findMany({
    where: {
      userId: actor.userId,
      visibility: { in: readableVisibilities(actor) },
      ...(filters.threadId ? { threads: { some: { threadId: filters.threadId } } } : {}),
      ...(filters.classification ? { classification: filters.classification } : {}),
      ...dateRangeWhere("occurredAt", filters.from, filters.to),
    },
    include: activityInclude(actor),
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    ...pageArgs(page),
  });
  const { items, nextCursor } = toPage(rows, page);
  return { items: items.map(serializeActivity), nextCursor };
}

async function findActivity(tx: Tx | typeof prisma, actor: LifeActor, id: string, bypass = false) {
  return tx.lifeActivity.findFirst({
    where: { id, userId: actor.userId, ...(bypass ? {} : { visibility: { in: readableVisibilities(actor) } }) },
    include: activityInclude(actor),
  });
}

export async function getActivity(actor: LifeActor, id: string) {
  return serializeActivity(requireFound(await findActivity(prisma, actor, id), "Activity"));
}

export async function insertActivity(tx: Tx, actor: LifeActor, input: ActivityCreateInput) {
  await assertOwnedRefs(tx, actor, { threadIds: input.threadIds, outcomeIds: input.outcomeIds });
  const activity = await tx.lifeActivity.create({
    data: {
      userId: actor.userId,
      summary: input.summary,
      details: input.details ?? null,
      occurredAt: input.occurredAt,
      humanMinutes: input.humanMinutes ?? null,
      humanMinutesEstimate: input.humanMinutesEstimate ?? false,
      aiRuntimeMinutes: input.aiRuntimeMinutes ?? null,
      agentCount: input.agentCount ?? null,
      tokenCount: input.tokenCount ?? null,
      humanInvolvement: input.humanInvolvement ?? (isHuman(actor) ? "primary" : "unknown"),
      aiInvolvement: input.aiInvolvement ?? (isHuman(actor) ? "none" : "unknown"),
      classification: input.classification ?? "unclassified",
      reflection: input.reflection ?? null,
      evidenceUrl: input.evidenceUrl ?? null,
      visibility: input.visibility ?? "standard",
      externalId: input.externalId ?? null,
      dedupeKey: input.dedupeKey ?? null,
      ...provenance(actor, input.sourceLabel),
      threads: input.threadIds?.length ? { create: [...new Set(input.threadIds)].map((threadId) => ({ threadId })) } : undefined,
      outcomes: input.outcomeIds?.length
        ? { create: [...new Set(input.outcomeIds)].map((outcomeId) => ({ outcomeId })) }
        : undefined,
    },
    include: activityInclude(actor),
  });
  await bumpMeaningful(tx, actor.userId, input.threadIds, input.occurredAt);
  await recordChange(tx, actor, "activity", activity.id, "created");
  return activity;
}

export async function createActivity(actor: LifeActor, input: ActivityCreateInput, idempotencyKey?: string) {
  const existingByKey = async (tx: Tx | typeof prisma) => {
    if (!input.dedupeKey) return null;
    const existing = await tx.lifeActivity.findUnique({
      where: { userId_dedupeKey: { userId: actor.userId, dedupeKey: input.dedupeKey } },
      include: activityInclude(actor),
    });
    if (existing) assertDedupeTargetReadable(actor, existing);
    return existing;
  };
  try {
    // Idempotency first: a retry replays, and a reused key with a different body is a 409.
    const { value, replayed } = await withIdempotency({
      actor,
      endpoint: "life:activities:create",
      key: input.idempotencyKey ?? idempotencyKey,
      body: input,
      resourceType: "activity",
      load: async (id) => {
        const row = await findActivity(prisma, actor, id, true);
        return row ? { activity: serializeActivity(row), deduplicated: false } : null;
      },
      create: async (tx) => {
        const existing = await existingByKey(tx);
        if (existing) return { id: existing.id, value: { activity: serializeActivity(existing), deduplicated: true } };
        const activity = await insertActivity(tx, actor, input);
        return { id: activity.id, value: { activity: serializeActivity(activity), deduplicated: false } };
      },
    });
    return { activity: value.activity, created: !replayed && !value.deduplicated, deduplicated: value.deduplicated, replayed };
  } catch (error) {
    const raced = isUnique(error) ? await existingByKey(prisma) : null;
    if (raced) return { activity: serializeActivity(raced), created: false, deduplicated: true, replayed: false };
    throw error;
  }
}

export async function updateActivity(actor: LifeActor, id: string, patch: ActivityPatchInput) {
  return transaction(async (tx) => {
    const current = requireFound(await findActivity(tx, actor, id), "Activity");
    assertVersion(current, patch.expectedVersion);
    if (!isHuman(actor) && current.sourceTokenId !== actor.tokenId) {
      throw forbidden("Agents can only change activities they recorded");
    }
    assertAgentLeavesVisibility(actor, patch, "an activity");
    const { threadIds, outcomeIds, expectedVersion: _v, ...fields } = patch;
    await assertOwnedRefs(tx, actor, { threadIds, outcomeIds });
    // Replacing links only touches links the actor can see.
    const visibility = { in: readableVisibilities(actor) };
    if (threadIds) {
      await tx.lifeActivityThread.deleteMany({ where: { activityId: id, thread: { visibility } } });
      if (threadIds.length) {
        await tx.lifeActivityThread.createMany({
          data: [...new Set(threadIds)].map((threadId) => ({ activityId: id, threadId })),
          skipDuplicates: true,
        });
      }
    }
    if (outcomeIds) {
      await tx.lifeActivityOutcome.deleteMany({ where: { activityId: id, outcome: { visibility } } });
      if (outcomeIds.length) {
        await tx.lifeActivityOutcome.createMany({
          data: [...new Set(outcomeIds)].map((outcomeId) => ({ activityId: id, outcomeId })),
          skipDuplicates: true,
        });
      }
    }
    const updated = await tx.lifeActivity.update({
      where: { id },
      data: { ...definedOnly(fields), version: { increment: 1 } },
      include: activityInclude(actor),
    });
    await recordChange(tx, actor, "activity", id, "updated", changedFields(patch));
    return serializeActivity(updated);
  });
}

export async function deleteActivity(actor: LifeActor, id: string) {
  return transaction(async (tx) => {
    const current = requireFound(await findActivity(tx, actor, id), "Activity");
    if (!isHuman(actor) && current.sourceTokenId !== actor.tokenId) {
      throw forbidden("Agents can only delete activities they recorded");
    }
    await tx.lifeActivity.delete({ where: { id } });
    await purgeAudit(tx, actor.userId, "activity", [id]);
    return { id, deleted: true };
  });
}

/* ------------------------------------------------------------------ events */

/** Linked thread ids leave out threads the actor cannot see. */
function eventInclude(actor: LifeActor) {
  const links = visibleLinks(actor);
  return { threads: links.threads, domains: links.domains } satisfies Prisma.LifeEventInclude;
}
type EventRow = Prisma.LifeEventGetPayload<{ include: ReturnType<typeof eventInclude> }>;

export function serializeEvent(event: EventRow) {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    eventType: event.eventType,
    /** Effective timeframe: a planned event whose start date has passed reads as historical. */
    timeframe: effectiveTimeframe(event) as string,
    startDate: event.startDate,
    endDate: event.endDate,
    datePrecision: event.datePrecision,
    location: event.location,
    people: event.people,
    mediaLinks: event.mediaLinks,
    reflection: event.reflection,
    visibility: event.visibility,
    confirmation: event.confirmation,
    threadIds: event.threads.map((link) => link.threadId),
    domainIds: event.domains.map((link) => link.domainId),
    externalId: event.externalId,
    dedupeKey: event.dedupeKey,
    version: event.version,
    source: { type: event.sourceType, label: event.sourceLabel },
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}

export async function listEvents(
  actor: LifeActor,
  filters: { timeframe?: string; eventType?: string; threadId?: string; domainId?: string; from?: Date; to?: Date },
  page: PageParams,
) {
  await assertThreadVisible(actor, filters.threadId);
  const now = new Date();
  const rows = await prisma.lifeEvent.findMany({
    where: {
      userId: actor.userId,
      visibility: { in: readableVisibilities(actor) },
      confirmation: { not: "dismissed" },
      ...(filters.timeframe === "planned" ? plannedEventWhere(now) : {}),
      ...(filters.timeframe === "historical" ? pastEventWhere(now) : {}),
      ...(filters.eventType ? { eventType: filters.eventType } : {}),
      ...(filters.threadId ? { threads: { some: { threadId: filters.threadId } } } : {}),
      ...(filters.domainId ? { domains: { some: { domainId: filters.domainId } } } : {}),
      ...dateRangeWhere("startDate", filters.from, filters.to),
    },
    include: eventInclude(actor),
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
    ...pageArgs(page),
  });
  const { items, nextCursor } = toPage(rows, page);
  return { items: items.map(serializeEvent), nextCursor };
}

async function findEvent(tx: Tx | typeof prisma, actor: LifeActor, id: string, bypass = false) {
  return tx.lifeEvent.findFirst({
    where: { id, userId: actor.userId, ...(bypass ? {} : { visibility: { in: readableVisibilities(actor) } }) },
    include: eventInclude(actor),
  });
}

export async function getEvent(actor: LifeActor, id: string) {
  return serializeEvent(requireFound(await findEvent(prisma, actor, id), "Event"));
}

export async function insertEvent(tx: Tx, actor: LifeActor, input: EventCreateInput) {
  await assertOwnedRefs(tx, actor, { threadIds: input.threadIds, domainIds: input.domainIds });
  if (input.endDate && input.endDate < input.startDate) throw validationError("endDate must not be before startDate");
  const event = await tx.lifeEvent.create({
    data: {
      userId: actor.userId,
      title: input.title,
      description: input.description ?? null,
      eventType: input.eventType ?? "memory",
      timeframe: input.timeframe ?? timeframeFor(input.startDate),
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      datePrecision: input.datePrecision ?? "day",
      location: input.location ?? null,
      people: input.people ?? [],
      mediaLinks: input.mediaLinks ?? [],
      reflection: input.reflection ?? null,
      visibility: input.visibility ?? "standard",
      confirmation: isHuman(actor) ? "confirmed" : "proposed",
      externalId: input.externalId ?? null,
      dedupeKey: input.dedupeKey ?? null,
      ...provenance(actor, input.sourceLabel),
      threads: input.threadIds?.length ? { create: [...new Set(input.threadIds)].map((threadId) => ({ threadId })) } : undefined,
      domains: input.domainIds?.length ? { create: [...new Set(input.domainIds)].map((domainId) => ({ domainId })) } : undefined,
    },
    include: eventInclude(actor),
  });
  if (isHuman(actor) && event.timeframe === "historical") await bumpMeaningful(tx, actor.userId, input.threadIds, input.startDate);
  await recordChange(tx, actor, "event", event.id, "created");
  return event;
}

export async function createEvent(actor: LifeActor, input: EventCreateInput, idempotencyKey?: string) {
  const existingByKey = async (tx: Tx | typeof prisma) => {
    if (!input.dedupeKey) return null;
    const existing = await tx.lifeEvent.findUnique({
      where: { userId_dedupeKey: { userId: actor.userId, dedupeKey: input.dedupeKey } },
      include: eventInclude(actor),
    });
    if (existing) assertDedupeTargetReadable(actor, existing);
    return existing;
  };
  try {
    // Idempotency first: a retry replays, and a reused key with a different body is a 409.
    const { value, replayed } = await withIdempotency({
      actor,
      endpoint: "life:events:create",
      key: input.idempotencyKey ?? idempotencyKey,
      body: input,
      resourceType: "event",
      load: async (id) => {
        const row = await findEvent(prisma, actor, id, true);
        return row ? { event: serializeEvent(row), deduplicated: false } : null;
      },
      create: async (tx) => {
        const existing = await existingByKey(tx);
        if (existing) return { id: existing.id, value: { event: serializeEvent(existing), deduplicated: true } };
        const event = await insertEvent(tx, actor, input);
        return { id: event.id, value: { event: serializeEvent(event), deduplicated: false } };
      },
    });
    return { event: value.event, created: !replayed && !value.deduplicated, deduplicated: value.deduplicated, replayed };
  } catch (error) {
    const raced = isUnique(error) ? await existingByKey(prisma) : null;
    if (raced) return { event: serializeEvent(raced), created: false, deduplicated: true, replayed: false };
    throw error;
  }
}

async function applyEventPatch(tx: Tx, actor: LifeActor, id: string, patch: EventPatchInput) {
  const { threadIds, domainIds, expectedVersion: _v, propose: _p, reason: _r, ...fields } = patch;
  await assertOwnedRefs(tx, actor, { threadIds, domainIds });
  const current = requireFound(await tx.lifeEvent.findFirst({ where: { id, userId: actor.userId } }), "Event");
  const endDate = fields.endDate === undefined ? current.endDate : fields.endDate;
  const startDate = fields.startDate ?? current.startDate;
  if (endDate && endDate < startDate) throw validationError("endDate must not be before startDate");
  // A new start date re-derives the timeframe unless the patch sets one itself.
  const timeframe =
    fields.timeframe ?? (fields.startDate && fields.startDate.getTime() !== current.startDate.getTime() ? timeframeFor(fields.startDate) : undefined);
  if (threadIds) {
    // Replacing links only touches links the actor can see.
    await tx.lifeEventThread.deleteMany({ where: { eventId: id, thread: { visibility: { in: readableVisibilities(actor) } } } });
    if (threadIds.length) {
      await tx.lifeEventThread.createMany({
        data: [...new Set(threadIds)].map((threadId) => ({ eventId: id, threadId })),
        skipDuplicates: true,
      });
    }
  }
  if (domainIds) {
    await tx.lifeEventDomain.deleteMany({ where: { eventId: id } });
    if (domainIds.length) await tx.lifeEventDomain.createMany({ data: [...new Set(domainIds)].map((domainId) => ({ eventId: id, domainId })) });
  }
  const updated = await tx.lifeEvent.update({
    where: { id },
    data: {
      ...definedOnly(fields),
      ...(timeframe ? { timeframe } : {}),
      ...(fields.mediaLinks ? { mediaLinks: fields.mediaLinks } : {}),
      version: { increment: 1 },
    },
    include: eventInclude(actor),
  });
  await recordChange(tx, actor, "event", id, "updated", changedFields(patch));
  return serializeEvent(updated);
}

export { applyEventPatch };

export async function updateEvent(actor: LifeActor, id: string, patch: EventPatchInput) {
  return transaction(async (tx) => {
    const current = requireFound(await findEvent(tx, actor, id), "Event");
    assertVersion(current, patch.expectedVersion);
    assertAgentLeavesVisibility(actor, patch, "an event");
    const decision = await decidePatch({
      tx,
      actor,
      fields: changedFields(patch),
      ownUnconfirmed: isOwnUnconfirmedClaim(actor, current, current.confirmation === "proposed"),
      forcePropose: patch.propose,
    });
    if (decision === "propose") {
      const { expectedVersion: _v, propose: _p, reason, ...proposed } = patch;
      return { applied: false as const, proposal: await fileProposal(tx, actor, "event", id, proposed, reason, current.version) };
    }
    return { applied: true as const, event: await applyEventPatch(tx, actor, id, patch) };
  });
}

export async function deleteEvent(actor: LifeActor, id: string) {
  return transaction(async (tx) => {
    const current = requireFound(await findEvent(tx, actor, id), "Event");
    assertAgentMayDelete(actor, current, current.confirmation === "proposed");
    await tx.lifeEvent.delete({ where: { id } });
    await purgeAudit(tx, actor.userId, "event", [id]);
    return { id, deleted: true };
  });
}

/* ------------------------------------------------------------- reflections */

const reflectionInclude = { thread: { select: { visibility: true } } } satisfies Prisma.LifeReflectionInclude;
type ReflectionRow = Prisma.LifeReflectionGetPayload<{ include: typeof reflectionInclude }>;

/** threadId is null for a token that cannot see the reflection's thread. */
export function serializeReflection(reflection: ReflectionRow, actor: LifeActor) {
  return {
    id: reflection.id,
    body: reflection.body,
    kind: reflection.kind,
    /** "user": the person's own words. "agent": an interpretation, never a fact. */
    authorType: reflection.authorType,
    status: reflection.status,
    threadId: visibleThreadId(actor, reflection),
    domainId: reflection.domainId,
    periodStart: reflection.periodStart,
    periodEnd: reflection.periodEnd,
    important: reflection.important,
    visibility: reflection.visibility,
    supersedesId: reflection.supersedesId,
    reviewedAt: reflection.reviewedAt,
    externalId: reflection.externalId,
    version: reflection.version,
    source: { type: reflection.sourceType, label: reflection.sourceLabel },
    createdAt: reflection.createdAt,
    updatedAt: reflection.updatedAt,
  };
}

export async function listReflections(
  actor: LifeActor,
  filters: { threadId?: string; domainId?: string; authorType?: string; status?: string; from?: Date; to?: Date },
  page: PageParams,
) {
  await assertThreadVisible(actor, filters.threadId);
  const rows = await prisma.lifeReflection.findMany({
    where: {
      userId: actor.userId,
      visibility: { in: readableVisibilities(actor) },
      status: filters.status ?? "active",
      ...(filters.threadId ? { threadId: filters.threadId } : {}),
      ...(filters.domainId ? { domainId: filters.domainId } : {}),
      ...(filters.authorType ? { authorType: filters.authorType } : {}),
      ...dateRangeWhere("createdAt", filters.from, filters.to),
    },
    include: reflectionInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...pageArgs(page),
  });
  const { items, nextCursor } = toPage(rows, page);
  return { items: items.map((row) => serializeReflection(row, actor)), nextCursor };
}

async function findReflection(tx: Tx | typeof prisma, actor: LifeActor, id: string, bypass = false) {
  return tx.lifeReflection.findFirst({
    where: { id, userId: actor.userId, ...(bypass ? {} : { visibility: { in: readableVisibilities(actor) } }) },
    include: reflectionInclude,
  });
}

export async function getReflection(actor: LifeActor, id: string) {
  return serializeReflection(requireFound(await findReflection(prisma, actor, id), "Reflection"), actor);
}

export async function insertReflection(tx: Tx, actor: LifeActor, input: ReflectionCreateInput) {
  await assertOwnedRefs(tx, actor, {
    threadIds: input.threadId ? [input.threadId] : undefined,
    domainIds: input.domainId ? [input.domainId] : undefined,
  });
  const reflection = await tx.lifeReflection.create({
    data: {
      userId: actor.userId,
      body: input.body,
      kind: input.kind ?? "observation",
      authorType: isHuman(actor) ? "user" : "agent",
      threadId: input.threadId ?? null,
      domainId: input.domainId ?? null,
      periodStart: input.periodStart ?? null,
      periodEnd: input.periodEnd ?? null,
      important: isHuman(actor) ? (input.important ?? false) : false,
      visibility: input.visibility ?? "standard",
      externalId: input.externalId ?? null,
      ...provenance(actor, input.sourceLabel),
    },
    include: reflectionInclude,
  });
  if (isHuman(actor) && input.threadId) await bumpMeaningful(tx, actor.userId, [input.threadId], reflection.createdAt);
  await recordChange(tx, actor, "reflection", reflection.id, "created");
  return reflection;
}

async function createReflectionInner(actor: LifeActor, input: ReflectionCreateInput, idempotencyKey?: string) {
  // Idempotency first: a retry replays, and a reused key with a different body is a 409.
  const { value, replayed } = await withIdempotency({
    actor,
    endpoint: "life:reflections:create",
    key: input.idempotencyKey ?? idempotencyKey,
    body: input,
    resourceType: "reflection",
    load: async (id) => {
      const row = await findReflection(prisma, actor, id, true);
      return row ? { reflection: serializeReflection(row, actor), deduplicated: false } : null;
    },
    create: async (tx) => {
      if (input.externalId) {
        const existing = await tx.lifeReflection.findUnique({
          where: { userId_externalId: { userId: actor.userId, externalId: input.externalId } },
          include: reflectionInclude,
        });
        if (existing) {
          assertDedupeTargetReadable(actor, existing);
          return { id: existing.id, value: { reflection: serializeReflection(existing, actor), deduplicated: true } };
        }
      }
      const reflection = await insertReflection(tx, actor, input);
      return { id: reflection.id, value: { reflection: serializeReflection(reflection, actor), deduplicated: false } };
    },
  });
  return { reflection: value.reflection, created: !replayed && !value.deduplicated, deduplicated: value.deduplicated, replayed };
}

/** Two simultaneous posts with one externalId yield one reflection. */
export async function createReflection(actor: LifeActor, input: ReflectionCreateInput, idempotencyKey?: string) {
  try {
    return await createReflectionInner(actor, input, idempotencyKey);
  } catch (error) {
    if (!isUnique(error) || !input.externalId) throw error;
    const existing = await prisma.lifeReflection.findUnique({
      where: { userId_externalId: { userId: actor.userId, externalId: input.externalId } },
      include: reflectionInclude,
    });
    if (!existing) throw error;
    assertDedupeTargetReadable(actor, existing);
    return { reflection: serializeReflection(existing, actor), created: false, deduplicated: true, replayed: false };
  }
}

/** The person's own words are never edited by an agent; an agent may revise its own interpretation. */
export async function updateReflection(actor: LifeActor, id: string, patch: ReflectionPatchInput) {
  return transaction(async (tx) => {
    const current = requireFound(await findReflection(tx, actor, id), "Reflection");
    assertVersion(current, patch.expectedVersion);
    if (!isHuman(actor)) {
      if (current.authorType === "user") throw forbidden("Agents cannot edit the person's own reflections");
      if (current.sourceTokenId !== actor.tokenId) throw forbidden("Agents can only revise their own interpretations");
      if (patch.important !== undefined) throw forbidden("Only you can change importance");
    }
    assertAgentLeavesVisibility(actor, patch, "a reflection");
    await assertOwnedRefs(tx, actor, {
      threadIds: patch.threadId ? [patch.threadId] : undefined,
      domainIds: patch.domainId ? [patch.domainId] : undefined,
    });
    const { expectedVersion: _v, ...fields } = patch;
    const updated = await tx.lifeReflection.update({
      where: { id },
      data: { ...definedOnly(fields), version: { increment: 1 } },
      include: reflectionInclude,
    });
    await recordChange(tx, actor, "reflection", id, "updated", changedFields(patch));
    return serializeReflection(updated, actor);
  });
}

/**
 * The person dismisses an agent's interpretation, or corrects it: the correction is saved
 * as the person's own reflection and the interpretation is marked superseded.
 */
export async function resolveReflection(actor: LifeActor, id: string, action: "dismiss" | "correct" | "confirm", correction?: string | null) {
  requireHuman(actor, "Only you can confirm, correct or dismiss an interpretation");
  return transaction(async (tx) => {
    const current = requireFound(await findReflection(tx, actor, id), "Reflection");
    if (action === "dismiss") {
      const updated = await tx.lifeReflection.update({
        where: { id },
        data: { status: "dismissed", version: { increment: 1 } },
        include: reflectionInclude,
      });
      await recordChange(tx, actor, "reflection", id, "dismissed", ["status"]);
      return { reflection: serializeReflection(updated, actor) };
    }
    if (action === "confirm") {
      // The person keeps the interpretation. It stays attributed to the agent.
      const updated = await tx.lifeReflection.update({
        where: { id },
        data: { reviewedAt: new Date(), version: { increment: 1 } },
        include: reflectionInclude,
      });
      await recordChange(tx, actor, "reflection", id, "reviewed", ["reviewedAt"]);
      return { reflection: serializeReflection(updated, actor) };
    }
    if (!correction) throw validationError("A correction needs your own words");
    const replacement = await tx.lifeReflection.create({
      data: {
        userId: actor.userId,
        body: correction,
        kind: current.kind,
        authorType: "user",
        threadId: current.threadId,
        domainId: current.domainId,
        periodStart: current.periodStart,
        periodEnd: current.periodEnd,
        visibility: current.visibility,
        supersedesId: current.id,
        reviewedAt: new Date(),
      },
      include: reflectionInclude,
    });
    await tx.lifeReflection.update({ where: { id }, data: { status: "superseded", version: { increment: 1 } } });
    await recordChange(tx, actor, "reflection", id, "superseded", ["status"]);
    await recordChange(tx, actor, "reflection", replacement.id, "created");
    return { reflection: serializeReflection(replacement, actor) };
  });
}

export async function deleteReflection(actor: LifeActor, id: string) {
  return transaction(async (tx) => {
    const current = requireFound(await findReflection(tx, actor, id), "Reflection");
    if (!isHuman(actor) && (current.authorType === "user" || current.sourceTokenId !== actor.tokenId)) {
      throw forbidden("Agents can only delete their own interpretations");
    }
    await tx.lifeReflection.updateMany({ where: { userId: actor.userId, supersedesId: id }, data: { supersedesId: null } });
    await tx.lifeReflection.delete({ where: { id } });
    await purgeAudit(tx, actor.userId, "reflection", [id]);
    return { id, deleted: true };
  });
}

/* ----------------------------------------------------------------- reviews */

type ReviewRow = Awaited<ReturnType<typeof prisma.lifeReview.findFirstOrThrow>>;

export function serializeReview(review: ReviewRow) {
  return {
    id: review.id,
    period: review.period,
    periodStart: review.periodStart,
    periodEnd: review.periodEnd,
    title: review.title,
    body: review.body,
    answers: review.answers,
    authorType: review.authorType,
    visibility: review.visibility,
    version: review.version,
    source: { type: review.sourceType, label: review.sourceLabel },
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

export async function listReviews(
  actor: LifeActor,
  filters: { period?: string; from?: Date; to?: Date },
  page: PageParams,
) {
  const rows = await prisma.lifeReview.findMany({
    where: {
      userId: actor.userId,
      visibility: { in: readableVisibilities(actor) },
      ...(filters.period ? { period: filters.period } : {}),
      ...(filters.from || filters.to
        ? { periodStart: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lt: filters.to } : {}) } }
        : {}),
    },
    orderBy: [{ periodStart: "desc" }, { id: "desc" }],
    ...pageArgs(page),
  });
  const { items, nextCursor } = toPage(rows, page);
  return { items: items.map(serializeReview), nextCursor };
}

export async function getReview(actor: LifeActor, id: string) {
  return serializeReview(
    requireFound(
      await prisma.lifeReview.findFirst({ where: { id, userId: actor.userId, visibility: { in: readableVisibilities(actor) } } }),
      "Review",
    ),
  );
}

export async function createReview(
  actor: LifeActor,
  input: ReviewCreateInput & { periodEnd: Date },
  idempotencyKey?: string,
) {
  if (!actor.canWriteReviews) throw forbidden("Saving a review needs the life:reviews scope");
  if (input.periodEnd <= input.periodStart) throw validationError("periodEnd must be after periodStart");
  const { value, replayed } = await withIdempotency({
    actor,
    endpoint: "life:reviews:create",
    key: input.idempotencyKey ?? idempotencyKey,
    body: input,
    resourceType: "review",
    load: async (id) => {
      const row = await prisma.lifeReview.findFirst({ where: { id, userId: actor.userId } });
      return row ? serializeReview(row) : null;
    },
    create: async (tx) => {
      const review = await tx.lifeReview.create({
        data: {
          userId: actor.userId,
          period: input.period,
          periodStart: input.periodStart,
          periodEnd: input.periodEnd,
          title: input.title ?? null,
          body: input.body,
          answers: input.answers ?? {},
          authorType: isHuman(actor) ? "user" : "agent",
          visibility: input.visibility ?? "standard",
          ...provenance(actor, input.sourceLabel),
        },
      });
      await recordChange(tx, actor, "review", review.id, "created");
      return { id: review.id, value: serializeReview(review) };
    },
  });
  return { review: value, created: !replayed, replayed };
}

export async function updateReview(
  actor: LifeActor,
  id: string,
  patch: { title?: string | null; body?: string; answers?: Record<string, string>; visibility?: string; expectedVersion?: number },
) {
  return transaction(async (tx) => {
    // A review the actor cannot see is not found, never forbidden.
    const current = requireFound(await tx.lifeReview.findFirst({ where: { id, userId: actor.userId, ...visibilityFilter(actor) } }), "Review");
    assertVersion(current, patch.expectedVersion);
    if (!isHuman(actor) && (current.authorType === "user" || current.sourceTokenId !== actor.tokenId)) {
      throw forbidden("Agents can only revise reviews they wrote");
    }
    assertAgentLeavesVisibility(actor, patch, "a review");
    const { expectedVersion: _v, ...fields } = patch;
    const updated = await tx.lifeReview.update({ where: { id }, data: { ...definedOnly(fields), version: { increment: 1 } } });
    await recordChange(tx, actor, "review", id, "updated", changedFields(patch));
    return serializeReview(updated);
  });
}

export async function deleteReview(actor: LifeActor, id: string) {
  return transaction(async (tx) => {
    const current = requireFound(await tx.lifeReview.findFirst({ where: { id, userId: actor.userId, ...visibilityFilter(actor) } }), "Review");
    assertAgentMayDelete(actor, current, current.authorType === "agent" && current.sourceTokenId === actor.tokenId);
    await tx.lifeReview.delete({ where: { id } });
    await purgeAudit(tx, actor.userId, "review", [id]);
    return { id, deleted: true };
  });
}
