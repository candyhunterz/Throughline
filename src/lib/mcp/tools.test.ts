import { describe, expect, it } from "vitest";
import { LIFE_TOOLS } from "@/lib/mcp/tools";
import { buildRouteRequest } from "@/lib/mcp/server";

describe("MCP tool table", () => {
  it("has unique names and an object input schema that names every path argument", () => {
    const names = LIFE_TOOLS.map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
    for (const tool of LIFE_TOOLS) {
      expect(tool.inputSchema.type, tool.name).toBe("object");
      const properties = Object.keys((tool.inputSchema.properties as object) ?? {});
      for (const arg of [...(tool.pathArgs ?? []), ...(tool.queryArgs ?? [])]) {
        expect(properties, `${tool.name}.${arg}`).toContain(arg);
      }
      for (const arg of tool.pathArgs ?? []) expect(tool.path).toContain(`:${arg}`);
      expect(tool.readOnly).toBe(tool.method === "GET");
    }
  });

  it("offers nothing that only the person may do", () => {
    const paths = LIFE_TOOLS.map((tool) => tool.path).join(" ");
    for (const humanOnly of ["/export", "/data", "/settings", "/pending/resolve", "/api-tokens"]) {
      expect(paths).not.toContain(humanOnly);
    }
    expect(LIFE_TOOLS.some((tool) => (tool.method as string) === "DELETE")).toBe(false);
  });
});

describe("buildRouteRequest", () => {
  const tool = (name: string) => LIFE_TOOLS.find((candidate) => candidate.name === name)!;

  it("puts list arguments in the query string and forwards only the bearer header", () => {
    const built = buildRouteRequest(tool("list_outcomes"), { status: ["reported", "confirmed"], from: "2026-12", ignored: "x" }, "https://example.test", "Bearer abc");
    if ("error" in built) throw new Error(built.error);
    const url = new URL(built.request.url);
    expect(url.pathname).toBe("/api/life/outcomes");
    expect(url.searchParams.get("status")).toBe("reported,confirmed");
    expect(url.searchParams.get("from")).toBe("2026-12");
    expect(url.searchParams.has("ignored")).toBe(false);
    expect(built.request.headers.get("authorization")).toBe("Bearer abc");
    expect(built.request.headers.get("cookie")).toBeNull();
  });

  it("fills the path from id and sends the rest as the body", async () => {
    const built = buildRouteRequest(tool("update_thread"), { id: "cabc123", title: "New" }, "https://example.test", "Bearer abc");
    if ("error" in built) throw new Error(built.error);
    expect(new URL(built.request.url).pathname).toBe("/api/life/threads/cabc123");
    expect(built.params).toEqual({ id: "cabc123" });
    expect(await built.request.json()).toEqual({ title: "New" });
  });

  it("encodes path arguments and refuses missing ones", () => {
    const built = buildRouteRequest(tool("get_thread"), { id: "../settings" }, "https://example.test", "Bearer abc");
    if ("error" in built) throw new Error(built.error);
    expect(new URL(built.request.url).pathname).toBe("/api/life/threads/..%2Fsettings");
    expect("error" in buildRouteRequest(tool("get_thread"), {}, "https://example.test", "Bearer abc")).toBe(true);
  });
});
