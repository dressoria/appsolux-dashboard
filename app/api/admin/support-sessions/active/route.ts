import { SupportSessionError } from "@/lib/core/admin-support-session";
import { hasSupportOrigin } from "@/lib/core/admin-support-policy";
import { cookies } from "next/headers";
import { SUPPORT_COOKIE } from "@/lib/core/admin-support-policy";
import { endSupportSession } from "@/lib/core/admin-support-session";
import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/current-user";
import { assertInternalAdmin } from "@/lib/auth/internal-admin";
import { getActiveSupportSession } from "@/lib/core/admin-support-session";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { ok: false, message: "Sesión requerida." },
        { status: 401 },
      );
    }

    assertInternalAdmin(user);

    const session = await getActiveSupportSession(user);

    return NextResponse.json({ ok: true, session });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof SupportSessionError
            ? error.message
            : "No se pudo obtener la sesión.",
      },
      { status: 403 },
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ message: "Sesión requerida." }, { status: 401 });
  try {
    assertInternalAdmin(user);
    if (!hasSupportOrigin(request)) return NextResponse.json({ message: "Origen no autorizado." }, { status: 403 });
    const active = await getActiveSupportSession(user);
    if (active) await endSupportSession(active.id, user);
    (await cookies()).delete(SUPPORT_COOKIE);
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ message: "No se pudo salir del soporte." }, { status: 403 }); }
}
