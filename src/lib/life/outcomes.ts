import { prisma } from "@/lib/prisma";
import { forbidden, validationError } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { isHuman, provenance, readableVisibilities, requireHuman, visibilityFilter } from "@/lib/life/actor";
import type { OutcomeStatus } from "@/lib/life/constants";
import {
  assertAgentLeavesVisibility,
  assertAgentMayDelete,
  assertDedupeTargetReadable,
  assertThreadVisible,
  bumpMeaningful,
  dateRangeWhere,
  isOwnUnconfirmedClaim,
  pageArgs,
  toPage,
  visibleLinks,
  type PageParams,
} from "@/lib/life/common";
import {
  assertOwnedRefs,
  assertVersion,
  changedFields,
  definedOnly,
  normalizeTitle,
  purgeAudit,
  recordChange,
  requireFound,
  transaction,
  withIdempotency,
  type Tx,
} from "@/lib/life/db";
import { decidePatch, fileProposal } from "@/lib/life/proposals";
import type { EvidenceCreateInput, EvidencePostInput, OutcomeCreateInput, OutcomePatchInput } from "@/lib/life/validation";
import type { Prisma } from "@/generated/prisma/client";

/** Linked thread and activity ids leave out records the actor cannot see. */
function outcomeInclude(actor: LifeActor) {
  const links = visibleLinks(actor);
  return {
    threads: links.threads,
    domains: links.domains,
    activities: links.activities,
    evidence: { orderBy: { capturedAt: "desc" } },
  } satisfies Prisma.LifeOutcomeInclude;
}

type OutcomeRow = Prisma.LifeOutcomeGetPayload<{ include: ReturnType<typeof outcomeInclude> }>;

const UNCONFIRMED: OutcomeStatus[] = ["planned", "reported"];

export function serializeEvidence(item: OutcomeRow["evidence"][number]) {
  return {
    id: item.id,
    outcomeId: item.outcomeId,
    goalId: item.goalId,
    kind: item.kind,
    title: item.title,
    url: item.url,
    description: item.description,
    capturedAt: item.capturedAt,
    source: { type: item.sourceType, label: item.sourceLabel },
    createdAt: item.createdAt,
  };
}

export function serializeOutcome(outcome: OutcomeRow) {
  return {
    id: outcome.id,
    title: outcome.title,
    description: outcome.description,
    category: outcome.category,
    occurredAt: outcome.occurredAt,
    occurredEndAt: outcome.occurredEndAt,
    datePrecision: outcome.datePrecision,
    significance: outcome.significance,
    reflection: outcome.reflection,
    status: outcome.status,
    contribution: outcome.contribution,
    impact:
      outcome.impactValue === null && !outcome.impactKind
        ? null
        : {
            kind: outcome.impactKind,
            value: outcome.impactValue,
            unit: outcome.impactUnit,
            isEstimate: outcome.impactIsEstimate,
            isProjected: outcome.impactIsProjected,
          },
    visibility: outcome.visibility,
    threadIds: outcome.threads.map((link) => link.threadId),
    domainIds: outcome.domains.map((link) => link.domainId),
    activityIds: outcome.activities.map((link) => link.activityId),
    evidence: outcome.evidence.map(serializeEvidence),
    externalId: outcome.externalId,
    dedupeKey: outcome.dedupeKey,
    corroborations: outcome.corroborations,
    confirmedAt: outcome.confirmedAt,
    version: outcome.version,
    source: { type: outcome.sourceType, label: outcome.sourceLabel },
    createdAt: outcome.createdAt,
    updatedAt: outcome.updatedAt,
  };
}

export type OutcomeView = ReturnType<typeof serializeOutcome>;

function visibleWhere(actor: LifeActor, id: string): Prisma.LifeOutcomeWhereInput {
  return { id, userId: actor.userId, visibility: { in: readableVisibilities(actor) } };
}

