import { lifeRoute, idParam } from "@/lib/life/http";
import { deleteEvidence } from "@/lib/life/outcomes";

export const DELETE = lifeRoute("life:write", ({ actor, params }) => deleteEvidence(actor, idParam(params)));
