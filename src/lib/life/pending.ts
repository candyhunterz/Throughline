/**
 * "Waiting for you": everything agents reported or proposed that the person has not
 * looked at yet, and the person's decisions on each item.
 */
import { prisma } from "@/lib/prisma";
import { conflict, validationError } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { isHuman, readableVisibilities, requireHuman } from "@/lib/life/actor";
import { effectiveTimeframe, visibleThreadId } from "@/lib/life/common";
import { recordChange, requireFound, transaction } from "@/lib/life/db";
import { applyGoalPatch, applyThreadPatch } from "@/lib/life/threads";
import { applyOutcomePatch, confirmOutcome } from "@/lib/life/outcomes";
import { applyEventPatch, resolveReflection } from "@/lib/life/records";
import { serializeProposal } from "@/lib/life/proposals";
import { eventPatchSchema, goalPatchSchema, outcomePatchSchema, threadPatchSchema } from "@/lib/life/validation";

export async function getPending(actor: LifeActor) {
  const visible = { in: readableVisibilities(actor) };
  const [outcomes, threads, events, interpretations, proposals, goals, domains] = await Promise.all([
    prisma.lifeOutcome.findMany({
      where: { userId: actor.userId, status: "reported", visibility: visible },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        occurredAt: true,
        contribution: true,
        sourceLabel: true,
        corroborations: true,
        createdAt: true,
        _count: { select: { evidence: true } },
      },
    }),
    prisma.lifeThread.findMany({
      where: { userId: actor.userId, confirmation: "proposed", visibility: visible },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: { id: true, title: true, description: true, type: true, sourceLabel: true, createdAt: true },
    }),
    prisma.lifeEvent.findMany({
      where: { userId: actor.userId, confirmation: "proposed", visibility: visible },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: { id: true, title: true, eventType: true, startDate: true, datePrecision: true, timeframe: true, sourceLabel: true, createdAt: true },
    }),
    prisma.lifeReflection.findMany({
      where: { userId: actor.userId, authorType: "agent", status: "active", reviewedAt: null, visibility: visible },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: {
        id: true,
        body: true,
        kind: true,
        threadId: true,
        thread: { select: { visibility: true } },
        sourceLabel: true,
        createdAt: true,
      },
    }),
    prisma.lifeChangeProposal.findMany({
      // A proposal's patch carries field values, so an agent sees only the proposals it filed,
      // as on /api/life/proposals and in the context.
      where: { userId: actor.userId, status: "pending", ...(isHuman(actor) ? {} : { sourceTokenId: actor.tokenId }) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
    }),
    prisma.lifeGoal.findMany({
      where: { userId: actor.userId, confirmation: "proposed", thread: { visibility: visible } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: { id: true, kind: true, title: true, threadId: true, targetDate: true, sourceLabel: true, createdAt: true },
    }),
    prisma.lifeDomain.findMany({
      where: { userId: actor.userId, confirmation: "proposed" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: { id: true, name: true, description: true, color: true, icon: true, sourceLabel: true, createdAt: true },
    }),
  ]);

  const total =
    outcomes.length + threads.length + events.length + interpretations.length + proposals.length + goals.length + domains.length;
  return {
    counts: {
      outcomes: outcomes.length,
      threads: threads.length,
      events: events.length,
      interpretations: interpretations.length,
      proposals: proposals.length,
      goals: goals.length,
      domains: domains.length,
      total,
    },
    outcomes: outcomes.map(({ _count, ...outcome }) => ({ ...outcome, evidenceCount: _count.evidence })),
    threads,
    events: events.map((event) => ({ ...event, timeframe: effectiveTimeframe(event) })),
    interpretations: interpretations.map(({ thread, ...item }) => ({
      ...item,
      threadId: visibleThreadId(actor, { threadId: item.threadId, thread }),
    })),
    proposals: proposals.map(serializeProposal),
    goals,
    domains,
  };
}

export async function countPending(userId: string) {
  const counts = await Promise.all([
    prisma.lifeOutcome.count({ where: { userId, status: "reported" } }),
    prisma.lifeThread.count({ where: { userId, confirmation: "proposed" } }),
    prisma.lifeEvent.count({ where: { userId, confirmation: "proposed" } }),
    prisma.lifeReflection.count({ where: { userId, authorType: "agent", status: "active", reviewedAt: null } }),
    prisma.lifeChangeProposal.count({ where: { userId, status: "pending" } }),
    prisma.lifeGoal.count({ where: { userId, confirmation: "proposed" } }),
    prisma.lifeDomain.count({ where: { userId, confirmation: "proposed" } }),
  ]);
  return counts.reduce((sum, count) => sum + count, 0);
}

type Confirmable = "thread" | "event" | "goal" | "domain";

async function setConfirmation(actor: LifeActor, entityType: Confirmable, id: string, confirmation: "confirmed" | "dismissed") {
  return transaction(async (tx) => {
    const where = { id, userId: actor.userId };
    const data = { confirmation, version: { increment: 1 } };
    if (entityType === "thread") {
      requireFound(await tx.lifeThread.findFirst({ where }), "Thread");
      await tx.lifeThread.update({ where: { id }, data });
    } else if (entityType === "event") {
      requireFound(await tx.lifeEvent.findFirst({ where }), "Event");
      await tx.lifeEvent.update({ where: { id }, data });
    } else if (entityType === "goal") {
      requireFound(await tx.lifeGoal.findFirst({ where }), "Goal");
      await tx.lifeGoal.update({ where: { id }, data });
    } else {
      const domain = requireFound(await tx.lifeDomain.findFirst({ where }), "Domain");
      // A dismissed suggestion is archived too, so it leaves the domain list and frees its name.
      await tx.lifeDomain.update({
        where: { id },
        data: { ...data, ...(confirmation === "dismissed" ? { archivedAt: domain.archivedAt ?? new Date() } : {}) },
      });
    }
    await recordChange(tx, actor, entityType, id, confirmation, ["confirmation"]);
    return { id, entityType, confirmation };
  });
}

async function resolveProposal(actor: LifeActor, id: string, action: "accept" | "reject") {
  const outcome = await resolveProposalInTx(actor, id, action);
  // The stale mark is committed before the conflict is reported.
  if ("staleMessage" in outcome) throw conflict(outcome.staleMessage, { proposalId: id });
  return outcome;
}

async function resolveProposalInTx(actor: LifeActor, id: string, action: "accept" | "reject") {
  return transaction(async (tx): Promise<{ staleMessage: string } | { proposal: unknown; record?: unknown }> => {
    const proposal = requireFound(
      await tx.lifeChangeProposal.findFirst({ where: { id, userId: actor.userId, status: "pending" } }),
      "Proposal",
    );
    if (action === "reject") {
      const updated = await tx.lifeChangeProposal.update({ where: { id }, data: { status: "rejected", resolvedAt: new Date() } });
      await recordChange(tx, actor, "proposal", id, "rejected");
      return { proposal: serializeProposal(updated) };
    }

    const stale = async () => {
      await tx.lifeChangeProposal.update({ where: { id }, data: { status: "stale", resolvedAt: new Date() } });
    };
    const patch = proposal.patch as Record<string, unknown>;
    let result: unknown;

    if (proposal.entityType === "thread") {
      const current = await tx.lifeThread.findFirst({ where: { id: proposal.entityId, userId: actor.userId } });
      if (!current) return stale().then(() => ({ proposal: { ...serializeProposal(proposal), status: "stale" } }));
      if (proposal.baseVersion !== null && current.version !== proposal.baseVersion) {
        await stale();
        return { staleMessage: "The thread changed after this was proposed" };
      }
      result = await applyThreadPatch(tx, actor, current, threadPatchSchema.parse(patch));
    } else if (proposal.entityType === "goal") {
      const current = await tx.lifeGoal.findFirst({ where: { id: proposal.entityId, userId: actor.userId } });
      if (!current) return stale().then(() => ({ proposal: { ...serializeProposal(proposal), status: "stale" } }));
      if (proposal.baseVersion !== null && current.version !== proposal.baseVersion) {
        await stale();
        return { staleMessage: "The goal changed after this was proposed" };
      }
      result = await applyGoalPatch(tx, actor, current, goalPatchSchema.parse(patch));
    } else if (proposal.entityType === "outcome") {
      const current = await tx.lifeOutcome.findFirst({ where: { id: proposal.entityId, userId: actor.userId } });
      if (!current) return stale().then(() => ({ proposal: { ...serializeProposal(proposal), status: "stale" } }));
      if (proposal.baseVersion !== null && current.version !== proposal.baseVersion) {
        await stale();
        return { staleMessage: "The outcome changed after this was proposed" };
      }
      result = await applyOutcomePatch(tx, actor, current, outcomePatchSchema.parse(patch));
    } else if (proposal.entityType === "event") {
      const current = await tx.lifeEvent.findFirst({ where: { id: proposal.entityId, userId: actor.userId } });
      if (!current) return stale().then(() => ({ proposal: { ...serializeProposal(proposal), status: "stale" } }));
      if (proposal.baseVersion !== null && current.version !== proposal.baseVersion) {
        await stale();
        return { staleMessage: "The event changed after this was proposed" };
      }
      result = await applyEventPatch(tx, actor, current.id, eventPatchSchema.parse(patch));
    } else {
      throw validationError("This proposal cannot be applied");
    }

    const updated = await tx.lifeChangeProposal.update({ where: { id }, data: { status: "accepted", resolvedAt: new Date() } });
    await recordChange(tx, actor, "proposal", id, "accepted");
    return { proposal: serializeProposal(updated), record: result };
  });
}

export type ResolveInput = {
  entityType: "thread" | "goal" | "domain" | "outcome" | "event" | "reflection" | "proposal";
  id: string;
  action: "confirm" | "verify" | "dismiss" | "accept" | "reject" | "correct";
  correction?: string | null;
};

const ALLOWED: Record<ResolveInput["entityType"], ResolveInput["action"][]> = {
  outcome: ["confirm", "verify", "dismiss"],
  thread: ["confirm", "dismiss"],
  goal: ["confirm", "dismiss"],
  domain: ["confirm", "dismiss"],
  event: ["confirm", "dismiss"],
  reflection: ["confirm", "correct", "dismiss"],
  proposal: ["accept", "reject"],
};

/** Only the person resolves: tokens never confirm, verify or accept, whatever their scopes. */
export async function resolvePending(actor: LifeActor, input: ResolveInput) {
  requireHuman(actor, "Only you can confirm, verify or accept what agents report");
  if (!ALLOWED[input.entityType].includes(input.action)) {
    throw validationError(`"${input.action}" does not apply to a ${input.entityType}`);
  }
  switch (input.entityType) {
    case "outcome":
      return { outcome: await confirmOutcome(actor, input.id, input.action as "confirm" | "verify" | "dismiss") };
    case "thread":
    case "event":
    case "goal":
    case "domain":
      return setConfirmation(actor, input.entityType, input.id, input.action === "confirm" ? "confirmed" : "dismissed");
    case "reflection":
      return resolveReflection(actor, input.id, input.action as "confirm" | "correct" | "dismiss", input.correction);
    case "proposal":
      return resolveProposal(actor, input.id, input.action as "accept" | "reject");
  }
}