export async function listOutcomes(
  actor: LifeActor,
  filters: {
    status?: string[];
    category?: string;
    threadId?: string;
    domainId?: string;
    contribution?: string;
    from?: Date;
    to?: Date;
    q?: string;
  },
  page: PageParams,
) {
  await assertThreadVisible(actor, filters.threadId);
  const where: Prisma.LifeOutcomeWhereInput = {
    userId: actor.userId,
    visibility: { in: readableVisibilities(actor) },
    status: filters.status?.length ? { in: filters.status } : { not: "dismissed" },
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.contribution ? { contribution: filters.contribution } : {}),
    ...(filters.threadId ? { threads: { some: { threadId: filters.threadId } } } : {}),
    ...(filters.domainId ? { domains: { some: { domainId: filters.domainId } } } : {}),
    ...(filters.q ? { title: { contains: filters.q, mode: "insensitive" } } : {}),
    ...dateRangeWhere("occurredAt", filters.from, filters.to),
  };
  const rows = await prisma.lifeOutcome.findMany({
    where,
    include: outcomeInclude(actor),
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    ...pageArgs(page),
  });
  const { items, nextCursor } = toPage(rows, page);
  return { items: items.map(serializeOutcome), nextCursor };
}

export async function getOutcome(actor: LifeActor, id: string) {
  return serializeOutcome(
    requireFound(await prisma.lifeOutcome.findFirst({ where: visibleWhere(actor, id), include: outcomeInclude(actor) }), "Outcome"),
  );
}

async function loadOutcome(tx: Tx | typeof prisma, actor: LifeActor, id: string) {
  const outcome = await tx.lifeOutcome.findFirst({ where: { id, userId: actor.userId }, include: outcomeInclude(actor) });
  return outcome ? serializeOutcome(outcome) : null;
}

/**
 * Agents report; only the person confirms or verifies. An agent asking for "confirmed"
 * or "verified" is stored as "reported" and appears in the person's review queue.
 */
export function initialOutcomeStatus(actor: LifeActor, requested?: OutcomeStatus): OutcomeStatus {
  if (isHuman(actor)) return requested === "verified" ? "confirmed" : (requested ?? "confirmed");
  if (requested === "planned") return "planned";
  return "reported";
}

/** Same-titled outcomes within a week of each other, which a person may want to merge. */
export async function findPossibleDuplicates(
  tx: Tx | typeof prisma,
  actor: LifeActor,
  title: string,
  occurredAt: Date,
  excludeId?: string,
) {
  const week = 7 * 86_400_000;
  const candidates = await tx.lifeOutcome.findMany({
    where: {
      userId: actor.userId,
      // Never point an agent at a record it may not read.
      visibility: { in: readableVisibilities(actor) },
      status: { not: "dismissed" },
      occurredAt: { gte: new Date(occurredAt.getTime() - week), lte: new Date(occurredAt.getTime() + week) },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true, title: true, occurredAt: true, status: true },
    take: 200,
  });
  const normalized = normalizeTitle(title);
  return candidates.filter((candidate) => normalizeTitle(candidate.title) === normalized);
}

/**
 * The one place evidence rows are built, so the rule holds for every path (single
 * evidence, outcome creation, corroboration and batch): only the person can record their
 * own confirmation as evidence.
 */
function evidenceData(actor: LifeActor, userId: string, item: EvidenceCreateInput) {
  if (item.kind === "user_confirmation" && !isHuman(actor)) {
    throw forbidden("Only the person can record their own confirmation as evidence");
  }
  return {
    userId,
    kind: item.kind ?? (item.url ? "url" : "other"),
    title: item.title ?? null,
    url: item.url ?? null,
    description: item.description ?? null,
    capturedAt: item.capturedAt ?? new Date(),
    ...provenance(actor, item.sourceLabel),
  };
}

export type OutcomeWriteResult = {
  outcome: OutcomeView;
  created: boolean;
  deduplicated: boolean;
  replayed: boolean;
  possibleDuplicates: { id: string; title: string; occurredAt: Date; status: string }[];
};

