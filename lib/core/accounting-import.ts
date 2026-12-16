import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import type { AccountingRootType, AccountingNormalBalance } from "@prisma/client";

type ImportRow = {
  code: string;
  name: string;
  rootType: AccountingRootType;
  normalBalance: AccountingNormalBalance;
  isGroup: boolean;
  f101Code?: string;
};

function inferRootType(code: string): AccountingRootType {
  const first = code.charAt(0);
  if (first === "1") return "ASSET";
  if (first === "2") return "LIABILITY";
  if (first === "3") return "EQUITY";
  if (first === "4") return "INCOME";
  return "COST_EXPENSE";
}

function inferNormalBalance(rootType: AccountingRootType): AccountingNormalBalance {
  if (rootType === "ASSET" || rootType === "COST_EXPENSE") return "DEBIT";
  return "CREDIT";
}

export function parseXlsxRows(
  rows: Array<{ code: string; name: string; f101Code?: string }>,
): ImportRow[] {
  return rows.map((row) => {
    const rootType = inferRootType(row.code);
    const normalBalance = inferNormalBalance(rootType);
    const dotCount = row.code.split(".").length - 1;
    return {
      code: row.code,
      name: row.name.trim(),
      rootType,
      normalBalance,
      isGroup: dotCount < 3,
      f101Code: row.f101Code,
    };
  });
}

function buildParentCode(code: string): string | null {
  const parts = code.split(".");
  if (parts.length <= 1) return null;
  return parts.slice(0, -1).join(".");
}

export async function importAccountsFromParsedRows(
  tenantId: string,
  planId: string,
  rows: ImportRow[],
) {
  const prisma = getPrismaClient();

  const codeToId = new Map<string, string>();
  let created = 0;
  let skipped = 0;

  const sorted = [...rows].sort((a, b) => a.code.localeCompare(b.code));

  for (const row of sorted) {
    const existing = await prisma.accountingAccount.findFirst({
      where: { tenantId, planId, code: row.code },
      select: { id: true },
    });

    if (existing) {
      codeToId.set(row.code, existing.id);
      skipped++;
      continue;
    }

    const parentCode = buildParentCode(row.code);
    const parentId = parentCode ? codeToId.get(parentCode) ?? null : null;

    const account = await prisma.accountingAccount.create({
      data: {
        tenantId,
        planId,
        code: row.code,
        name: row.name,
        parentId,
        level: row.code.split(".").length,
        rootType: row.rootType,
        normalBalance: row.normalBalance,
        isGroup: row.isGroup,
        allowsPosting: !row.isGroup,
        f101Code: row.f101Code ?? null,
      },
    });

    codeToId.set(row.code, account.id);
    created++;
  }

  return { created, skipped, total: rows.length };
}

