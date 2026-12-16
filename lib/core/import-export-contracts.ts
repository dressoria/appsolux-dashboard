/**
 * Unified data contracts for import/export/template operations.
 *
 * Every module that generates a template, exports data, or imports data
 * MUST use the column definitions from this file. This prevents the
 * divergence where exported files cannot be reimported.
 */

// ── Shared normalization helpers ────────────────────────────────────────────

export function normalizeHeader(raw: string): string {
  return raw
    .replace(/^﻿/, "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, "_");
}

const HEADER_ALIASES: Record<string, Record<string, string>> = {
  products: {
    tipo: "tipo",
    type: "tipo",
    codigo: "codigo",
    code: "codigo",
    sku: "codigo",
    codigo_auxiliar: "codigo_auxiliar",
    auxiliary_code: "codigo_auxiliar",
    codigo_barras: "codigo_barras",
    barcode: "codigo_barras",
    nombre: "nombre",
    name: "nombre",
    descripcion: "descripcion",
    description: "descripcion",
    categoria: "categoria",
    category: "categoria",
    unidad: "unidad",
    unit: "unidad",
    marca: "marca",
    brand: "marca",
    bodega: "bodega",
    warehouse: "bodega",
    costo: "costo",
    cost: "costo",
    pvp_publico: "pvp_publico",
    price: "pvp_publico",
    precio: "pvp_publico",
    pvp_distribuidor: "pvp_distribuidor",
    price2: "pvp_distribuidor",
    pvp_mayorista: "pvp_mayorista",
    price3: "pvp_mayorista",
    pvp_tarjeta: "pvp_tarjeta",
    price4: "pvp_tarjeta",
    iva: "iva",
    tax: "iva",
    impuesto: "iva",
    stock_inicial: "stock_inicial",
    initial_stock: "stock_inicial",
    stock_minimo: "stock_minimo",
    min_stock: "stock_minimo",
    controlar_inventario: "controlar_inventario",
    track_inventory: "controlar_inventario",
    activo: "activo",
    active: "activo",
  },
  customers: {
    identificationtype: "identificationType",
    tipo_identificacion: "identificationType",
    tipo: "identificationType",
    type: "identificationType",
    identification: "identification",
    identificacion: "identification",
    name: "name",
    nombre: "name",
    razon_social: "name",
    "razon_social_/_nombre": "name",
    tradename: "tradeName",
    nombre_comercial: "tradeName",
    email: "email",
    correo: "email",
    phone: "phone",
    telefono: "phone",
    address: "address",
    direccion: "address",
    country: "country",
    pais: "country",
    province: "province",
    provincia: "province",
    city: "city",
    ciudad: "city",
    parish: "parish",
    parroquia: "parish",
    sector: "sector",
    zone: "zone",
    zona: "zone",
    customertype: "customerType",
    estado: "isActive", activo: "isActive", isactive: "isActive", internalcode: "internalCode", codigo_interno: "internalCode",
    tipo_cliente: "customerType",
    customerorigin: "customerOrigin",
    origen: "customerOrigin",
    origen_cliente: "customerOrigin",
    groupname: "groupName",
    grupo: "groupName",
    notes: "notes",
    notas: "notes",
    observaciones: "notes",
  },
  suppliers: {
    identificationtype: "identificationType",
    tipo_identificacion: "identificationType",
    tipo: "identificationType",
    type: "identificationType",
    identification: "identification",
    identificacion: "identification",
    name: "name",
    nombre: "name",
    razon_social: "name",
    "razon_social_/_nombre": "name",
    tradename: "tradeName",
    nombre_comercial: "tradeName",
    email: "email",
    correo: "email",
    phone: "phone",
    telefono: "phone",
    address: "address",
    direccion: "address",
    country: "country",
    pais: "country",
    province: "province",
    provincia: "province",
    city: "city",
    ciudad: "city",
    suppliertype: "supplierType",
    estado: "isActive", activo: "isActive", isactive: "isActive",
    tipo_proveedor: "supplierType",
    groupname: "groupName", grupo: "groupName",
    supplierorigin: "supplierOrigin",
    origen: "supplierOrigin",
    origen_proveedor: "supplierOrigin",
    notes: "notes",
    notas: "notes",
    observaciones: "notes",
  },
};

export function resolveHeader(raw: string, module: string): string | null {
  const normalized = normalizeHeader(raw);
  const aliases = HEADER_ALIASES[module];
  if (!aliases) return null;
  return aliases[normalized] ?? null;
}

export function resolveHeaders(
  rawHeaders: string[],
  module: string,
): { resolved: (string | null)[]; unrecognized: string[] } {
  const resolved: (string | null)[] = [];
  const unrecognized: string[] = [];
  for (const raw of rawHeaders) {
    const mapped = resolveHeader(raw, module);
    resolved.push(mapped);
    if (!mapped && raw.trim()) unrecognized.push(raw);
  }
  return { resolved, unrecognized };
}

// ── Numeric normalization (European + US formats) ───────────────────────────

export function parseFlexibleNumber(raw: unknown, field: string, options?: { integer?: boolean; allowNegative?: boolean }): number {
  if (raw == null || raw === "") return 0;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) throw new Error(`${field}: valor numérico inválido.`);
    if (!options?.allowNegative && raw < 0) throw new Error(`${field}: no puede ser negativo.`);
    if (options?.integer && !Number.isInteger(raw)) throw new Error(`${field}: debe ser un entero.`);
    return raw;
  }
  let str = String(raw).trim().replace(/[$\s]/g, "");
  if (!str) return 0;

  if (!/^[+-]?\d+(?:[.,]\d+)*$/.test(str)) throw new Error(`${field}: formato numérico inválido.`);
  const comma = str.includes(","), dot = str.includes(".");
  if (comma && dot) {
    const decimal = str.lastIndexOf(",") > str.lastIndexOf(".") ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    const [whole, fraction, extra] = str.split(decimal);
    if (extra !== undefined || !fraction || !new RegExp(`^[+-]?\\d{1,3}(?:\\${thousands}\\d{3})+$`).test(whole)) throw new Error(`${field}: separadores numéricos inválidos.`);
    str = whole.split(thousands).join("") + "." + fraction;
  } else if (comma || dot) {
    const separator = comma ? "," : ".";
    const parts = str.split(separator);
    if (parts.length !== 2 || (parts[0].replace(/^[+-]/, "").length <= 3 && parts[1].length === 3)) throw new Error(`${field}: número ambiguo; usa una celda numérica de Excel o un decimal sin separador de miles.`);
    str = parts.join(".");
  }
  const val = Number(str);
  if (!Number.isFinite(val)) throw new Error(`${field}: valor numérico inválido.`);
  if (!options?.allowNegative && val < 0) throw new Error(`${field}: no puede ser negativo.`);
  if (options?.integer && !Number.isInteger(val)) throw new Error(`${field}: debe ser un entero.`);
  return val;
}

