import type { ApiUser } from "@/lib/api/auth";
import { forbidden } from "@/lib/api/errors";
import { hasScope } from "@/lib/api/scopes";
import type { Visibility } from "@/lib/life/constants";

/**
 * Who is acting on life state. A browser session is the human ("user"); a bearer token
 * is an agent or integration ("agent"). Business rules branch on this, never on scopes
 * alone: e.g. only the human can confirm a claim, whatever scopes a token holds.
 */
export type LifeActor = {
  userId: string;
  actorType: "user" | "agent";
  /** Provenance label: the token label for agents, unless the request names a source. */
  label: string | null;
  tokenId: string | null;
  canReadSensitive: boolean;
  canWriteReviews: boolean;
  canReadLearning: boolean;
};

export function actorFromApiUser(user: ApiUser): LifeActor {
  const isHuman = user.authType === "session";
  return {
    userId: user.id,
    actorType: isHuman ? "user" : "agent",
    label: isHuman ? null : (user.tokenLabel ?? "API token"),
    tokenId: user.tokenId ?? null,
    canReadSensitive: isHuman || hasScope(user.scopes, "life:sensitive"),
    canWriteReviews: isHuman || hasScope(user.scopes, "life:reviews"),
    canReadLearning: isHuman || hasScope(user.scopes, "learning:read"),
  };
}

export function humanActor(userId: string): LifeActor {
  return {
    userId,
    actorType: "user",
    label: null,
    tokenId: null,
    canReadSensitive: true,
    canWriteReviews: true,
    canReadLearning: true,
  };
}

export function isHuman(actor: LifeActor) {
  return actor.actorType === "user";
}

export function requireHuman(actor: LifeActor, message = "Only you can do this from a signed-in browser session") {
  if (!isHuman(actor)) throw forbidden(message);
}

/** Visibility values this actor may read. Private records never reach tokens. */
export function readableVisibilities(actor: LifeActor): Visibility[] {
  if (isHuman(actor)) return ["standard", "sensitive", "private"];
  return actor.canReadSensitive ? ["standard", "sensitive"] : ["standard"];
}

/** Whether this actor may see a record with the given visibility. */
export function canReadVisibility(actor: LifeActor, visibility: string) {
  return (readableVisibilities(actor) as string[]).includes(visibility);
}

export function visibilityFilter(actor: LifeActor) {
  return { visibility: { in: readableVisibilities(actor) } };
}

/** Provenance columns for a new record. */
export function provenance(actor: LifeActor, sourceLabel?: string | null) {
  return {
    sourceType: actor.actorType === "user" ? "user" : "agent",
    sourceLabel: actor.actorType === "user" ? (sourceLabel ?? null) : (sourceLabel ?? actor.label),
    sourceTokenId: actor.tokenId,
  };
}