/** Inserts an outcome inside an existing transaction. Used by the endpoint and by batch ingestion. */
export async function insertOutcome(tx: Tx, actor: LifeActor, input: OutcomeCreateInput) {
  await assertOwnedRefs(tx, actor, {
    threadIds: input.threadIds,
    domainIds: input.domainIds,
    activityIds: input.activityIds,
  });
  if (input.occurredEndAt && input.occurredEndAt < input.occurredAt) {
    throw validationError("occurredEndAt must not be before occurredAt");
  }
  const status = initialOutcomeStatus(actor, input.status);
  const outcome = await tx.lifeOutcome.create({
    data: {
      userId: actor.userId,
      title: input.title,
      description: input.description ?? null,
      category: input.category ?? "personal_milestone",
      occurredAt: input.occurredAt,
      occurredEndAt: input.occurredEndAt ?? null,
      datePrecision: input.datePrecision ?? "day",
      significance: input.significance ?? null,
      reflection: input.reflection ?? null,
      status,
      // An agent that does not say who did the work does not guess: "unknown".
      contribution: input.contribution ?? (isHuman(actor) ? "human" : "unknown"),
      impactValue: input.impactValue ?? null,
      impactUnit: input.impactUnit ?? null,
      impactKind: input.impactKind ?? null,
      impactIsEstimate: input.impactIsEstimate ?? false,
      impactIsProjected: input.impactIsProjected ?? false,
      visibility: input.visibility ?? "standard",
      externalId: input.externalId ?? null,
      dedupeKey: input.dedupeKey ?? null,
      confirmedAt: status === "confirmed" ? new Date() : null,
      ...provenance(actor, input.sourceLabel),
      threads: input.threadIds?.length
        ? { create: [...new Set(input.threadIds)].map((threadId) => ({ threadId })) }
        : undefined,
      domains: input.domainIds?.length
        ? { create: [...new Set(input.domainIds)].map((domainId) => ({ domainId })) }
        : undefined,
      activities: input.activityIds?.length
        ? { create: [...new Set(input.activityIds)].map((activityId) => ({ activityId })) }
        : undefined,
      evidence: input.evidence?.length
        ? { create: input.evidence.map((item) => evidenceData(actor, actor.userId, item)) }
        : undefined,
    },
    include: outcomeInclude(actor),
  });
  if (status === "confirmed") await bumpMeaningful(tx, actor.userId, input.threadIds, input.occurredAt);
  await recordChange(tx, actor, "outcome", outcome.id, "created");
  return outcome;
}

/**
 * A second report of the same outcome (same dedupeKey) does not create a copy. It adds
 * a corroboration, attaches any new evidence links, and returns the existing record.
 */
export async function corroborateOutcome(tx: Tx, actor: LifeActor, existingId: string, input: OutcomeCreateInput) {
  const existing = requireFound(await loadOutcome(tx, actor, existingId), "Outcome");
  const knownUrls = new Set(existing.evidence.map((item) => item.url).filter(Boolean));
  const fresh = (input.evidence ?? []).filter((item) => !item.url || !knownUrls.has(item.url));
  if (fresh.length) {
    await tx.lifeEvidence.createMany({
      data: fresh.map((item) => ({ ...evidenceData(actor, actor.userId, item), outcomeId: existingId })),
    });
  }
  await tx.lifeOutcome.update({ where: { id: existingId }, data: { corroborations: { increment: 1 } } });
  await recordChange(tx, actor, "outcome", existingId, "corroborated", fresh.length ? ["evidence"] : []);
  return requireFound(await loadOutcome(tx, actor, existingId), "Outcome");
}

