import { getSriDocumentCode } from "../sri-access-key";
import type { TaxDocument } from "./types";

// SRI identification type codes for ATS (tpIdProv / tpIdCliente)
const ID_TYPE_MAP: Record<string, string> = {
  RUC: "04",
  CEDULA: "05",
  PASSPORT: "06",
  FOREIGN_ID: "06",
};

export function mapIdentificationType(
  idType: string | null,
  identification: string | null,
): string {
  if (identification === "9999999999999") return "07";
  if (idType && ID_TYPE_MAP[idType]) return ID_TYPE_MAP[idType];
  if (identification) {
    if (identification.length === 13 && /^\d{13}$/.test(identification))
      return "04";
    if (identification.length === 10 && /^\d{10}$/.test(identification))
      return "05";
  }
  return "06";
}

export function mapDocumentTypeCode(d: TaxDocument): string {
  return getSriDocumentCode(d.type);
}

// Default sustento tributario when purchase doesn't have one set
export function inferSustentoTributario(d: TaxDocument): string | null {
  if (d.direction !== "PURCHASE") return null;
  if (d.type === "PURCHASE_SETTLEMENT") return "02";
  if (d.type === "CREDIT_NOTE" || d.type === "DEBIT_NOTE") return "01";
  return "01";
}

// SRI payment method code fallback
export function defaultPaymentCode(): string {
  return "20"; // otros con utilización del sistema financiero
}

export function sanitizeName(name: string | null): string {
  if (!name) return "SIN NOMBRE";
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .slice(0, 500) || "SIN NOMBRE";
}

export function formatAtsDate(isoDate: string | null): string | null {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return null;
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = String(d.getUTCFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

export function parseDocumentNumber(number: string | null): {
  establecimiento: string;
  puntoEmision: string;
  secuencial: string;
} | null {
  if (!number) return null;
  const match = number.match(/^(\d{3})-(\d{3})-(\d{9})$/);
  if (!match) return null;
  return {
    establecimiento: match[1],
    puntoEmision: match[2],
    secuencial: String(parseInt(match[3], 10)),
  };
}
