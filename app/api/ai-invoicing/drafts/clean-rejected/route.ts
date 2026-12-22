import { NextRequest, NextResponse } from "next/server";

import { getPrismaClient } from "@/lib/db/prisma";
import { requireAiInvoicingAccess } from "@/lib/core/require-ai-invoicing-access";
import type { AiInvoiceDraftStatus } from "@prisma/client";

const DELETABLE_STATUSES: AiInvoiceDraftStatus[] = ["DISCARDED"];

export async function POST(req: NextRequest) {
  const access = await requireAiInvoicingAccess();
  if (!access.ok) return access.response;

  const prisma = getPrismaClient();
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const draftId = typeof body.draftId === "string" ? body.draftId : null;

  const drafts = await prisma.aiInvoiceDraft.findMany({
    where: {
      tenantId: access.tenant.id,
      createdByUserId: access.user.id,
      status: { in: DELETABLE_STATUSES },
      ...(draftId ? { id: draftId } : {}),
    },
    select: { id: true },
  });

  if (drafts.length === 0) {
    return NextResponse.json({ ok: true, deleted: 0 });
  }

  const draftIds = drafts.map((d) => d.id);

  await prisma.aiInvoiceProposal.deleteMany({
    where: { draftId: { in: draftIds }, tenantId: access.tenant.id },
  });

  const result = await prisma.aiInvoiceDraft.deleteMany({ where: { id: { in: draftIds } } });

  return NextResponse.json({ ok: true, deleted: result.count });
}
