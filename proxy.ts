import { supportBoundary } from "@/lib/core/admin-support-boundary";
import { isClerkIndependentRoute } from "@/lib/security/clerk-independent-routes";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest, type NextFetchEvent } from "next/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/funciones(.*)",
  "/precios(.*)",
  "/firma(.*)",
  "/blog(.*)",
  "/contacto(.*)",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/login(.*)",
  "/register(.*)",
  "/api/webhooks(.*)",
  "/api/health(.*)",
  "/api/v1/(.*)", // Authenticated by API key, independently of browser sessions.
  "/api/mobile/(.*)", // Mobile app authenticates via Bearer token; route handlers verify auth and return JSON errors.
]);

function getAuthorizedParties(): string[] {
  const raw = process.env.CLERK_AUTHORIZED_PARTIES;

  if (raw) {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return ["https://app.bionvers.com"];
}

const clerkProxy = clerkMiddleware(
  async (auth, request) => {
    const provider = process.env.APPSOLUX_AUTH_PROVIDER?.trim().toLowerCase();

    if (provider !== "clerk") {
      return NextResponse.next();
    }

    if (!isPublicRoute(request)) {
      await auth.protect();
    }
    const identity = await auth();
    const boundary = await supportBoundary(request, { clerkUserId: identity.userId });
    if (boundary) return boundary;
  },
  {
    authorizedParties: getAuthorizedParties(),
  }
);

// Integration requests must never invoke Clerk (including handshake/redirect
// behavior before its callback). Their route handlers validate API keys.
export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  if (process.env.APPSOLUX_AUTH_PROVIDER?.trim().toLowerCase() !== "clerk" || isClerkIndependentRoute(request.nextUrl.pathname)) {
    const boundary = await supportBoundary(request); if (boundary) return boundary;
  }
  // Never trust tenant/request context headers provided by the client.
  const forwarded = new Headers(request.headers);
  forwarded.set("x-facturom-path", request.nextUrl.pathname);
  forwarded.set("x-facturom-method", request.method);
  const response = isClerkIndependentRoute(request.nextUrl.pathname) || process.env.APPSOLUX_AUTH_PROVIDER?.trim().toLowerCase() !== "clerk"
    ? NextResponse.next({ request: { headers: forwarded } }) : await clerkProxy(request, event);
  if (response) {
    response.headers.set("x-middleware-request-x-facturom-path", request.nextUrl.pathname);
    response.headers.set("x-middleware-request-x-facturom-method", request.method);
    const existing = response.headers.get("x-middleware-override-headers");
    response.headers.set("x-middleware-override-headers", [existing, "x-facturom-path", "x-facturom-method"].filter(Boolean).join(","));
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