export async function createOutcome(
  actor: LifeActor,
  input: OutcomeCreateInput,
  idempotencyKey?: string,
): Promise<OutcomeWriteResult> {
  const corroborateExisting = async (tx: Tx) => {
    if (!input.dedupeKey) return null;
    const existing = await tx.lifeOutcome.findUnique({
      where: { userId_dedupeKey: { userId: actor.userId, dedupeKey: input.dedupeKey } },
      select: { id: true, visibility: true },
    });
    if (!existing) return null;
    assertDedupeTargetReadable(actor, existing);
    return corroborateOutcome(tx, actor, existing.id, input);
  };

  try {
    // The idempotency check runs first: a retried request replays its original result
    // instead of counting as a second corroboration.
    const { value, replayed } = await withIdempotency({
      actor,
      endpoint: "life:outcomes:create",
      key: input.idempotencyKey ?? idempotencyKey,
      body: input,
      resourceType: "outcome",
      load: async (id) => {
        const outcome = await loadOutcome(prisma, actor, id);
        return outcome ? { outcome, deduplicated: false } : null;
      },
      create: async (tx) => {
        const corroborated = await corroborateExisting(tx);
        if (corroborated) return { id: corroborated.id, value: { outcome: corroborated, deduplicated: true } };
        const outcome = await insertOutcome(tx, actor, input);
        return { id: outcome.id, value: { outcome: serializeOutcome(outcome), deduplicated: false } };
      },
    });
    const possibleDuplicates =
      replayed || value.deduplicated
        ? []
        : await findPossibleDuplicates(prisma, actor, value.outcome.title, new Date(value.outcome.occurredAt), value.outcome.id);
    return {
      outcome: value.outcome,
      created: !replayed && !value.deduplicated,
      deduplicated: value.deduplicated,
      replayed,
      possibleDuplicates,
    };
  } catch (error) {
    // Two agents reporting the same dedupeKey at the same moment: the loser corroborates.
    if (input.dedupeKey && typeof error === "object" && error && "code" in error && error.code === "P2002") {
      const outcome = await transaction(corroborateExisting);
      if (outcome) return { outcome, created: false, deduplicated: true, replayed: false, possibleDuplicates: [] };
    }
    throw error;
  }
}

async function applyOutcomePatch(tx: Tx, actor: LifeActor, current: { id: string; status: string; confirmedAt: Date | null }, patch: OutcomePatchInput) {
  const { threadIds, domainIds, activityIds, expectedVersion: _v, propose: _p, reason: _r, ...fields } = patch;
  await assertOwnedRefs(tx, actor, { threadIds, domainIds, activityIds });
  if (fields.status === "verified") {
    const evidence = await tx.lifeEvidence.count({ where: { outcomeId: current.id } });
    if (!evidence) throw validationError("Add evidence before marking an outcome verified");
  }
  // Replacing links only touches links the actor can see: a token never removes, or
  // learns of, a link to a thread or activity hidden from it.
  const visibility = { in: readableVisibilities(actor) };
  if (threadIds) {
    await tx.lifeOutcomeThread.deleteMany({ where: { outcomeId: current.id, thread: { visibility } } });
    if (threadIds.length) {
      await tx.lifeOutcomeThread.createMany({ data: [...new Set(threadIds)].map((threadId) => ({ outcomeId: current.id, threadId })) });
    }
  }
  if (domainIds) {
    await tx.lifeOutcomeDomain.deleteMany({ where: { outcomeId: current.id } });
    if (domainIds.length) {
      await tx.lifeOutcomeDomain.createMany({ data: [...new Set(domainIds)].map((domainId) => ({ outcomeId: current.id, domainId })) });
    }
  }
  if (activityIds) {
    await tx.lifeActivityOutcome.deleteMany({ where: { outcomeId: current.id, activity: { visibility } } });
    if (activityIds.length) {
      await tx.lifeActivityOutcome.createMany({ data: [...new Set(activityIds)].map((activityId) => ({ outcomeId: current.id, activityId })) });
    }
  }
  const becameConfirmed = (fields.status === "confirmed" || fields.status === "verified") && !current.confirmedAt;
  const updated = await tx.lifeOutcome.update({
    where: { id: current.id },
    data: { ...definedOnly(fields), ...(becameConfirmed ? { confirmedAt: new Date() } : {}), version: { increment: 1 } },
    include: outcomeInclude(actor),
  });
  if (updated.status === "confirmed" || updated.status === "verified") {
    const linked = await tx.lifeOutcomeThread.findMany({ where: { outcomeId: current.id }, select: { threadId: true } });
    await bumpMeaningful(tx, actor.userId, linked.map((link) => link.threadId), updated.occurredAt);
  }
  const action = fields.status && fields.status !== current.status ? `status:${fields.status}` : "updated";
  await recordChange(tx, actor, "outcome", current.id, action, changedFields(patch));
  return serializeOutcome(updated);
}

