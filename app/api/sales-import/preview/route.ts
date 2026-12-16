import { boundedForm } from "@/lib/core/tabular-file";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import { NextResponse } from "next/server";

import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { readImportFile, buildImportPreview } from "@/lib/core/sales-import-v2";
import { parseSalesXml } from "@/lib/core/sales-xml-import";
import type { ImportPreview } from "@/lib/core/sales-import-v2";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_ROWS = 5000;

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

  const ext = file.name.toLowerCase();
  if (!ext.endsWith(".csv") && !ext.endsWith(".xlsx") && !ext.endsWith(".xml")) {
    return NextResponse.json({ ok: false, error: "Solo se aceptan archivos CSV, XLSX o XML." }, { status: 400 });
  }

  const importMode = String(formData.get("importMode") ?? "HISTORICAL");
  if (!["HISTORICAL", "MIGRATION", "NEW_SALE"].includes(importMode)) {
    return NextResponse.json({ ok: false, error: "Modalidad de importación inválida." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  if (ext.endsWith(".xml")) {
    const xmlString = buffer.toString("utf8");
    const parsed = parseSalesXml(xmlString);

    if (!parsed.accessKey && !parsed.documentNumber) {
      return NextResponse.json({ ok: false, error: "El XML no contiene un comprobante válido." }, { status: 400 });
    }

    const preview: ImportPreview = {
      documents: [{
        serie: parsed.documentNumber ?? "",
        documentType: parsed.documentType ?? "INVOICE",
        accessKey: parsed.accessKey,
        issueDate: parsed.issueDate ?? "",
        customerName: parsed.customerName ?? "Desconocido",
        customerIdentification: parsed.customerIdentification ?? "",
        subtotal: parsed.subtotal,
        tax: parsed.taxTotal,
        total: parsed.total,
        itemCount: parsed.items.length,
        status: "VALID",
        messages: ["OK"],
      }],
      totalDocuments: 1,
      totalRows: parsed.items.length || 1,
      validDocuments: 1,
      warningDocuments: 0,
      errorDocuments: 0,
      duplicateDocuments: 0,
      totalAmount: parsed.total,
    };

    return NextResponse.json({ ok: true, fileName: file.name, preview, importMode });
  }

  let rows: Awaited<ReturnType<typeof readImportFile>>;
  try { rows = await readImportFile(buffer, file.name); } catch { return NextResponse.json({ ok: false, error: "Archivo inválido. Revisa el formato y las celdas." }, { status: 400 }); }

  if (rows.length === 0) {
    return NextResponse.json({ ok: false, error: "El archivo no contiene filas." }, { status: 400 });
  }

  if (rows.length > MAX_ROWS) {
    return NextResponse.json({ ok: false, error: `El archivo excede el límite de ${MAX_ROWS} filas.` }, { status: 400 });
  }

  rows = rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [k, sanitizeFormulaInjection(v)]),
    ) as typeof row,
  );

  const preview = await buildImportPreview(tenant.id, rows);

  return NextResponse.json({ ok: true, fileName: file.name, preview, importMode });
}
