import "@/lib/security/server-only";
import ExcelJS from "exceljs";
import * as unzipper from "unzipper";
import { parseCsvContent, restoreCsvCell, MAX_IMPORT_FILE_SIZE, resolveHeader, normalizeHeader } from "./import-export-contracts";
const MAX_EXPANDED = 64 * 1024 * 1024;
export async function validateXlsxArchive(buffer: Buffer) {
  if (buffer.length < 4 || buffer.length > MAX_IMPORT_FILE_SIZE || buffer.readUInt32LE(0) !== 0x04034b50) throw new Error("Archivo XLSX inválido o demasiado grande.");
  let archive;
  try { archive = await unzipper.Open.buffer(buffer); } catch { throw new Error("Archivo XLSX malformado."); }
  if (archive.files.length > 1500 || !archive.files.some(f => f.path === "xl/workbook.xml")) throw new Error("Estructura XLSX inválida.");
  let expanded = 0;
  for (const file of archive.files) {
    if (file.type === "Directory") continue;
    if (file.path.startsWith("/") || file.path.split("/").includes("..") || /externalLinks|vbaProject|embeddings/i.test(file.path)) throw new Error("El archivo contiene referencias externas, macros o contenido no permitido.");
    expanded += file.uncompressedSize;
    if (expanded > MAX_EXPANDED || file.uncompressedSize > 32 * 1024 * 1024 || (file.compressedSize > 0 && file.uncompressedSize / file.compressedSize > 250)) throw new Error("El archivo excede los límites de descompresión.");
    let size = 0; const chunks: Buffer[] = [];
    for await (const chunk of file.stream()) { size += chunk.length; if (size > file.uncompressedSize || size > 32 * 1024 * 1024) throw new Error("Contenido comprimido inválido."); chunks.push(chunk); }
    if (/\.xml$|\.rels$/i.test(file.path)) {
      const xml = Buffer.concat(chunks).toString("utf8");
      if (/<(?:\w+:)?f(?:\s|>)/i.test(xml) || /TargetMode\s*=\s*["']External/i.test(xml) || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("No se admiten fórmulas ni referencias externas en archivos de importación.");
    }
  }
}
export async function readTabularFile(file: File, maxRows = 2000): Promise<string[][]> {
  if (!/\.(csv|xlsx)$/i.test(file.name) || file.size <= 0 || file.size > MAX_IMPORT_FILE_SIZE) throw new Error("Selecciona CSV o XLSX de hasta 5 MB.");
  const buffer = Buffer.from(await file.arrayBuffer()); let rows: string[][];
  if (/\.csv$/i.test(file.name)) rows = parseCsvContent(buffer.toString("utf8")).map(row => row.map(restoreCsvCell));
  else {
    await validateXlsxArchive(buffer);
    const workbook = new ExcelJS.Workbook();
    try { await workbook.xlsx.load(buffer as never); } catch { throw new Error("Archivo XLSX malformado."); }
    const sheet = workbook.worksheets[0]; if (!sheet) throw new Error("No hay una hoja de datos.");
    if (sheet.rowCount > maxRows + 1 || sheet.columnCount > 150) throw new Error(`Máximo ${maxRows} filas y 150 columnas.`);
    rows = [];
    sheet.eachRow(row => {
      const values: string[] = [];
      for (let column = 1; column <= sheet.columnCount; column++) {
        const cell = row.getCell(column), value = cell.value;
        if (value && typeof value === "object" && !(value instanceof Date) && !("richText" in value)) throw new Error("No se admiten fórmulas, errores ni enlaces en las celdas.");
        values.push(value instanceof Date ? (/[hs]/i.test(cell.numFmt) || value.toISOString().slice(11, 19) !== "00:00:00" ? value.toISOString().slice(0, 19) : value.toISOString().slice(0, 10)) : typeof value === "number" && /^-?\d+\.\d{3}$/.test(String(value)) ? value.toFixed(6) : cell.text);
      }
      if (values.some(value => value.trim())) rows.push(values);
    });
  }
  if (rows.length > maxRows + 1 || rows.some(row => row.length > 150)) throw new Error(`Máximo ${maxRows} filas y 150 columnas.`);
  for (const row of rows) for (const value of row) {
    if (value.length > 20000 || /^[\s\u0000-\u001f]*[=@]/.test(value) || /^[+-]\s*(?:[\w.]+\s*\(|[^\d]*\|)/.test(value)) throw new Error("Celda con contenido no permitido.");
  }
  return rows;
}
export async function readMappedFile(file: File, module: string, columns: readonly string[], required: readonly string[], maxRows = 2000) {
  const records = await readTabularFile(file, maxRows);
  const raw = records.shift() ?? [];
  const headers = raw.map(header => resolveHeader(header, module) ?? normalizeHeader(header));
  const nonempty = headers.filter(Boolean);
  if (new Set(nonempty).size !== nonempty.length) throw new Error("Encabezados duplicados o equivalentes.");
  if (required.some(column => !headers.includes(column))) throw new Error(`Faltan columnas obligatorias: ${required.join(", ")}.`);
  if (headers.some(header => /^(id|tenant_?id|user_?id|owner_?id|.*_id)$/i.test(header))) throw new Error("No se admiten identificadores internos en los archivos de importación.");
  return records.map(values => Object.fromEntries(columns.filter(column => headers.includes(column)).map(column => [column, values[headers.indexOf(column)]?.trim() ?? ""])));
}
export async function boundedJson(request: Request, limit = 5 * 1024 * 1024): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader(), chunks: Uint8Array[] = []; let size = 0;
  if (reader) while (true) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > limit) { await reader.cancel(); throw new SyntaxError("Cuerpo de solicitud demasiado grande."); } chunks.push(part.value); }
  const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new SyntaxError("Solicitud inválida.");
  return value as Record<string, unknown>;
}
export async function boundedForm(request: Request) {
  const reader = request.body?.getReader(), chunks: Uint8Array[] = []; let size = 0;
  if (reader) while (true) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > MAX_IMPORT_FILE_SIZE + 65536) { await reader.cancel(); throw new Error("Carga mayor de 5 MB."); } chunks.push(part.value); }
  return new Response(Buffer.concat(chunks), { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData();
}