export { applyOutcomePatch };

export async function updateOutcome(actor: LifeActor, id: string, patch: OutcomePatchInput) {
  return transaction(async (tx) => {
    const current = requireFound(await tx.lifeOutcome.findFirst({ where: visibleWhere(actor, id) }), "Outcome");
    assertVersion(current, patch.expectedVersion);
    assertAgentLeavesVisibility(actor, patch, "an outcome");
    if (!isHuman(actor) && patch.status !== undefined && patch.status !== current.status) {
      if (patch.status === "confirmed" || patch.status === "verified") {
        throw forbidden("Only the person can confirm or verify an outcome");
      }
      if (patch.status === "dismissed") throw forbidden("Only the person can dismiss an outcome");
      if (current.confirmedAt) {
        throw forbidden("The person confirmed this outcome; an agent cannot move it back to planned or reported");
      }
    }
    const decision = await decidePatch({
      tx,
      actor,
      fields: changedFields(patch),
      ownUnconfirmed: isOwnUnconfirmedClaim(actor, current, UNCONFIRMED.includes(current.status as OutcomeStatus)),
      forcePropose: patch.propose,
    });
    if (decision === "propose") {
      const { expectedVersion: _v, propose: _p, reason, ...proposed } = patch;
      return { applied: false as const, proposal: await fileProposal(tx, actor, "outcome", id, proposed, reason, current.version) };
    }
    return { applied: true as const, outcome: await applyOutcomePatch(tx, actor, current, patch) };
  });
}

export async function deleteOutcome(actor: LifeActor, id: string) {
  return transaction(async (tx) => {
    const current = requireFound(await tx.lifeOutcome.findFirst({ where: visibleWhere(actor, id) }), "Outcome");
    assertAgentMayDelete(actor, current, UNCONFIRMED.includes(current.status as OutcomeStatus));
    const evidence = await tx.lifeEvidence.findMany({ where: { outcomeId: id }, select: { id: true } });
    await tx.lifeOutcome.delete({ where: { id } });
    await purgeAudit(tx, actor.userId, "outcome", [id]);
    await purgeAudit(tx, actor.userId, "evidence", evidence.map((item) => item.id));
    return { id, deleted: true };
  });
}

/** The person confirms that an outcome happened; "verify" also requires evidence. */
export async function confirmOutcome(actor: LifeActor, id: string, mode: "confirm" | "verify" | "dismiss") {
  requireHuman(actor, "Only the person can confirm, verify or dismiss an outcome");
  const status: OutcomeStatus = mode === "confirm" ? "confirmed" : mode === "verify" ? "verified" : "dismissed";
  return transaction(async (tx) => {
    const current = requireFound(await tx.lifeOutcome.findFirst({ where: { id, userId: actor.userId } }), "Outcome");
    return applyOutcomePatch(tx, actor, current, { status });
  });
}

