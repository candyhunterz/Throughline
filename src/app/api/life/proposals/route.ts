import { lifeRoute, enumParam } from "@/lib/life/http";
import { listProposals } from "@/lib/life/proposals";

/** Proposed changes. Agents see only the proposals they filed. */
export const GET = lifeRoute("life:read", async ({ actor, searchParams }) => ({
  items: await listProposals(actor, enumParam(searchParams, "status", ["pending", "accepted", "rejected", "stale"] as const) ?? "pending"),
}));
