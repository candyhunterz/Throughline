/**
 * Export and permanent deletion of life data. Both are available only to the person in a
 * signed-in browser session, never to API tokens.
 */
import { prisma } from "@/lib/prisma";
import { validationError } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { requireHuman } from "@/lib/life/actor";
import { transaction } from "@/lib/life/db";

export const EXPORT_FORMAT_VERSION = 1;

export async function exportLifeData(actor: LifeActor) {
  requireHuman(actor, "Only you can export your data");
  const userId = actor.userId;
  const [user, settings, domains, threads, goals, outcomes, evidence, activities, events, reflections, reviews, proposals, changes] =
    await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, timeZone: true } }),
      prisma.lifeSettings.findUnique({ where: { userId } }),
      prisma.lifeDomain.findMany({ where: { userId }, orderBy: { sortOrder: "asc" } }),
      prisma.lifeThread.findMany({ where: { userId }, include: { domains: { select: { domainId: true } } }, orderBy: { createdAt: "asc" } }),
      prisma.lifeGoal.findMany({ where: { userId }, include: { observations: true }, orderBy: { createdAt: "asc" } }),
      prisma.lifeOutcome.findMany({
        where: { userId },
        include: {
          threads: { select: { threadId: true } },
          domains: { select: { domainId: true } },
          activities: { select: { activityId: true } },
        },
        orderBy: { occurredAt: "asc" },
      }),
      prisma.lifeEvidence.findMany({ where: { userId }, orderBy: { capturedAt: "asc" } }),
      prisma.lifeActivity.findMany({ where: { userId }, include: { threads: { select: { threadId: true } } }, orderBy: { occurredAt: "asc" } }),
      prisma.lifeEvent.findMany({
        where: { userId },
        include: { threads: { select: { threadId: true } }, domains: { select: { domainId: true } } },
        orderBy: { startDate: "asc" },
      }),
      prisma.lifeReflection.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
      prisma.lifeReview.findMany({ where: { userId }, orderBy: { periodStart: "asc" } }),
      prisma.lifeChangeProposal.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
      prisma.lifeChange.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    ]);

  // Internal token ids are an implementation detail; provenance keeps the readable label.
  const strip = <T extends Record<string, unknown>>(rows: T[]) =>
    rows.map(({ userId: _u, sourceTokenId: _t, ...row }) => row);

  return {
    format: "throughline-life-export",
    version: EXPORT_FORMAT_VERSION,
    exportedAt: new Date(),
    account: user,
    settings: settings ? (({ userId: _u, ...rest }) => rest)(settings) : null,
    domains: strip(domains),
    threads: strip(threads),
    goals: strip(goals),
    outcomes: strip(outcomes),
    evidence: strip(evidence),
    activities: strip(activities),
    events: strip(events),
    reflections: strip(reflections),
    reviews: strip(reviews),
    proposals: strip(proposals),
    history: changes.map(({ userId: _u, tokenId: _t, ...row }) => row),
  };
}

export const DELETE_CONFIRMATION = "delete my life data";

/**
 * Permanently deletes every life record, its history, pending proposals and the
 * idempotency records agents left behind. Learning data and the account are untouched.
 */
export async function deleteAllLifeData(actor: LifeActor, confirmation: string) {
  requireHuman(actor, "Only you can delete your data");
  if (confirmation.trim().toLowerCase() !== DELETE_CONFIRMATION) {
    throw validationError(`Type "${DELETE_CONFIRMATION}" to confirm`);
  }
  const userId = actor.userId;
  return transaction(async (tx) => {
    const counts = {
      reflections: (await tx.lifeReflection.deleteMany({ where: { userId } })).count,
      reviews: (await tx.lifeReview.deleteMany({ where: { userId } })).count,
      evidence: (await tx.lifeEvidence.deleteMany({ where: { userId } })).count,
      activities: (await tx.lifeActivity.deleteMany({ where: { userId } })).count,
      outcomes: (await tx.lifeOutcome.deleteMany({ where: { userId } })).count,
      events: (await tx.lifeEvent.deleteMany({ where: { userId } })).count,
      goals: (await tx.lifeGoal.deleteMany({ where: { userId } })).count,
      threads: (await tx.lifeThread.deleteMany({ where: { userId } })).count,
      domains: (await tx.lifeDomain.deleteMany({ where: { userId } })).count,
      proposals: (await tx.lifeChangeProposal.deleteMany({ where: { userId } })).count,
      history: (await tx.lifeChange.deleteMany({ where: { userId } })).count,
      agentRequests: (await tx.agentRequest.deleteMany({ where: { userId, endpoint: { startsWith: "life:" } } })).count,
    };
    await tx.lifeSettings.deleteMany({ where: { userId } });
    return { deleted: true, counts };
  });
}
