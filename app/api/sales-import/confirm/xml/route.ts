import { NextResponse } from "next/server";
import type { SalesImportMode } from "@prisma/client";

import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getPrismaClient } from "@/lib/db/prisma";
import { importSalesXml } from "@/lib/core/sales-xml-import";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB per file
const MAX_TOTAL_SIZE = 50 * 1024 * 1024; // 50 MB total
const MAX_FILES = 200;

export async function POST(request: Request) {
  const { user, tenant } = await requireDashboardSession();

  if (!hasPermission(user, "erp:manage")) {
    return NextResponse.json({ ok: false, error: "No tiene permisos para importar." }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Archivos no recibidos." }, { status: 400 });
  }

  const files = formData.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    const single = formData.get("file");
    if (single instanceof File) files.push(single);
  }

  if (files.length === 0) {
    return NextResponse.json({ ok: false, error: "No se recibieron archivos XML." }, { status: 400 });
  }

  if (files.length > MAX_FILES) {
    return NextResponse.json({ ok: false, error: `Máximo ${MAX_FILES} archivos por importación.` }, { status: 400 });
  }

  let totalSize = 0;
  for (const f of files) {
    if (f.size > MAX_FILE_SIZE) {
      return NextResponse.json({ ok: false, error: `"${f.name}" excede el límite de 5 MB.` }, { status: 400 });
    }
    totalSize += f.size;
  }
  if (totalSize > MAX_TOTAL_SIZE) {
    return NextResponse.json({ ok: false, error: "Los archivos combinados exceden 50 MB." }, { status: 400 });
  }

  const importMode = (String(formData.get("importMode") ?? "HISTORICAL")) as SalesImportMode;
  if (!["HISTORICAL", "MIGRATION", "NEW_SALE"].includes(importMode)) {
    return NextResponse.json({ ok: false, error: "Modalidad de importación inválida." }, { status: 400 });
  }

  const prisma = getPrismaClient();

  const activeBatch = await prisma.salesImportBatch.findFirst({
    where: { tenantId: tenant.id, status: "PROCESSING" },
    select: { id: true },
  });
  if (activeBatch) {
    return NextResponse.json(
      { ok: false, error: "Ya hay una importación en proceso." },
      { status: 409 },
    );
  }

  const tenantData = await prisma.tenant.findUnique({
    where: { id: tenant.id },
    select: { taxIdentificationValue: true },
  });
  const issuerRuc = tenantData?.taxIdentificationValue ?? null;

  const batch = await prisma.salesImportBatch.create({
    data: {
      tenantId: tenant.id,
      createdByUserId: user.id,
      fileName: files.length === 1 ? files[0].name : `${files.length} archivos XML`,
      sourceType: "XML",
      importMode,
      status: "PROCESSING",
      totalDocuments: files.length,
      totalRows: files.length,
    },
  });

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const file of files) {
    if (!file.name.toLowerCase().endsWith(".xml")) {
      errors.push(`"${file.name}": no es un archivo XML.`);
      continue;
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const xmlString = buffer.toString("utf8");

    if (xmlString.includes("<!ENTITY") || xmlString.includes("<!DOCTYPE")) {
      errors.push(`"${file.name}": XML con declaraciones DOCTYPE/ENTITY no permitido.`);
      continue;
    }

    try {
      const result = await importSalesXml(tenant.id, xmlString, issuerRuc);
      if (result.ok) {
        imported++;
        if (result.externalDocumentId) {
          await prisma.externalSalesDocument.update({
            where: { id: result.externalDocumentId },
            data: { importBatchId: batch.id, importMode, createdByUserId: user.id },
          });
        }
      } else if (result.error.includes("ya está registrado") || result.error.includes("ya existe")) {
        skipped++;
      } else {
        errors.push(`"${file.name}": ${result.error}`);
      }
    } catch (err) {
      errors.push(`"${file.name}": ${err instanceof Error ? err.message : "error al procesar."}`);
    }
  }

  const batchDocs = await prisma.externalSalesDocument.aggregate({
    where: { importBatchId: batch.id },
    _sum: { total: true },
  });
  const totalAmount = Number(batchDocs._sum.total ?? 0);

  const status = errors.length > 0 ? (imported > 0 ? "PARTIAL" : "FAILED") : "COMPLETED";

  await prisma.salesImportBatch.update({
    where: { id: batch.id },
    data: {
      status,
      importedSales: imported,
      skippedSales: skipped,
      totalAmount,
      errorMessages: errors.length > 0 ? errors : undefined,
      completedAt: new Date(),
    },
  });

  return NextResponse.json({
    ok: true,
    batchId: batch.id,
    imported,
    skipped,
    errors,
    totalAmount,
  });
}
