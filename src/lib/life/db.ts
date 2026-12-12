import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { conflict, notFound, validationError } from "@/lib/api/errors";
import { canReadVisibility, isHuman, visibilityFilter, type LifeActor } from "@/lib/life/actor";
import type { EntityType } from "@/lib/life/constants";
import type { Prisma } from "@/generated/prisma/client";

export type Tx = Prisma.TransactionClient;

export function transaction<T>(fn: (tx: Tx) => Promise<T>) {
  return prisma.$transaction(fn, { maxWait: 10_000, timeout: 20_000 });
}

/* ------------------------------------------------------------------ audit */

/**
 * Appends an audit row. Stores field names, never values, so the audit trail does not
 * keep a second copy of personal text, and it is deleted with the record it describes.
 */
export async function recordChange(
  tx: Tx,
  actor: LifeActor,
  entityType: EntityType,
  entityId: string,
  action: string,
  fields: string[] = [],
  summary?: string,
) {
  await tx.lifeChange.create({
    data: {
      userId: actor.userId,
      entityType,
      entityId,
      action,
      fields,
      summary: summary?.slice(0, 200) ?? null,
      actorType: actor.actorType,
      actorLabel: actor.label,
      tokenId: actor.tokenId,
    },
  });
}

/**
 * Removes every trace a deleted record leaves outside its own row: its audit rows, the
 * proposals about it and their audit rows, and the idempotency records (key and body hash)
 * of the requests that created it. Batch idempotency records are kept: they hold only ids
 * and a hash of the whole batch, and dropping them would let a retried batch write its
 * other items twice.
 */
export async function purgeAudit(tx: Tx, userId: string, entityType: EntityType, entityIds: string[]) {
  if (entityIds.length === 0) return;
  await tx.lifeChange.deleteMany({ where: { userId, entityType, entityId: { in: entityIds } } });
  const proposals = await tx.lifeChangeProposal.findMany({
    where: { userId, entityType, entityId: { in: entityIds } },
    select: { id: true },
  });
  if (proposals.length) {
    const proposalIds = proposals.map((proposal) => proposal.id);
    await tx.lifeChange.deleteMany({ where: { userId, entityType: "proposal", entityId: { in: proposalIds } } });
    await tx.lifeChangeProposal.deleteMany({ where: { userId, id: { in: proposalIds } } });
  }
  await purgeIdempotency(tx, userId, entityIds);
}

/** Idempotency records whose resource is one of these ids (not batch records, see purgeAudit). */
export async function purgeIdempotency(tx: Tx, userId: string, resourceIds: string[]) {
  if (resourceIds.length === 0) return;
  await tx.agentRequest.deleteMany({
    where: { userId, endpoint: { startsWith: "life:" }, resourceKey: { in: resourceIds } },
  });
}

/* ------------------------------------------------------------ idempotency */

