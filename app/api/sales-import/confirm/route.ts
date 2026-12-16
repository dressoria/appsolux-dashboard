import { boundedForm } from "@/lib/core/tabular-file";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import { NextResponse } from "next/server";
import type { SalesImportMode } from "@prisma/client";

import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getPrismaClient } from "@/lib/db/prisma";
import {
  readImportFile,
  buildImportPreview,
  confirmImportV2,
  MAX_FILE_SIZE_MB,
  MAX_IMPORT_ROWS,
  type ConfirmImportOptions,
} from "@/lib/core/sales-import-v2";
import { applyBatchEffects } from "@/lib/core/sales-import-effects";

const MAX_FILE_SIZE = MAX_FILE_SIZE_MB * 1024 * 1024;
const VALID_MODES: SalesImportMode[] = ["HISTORICAL", "MIGRATION", "NEW_SALE"];

function sanitizeFormulaInjection(value: unknown): unknown {
  if (typeof value !== "string") return value;
  if (/^[=+\-@\t\r\n]/.test(value) && value.length > 1) {
    return "'" + value;
  }
  return value;
}

export async function POST(request: Request) {
  const { user, tenant } = await requireDashboardSession();

  if (!hasPermission(user, "erp:manage")) {
    return NextResponse.json({ ok: false, error: "No tiene permisos para importar." }, { status: 403 });
  }

  await requireTenantOperationalAccess(tenant.id);
  let formData: FormData;
  try {
    formData = await boundedForm(request);
  } catch {
    return NextResponse.json({ ok: false, error: "Archivo no recibido." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Archivo no válido." }, { status: 400 });
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ ok: false, error: "El archivo excede el límite de 10 MB." }, { status: 400 });
  }

  const importMode = (String(formData.get("importMode") ?? "HISTORICAL")) as SalesImportMode;
  if (!VALID_MODES.includes(importMode)) {
    return NextResponse.json({ ok: false, error: "Modalidad de importación inválida." }, { status: 400 });
  }

  const warehouseId = formData.get("warehouseId") ? String(formData.get("warehouseId")) : null;

  const prisma = getPrismaClient();

  const activeBatch = await prisma.salesImportBatch.findFirst({
    where: { tenantId: tenant.id, status: "PROCESSING" },
    select: { id: true },
  });
  if (activeBatch) {
    return NextResponse.json(
      { ok: false, error: "Ya hay una importación en proceso. Espere a que termine antes de iniciar otra." },
      { status: 409 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let rows: Awaited<ReturnType<typeof readImportFile>>;
  try { rows = await readImportFile(buffer, file.name); } catch { return NextResponse.json({ ok: false, error: "Archivo inválido. Revisa el formato y las celdas." }, { status: 400 }); }

  if (rows.length === 0) {
    return NextResponse.json({ ok: false, error: "El archivo no contiene filas." }, { status: 400 });
  }

  if (rows.length > MAX_IMPORT_ROWS) {
    return NextResponse.json(
      { ok: false, error: `El archivo excede el límite de ${MAX_IMPORT_ROWS} filas.` },
      { status: 413 },
    );
  }

  rows = rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [k, sanitizeFormulaInjection(v)]),
    ) as typeof row,
  );

  const preview = await buildImportPreview(tenant.id, rows);
  if (preview.errorDocuments > 0 && preview.validDocuments === 0 && preview.warningDocuments === 0) {
    return NextResponse.json(
      { ok: false, error: "El archivo contiene errores que impiden la importación.", preview },
      { status: 400 },
    );
  }

  const ext = file.name.toLowerCase();
  const sourceType = ext.endsWith(".csv") ? "CSV" : "XLSX";

  const batch = await prisma.salesImportBatch.create({
    data: {
      tenantId: tenant.id,
      createdByUserId: user.id,
      fileName: file.name,
      sourceType,
      importMode,
      warehouseId,
      status: "PROCESSING",
      totalRows: preview.totalRows,
      validRows: preview.validDocuments,
      warningRows: preview.warningDocuments,
      errorRows: preview.errorDocuments,
      totalDocuments: preview.totalDocuments,
    },
  });

  const createMissingCustomers = formData.get("createMissingCustomers") === "true";

  const confirmOptions: ConfirmImportOptions = {
    importMode: importMode as ConfirmImportOptions["importMode"],
    createMissingCustomers,
    warehouseId: warehouseId ?? undefined,
  };

  const result = await confirmImportV2(tenant.id, user.id, batch.id, rows, confirmOptions);

  if (importMode === "MIGRATION" && result.imported > 0) {
    try {
      await applyBatchEffects(tenant.id, batch.id, {
        warehouseId: warehouseId ?? undefined,
        applyInventory: true,
        applyReceivables: true,
        applyCollections: true,
        applyAccounting: true,
        actorUserId: user.id,
      });
    } catch (effectsError) {
      console.error("sales-import: effects application failed for batch", batch.id, effectsError);
    }
  }

  return NextResponse.json({
    ok: true,
    batchId: batch.id,
    importMode,
    imported: result.imported,
    skipped: result.skipped,
    errors: result.errors,
    totalAmount: result.totalAmount,
  });
}
