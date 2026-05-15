import NextAuth from "next-auth";
import authConfig from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const { pathname } = req.nextUrl;

  const isAuthRoute = pathname.startsWith("/api/auth");
  const isHealthRoute = pathname === "/api/health";
  const isApiRoute = pathname.startsWith("/api/");
  const isLoginPage = pathname === "/login";
  const isShareRoute = pathname.startsWith("/share/");
  const isInviteRoute = pathname.startsWith("/invite/");

  if (isAuthRoute || isHealthRoute || isShareRoute || isInviteRoute) return;

  if (isApiRoute && req.headers.get("authorization")?.startsWith("Bearer ")) {
    return;
  }

  if (isApiRoute && !isLoggedIn) {
    return Response.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Authentication required",
        },
      },
      { status: 401 },
    );
  }

  if (!isLoggedIn && !isLoginPage) {
    const loginUrl = new URL("/login", req.nextUrl);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return Response.redirect(loginUrl);
  }

  if (isLoggedIn && isLoginPage) {
    return Response.redirect(new URL("/", req.nextUrl));
  }
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.json|icons/).*)"],
};
