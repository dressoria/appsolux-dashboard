import { parseProductTax } from "./inventory-product-input";
/**
 * Robust money and date parsers for Ecuador/Excel sales import.
 */

// ── Money Parser ────────────────────────────────────────────────────────────

import { parseFlexibleNumber, parseFlexibleDate } from "./import-export-contracts";
export function parseMoney(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  try { return parseFlexibleNumber(raw, "Importe"); } catch { return null; }
}
export function parseImportDate(raw: unknown): Date | null {
  try { return parseFlexibleDate(raw); } catch { return null; }
}

// ── Document Number Validator ───────────────────────────────────────────────

const SERIE_REGEX = /^\d{3}-\d{3}-\d{9}$/;

export function isValidSerieComprobante(value: string): boolean {
  return SERIE_REGEX.test(value);
}

// ── Access Key Validator ────────────────────────────────────────────────────

const ACCESS_KEY_REGEX = /^\d{49}$/;

export function isValidAccessKey(value: string): boolean {
  return ACCESS_KEY_REGEX.test(value);
}

// ── Document Type Normalizer ────────────────────────────────────────────────

const DOC_TYPE_MAP: Record<string, string> = {
  factura: "INVOICE",
  invoice: "INVOICE",
  "01": "INVOICE",
  "nota credito": "CREDIT_NOTE",
  "nota de credito": "CREDIT_NOTE",
  "nota de crédito": "CREDIT_NOTE",
  credit_note: "CREDIT_NOTE",
  "04": "CREDIT_NOTE",
  "nota debito": "DEBIT_NOTE",
  "nota de debito": "DEBIT_NOTE",
  "nota de débito": "DEBIT_NOTE",
  debit_note: "DEBIT_NOTE",
  "05": "DEBIT_NOTE",
};

export function normalizeDocumentType(raw: string): string {
  if (!raw || !raw.trim()) return "INVOICE";
  const key = raw.trim().toLowerCase().replace(/[áàä]/g, "a").replace(/[éèë]/g, "e");
  return DOC_TYPE_MAP[key] ?? "INVOICE";
}

// ── Identification Type Normalizer ──────────────────────────────────────────

const ID_TYPE_MAP: Record<string, string> = {
  cedula: "CEDULA",
  cédula: "CEDULA",
  "04": "CEDULA",
  ruc: "RUC",
  "05": "RUC",
  pasaporte: "PASAPORTE",
  "06": "PASAPORTE",
  exterior: "FOREIGN_ID",
  foreign_id: "FOREIGN_ID",
  "08": "FOREIGN_ID",
  consumidor_final: "CONSUMIDOR_FINAL",
  "07": "CONSUMIDOR_FINAL",
};

export function normalizeIdentificationType(raw: string): string {
  const key = raw.trim().toLowerCase().replace(/[éèë]/g, "e");
  return ID_TYPE_MAP[key] ?? "CEDULA";
}

// ── Tax Type Normalizer ─────────────────────────────────────────────────────

export function parseTaxRate(raw: string): { taxRate: number; taxCategory: string } {
  const normalized = raw.trim().toUpperCase().replace(/\s+/g, "_");
  const alias = normalized === "NO_OBJETO_DE_IMPUESTO" || normalized === "NO_OBJETO" ? "NON_OBJECT" : normalized === "EXENTO_IVA" || normalized === "EXENTO_DE_IVA" || normalized === "EXENTO" ? "EXEMPT" : normalized.replace(/^IVA_?/, "");
  return parseProductTax(alias);
}
