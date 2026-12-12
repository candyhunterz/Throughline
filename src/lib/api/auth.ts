import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { forbidden, unauthenticated } from "@/lib/api/errors";
import { API_TOKEN_SCOPES, hasScope, type ApiTokenScope } from "@/lib/api/scopes";
import { hashApiToken } from "@/lib/learning/api-token-service";

export type ApiUser = {
  id: string;
  name: string | null;
  email: string | null;
  authType: "session" | "token";
  scopes: string[];
  /** Present for bearer-token requests: which token made the call. */
  tokenId?: string;
  /** Present for bearer-token requests: the token's label, used as provenance. */
  tokenLabel?: string;
};

/** Browser sessions are the human; they hold every scope. */
const SESSION_SCOPES: string[] = [...API_TOKEN_SCOPES];

function bearerToken(request?: Request) {
  const header = request?.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim();
}

export async function requireUser(request?: Request, requiredScope?: ApiTokenScope): Promise<ApiUser> {
  const token = bearerToken(request);
  if (token) {
    const apiToken = await prisma.apiToken.findFirst({
      where: {
        tokenHash: hashApiToken(token),
        revokedAt: null,
      },
      include: { user: true },
    });

    if (!apiToken) {
      throw unauthenticated("Invalid API token");
    }

    if (requiredScope && !hasScope(apiToken.scopes, requiredScope)) {
      throw forbidden("API token does not have the required scope");
    }

    await prisma.apiToken.update({
      where: { id: apiToken.id },
      data: { lastUsedAt: new Date() },
    });

    return {
      id: apiToken.user.id,
      name: apiToken.user.name ?? null,
      email: apiToken.user.email ?? null,
      authType: "token",
      scopes: apiToken.scopes,
      tokenId: apiToken.id,
      tokenLabel: apiToken.label,
    };
  }

  const session = await auth();

  if (!session?.user?.id) {
    throw unauthenticated();
  }

  return {
    id: session.user.id,
    name: session.user.name ?? null,
    email: session.user.email ?? null,
    authType: "session",
    scopes: SESSION_SCOPES,
  };
}

export async function requireSessionUser(): Promise<ApiUser> {
  const session = await auth();

  if (!session?.user?.id) {
    throw unauthenticated();
  }

  return {
    id: session.user.id,
    name: session.user.name ?? null,
    email: session.user.email ?? null,
    authType: "session",
    scopes: SESSION_SCOPES,
  };
}
