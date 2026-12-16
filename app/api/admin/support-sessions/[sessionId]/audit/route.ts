import { SupportSessionError } from "@/lib/core/admin-support-session";
import { getPrismaClient } from "@/lib/db/prisma";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/current-user";
import { assertInternalAdmin } from "@/lib/auth/internal-admin";
import { getSupportSessionAuditLog } from "@/lib/core/admin-support-session";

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
    if (!await getPrismaClient().adminSupportSession.findFirst({ where: { id: sessionId, adminUserId: user.id } })) return NextResponse.json({ message: "Sesión no encontrada." }, { status: 404 });
    const entries = await getSupportSessionAuditLog(sessionId);

    return NextResponse.json({ ok: true, entries });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof SupportSessionError
            ? error.message
            : "Error al obtener auditoría.",
      },
      { status: 403 },
    );
  }
}