async function insertEvidence(tx: Tx, actor: LifeActor, target: { outcomeId?: string; goalId?: string }, input: EvidenceCreateInput) {
  if (target.outcomeId) {
    requireFound(await tx.lifeOutcome.findFirst({ where: visibleWhere(actor, target.outcomeId), select: { id: true } }), "Outcome");
  }
  if (target.goalId) {
    requireFound(
      await tx.lifeGoal.findFirst({
        where: { id: target.goalId, userId: actor.userId, thread: visibilityFilter(actor) },
        select: { id: true },
      }),
      "Goal",
    );
  }
  const item = await tx.lifeEvidence.create({
    data: { ...evidenceData(actor, actor.userId, input), outcomeId: target.outcomeId ?? null, goalId: target.goalId ?? null },
  });
  await recordChange(tx, actor, "evidence", item.id, "created");
  if (target.outcomeId) {
    await tx.lifeOutcome.update({ where: { id: target.outcomeId }, data: { version: { increment: 1 } } });
    await recordChange(tx, actor, "outcome", target.outcomeId, "evidence_added", ["evidence"]);
  }
  return serializeEvidence(item);
}

/** Evidence visible to the actor: through an outcome it can read or a goal on a thread it can read. */
function visibleEvidenceWhere(actor: LifeActor, id: string): Prisma.LifeEvidenceWhereInput {
  const visibility = { in: readableVisibilities(actor) };
  return { id, userId: actor.userId, OR: [{ outcome: { visibility } }, { goal: { thread: { visibility } } }] };
}

/** POST /outcomes/:id/evidence and /goals/:id/evidence: retry-safe with an idempotency key. */
export async function postEvidence(
  actor: LifeActor,
  target: { outcomeId?: string; goalId?: string },
  input: EvidencePostInput,
  idempotencyKey?: string,
) {
  const { idempotencyKey: bodyKey, ...evidence } = input;
  const targetKey = target.outcomeId ? `outcome:${target.outcomeId}` : `goal:${target.goalId}`;
  const { value, replayed } = await withIdempotency({
    actor,
    endpoint: `life:evidence:create:${targetKey}`,
    key: bodyKey ?? idempotencyKey,
    body: evidence,
    resourceType: "evidence",
    load: async (id) => {
      const row = await prisma.lifeEvidence.findFirst({ where: visibleEvidenceWhere(actor, id) });
      return row ? serializeEvidence(row) : null;
    },
    create: async (tx) => {
      const item = await insertEvidence(tx, actor, target, evidence);
      return { id: item.id, value: item };
    },
  });
  return { evidence: value, created: !replayed, replayed };
}

/** Adds evidence from the web app (no idempotency key). */
export async function addEvidence(actor: LifeActor, target: { outcomeId?: string; goalId?: string }, input: EvidenceCreateInput) {
  return transaction((tx) => insertEvidence(tx, actor, target, input));
}

export async function deleteEvidence(actor: LifeActor, id: string) {
  return transaction(async (tx) => {
    // Evidence on an outcome or goal the actor cannot see is not found, never forbidden.
    const item = requireFound(await tx.lifeEvidence.findFirst({ where: visibleEvidenceWhere(actor, id) }), "Evidence");
    if (!isHuman(actor) && item.sourceTokenId !== actor.tokenId) {
      throw forbidden("Agents can only remove evidence they added");
    }
    await tx.lifeEvidence.delete({ where: { id } });
    await purgeAudit(tx, actor.userId, "evidence", [id]);
    // A verified outcome that has lost all its evidence goes back to confirmed.
    if (item.outcomeId) {
      const remaining = await tx.lifeEvidence.count({ where: { outcomeId: item.outcomeId } });
      const downgraded = remaining
        ? 0
        : (
            await tx.lifeOutcome.updateMany({
              where: { id: item.outcomeId, status: "verified" },
              data: { status: "confirmed" },
            })
          ).count;
      await tx.lifeOutcome.update({ where: { id: item.outcomeId }, data: { version: { increment: 1 } } });
      await recordChange(
        tx,
        actor,
        "outcome",
        item.outcomeId,
        downgraded ? "status:confirmed" : "evidence_removed",
        downgraded ? ["evidence", "status"] : ["evidence"],
        downgraded ? "Last evidence removed, so the outcome is confirmed rather than verified" : undefined,
      );
    }
    return { id, deleted: true };
  });
}