export function stableStringify(value: unknown): string {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .filter((key) => object[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`)
    .join(",")}}`;
}

export function hashBody(body: unknown) {
  return crypto.createHash("sha256").update(stableStringify(body)).digest("hex");
}

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export type IdempotentResult<T> = { value: T; replayed: boolean };

/**
 * Runs `create` at most once per (user, endpoint, key). Same key + same body replays the
 * original result; same key + different body is a 409. Concurrent duplicates race on the
 * unique index and the loser replays.
 */
/** A replayed value, or any record it wraps, must still be readable by the actor. */
function replayIsReadable(actor: LifeActor, value: unknown): boolean {
  if (!value || typeof value !== "object") return true;
  const own = (value as { visibility?: unknown }).visibility;
  if (typeof own === "string") return canReadVisibility(actor, own);
  return Object.values(value).every((nested) => {
    if (!nested || typeof nested !== "object" || Array.isArray(nested)) return true;
    const visibility = (nested as { visibility?: unknown }).visibility;
    return typeof visibility !== "string" || canReadVisibility(actor, visibility);
  });
}

export async function withIdempotency<T>(options: {
  actor: LifeActor;
  endpoint: string;
  key: string | undefined;
  body: unknown;
  resourceType: string;
  create: (tx: Tx) => Promise<{ id: string; value: T }>;
  load: (id: string) => Promise<T | null>;
}): Promise<IdempotentResult<T>> {
  const { actor, endpoint, key, body, resourceType, create, load } = options;

  if (!key) {
    const created = await transaction(create);
    return { value: created.value, replayed: false };
  }

  const requestHash = hashBody(body);
  const replay = async (): Promise<IdempotentResult<T> | null> => {
    const existing = await prisma.agentRequest.findUnique({
      where: { userId_endpoint_idempotencyKey: { userId: actor.userId, endpoint, idempotencyKey: key } },
    });
    if (!existing) return null;
    if (existing.requestHash !== requestHash) {
      throw conflict("Idempotency key was already used with a different request body", { idempotencyKey: key });
    }
    if (existing.resourceKey) {
      const value = await load(existing.resourceKey);
      if (value) {
        // The person may have hidden the record since it was created; a replay
        // must not hand it back to a token that can no longer read it.
        if (!replayIsReadable(actor, value)) {
          throw conflict("The record created with this idempotency key is no longer available to this token", {
            idempotencyKey: key,
          });
        }
        return { value, replayed: true };
      }
      throw conflict("The record created with this idempotency key no longer exists", { idempotencyKey: key });
    }
    throw conflict("Idempotency key is associated with an incomplete request", { idempotencyKey: key });
  };

  const previous = await replay();
  if (previous) return previous;

  try {
    const created = await transaction(async (tx) => {
      const request = await tx.agentRequest.create({
        data: { userId: actor.userId, endpoint, idempotencyKey: key, requestHash, resourceType },
      });
      const result = await create(tx);
      await tx.agentRequest.update({ where: { id: request.id }, data: { resourceKey: result.id } });
      return result;
    });
    return { value: created.value, replayed: false };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await replay();
      if (raced) return raced;
    }
    throw error;
  }
}

/* ------------------------------------------------------------ references */

/** Throws 400 unless every referenced record exists and belongs to the user. */
export async function assertOwnedRefs(
  tx: Tx,
  owner: string | LifeActor,
  refs: {
    threadIds?: string[];
    domainIds?: string[];
    outcomeIds?: string[];
    activityIds?: string[];
    curriculumId?: number | null;
  },
) {
  // When an actor is given, agents may only link records they can read, so a
  // token cannot attach a standard-visibility record to a hidden thread.
  const userId = typeof owner === "string" ? owner : owner.userId;
  const seen = typeof owner === "string" ? {} : visibilityFilter(owner);
  const check = async (label: string, ids: string[] | undefined, count: (ids: string[]) => Promise<number>) => {
    if (!ids || ids.length === 0) return;
    const unique = [...new Set(ids)];
    if ((await count(unique)) !== unique.length) {
      throw validationError(`One or more ${label} were not found`);
    }
  };
  await check("threads", refs.threadIds, (ids) => tx.lifeThread.count({ where: { userId, id: { in: ids }, ...seen } }));
  const liveDomains = typeof owner === "string" || isHuman(owner) ? {} : { confirmation: { not: "dismissed" } };
  await check("domains", refs.domainIds, (ids) => tx.lifeDomain.count({ where: { userId, id: { in: ids }, ...liveDomains } }));
  await check("outcomes", refs.outcomeIds, (ids) => tx.lifeOutcome.count({ where: { userId, id: { in: ids }, ...seen } }));
  await check("activities", refs.activityIds, (ids) => tx.lifeActivity.count({ where: { userId, id: { in: ids }, ...seen } }));
  if (refs.curriculumId) {
    const curriculum = await tx.curriculum.count({ where: { id: refs.curriculumId, userId } });
    if (!curriculum) throw validationError("Curriculum not found");
  }
}

/* ------------------------------------------------------------- versioning */

export function assertVersion(current: { version: number }, expected: number | undefined) {
  if (expected !== undefined && current.version !== expected) {
    throw conflict("This record changed since you read it", {
      expectedVersion: expected,
      currentVersion: current.version,
    });
  }
}

export function requireFound<T>(value: T | null | undefined, label: string): T {
  if (!value) throw notFound(`${label} not found`);
  return value;
}

/** Keys present in a patch, ignoring control fields. */
export function changedFields(patch: Record<string, unknown>, control: string[] = []) {
  const ignore = new Set(["expectedVersion", "propose", "reason", "changeNote", ...control]);
  return Object.keys(patch).filter((key) => patch[key] !== undefined && !ignore.has(key));
}

/** Drops keys whose value is undefined so Prisma leaves those columns alone. */
export function definedOnly<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export function normalizeTitle(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
