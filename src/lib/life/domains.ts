import { prisma } from "@/lib/prisma";
import { conflict, validationError } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { isHuman, readableVisibilities, requireHuman } from "@/lib/life/actor";
import { STARTER_DOMAINS } from "@/lib/life/constants";
import {
  assertVersion,
  changedFields,
  definedOnly,
  purgeAudit,
  recordChange,
  requireFound,
  transaction,
} from "@/lib/life/db";
import type { DomainCreateInput, DomainPatchInput } from "@/lib/life/validation";

export const MAX_DOMAINS = 100;

type DomainRow = Awaited<ReturnType<typeof prisma.lifeDomain.findFirstOrThrow>>;

export function serializeDomain(domain: DomainRow, counts?: { threads: number; outcomes: number }) {
  return {
    id: domain.id,
    name: domain.name,
    description: domain.description,
    color: domain.color,
    icon: domain.icon,
    sortOrder: domain.sortOrder,
    archived: domain.archivedAt !== null,
    archivedAt: domain.archivedAt,
    version: domain.version,
    /** "proposed" when an agent added it and the person has not confirmed it. */
    confirmation: domain.confirmation,
    source: { type: domain.sourceType, label: domain.sourceLabel },
    createdAt: domain.createdAt,
    updatedAt: domain.updatedAt,
    ...(counts ? { counts } : {}),
  };
}

/** Tokens never see a domain suggestion the person dismissed. */
function domainWhere(actor: LifeActor) {
  return { userId: actor.userId, ...(isHuman(actor) ? {} : { confirmation: { not: "dismissed" } }) };
}

export async function listDomains(actor: LifeActor, options: { includeArchived?: boolean } = {}) {
  // Counts include only threads and outcomes this actor may read.
  const visibility = { in: readableVisibilities(actor) };
  const domains = await prisma.lifeDomain.findMany({
    where: { ...domainWhere(actor), ...(options.includeArchived ? {} : { archivedAt: null }) },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      _count: {
        select: {
          threads: { where: { thread: { visibility } } },
          outcomes: { where: { outcome: { visibility } } },
        },
      },
    },
  });
  return domains.map(({ _count, ...domain }) => serializeDomain(domain, _count));
}

export async function getDomain(actor: LifeActor, id: string) {
  const domain = requireFound(await prisma.lifeDomain.findFirst({ where: { id, ...domainWhere(actor) } }), "Domain");
  return serializeDomain(domain);
}

async function assertNameFree(userId: string, name: string, exceptId?: string) {
  const existing = await prisma.lifeDomain.findFirst({
    where: { userId, name: { equals: name, mode: "insensitive" }, archivedAt: null, NOT: exceptId ? { id: exceptId } : undefined },
    select: { id: true },
  });
  if (existing) throw conflict("You already have a domain with this name", { domainId: existing.id });
}

export async function createDomain(actor: LifeActor, input: DomainCreateInput) {
  const count = await prisma.lifeDomain.count({ where: { userId: actor.userId } });
  if (count >= MAX_DOMAINS) throw validationError(`You can have up to ${MAX_DOMAINS} domains`);
  await assertNameFree(actor.userId, input.name);
  return transaction(async (tx) => {
    const domain = await tx.lifeDomain.create({
      data: {
        userId: actor.userId,
        name: input.name,
        description: input.description ?? null,
        color: input.color ?? "#14b8a6",
        icon: input.icon ?? null,
        sortOrder: input.sortOrder ?? count,
        // An agent's domain is a suggestion until the person confirms it.
        confirmation: isHuman(actor) ? "confirmed" : "proposed",
        sourceType: actor.actorType,
        sourceLabel: actor.label,
        sourceTokenId: actor.tokenId,
      },
    });
    await recordChange(tx, actor, "domain", domain.id, "created");
    return serializeDomain(domain);
  });
}

/** Domains are the person's own frame for their life: agents can add one, only the person renames or removes it. */
export async function updateDomain(actor: LifeActor, id: string, input: DomainPatchInput) {
  requireHuman(actor, "Only you can rename, archive or change a domain");
  const current = requireFound(await prisma.lifeDomain.findFirst({ where: { id, userId: actor.userId } }), "Domain");
  assertVersion(current, input.expectedVersion);
  if (input.name && input.name.toLowerCase() !== current.name.toLowerCase()) {
    await assertNameFree(actor.userId, input.name, id);
  }
  const { archived, expectedVersion: _version, ...rest } = input;
  return transaction(async (tx) => {
    const updated = await tx.lifeDomain.update({
      where: { id },
      data: {
        ...definedOnly(rest),
        ...(archived === undefined ? {} : { archivedAt: archived ? (current.archivedAt ?? new Date()) : null }),
        version: { increment: 1 },
      },
    });
    await recordChange(tx, actor, "domain", id, archived ? "archived" : "updated", changedFields(input));
    return serializeDomain(updated);
  });
}

export async function reorderDomains(actor: LifeActor, domainIds: string[]) {
  requireHuman(actor, "Only you can reorder domains");
  const owned = await prisma.lifeDomain.count({ where: { userId: actor.userId, id: { in: domainIds } } });
  if (owned !== new Set(domainIds).size) throw validationError("One or more domains were not found");
  await transaction(async (tx) => {
    for (const [index, id] of domainIds.entries()) {
      await tx.lifeDomain.update({ where: { id }, data: { sortOrder: index } });
    }
  });
  return listDomains(actor, { includeArchived: true });
}

/** Removes a domain. Threads, outcomes and events stay; they just lose this tag. */
export async function deleteDomain(actor: LifeActor, id: string) {
  requireHuman(actor, "Only you can remove a domain");
  requireFound(await prisma.lifeDomain.findFirst({ where: { id, userId: actor.userId } }), "Domain");
  await transaction(async (tx) => {
    await tx.lifeDomain.delete({ where: { id } });
    await purgeAudit(tx, actor.userId, "domain", [id]);
  });
  return { id, deleted: true };
}

/** Adds the starter suggestions (or a chosen subset) that the person does not already have. */
export async function seedStarterDomains(actor: LifeActor, names?: string[]) {
  requireHuman(actor, "Only you can choose your domains");
  const chosen = STARTER_DOMAINS.filter((domain) => !names || names.includes(domain.name));
  const existing = await prisma.lifeDomain.findMany({ where: { userId: actor.userId }, select: { name: true } });
  const taken = new Set(existing.map((domain) => domain.name.toLowerCase()));
  const toCreate = chosen.filter((domain) => !taken.has(domain.name.toLowerCase()));
  await transaction(async (tx) => {
    for (const [index, domain] of toCreate.entries()) {
      const created = await tx.lifeDomain.create({
        data: {
          userId: actor.userId,
          name: domain.name,
          color: domain.color,
          icon: domain.icon,
          sortOrder: existing.length + index,
        },
      });
      await recordChange(tx, actor, "domain", created.id, "created");
    }
  });
  return listDomains(actor);
}
