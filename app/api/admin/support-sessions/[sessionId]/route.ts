import { hasSupportOrigin } from "@/lib/core/admin-support-policy";
import { cookies } from "next/headers";
import { SUPPORT_COOKIE } from "@/lib/core/admin-support-policy";
import { getPrismaClient } from "@/lib/db/prisma";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/current-user";
import { assertInternalAdmin } from "@/lib/auth/internal-admin";
import {
  endSupportSession,
  validateSupportSession,
  SupportSessionError,
} from "@/lib/core/admin-support-session";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { ok: false, message: "Sesión requerida." },
        { status: 401 },
      );
    }

    assertInternalAdmin(user);

    const { sessionId } = await params;
    const own = await getPrismaClient().adminSupportSession.findFirst({ where: { id: sessionId, adminUserId: user.id }, select: { id: true } });
    const session = own ? await validateSupportSession(sessionId) : null;

    if (!session) {
      return NextResponse.json(
        { ok: false, message: "Sesión no encontrada o expirada." },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true, session });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error ? error.message : "Error al validar sesión.",
      },
      { status: 403 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { ok: false, message: "Sesión requerida." },
        { status: 401 },
      );
    }

    assertInternalAdmin(user);

    const { sessionId } = await params;
    if (!hasSupportOrigin(_req)) throw new SupportSessionError("Origen no autorizado.", 403);
    const current = await getPrismaClient().adminSupportSession.findFirst({ where: { id: sessionId, adminUserId: user.id } });
    if (!current) throw new SupportSessionError("Sesión no encontrada.", 404);
    if (current.status === "ACTIVE") await endSupportSession(sessionId, user);
    (await cookies()).delete(SUPPORT_COOKIE);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const status =
      error instanceof SupportSessionError ? error.status : 403;
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error ? error.message : "Error al cerrar sesión.",
      },
      { status },
    );
  }
}
