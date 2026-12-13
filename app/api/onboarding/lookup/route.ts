import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { lookupSriTaxpayer } from "@/lib/core/sri-taxpayer-lookup";

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id")?.replace(/\D/g, "") ?? "";
  if (id.length !== 10 && id.length !== 13) {
    return NextResponse.json({ error: "Identificación debe tener 10 o 13 dígitos." }, { status: 400 });
  }

  try {
    const result = await lookupSriTaxpayer(id);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ found: false, identification: id, queriedAt: new Date().toISOString() });
  }
}
