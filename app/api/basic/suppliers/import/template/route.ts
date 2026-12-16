import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor } from "@/lib/core/import-http";
import ExcelJS from "exceljs";


import { supplierColumns } from "@/lib/core/supplier-import";

async function GETHandler() {
  await importActor("suppliers", false);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Proveedores");
  sheet.addRow([...supplierColumns]);
  sheet.getRow(1).font = { bold: true };
  sheet.addRow(["RUC", "1790016919001", "Proveedor Ejemplo", "Ejemplo", "contacto@ejemplo.com", "+593999999999", "Dirección", "Ecuador", "Pichincha", "Quito", "Nacional", "Web", "", "Fila de ejemplo: reemplazar o eliminar"]);
  const docsSheet = workbook.addWorksheet("Instrucciones");
  docsSheet.columns = [{ width: 30 }, { width: 80 }];
  docsSheet.addRows([
    ["Campo", "Descripción"],
    ["identificationType", "RUC | CEDULA | PASSPORT | FOREIGN_ID — Si vacío se infiere: 10 dígitos → CEDULA, 13 → RUC"],
    ["identification", "Obligatorio. Número de identificación."],
    ["name", "Obligatorio. Razón social o nombre completo."],
    ["tradeName", "Opcional. Nombre comercial."],
    ["email", "Opcional. Vacío no genera correos ficticios."],
    ["phone", "Opcional."],
    ["address", "Opcional."],
    ["country", "Opcional. Default: Ecuador."],
    ["province", "Opcional."],
    ["city", "Opcional."],
    ["", ""],
    ["NOTAS", ""],
    ["Existentes", "Si un proveedor ya existe (misma identificación), se omite sin bloquear la importación."],
    ["Duplicados en archivo", "Si una identificación aparece más de una vez, solo se importa la primera."],
    ["Límite", "Máximo 2,000 filas por archivo."],
  ]);
  docsSheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((column) => { column.width = 22; column.numFmt = "@"; });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(Buffer.from(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="formato-proveedores.xlsx"',
    },
  });
}

export const GET = withSupportAudit(GETHandler);
