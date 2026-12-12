import { describe, expect, it } from "vitest";
import { safeHref } from "@/components/life/safe-markdown";

describe("safeHref", () => {
  it("keeps http, https and mailto links", () => {
    expect(safeHref("https://example.com/trail-run")).toBe("https://example.com/trail-run");
    expect(safeHref("http://example.com")).toBe("http://example.com/");
    expect(safeHref("mailto:ada@example.com")).toBe("mailto:ada@example.com");
  });

  it.each([
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "  javascript:alert(1)",
    "java\tscript:alert(1)",
    "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "ftp://example.com",
    "//evil.example/path",
    "/relative",
    "#anchor",
    "",
  ])("drops %j", (href) => {
    expect(safeHref(href)).toBeUndefined();
  });

  it("drops a missing href", () => {
    expect(safeHref(undefined)).toBeUndefined();
  });
});
