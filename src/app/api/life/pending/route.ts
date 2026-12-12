import { lifeRoute } from "@/lib/life/http";
import { getPending } from "@/lib/life/pending";

/** Agent reports and proposals waiting for the person. */
export const GET = lifeRoute("life:read", ({ actor }) => getPending(actor));
