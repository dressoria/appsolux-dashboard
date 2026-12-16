import "@/lib/security/server-only";
import ExcelJS from "exceljs";
import { readMappedFile } from "./tabular-file";
import { PRODUCT_TAX_OPTIONS } from "./inventory-product-input";
import { type ImportRow } from "./inventory-import";
import { productImportColumns, type ProductImportRow } from "./product-import";

export async function productImportTemplate() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Productos");
  sheet.addRow([...productImportColumns]);
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((column) => { column.width = 21; column.numFmt = "@"; });
  const ivaColIdx = productImportColumns.indexOf("iva") + 1;
  const tipoColIdx = 1;
  const ctrlInvColIdx = productImportColumns.indexOf("controlar_inventario") + 1;
  const activoColIdx = productImportColumns.indexOf("activo") + 1;
  for (let row = 2; row <= 2001; row++) {
    sheet.getCell(row, tipoColIdx).dataValidation = {
      type: "list", allowBlank: true, showErrorMessage: true,
      errorTitle: "Valor inválido", error: "Selecciona un valor de la lista.",
      formulae: ['"PRODUCTO,SERVICIO,COMBO"'],
    };
    sheet.getCell(row, ivaColIdx).dataValidation = {
      type: "list", allowBlank: true, showErrorMessage: true,
      errorTitle: "Valor inválido", error: "Selecciona un valor de la lista.",
      formulae: [`"${PRODUCT_TAX_OPTIONS.map(option => option.value).join(",")}"`],
    };
    sheet.getCell(row, ctrlInvColIdx).dataValidation = {
      type: "list", allowBlank: true, showErrorMessage: true,
      errorTitle: "Valor inválido", error: "Selecciona un valor de la lista.",
      formulae: ['"true,false"'],
    };
    sheet.getCell(row, activoColIdx).dataValidation = {
      type: "list", allowBlank: true, showErrorMessage: true,
      errorTitle: "Valor inválido", error: "Selecciona un valor de la lista.",
      formulae: ['"true,false"'],
    };
  }
  const help = workbook.addWorksheet("Instrucciones");
  help.addRows([
    ["IVA", PRODUCT_TAX_OPTIONS.map(option => `${option.value}: ${option.label}`).join("; ")],
    ["Precios", "Netos sin IVA; vacíos = 0; nunca negativos. Acepta punto o coma decimal."],
    ["Catálogos", "Usa nombre existente; unidad y bodega también aceptan código. Vacíos usan defaults existentes."],
    ["Stock", "Stock inicial y mínimo: enteros no negativos. SERVICIO y COMBO sin stock propio."],
    ["Códigos", "Texto; conserva ceros iniciales. Código y barcode únicos dentro del tenant."],
    ["Controlar inventario", "true/false. PRODUCTO: default true. SERVICIO y COMBO: siempre false."],
    ["Límite", "2000 filas por archivo; 5 MB. CSV UTF-8 separado por comas o XLSX."],
  ]);
  help.getColumn(1).width = 25; help.getColumn(2).width = 120;
  return workbook.xlsx.writeBuffer();
}

export async function readProductImportFile(file: File): Promise<ImportRow[]> {
  return await readMappedFile(file, "products", productImportColumns, ["nombre"]) as ImportRow[];
}
export async function readProductImportFileV2(file: File): Promise<ProductImportRow[]> {
  return await readMappedFile(file, "products", productImportColumns, ["nombre"]) as ProductImportRow[];
}
export { productImportTemplate as productImportTemplateV2 };
