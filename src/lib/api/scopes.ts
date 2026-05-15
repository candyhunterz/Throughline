export const API_TOKEN_SCOPES = ["learning:read", "learning:write"] as const;

export type ApiTokenScope = (typeof API_TOKEN_SCOPES)[number];

export function hasScope(scopes: string[], requiredScope: ApiTokenScope) {
  if (requiredScope === "learning:read") {
    return scopes.includes("learning:read") || scopes.includes("learning:write");
  }

  return scopes.includes(requiredScope);
}

