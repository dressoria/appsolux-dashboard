import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { assertInternalAdmin } from "@/lib/auth/internal-admin";
import { getPrismaClient } from "@/lib/db/prisma";
import { prepareLegalDraft, approveLegalDraft, publishLegalRelease, legalReviewAreas } from "@/lib/legal/publication";
import { missingLegalOperatorFields } from "@/lib/legal/config";
import { legalDocuments } from "@/lib/legal/catalog";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
    assertInternalAdmin(user);

    const prisma = getPrismaClient();
    const releases = await prisma.legalRelease.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { documents: { select: { type: true, version: true, status: true, hash: true } } },
    });

    return NextResponse.json({
      releases,
      requiredDocuments: legalDocuments.map((d) => d.type),
      missingOperatorFields: missingLegalOperatorFields(),
      reviewAreas: [...legalReviewAreas],
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Error" }, { status: 403 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
    assertInternalAdmin(user);

    const body = await req.json();
    const { action } = body;

    if (action === "prepare") {
      const { version, effectiveAt } = body;
      const dir = resolve(process.cwd(), "docs/legal/drafts");
      const contents: Record<string, string> = {};

      const { getLegalOperator } = await import("@/lib/legal/config");
      const operator = getLegalOperator();

      for (const doc of legalDocuments) {
        const filePath = resolve(dir, `${doc.type}.md`);
        if (!filePath.startsWith(dir)) {
          return NextResponse.json({ error: "Ruta no permitida." }, { status: 400 });
        }
        let text = await readFile(filePath, "utf8");
        for (const [key, value] of Object.entries(operator)) {
          if (value) text = text.replaceAll(`{{${key}}}`, value);
        }
        contents[doc.type] = text;
      }

      const release = await prepareLegalDraft({
        version,
        effectiveAt: new Date(effectiveAt),
        contents,
      });

      return NextResponse.json({ id: release.id, hash: release.hash, status: release.status });
    }

    if (action === "approve") {
      const { id, hash, lawyerReference, approvalMode, approverName, approverEmail, approverEvidence, review } = body;
      if (!id || !hash) return NextResponse.json({ error: "id y hash requeridos." }, { status: 400 });
      const approval = approvalMode === "representative"
        ? { mode: "representative-approval" as const, approverName: approverName || "", approverEmail: approverEmail || "", evidence: approverEvidence || "" }
        : { mode: "legal-review" as const, lawyerReference: lawyerReference || "" };
      const release = await approveLegalDraft(id, hash, approval, review || {});
      return NextResponse.json({ id: release.id, hash: release.hash, status: release.status });
    }

    if (action === "publish") {
      const { id, hash } = body;
      if (!id || !hash) return NextResponse.json({ error: "id y hash requeridos." }, { status: 400 });
      const release = await publishLegalRelease(id, hash);
      return NextResponse.json({ id: release.id, hash: release.hash, status: release.status });
    }

    return NextResponse.json({ error: "Acción no válida. Use: prepare, approve, publish." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Error" }, { status: 400 });
  }
}
