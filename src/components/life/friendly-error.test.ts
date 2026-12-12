import { describe, expect, it } from "vitest";
import { friendlyError } from "./friendly-error";

describe("friendlyError", () => {
  it("names the field in everyday words for path-prefixed validation messages", () => {
    expect(friendlyError("title: String must contain at least 1 character(s)")).toBe(
      "Something in this form needs another look: title.",
    );
    expect(friendlyError("domainIds.0: Invalid id")).toMatch(/^Something in this form needs another look: /);
  });

  it("falls back to a generic sentence for bare validation messages", () => {
    expect(friendlyError("Invalid input")).toBe("Something in this form needs another look.");
    expect(friendlyError("Input: Expected object, received string")).toBe(
      "Something in this form needs another look.",
    );
  });

  it("keeps plain messages and covers empty ones", () => {
    expect(friendlyError("That thread no longer exists.")).toBe("That thread no longer exists.");
    expect(friendlyError("")).toBe("Something went wrong. Please try again.");
    expect(friendlyError(undefined)).toBe("Something went wrong. Please try again.");
  });
});
