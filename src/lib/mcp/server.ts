import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema, type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ApiUser } from "@/lib/api/auth";
import { hasScope } from "@/lib/api/scopes";
import { LIFE_TOOLS, type LifeTool } from "@/lib/mcp/tools";

export const MCP_SERVER_NAME = "throughline";
export const MCP_SERVER_VERSION = "1.0.0";

const INSTRUCTIONS = [
  "Throughline is long-term memory for one person's life: a life remembered, not a life scored.",
  "Call get_context first. Treat agentInterpretations and unconfirmedClaims as hypotheses, never as facts.",
  "What you report is stored as reported or proposed and waits for the person; you cannot confirm, verify, accept proposals, change settings, export or delete.",
  "Send a dedupeKey from a stable source id on every outcome, activity and event, and an idempotencyKey on writes you might retry.",
  "Do not use streaks, scores or pressure in anything you write. Do not store secrets or credentials in records.",
].join(" ");

function toolsFor(user: ApiUser) {
  return LIFE_TOOLS.filter((tool) => hasScope(user.scopes, tool.scope));
}

function asList(value: unknown) {
  return Array.isArray(value) ? value.map(String).join(",") : String(value);
}

/**
 * Turns MCP tool arguments into a request to the tool's Life API route. The request
 * carries only the caller's Authorization header (no cookies), so the route treats it
 * exactly like a direct bearer-token call.
 */
export function buildRouteRequest(tool: LifeTool, args: Record<string, unknown>, origin: string, authorization: string) {
  const params: Record<string, string> = {};
  let path = tool.path;
  for (const name of tool.pathArgs ?? []) {
    const value = args[name];
    if (typeof value !== "string" || value.length === 0 || value.length > 100) {
      return { error: `${name} is required` } as const;
    }
    params[name] = value;
    path = path.replace(`:${name}`, encodeURIComponent(value));
  }
  const url = new URL(path, origin);
  const headers = new Headers({ authorization });
  let body: string | undefined;
  if (tool.method === "GET") {
    for (const name of tool.queryArgs ?? []) {
      const value = args[name];
      if (value === undefined || value === null || value === "") continue;
      url.searchParams.set(name, asList(value));
    }
  } else {
    const payload = Object.fromEntries(Object.entries(args).filter(([key]) => !(tool.pathArgs ?? []).includes(key)));
    body = JSON.stringify(payload);
    headers.set("content-type", "application/json");
  }
  return { request: new Request(url, { method: tool.method, headers, body }), params } as const;
}

function textResult(payload: unknown, isError = false): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }], isError };
}

async function callTool(tool: LifeTool, args: Record<string, unknown>, origin: string, authorization: string) {
  const built = buildRouteRequest(tool, args, origin, authorization);
  if ("error" in built) return textResult({ error: { code: "VALIDATION_ERROR", message: built.error } }, true);
  const response = await tool.handler(built.request, { params: Promise.resolve(built.params) });
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { error: { code: "SERVER_ERROR", message: "Unreadable response" } };
  }
  if (!response.ok) return textResult(payload, true);
  // 202 is a proposal waiting for the person: still a success for the caller.
  return { ...textResult(payload), structuredContent: payload as Record<string, unknown> };
}

/** A fresh, stateless MCP server for one HTTP request by one authenticated token. */
export function createLifeMcpServer(user: ApiUser, origin: string, authorization: string) {
  const server = new Server(
    { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
    { capabilities: { tools: {} }, instructions: INSTRUCTIONS },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: toolsFor(user).map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema as { type: "object" },
      annotations: {
        title: tool.title,
        readOnlyHint: tool.readOnly,
        destructiveHint: false,
        idempotentHint: tool.readOnly,
        openWorldHint: false,
      },
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const tool = toolsFor(user).find((candidate) => candidate.name === request.params.name);
    if (!tool) {
      return textResult({ error: { code: "NOT_FOUND", message: `Unknown tool, or your token lacks its scope: ${request.params.name}` } }, true);
    }
    const args = (request.params.arguments ?? {}) as Record<string, unknown>;
    return callTool(tool, args, origin, authorization);
  });

  return server;
}

/** Handles one Streamable HTTP request: stateless, JSON responses, no server-sent events. */
export async function handleMcpRequest(request: Request, user: ApiUser) {
  const authorization = request.headers.get("authorization") ?? "";
  const origin = new URL(request.url).origin;
  const server = createLifeMcpServer(user, origin, authorization);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await transport.close();
    await server.close();
  }
}
