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
      /** Off until the person turns it on and chooses all three numbers; unset numbers are null. */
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

/**
 * The allocation has no values until the person chooses them. Turning it on needs all
 * three, adding up to 100; any three values that are all set must add up to 100.
 */
export function checkAllocation(values: {
  enabled: boolean;
  production: number | null;
  optimization: number | null;
  exploration: number | null;
}) {
  const numbers = [values.production, values.optimization, values.exploration];
  const allSet = numbers.every((value) => value !== null);
  if (!allSet && numbers.some((value) => value !== null)) {
    throw validationError("Set production, optimization and exploration together, or clear all three");
  }
  if (values.enabled && !allSet) {
    throw validationError("Choose production, optimization and exploration percentages to turn the allocation on");
  }
  if (allSet && numbers.reduce<number>((sum, value) => sum + (value ?? 0), 0) !== 100) {
    throw validationError("Production, optimization and exploration must add up to 100");
  }
}

export async function updateSettings(actor: LifeActor, input: LifeSettingsPatchInput) {
  requireHuman(actor, "Only you can change your life settings");
  const current = await getLifeSettings(actor.userId);
  const pick = (next: number | null | undefined, previous: number | null) => (next === undefined ? previous : next);
  checkAllocation({
    enabled: input.allocationEnabled ?? current.allocationEnabled,
    production: pick(input.allocationProduction, current.allocationProduction),
    optimization: pick(input.allocationOptimization, current.allocationOptimization),
    exploration: pick(input.allocationExploration, current.allocationExploration),
  });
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
