/**
 * API token scopes.
 *
 * Learning scopes are unchanged from V1. Life scopes follow least privilege:
 * - life:read       read standard-visibility life state
 * - life:write      read + create/update/correct standard life state (implies life:read)
 * - life:sensitive  additionally read records marked "sensitive" (never "private")
 * - life:reviews    save agent-generated reviews (implies nothing else)
 *
 * Records marked "private" are never returned to API tokens, whatever their scopes.
 */
export const LEARNING_SCOPES = ["learning:read", "learning:write"] as const;
export const LIFE_SCOPES = ["life:read", "life:write", "life:sensitive", "life:reviews"] as const;
export const API_TOKEN_SCOPES = [...LEARNING_SCOPES, ...LIFE_SCOPES] as const;
export type ApiTokenScope = (typeof API_TOKEN_SCOPES)[number];

export const SCOPE_DESCRIPTIONS: Record<ApiTokenScope, string> = {
  "learning:read": "Read curriculums, progress and learning summaries",
  "learning:write": "Read and change curriculums, topics, notes and time logs",
  "life:read": "Read threads, outcomes, events and summaries (not sensitive or private records)",
  "life:write": "Read life state and report outcomes, activities, events and reflections",
  "life:sensitive": "Also read records you have marked sensitive",
  "life:reviews": "Save agent-written weekly, monthly and annual reviews",
};

const IMPLIED_BY: Partial<Record<ApiTokenScope, ApiTokenScope[]>> = {
  "learning:read": ["learning:write"],
  "life:read": ["life:write"],
};

export function hasScope(scopes: string[], requiredScope: ApiTokenScope) {
  if (scopes.includes(requiredScope)) return true;
  return (IMPLIED_BY[requiredScope] ?? []).some((scope) => scopes.includes(scope));
}
