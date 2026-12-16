import { hasSupportOrigin } from "@/lib/core/admin-support-policy";
import { cookies } from "next/headers";
import { SUPPORT_COOKIE } from "@/lib/core/admin-support-policy";
import { boundedJson } from "@/lib/core/tabular-file";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/current-user";
import { assertInternalAdmin } from "@/lib/auth/internal-admin";
import {
  startSupportSession,
  SupportSessionError,
} from "@/lib/core/admin-support-session";

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { ok: false, message: "Sesión requerida." },
        { status: 401 },
      );
    }

    assertInternalAdmin(user);

    if (!hasSupportOrigin(req)) throw new SupportSessionError("Origen no autorizado.", 403);
    const body = await boundedJson(req, 8192);

    const result = await startSupportSession(user, {
      tenantId: String(body.tenantId ?? ""),
      reason: String(body.reason ?? ""),
      authorizationRef: String(body.authorizationRef ?? ""),
      scope: body.scope as Parameters<typeof startSupportSession>[1]["scope"] ?? [],
      durationMinutes: body.durationMinutes as number | undefined,
    });

    (await cookies()).set(SUPPORT_COOKIE, result.id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/" });
    return NextResponse.json({ ok: true, session: result });
  } catch (error) {
    const status =
      error instanceof SupportSessionError ? error.status : 403;
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof SupportSessionError
            ? error.message
            : "No se pudo iniciar la sesión.",
      },
      { status },
    );
  }
}