// ── Boolean normalization ───────────────────────────────────────────────────

const TRUE_VALUES = new Set(["true", "1", "si", "sí", "yes", "verdadero", "activo", "activa"]);
const FALSE_VALUES = new Set(["false", "0", "no", "falso", "inactivo", "inactiva"]);

export function parseFlexibleBool(raw: unknown, defaultValue: boolean): boolean {
  if (raw == null || raw === "") return defaultValue;
  const v = String(raw).trim().toLowerCase();
  if (!v) return defaultValue;
  if (TRUE_VALUES.has(v)) return true;
  if (FALSE_VALUES.has(v)) return false;
  throw new Error("Valor booleano inválido; usa true/false, sí/no o 1/0.");
}

// ── Date normalization ──────────────────────────────────────────────────────

const TZ = "-05:00";

export function parseFlexibleDate(raw: unknown): Date | null {
  if (raw == null || raw === "") return null;
  let dateText: string;
  let time = "00:00:00";
  let offset = TZ;
  if (raw instanceof Date) {
    if (!Number.isFinite(raw.getTime())) throw new Error("Fecha inválida.");
    return new Date(raw.getTime());
  } else if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw < 61 || raw > 109574) throw new Error("Fecha serial Excel inválida.");
    const excel = new Date(Math.round((raw - 25569) * 86400000));
    dateText = excel.toISOString().slice(0, 10);
    time = excel.toISOString().slice(11, 19);
  } else {
    const value = String(raw).trim();
    const zone = value.match(/(Z|[+-]\d{2}:\d{2})$/)?.[1];
    if (zone) { if (zone !== "Z" && (Number(zone.slice(1, 3)) > 23 || Number(zone.slice(4)) > 59)) throw new Error("Zona horaria inválida."); offset = zone; }
    if (/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value)) { dateText = value.slice(0, 10); if (value.length > 10) time = value.slice(11, 19).padEnd(8, ":00"); }
    else {
      const match = value.match(/^(\d{2})[/-](\d{2})[/-](\d{4})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?$/);
      if (!match || Number(match[1]) <= 12) throw new Error("Fecha ambigua; usa AAAA-MM-DD.");
      dateText = `${match[3]}-${match[2]}-${match[1]}`;
      time = `${match[4] ?? "00"}:${match[5] ?? "00"}:${match[6] ?? "00"}`;
    }
  }
  const utc = new Date(`${dateText}T00:00:00Z`);
  if (!Number.isFinite(utc.getTime()) || utc.toISOString().slice(0, 10) !== dateText) throw new Error("Fecha inexistente.");
  const [hour, minute, second] = time.split(":").map(Number);
  if (hour > 23 || minute > 59 || second > 59) throw new Error("Hora inválida.");
  return new Date(`${dateText}T${time}${offset}`);
}

