import { describe, expect, it } from "vitest";
import type { ApiUser } from "@/lib/api/auth";
import { API_TOKEN_SCOPES } from "@/lib/api/scopes";
import {
  actorFromApiUser,
  canReadVisibility,
  humanActor,
  isHuman,
  provenance,
  readableVisibilities,
  requireHuman,
  visibilityFilter,
} from "@/lib/life/actor";

const session: ApiUser = {
  id: "user-1",
  name: "Ada Example",
  email: "ada@example.com",
  authType: "session",
  scopes: [...API_TOKEN_SCOPES],
};

function token(scopes: string[], label = "Hermes"): ApiUser {
  return {
    id: "user-1",
    name: "Ada Example",
    email: "ada@example.com",
    authType: "token",
    scopes,
    tokenId: "token-1",
    tokenLabel: label,
  };
}

describe("actorFromApiUser", () => {
  it("treats a browser session as the person", () => {
    expect(actorFromApiUser(session)).toEqual({
      userId: "user-1",
      actorType: "user",
      label: null,
      tokenId: null,
      canReadSensitive: true,
      canWriteReviews: true,
      canReadLearning: true,
    });
    // Even a session whose scope list were somehow empty is still the person.
    expect(actorFromApiUser({ ...session, scopes: [] })).toMatchObject({
      actorType: "user",
      canReadSensitive: true,
      canWriteReviews: true,
      canReadLearning: true,
    });
  });

  it("treats a bearer token as an agent, labelled for provenance", () => {
    expect(actorFromApiUser(token(["life:read"]))).toEqual({
      userId: "user-1",
      actorType: "agent",
      label: "Hermes",
      tokenId: "token-1",
      canReadSensitive: false,
      canWriteReviews: false,
      canReadLearning: false,
    });
    expect(actorFromApiUser({ ...token(["life:read"]), tokenLabel: undefined }).label).toBe("API token");
  });

  it("derives capabilities from scopes, with implications", () => {
    expect(actorFromApiUser(token(["life:read", "life:sensitive"])).canReadSensitive).toBe(true);
    expect(actorFromApiUser(token(["life:write"])).canReadSensitive).toBe(false);
    expect(actorFromApiUser(token(["life:reviews"])).canWriteReviews).toBe(true);
    expect(actorFromApiUser(token(["life:write"])).canWriteReviews).toBe(false);
    expect(actorFromApiUser(token(["learning:write"])).canReadLearning).toBe(true);
    expect(actorFromApiUser(token(["learning:read"])).canReadLearning).toBe(true);
  });

  it("never makes a token human, whatever its scopes", () => {
    const actor = actorFromApiUser(token([...API_TOKEN_SCOPES]));
    expect(isHuman(actor)).toBe(false);
    expect(() => requireHuman(actor)).toThrow(expect.objectContaining({ code: "FORBIDDEN", status: 403 }));
  });
});

describe("readableVisibilities", () => {
  it("lets the person read everything", () => {
    expect(readableVisibilities(humanActor("user-1"))).toEqual(["standard", "sensitive", "private"]);
    expect(readableVisibilities(actorFromApiUser(session))).toEqual(["standard", "sensitive", "private"]);
  });

  it("never gives private records to tokens", () => {
    expect(readableVisibilities(actorFromApiUser(token(["life:read"])))).toEqual(["standard"]);
    expect(readableVisibilities(actorFromApiUser(token(["life:read", "life:sensitive"])))).toEqual(["standard", "sensitive"]);
    expect(readableVisibilities(actorFromApiUser(token([...API_TOKEN_SCOPES])))).not.toContain("private");
  });

  it("is reflected in canReadVisibility and visibilityFilter", () => {
    const agent = actorFromApiUser(token(["life:read"]));
    expect(canReadVisibility(agent, "standard")).toBe(true);
    expect(canReadVisibility(agent, "sensitive")).toBe(false);
    expect(canReadVisibility(agent, "private")).toBe(false);
    expect(canReadVisibility(humanActor("user-1"), "private")).toBe(true);
    expect(visibilityFilter(agent)).toEqual({ visibility: { in: ["standard"] } });
  });
});

describe("requireHuman and provenance", () => {
  it("lets the person through", () => {
    expect(() => requireHuman(humanActor("user-1"))).not.toThrow();
  });

  it("uses a custom message", () => {
    expect(() => requireHuman(actorFromApiUser(token(["life:write"])), "Only you can export your data")).toThrow(
      "Only you can export your data",
    );
  });

  it("records where a record came from", () => {
    expect(provenance(humanActor("user-1"))).toEqual({ sourceType: "user", sourceLabel: null, sourceTokenId: null });
    expect(provenance(humanActor("user-1"), "Garmin import")).toEqual({
      sourceType: "user",
      sourceLabel: "Garmin import",
      sourceTokenId: null,
    });
    const agent = actorFromApiUser(token(["life:write"]));
    expect(provenance(agent)).toEqual({ sourceType: "agent", sourceLabel: "Hermes", sourceTokenId: "token-1" });
    expect(provenance(agent, "Nightly sync")).toEqual({ sourceType: "agent", sourceLabel: "Nightly sync", sourceTokenId: "token-1" });
  });
});