export const ACCOUNT_IMPORT_COLUMNS = ["code", "name", "rootType", "normalBalance", "isGroup", "active", "superciaCode", "f101Code"] as const;
export async function readAccountsFile(file: File) {
  const { readTabularFile } = await import("./tabular-file");
  const { normalizeHeader } = await import("./import-export-contracts");
  const matrix = await readTabularFile(file), aliases: Record<string, string> = { codigo: "code", nombre: "name", clasificacion: "rootType", naturaleza: "normalBalance", tipo: "isGroup", estado: "active", codigo_supercias: "superciaCode", casillero_f101: "f101Code", roottype: "rootType", normalbalance: "normalBalance", isgroup: "isGroup", superciacode: "superciaCode", f101code: "f101Code" };
  const headers = (matrix.shift() ?? []).map(header => aliases[normalizeHeader(header)] ?? normalizeHeader(header));
  if (new Set(headers).size !== headers.length || !headers.includes("code") || !headers.includes("name") || headers.some(h => /^(id|tenant_?id|plan_?id|parent_?id)$/i.test(h))) throw new Error("Encabezados contables inválidos.");
  return matrix.map(row => Object.fromEntries(ACCOUNT_IMPORT_COLUMNS.map(key => [key, row[headers.indexOf(key)] ?? ""])));
}
export async function confirmAccountsFile(tenantId: string, planId: string, userId: string, rawRows: Record<string, unknown>[], mode: import("./import-export-contracts").ImportMode) {
  const { parseFlexibleBool } = await import("./import-export-contracts");
  if (!rawRows.length || rawRows.length > 2000) throw new Error("Importa entre 1 y 2000 cuentas.");
  return getPrismaClient().$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('accounting-import'))::text`;
    if (!await tx.accountingPlan.findFirst({ where: { id: planId, tenantId, status: "ACTIVE" } })) throw new Error("Plan contable no disponible.");
    const seen = new Set<string>(); let created = 0, updated = 0, skipped = 0;
    for (const row of [...rawRows].sort((a, b) => String(a.code).localeCompare(String(b.code)))) {
      if (Object.keys(row).some(key => !ACCOUNT_IMPORT_COLUMNS.includes(key as never))) throw new Error("Referencia o campo de cuenta no permitido.");
      const code = String(row.code ?? "").trim(), name = String(row.name ?? "").trim();
      if (!/^\d+(?:\.\d+)*$/.test(code) || !name || name.length > 300) throw new Error("Código o nombre de cuenta inválido.");
      if (seen.has(code)) { skipped++; continue; } seen.add(code);
      const existing = await tx.accountingAccount.findFirst({ where: { tenantId, planId, code } });
      if (existing && mode === "create_skip_existing" || !existing && mode === "update_only") { skipped++; continue; }
      const rootType = String(row.rootType || inferRootType(code)) as AccountingRootType;
      if (!["ASSET", "LIABILITY", "EQUITY", "INCOME", "COST_EXPENSE"].includes(rootType)) throw new Error("Clasificación contable inválida.");
      const normalBalance = String(row.normalBalance || inferNormalBalance(rootType)) as AccountingNormalBalance;
      if (!["DEBIT", "CREDIT"].includes(normalBalance)) throw new Error("Naturaleza contable inválida.");
      const isGroup = row.isGroup === "Agrupadora" ? true : row.isGroup === "Movimiento" ? false : row.isGroup === "" || row.isGroup == null ? code.split(".").length < 4 : parseFlexibleBool(row.isGroup, false);
      if (existing) {
        if (row.rootType && rootType !== existing.rootType || row.normalBalance && normalBalance !== existing.normalBalance || row.isGroup !== "" && row.isGroup != null && isGroup !== existing.isGroup) throw new Error("No se puede cambiar la estructura de una cuenta existente desde una importación.");
        await tx.accountingAccount.update({ where: { id: existing.id, tenantId }, data: { name, ...(row.f101Code ? { f101Code: String(row.f101Code) } : {}), ...(row.superciaCode ? { superciaCode: String(row.superciaCode) } : {}) } }); updated++;
      } else {
        const parentCode = buildParentCode(code), parent = parentCode ? await tx.accountingAccount.findFirst({ where: { tenantId, planId, code: parentCode } }) : null;
        if (parentCode && !parent) throw new Error("Importa primero la cuenta agrupadora padre.");
        await tx.accountingAccount.create({ data: { tenantId, planId, code, name, rootType, normalBalance, isGroup, allowsPosting: !isGroup, level: code.split(".").length, parentId: parent?.id ?? null, active: parseFlexibleBool(row.active, true), f101Code: row.f101Code ? String(row.f101Code) : null, superciaCode: row.superciaCode ? String(row.superciaCode) : null } }); created++;
      }
    }
    await tx.auditLog.create({ data: { tenantId, userId, action: "accounting.accounts_imported", entityType: "AccountingPlan", entityId: planId, metadata: { mode, created, updated, skipped } } });
    return { created, updated, skipped };
  }, { timeout: 60000 });
}
