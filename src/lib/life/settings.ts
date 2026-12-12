import { prisma } from "@/lib/prisma";
import { validationError } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { requireHuman } from "@/lib/life/actor";
import { getLifeSettings } from "@/lib/life/common";
import { recordChange, transaction } from "@/lib/life/db";
import type { LifeSettingsPatchInput } from "@/lib/life/validation";

export function serializeSettings(settings: Awaited<ReturnType<typeof getLifeSettings>>) {
  return {
    timeZone: settings.timeZone,
    modules: {
      aiUsage: settings.aiUsageEnabled,
      reviews: settings.reviewsEnabled,
    },
    aiAllocation: {
      enabled: settings.allocationEnabled,
      production: settings.allocationProduction,
      optimization: settings.allocationOptimization,
      exploration: settings.allocationExploration,
      note: "A description of how you like to spend AI-assisted effort, not a target. Enjoyment is never counted.",
    },
    inactiveThreadDays: settings.inactiveThreadDays,
    agentsMayDirectlyUpdate: settings.agentsMayDirectlyUpdate,
    updatedAt: settings.updatedAt,
  };
}

export async function readSettings(actor: LifeActor) {
  return serializeSettings(await getLifeSettings(actor.userId));
}

export async function updateSettings(actor: LifeActor, input: LifeSettingsPatchInput) {
  requireHuman(actor, "Only you can change your life settings");
  const current = await getLifeSettings(actor.userId);
  const production = input.allocationProduction ?? current.allocationProduction;
  const optimization = input.allocationOptimization ?? current.allocationOptimization;
  const exploration = input.allocationExploration ?? current.allocationExploration;
  if (production + optimization + exploration !== 100) {
    throw validationError("Production, optimization and exploration must add up to 100");
  }
  const { timeZone, ...fields } = input;
  await transaction(async (tx) => {
    await tx.lifeSettings.update({ where: { userId: actor.userId }, data: fields });
    if (timeZone) await tx.user.update({ where: { id: actor.userId }, data: { timeZone } });
    await recordChange(tx, actor, "settings", current.id, "updated", Object.keys(input));
  });
  return readSettings(actor);
}

export async function settingsForUser(userId: string) {
  return serializeSettings(await getLifeSettings(userId, prisma));
}