// ── Identification normalization ────────────────────────────────────────────

export function normalizeIdentification(raw: string): string {
  return raw.trim().replace(/\s+/g, "");
}

export function inferIdentificationType(identification: string): string | null {
  const digits = identification.replace(/\D/g, "");
  if (digits.length === 10 && /^\d{10}$/.test(identification.trim())) return "CEDULA";
  if (digits.length === 13 && /^\d{13}$/.test(identification.trim())) return "RUC";
  return null;
}

// ── CSV parsing (handles BOM, semicolons, quoted fields) ────────────────────

export function parseCsvContent(content: string): string[][] {
  const clean = content.replace(/^﻿/, "");
  const first = clean.split(/\r?\n/)[0] ?? "";
  const delimiter = first.split(";").length > first.split(",").length ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c === '"') {
      if (quoted && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && (c === delimiter || c === "\n" || c === "\r")) {
      row.push(cell);
      cell = "";
      if (c !== delimiter) {
        if (c === "\r" && clean[i + 1] === "\n") i++;
        if (row.some((v) => v.trim())) rows.push(row);
        row = [];
      }
    } else {
      cell += c;
    }
  }
  if (quoted) throw new Error("CSV con comillas sin cerrar.");
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}

// ── File security ───────────────────────────────────────────────────────────

export const MAX_IMPORT_FILE_SIZE = 5 * 1024 * 1024;

export function sanitizeCellValue(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const str = String(value);
  if (/^[=+\-@'\t\r]/.test(str)) return `'${str}`;
  return str;
}

export function isSafeCell(value: unknown): boolean {
  if (value == null) return true;
  if (value instanceof Date) return true;
  if (typeof value === "number") return true;
  if (typeof value === "boolean") return true;
  if (typeof value === "string") return !(/^[=+\-@\t\r]/.test(value));
  if (typeof value === "object") return false;
  return true;
}

// ── Import mode types ───────────────────────────────────────────────────────

export type ImportMode = "create_skip_existing" | "upsert" | "update_only";

export const IMPORT_MODES = [
  { value: "create_skip_existing" as const, label: "Crear nuevos, omitir existentes" },
  { value: "upsert" as const, label: "Actualizar existentes y crear nuevos" },
  { value: "update_only" as const, label: "Solo actualizar existentes" },
] as const;

// ── Empty file detection ────────────────────────────────────────────────────

export function isEmptyDataFile(dataRowCount: number): { empty: true; message: string } | null {
  if (dataRowCount === 0) {
    return { empty: true, message: "El archivo contiene solo encabezados, sin registros de datos. Esto es una plantilla vacía." };
  }
  return null;
}

export function parseImportMode(raw: unknown): ImportMode {
  if (raw == null || raw === "") return "create_skip_existing";
  if (!IMPORT_MODES.some(mode => mode.value === raw)) throw new Error("Modalidad de importación inválida.");
  return raw as ImportMode;
}
export function restoreCsvCell(value: string): string {
  return /^'(?:[=+\-@'\t\r])/.test(value) ? value.slice(1) : value;
}
export function csvBuffer(headers: readonly string[], rows: unknown[][]): Buffer {
  const quote = (value: unknown) => '"' + sanitizeCellValue(value).replace(/"/g, '""') + '"';
  return Buffer.from("\uFEFF" + [headers, ...rows].map(row => row.map(quote).join(",")).join("\r\n"), "utf8");
}
