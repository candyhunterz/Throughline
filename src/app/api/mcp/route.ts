import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { handleApiError } from "@/lib/api/response";
import { handleMcpRequest } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 1024 * 1024;

function unauthenticated(message: string) {
  return NextResponse.json(
    { error: { code: "UNAUTHENTICATED", message } },
    { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="throughline"' } },
  );
}

/**
 * MCP endpoint (Streamable HTTP, stateless) for agents that connect through connectors,
 * such as Muse. Authenticate with an API token: `Authorization: Bearer <token>`. Browser
 * sessions are refused here, so a page cannot drive it with the person's cookie.
 */
async function handle(request: Request) {
  if (!request.headers.get("authorization")?.startsWith("Bearer ")) {
    return unauthenticated("Send an API token as 'Authorization: Bearer <token>'");
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: { code: "PAYLOAD_TOO_LARGE", message: "Request too large" } }, { status: 413 });
  }
  try {
    const user = await requireUser(request);
    if (user.authType !== "token") return unauthenticated("An API token is required");
    return await handleMcpRequest(request, user);
  } catch (error) {
    return handleApiError(error);
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
