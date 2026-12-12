import { describe, expect, it } from "vitest";
import { API_TOKEN_SCOPES, hasScope, LEARNING_SCOPES, LIFE_SCOPES, SCOPE_DESCRIPTIONS } from "@/lib/api/scopes";

describe("API token scopes", () => {
  it("keeps the learning scopes unchanged and adds the life scopes", () => {
    expect([...LEARNING_SCOPES]).toEqual(["learning:read", "learning:write"]);
    expect([...LIFE_SCOPES]).toEqual(["life:read", "life:write", "life:sensitive", "life:reviews"]);
    expect([...API_TOKEN_SCOPES]).toEqual([...LEARNING_SCOPES, ...LIFE_SCOPES]);
  });

  it("describes every scope", () => {
    for (const scope of API_TOKEN_SCOPES) {
      expect(SCOPE_DESCRIPTIONS[scope]).toEqual(expect.any(String));
    }
  });

  it("lets write imply read, for learning and for life", () => {
    expect(hasScope(["learning:write"], "learning:read")).toBe(true);
    expect(hasScope(["life:write"], "life:read")).toBe(true);
    expect(hasScope(["learning:read"], "learning:write")).toBe(false);
    expect(hasScope(["life:read"], "life:write")).toBe(false);
  });

  it("does not let learning scopes grant life access or the other way round", () => {
    expect(hasScope(["learning:write"], "life:read")).toBe(false);
    expect(hasScope(["learning:write"], "life:write")).toBe(false);
    expect(hasScope(["life:write"], "learning:read")).toBe(false);
  });

  it("never implies the sensitive or reviews scopes", () => {
    expect(hasScope(["life:write"], "life:sensitive")).toBe(false);
    expect(hasScope(["life:write"], "life:reviews")).toBe(false);
    expect(hasScope(["life:read", "learning:write"], "life:sensitive")).toBe(false);
    expect(hasScope(["life:sensitive"], "life:sensitive")).toBe(true);
    expect(hasScope(["life:reviews"], "life:reviews")).toBe(true);
  });

  it("does not let sensitive or reviews imply read or write", () => {
    expect(hasScope(["life:sensitive"], "life:read")).toBe(false);
    expect(hasScope(["life:reviews"], "life:read")).toBe(false);
    expect(hasScope(["life:reviews"], "life:write")).toBe(false);
  });

  it("grants nothing to an empty or unknown scope list", () => {
    for (const scope of API_TOKEN_SCOPES) {
      expect(hasScope([], scope)).toBe(false);
      expect(hasScope(["admin", "*"], scope)).toBe(false);
    }
  });
});
