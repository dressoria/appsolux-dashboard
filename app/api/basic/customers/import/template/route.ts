import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor } from "@/lib/core/import-http";
import ExcelJS from "exceljs";


import { customerColumns } from "@/lib/core/customer-import";

async function GETHandler() {
  await importActor("customers", false);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Clientes");

  sheet.addRow([...customerColumns]);
  sheet.getRow(1).font = { bold: true };

  sheet.addRow([
    "RUC",
    "1790016919001",
    "Empresa Ejemplo",
    "Ejemplo",
    "contacto@ejemplo.com",
    "+593999999999",
    "Dirección",
    "Ecuador",
    "Pichincha",
    "Quito",
    "",
    "",
    "",
    "Empresa",
    "Referido",
    "",
    "Fila de ejemplo: reemplazar o eliminar",
  ]);

  const docsSheet = workbook.addWorksheet("Instrucciones");
  docsSheet.columns = [{ width: 30 }, { width: 80 }];
  const instructions: [string, string][] = [
    ["Campo", "Descripción"],
    ["identificationType", "RUC | CEDULA | PASSPORT | FOREIGN_ID — Si vacío se infiere: 10 dígitos → CEDULA, 13 dígitos → RUC"],
    ["identification", "Obligatorio. Número de identificación del cliente."],
    ["name", "Obligatorio. Razón social o nombre completo."],
    ["tradeName", "Opcional. Nombre comercial."],
    ["email", "Opcional. Vacío no genera correos ficticios."],
    ["phone", "Opcional. Sin teléfono ficticio."],
    ["address", "Opcional. No se sobrescriben direcciones existentes con celdas vacías."],
    ["country", "Opcional. Si vacío se usa: Ecuador"],
    ["province", "Opcional. Puede quedar vacío."],
    ["city", "Opcional. Puede quedar vacío."],
    ["parish", "Opcional. Puede quedar vacío."],
    ["", ""],
    ["NOTAS", ""],
    ["Clientes existentes", "Si un cliente ya existe (misma identificación), se omite automáticamente sin bloquear la importación."],
    ["Duplicados en archivo", "Si una identificación aparece más de una vez, solo se importa la primera fila."],
    ["Límite de filas", "Máximo 2,000 filas por archivo."],
  ];
  instructions.forEach((row, i) => {
    docsSheet.addRow(row);
    if (i === 0) docsSheet.getRow(1).font = { bold: true };
  });

  sheet.columns.forEach((column) => { column.width = 22; column.numFmt = "@"; });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(Buffer.from(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="formato-clientes.xlsx"',
    },
  });
}

export const GET = withSupportAudit(GETHandler);
