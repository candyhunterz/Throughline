import { prisma } from "@/lib/prisma";
import type { LifeActor } from "@/lib/life/actor";
import { isHuman } from "@/lib/life/actor";
import type { EntityType } from "@/lib/life/constants";
import { recordChange, type Tx } from "@/lib/life/db";
import { getLifeSettings } from "@/lib/life/common";

export type PatchDecision = "apply" | "propose";

/**
 * Decides whether an edit applies now or waits for the person.
 * - The person's own edits always apply.
 * - "propose": true from the agent always files a proposal.
 * - An agent may revise its own claims that are still unconfirmed.
 * - `protect: "always"`: the edit would overwrite or clear something the person wrote, so
 *   it is a proposal whatever the settings say.
 * - An agent may update routine fields (e.g. a thread's current focus) directly.
 * - `protect: "unlessAllowed"` skips that shortcut (e.g. marking a goal achieved).
 * - Anything else from an agent becomes a proposal, unless the person turned on
 *   "agents may update directly" in settings.
 */
export async function decidePatch(options: {
  tx: Tx;
  actor: LifeActor;
  fields: string[];
  routineFields?: readonly string[];
  ownUnconfirmed: boolean;
  forcePropose?: boolean;
  protect?: "always" | "unlessAllowed";
}): Promise<PatchDecision> {
  const { tx, actor, fields, routineFields = [], ownUnconfirmed, forcePropose, protect } = options;
  if (isHuman(actor)) return "apply";
  if (forcePropose) return "propose";
  if (ownUnconfirmed) return "apply";
  if (protect === "always") return "propose";
  if (!protect && fields.every((field) => routineFields.includes(field))) return "apply";
  const settings = await getLifeSettings(actor.userId, tx);
  return settings.agentsMayDirectlyUpdate ? "apply" : "propose";
}

export async function fileProposal(
  tx: Tx,
  actor: LifeActor,
  entityType: EntityType,
  entityId: string,
  patch: Record<string, unknown>,
  reason: string | null | undefined,
  baseVersion: number,
) {
  const proposal = await tx.lifeChangeProposal.create({
    data: {
      userId: actor.userId,
      entityType,
      entityId,
      patch: JSON.parse(JSON.stringify(patch)),
      reason: reason ?? null,
      baseVersion,
      sourceLabel: actor.label,
      sourceTokenId: actor.tokenId,
    },
  });
  await recordChange(tx, actor, entityType, entityId, "proposed", Object.keys(patch));
  return serializeProposal(proposal);
}

export function serializeProposal(proposal: {
  id: string;
  entityType: string;
  entityId: string;
  patch: unknown;
  reason: string | null;
  baseVersion: number | null;
  status: string;
  sourceLabel: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}) {
  return {
    id: proposal.id,
    entityType: proposal.entityType,
    entityId: proposal.entityId,
    patch: proposal.patch,
    reason: proposal.reason,
    baseVersion: proposal.baseVersion,
    status: proposal.status,
    sourceLabel: proposal.sourceLabel,
    createdAt: proposal.createdAt,
    resolvedAt: proposal.resolvedAt,
  };
}

export async function listProposals(actor: LifeActor, status = "pending") {
  const rows = await prisma.lifeChangeProposal.findMany({
    where: { userId: actor.userId, status, ...(isHuman(actor) ? {} : { sourceTokenId: actor.tokenId }) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 100,
  });
  return rows.map(serializeProposal);
}
