import { NextResponse } from "next/server";
import type { SalesImportMode } from "@prisma/client";

import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getPrismaClient } from "@/lib/db/prisma";
import { importBatchXml } from "@/lib/core/sales-xml-import";

const MAX_XML_FILE_SIZE = 5 * 1024 * 1024; // 5 MB per file
const VALID_MODES: SalesImportMode[] = ["HISTORICAL", "MIGRATION", "NEW_SALE"];

export async function POST(request: Request) {
  const { user, tenant } = await requireDashboardSession();

  if (!hasPermission(user, "erp:manage")) {
    return NextResponse.json({ ok: false, error: "No tiene permisos para importar." }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Datos no recibidos." }, { status: 400 });
  }

  const importMode = String(formData.get("importMode") ?? "HISTORICAL") as SalesImportMode;
  if (!VALID_MODES.includes(importMode)) {
    return NextResponse.json({ ok: false, error: "Modalidad de importación inválida." }, { status: 400 });
  }

  const expectedIssuerRuc = formData.get("expectedIssuerRuc")
    ? String(formData.get("expectedIssuerRuc"))
    : null;

  const files: Array<{ fileName: string; content: string }> = [];
  for (const [key, value] of formData.entries()) {
    if (key === "files" && value instanceof File) {
      if (value.size > MAX_XML_FILE_SIZE) {
        return NextResponse.json(
          { ok: false, error: `El archivo "${value.name}" excede el límite de 5 MB.` },
          { status: 413 },
        );
      }
      if (!value.name.toLowerCase().endsWith(".xml")) {
        return NextResponse.json(
          { ok: false, error: `"${value.name}" no es un archivo XML.` },
          { status: 400 },
        );
      }
      const buffer = Buffer.from(await value.arrayBuffer());
      files.push({ fileName: value.name, content: buffer.toString("utf8") });
    }
  }

  if (files.length === 0) {
    return NextResponse.json({ ok: false, error: "No se recibieron archivos XML." }, { status: 400 });
  }

  const prisma = getPrismaClient();

  const batch = await prisma.salesImportBatch.create({
    data: {
      tenantId: tenant.id,
      createdByUserId: user.id,
      fileName: files.length === 1 ? files[0].fileName : `${files.length} archivos XML`,
      sourceType: "XML",
      importMode,
      status: "PROCESSING",
      totalRows: files.length,
      totalDocuments: files.length,
    },
  });

  const result = await importBatchXml(
    tenant.id,
    files.map((f) => ({ fileName: f.fileName, content: f.content })),
    expectedIssuerRuc,
    batch.id,
    importMode,
  );

  await prisma.salesImportBatch.update({
    where: { id: batch.id },
    data: {
      status: result.errors.length > 0
        ? (result.imported > 0 ? "PARTIAL" : "FAILED")
        : "COMPLETED",
      importedSales: result.imported,
      skippedSales: result.skipped,
      errorMessages: result.errors.length > 0 ? (result.errors as unknown as import("@prisma/client").Prisma.InputJsonValue) : undefined,
      completedAt: new Date(),
    },
  });

  return NextResponse.json({
    ok: true,
    batchId: batch.id,
    importMode,
    imported: result.imported,
    skipped: result.skipped,
    errors: result.errors,
    results: result.results,
  });
}
