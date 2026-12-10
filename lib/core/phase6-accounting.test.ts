import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");

function readFile(relative: string) {
  return readFileSync(resolve(root, relative), "utf-8");
}
function fileExists(relative: string) {
  return existsSync(resolve(root, relative));
}

// ─── Section 1: Double-entry validation (partida doble) ─────────────

test("P6-01 – Journal validateLines rejects unbalanced entries", async () => {
  const src = readFile("lib/core/accounting-journal.ts");
  assert.ok(src.includes("totalDebit.equals(totalCredit)") || src.includes("totalDebit.eq(totalCredit)"),
    "Journal validation must enforce debit == credit");
  assert.ok(src.includes("isNegative"), "Must reject negative values");
});

test("P6-02 – Journal validateLines rejects fewer than 2 lines", async () => {
  const src = readFile("lib/core/accounting-journal.ts");
  assert.ok(src.includes("lines.length < 2"), "Must require at least 2 journal lines");
});

test("P6-03 – Journal line cannot have both debit and credit simultaneously", async () => {
  const src = readFile("lib/core/accounting-journal.ts");
  assert.ok(src.includes("greaterThan(0) && credit.greaterThan(0)") || src.includes("gt(0)"),
    "Must reject lines with both debit and credit");
});

// ─── Section 2: Manual and automatic journal entries ─────────────────

test("P6-04 – createJournalEntry uses pg_advisory_xact_lock for sequential numbering", async () => {
  const src = readFile("lib/core/accounting-journal.ts");
  assert.ok(src.includes("pg_advisory_xact_lock"), "Must use advisory lock for numbering");
});

test("P6-05 – postSaleJournal exists and is idempotent", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("export async function postSaleJournal"));
  assert.ok(src.includes("sourceType: \"SALE\""));
  assert.ok(src.includes("sourceId: saleId"));
});

test("P6-06 – postPurchaseJournal exists and is idempotent", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("export async function postPurchaseJournal"));
  assert.ok(src.includes("sourceType: \"PURCHASE\""));
});

test("P6-07 – postCogsJournal exists and handles merchandise items", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("export async function postCogsJournal"));
  assert.ok(src.includes("sourceType: \"COGS\""));
  assert.ok(src.includes("COGS_TAXABLE"));
  assert.ok(src.includes("cogsAccountId"), "Must respect product-level COGS account override");
});

test("P6-08 – postPurchaseCreditNoteJournal exists", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("export async function postPurchaseCreditNoteJournal"));
  assert.ok(src.includes("sourceType: \"PURCHASE_CREDIT_NOTE\""));
  assert.ok(src.includes("SUPPLIER_PAYABLE_LOCAL"), "Must debit supplier payable on CN");
});

test("P6-09 – postInventoryAdjustmentJournal exists", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("export async function postInventoryAdjustmentJournal"));
  assert.ok(src.includes("INVENTORY_ADJUSTMENT"));
  assert.ok(src.includes("PHYSICAL_COUNT_ADJUSTMENT"), "Must use adjustment mapping key");
});

test("P6-10 – postTreasuryMovementJournal handles collections and payments", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("export async function postTreasuryMovementJournal"));
  assert.ok(src.includes("CUSTOMER_RECEIVABLE_LOCAL"));
  assert.ok(src.includes("SUPPLIER_PAYABLE_LOCAL"));
  assert.ok(src.includes("TREASURY_BANK_FEES"));
});

test("P6-11 – postAdvanceApplicationJournal handles customer and supplier advances", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("export async function postAdvanceApplicationJournal"));
  assert.ok(src.includes("CUSTOMER_ADVANCE_LOCAL"));
  assert.ok(src.includes("SUPPLIER_ADVANCE_LOCAL"));
});

test("P6-12 – COGS journal is wired into sale creation", async () => {
  const src = readFile("lib/core/lightweight-pos.ts");
  assert.ok(src.includes("postCogsJournal"), "POS must call COGS journal on sale creation");
});

// ─── Section 3: Sale credit note journal uses correct accounts ──────

test("P6-13 – Sale credit note journal debits VAT_OUTPUT for IVA reversal, not sales account", async () => {
  const src = readFile("lib/core/credit-note-effects.ts");
  assert.ok(src.includes("getMappingByKey(tenantId, \"VAT_OUTPUT\")"),
    "Must use VAT_OUTPUT for IVA reversal, not sales account");
  assert.ok(!src.includes("accountId: salesAccount,\n            debit: note.tax"),
    "IVA should NOT be debited to the sales account");
});

test("P6-14 – Sale credit note distinguishes RETURN vs DISCOUNT type", async () => {
  const src = readFile("lib/core/credit-note-effects.ts");
  assert.ok(src.includes("SALES_CREDIT_NOTE_RETURN") && src.includes("SALES_CREDIT_NOTE_DISCOUNT"),
    "Must distinguish return vs discount credit note types");
});

// ─── Section 4: Opening balance and reversal entries ─────────────────

test("P6-15 – createOpeningBalanceEntry exists with idempotency", async () => {
  const src = readFile("lib/core/accounting-journal.ts");
  assert.ok(src.includes("export async function createOpeningBalanceEntry"));
  assert.ok(src.includes("sourceType: \"OPENING\""));
  assert.ok(src.includes("opening-${year}"), "Must use year-based sourceId for idempotency");
});

test("P6-16 – reverseJournalEntry validates POSTED status", async () => {
  const src = readFile("lib/core/accounting-journal.ts");
  assert.ok(src.includes("export async function reverseJournalEntry"));
  assert.ok(src.includes("status !== \"POSTED\""), "Must only reverse POSTED entries");
});

test("P6-17 – reverseJournalEntry checks period is open for reversal date", async () => {
  const src = readFile("lib/core/accounting-journal.ts");
  assert.ok(src.includes("accountingPeriod.findFirst") && src.includes("CLOSED"),
    "Must check period is not closed/locked for the reversal date");
});

// ─── Section 5: Periods and closing ─────────────────────────────────

test("P6-18 – Period reopening is audited", async () => {
  const src = readFile("lib/core/accounting-periods.ts");
  assert.ok(src.includes("accounting.period_reopened"),
    "Must create audit log entry when reopening a closed period");
});

test("P6-19 – LOCKED periods cannot be reopened", async () => {
  const src = readFile("lib/core/accounting-periods.ts");
  assert.ok(src.includes("Un período bloqueado no se puede reabrir"));
});

test("P6-20 – Year-end closing creates CLOSING journal entry", async () => {
  const src = readFile("lib/core/accounting-closing.ts");
  assert.ok(src.includes("sourceType: \"CLOSING\""));
  assert.ok(src.includes("CLOSING_PROFIT_LOSS"), "Must use profit/loss mapping for net result");
});

test("P6-21 – Year-end closing is idempotent", async () => {
  const src = readFile("lib/core/accounting-closing.ts");
  assert.ok(src.includes("alreadyExisted"), "Must detect existing closing entry");
});

// ─── Section 6: Trial balance and financial statements ───────────────

test("P6-22 – Trial balance computed from journal lines", async () => {
  const src = readFile("lib/core/accounting-reports.ts");
  assert.ok(src.includes("export async function getTrialBalance"));
  assert.ok(src.includes("accountingJournalLine.findMany"), "Must query journal lines, not cached values");
  assert.ok(src.includes("POSTED"), "Must only include POSTED entries");
});

test("P6-23 – Income statement uses INCOME and COST_EXPENSE accounts", async () => {
  const src = readFile("lib/core/accounting-reports.ts");
  assert.ok(src.includes("export async function getIncomeStatement"));
  assert.ok(src.includes("INCOME") && src.includes("COST_EXPENSE"));
  assert.ok(src.includes("netIncome"), "Must calculate net income");
});

test("P6-24 – Balance sheet uses ASSET, LIABILITY, EQUITY accounts", async () => {
  const src = readFile("lib/core/accounting-reports.ts");
  assert.ok(src.includes("export async function getBalanceSheet"));
  assert.ok(src.includes("totalAssets") && src.includes("totalLiabilities") && src.includes("totalEquity"));
});

test("P6-25 – General ledger respects normalBalance for running balance", async () => {
  const src = readFile("lib/core/accounting-reports.ts");
  assert.ok(src.includes("export async function getGeneralLedger"));
  assert.ok(src.includes("normalBalance === \"DEBIT\""), "Must adjust balance direction by normal balance");
});

// ─── Section 7: Reconciliation ──────────────────────────────────────

test("P6-26 – Accounting reconciliation service detects unposted operations", async () => {
  const src = readFile("lib/core/accounting-reconciliation.ts");
  assert.ok(src.includes("export async function getReconciliationSummary"));
  assert.ok(src.includes("unpostedItems"), "Must return unposted items list");
  assert.ok(src.includes("SALE:") && src.includes("PURCHASE:") && src.includes("TREASURY:"),
    "Must check sales, purchases, and treasury movements");
});

test("P6-27 – Reconciliation API route exists with module gating", async () => {
  assert.ok(fileExists("app/api/accounting/reports/reconciliation/route.ts"));
  const src = readFile("app/api/accounting/reports/reconciliation/route.ts");
  assert.ok(src.includes("gateModuleApiAccess"), "Must have module gating");
  assert.ok(src.includes("accounting"), "Must gate on accounting module");
});

// ─── Section 8: Chart of accounts ───────────────────────────────────

test("P6-28 – Account deactivation prevents deactivating with journal lines", async () => {
  const src = readFile("lib/core/accounting-accounts.ts");
  assert.ok(src.includes("movimientos contables"), "Must prevent deactivation with existing journal lines");
});

test("P6-29 – Account deactivation prevents deactivating with active children", async () => {
  const src = readFile("lib/core/accounting-accounts.ts");
  assert.ok(src.includes("subcuentas activas"), "Must prevent deactivation of accounts with active children");
});

test("P6-30 – Account deactivation prevents deactivating mapped accounts", async () => {
  const src = readFile("lib/core/accounting-accounts.ts");
  assert.ok(src.includes("parámetro contable"), "Must prevent deactivation of accounts used as mappings");
});

test("P6-31 – Account deactivation prevents deactivating system-locked accounts", async () => {
  const src = readFile("lib/core/accounting-accounts.ts");
  assert.ok(src.includes("systemLocked"), "Must check systemLocked flag");
});

test("P6-32 – Account import infers rootType from first digit of code", async () => {
  const src = readFile("lib/core/accounting-import.ts");
  assert.ok(src.includes("inferRootType"), "Must have rootType inference");
  assert.ok(src.includes("\"1\"") && src.includes("ASSET"), "1.x.x = ASSET");
  assert.ok(src.includes("\"2\"") && src.includes("LIABILITY"), "2.x.x = LIABILITY");
  assert.ok(src.includes("\"3\"") && src.includes("EQUITY"), "3.x.x = EQUITY");
  assert.ok(src.includes("\"4\"") && src.includes("INCOME"), "4.x.x = INCOME");
  assert.ok(src.includes("COST_EXPENSE"), "5.x.x = COST_EXPENSE");
});

test("P6-33 – Account hierarchy uses parentId relation", async () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("parent   AccountingAccount?  @relation(\"AccountHierarchy\""));
  assert.ok(schema.includes("children AccountingAccount[] @relation(\"AccountHierarchy\""));
});

// ─── Section 9: Mapping keys and labels ─────────────────────────────

test("P6-34 – All mapping keys in tabs have matching labels", async () => {
  const src = readFile("lib/core/accounting-parameters.ts");
  const tabsMatch = src.match(/MAPPING_KEY_TABS[\s\S]*?^};/m);
  assert.ok(tabsMatch, "Must define MAPPING_KEY_TABS");
  const labelsMatch = src.match(/MAPPING_KEY_LABELS[\s\S]*?^};/m);
  assert.ok(labelsMatch, "Must define MAPPING_KEY_LABELS");
  const tabKeys = [...(tabsMatch![0]).matchAll(/"(\w+)"/g)].map(m => m[1])
    .filter(k => !["General", "Cartera", "Inventario", "Impuestos", "Ventas y NC", "Compras NC", "Cuentas Cierre", "Tarjetas", "Tesorería"].includes(k));
  for (const key of tabKeys) {
    assert.ok(labelsMatch![0].includes(key), `Missing label for mapping key: ${key}`);
  }
});

test("P6-35 – Mapping keys cover COGS, inventory, VAT, sales, purchases, closing, treasury", async () => {
  const src = readFile("lib/core/accounting-parameters.ts");
  assert.ok(src.includes("COGS_TAXABLE"), "Must have COGS keys");
  assert.ok(src.includes("INVENTORY_TAXABLE"), "Must have INVENTORY keys");
  assert.ok(src.includes("VAT_INPUT"), "Must have VAT keys");
  assert.ok(src.includes("SALES_TAXABLE"), "Must have SALES keys");
  assert.ok(src.includes("CLOSING_PROFIT_LOSS"), "Must have CLOSING keys");
  assert.ok(src.includes("TREASURY_BANK_FEES"), "Must have TREASURY keys");
  assert.ok(src.includes("PURCHASE_CREDIT_NOTE_DISCOUNT_TAXABLE"), "Must have purchase CN keys");
});

// ─── Section 10: Precision and Decimal arithmetic ────────────────────

test("P6-36 – Uses Prisma Decimal(14,2) for monetary amounts", async () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("@db.Decimal(14, 2)"), "Must use Decimal(14,2) for accounting amounts");
});

test("P6-37 – All journal functions use dec() for Decimal arithmetic, not JS floats", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(!src.match(/\b(?:parseFloat|Number\()/), "Must not use parseFloat or Number() for financial values");
  assert.ok(src.includes("dec("), "Must use dec() helper for Decimal operations");
});

// ─── Section 11: Concurrency and idempotency ────────────────────────

test("P6-38 – All auto-posting functions check for existing entry before creating", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  const functions = ["postSaleJournal", "postPurchaseJournal", "postCogsJournal",
    "postPurchaseCreditNoteJournal", "postTreasuryMovementJournal"];
  for (const fn of functions) {
    const fnStart = src.indexOf(`export async function ${fn}`);
    assert.ok(fnStart > -1, `${fn} must exist`);
    const fnBody = src.slice(fnStart, fnStart + 500);
    assert.ok(fnBody.includes("findFirst") || fnBody.includes("journal("),
      `${fn} must check for existing entry (idempotency)`);
  }
});

test("P6-39 – Journal creation uses advisory lock for numbering", async () => {
  const src = readFile("lib/core/accounting-journal.ts");
  const lockCount = (src.match(/pg_advisory_xact_lock/g) ?? []).length;
  assert.ok(lockCount >= 2, "Must use advisory lock in both createJournalEntry and reverseJournalEntry");
});

// ─── Section 12: Multitenant isolation ──────────────────────────────

test("P6-40 – All accounting service functions require tenantId as first parameter", async () => {
  const files = [
    "lib/core/accounting-accounts.ts",
    "lib/core/accounting-journal.ts",
    "lib/core/accounting-periods.ts",
    "lib/core/accounting-reports.ts",
    "lib/core/accounting-closing.ts",
    "lib/core/accounting-reconciliation.ts",
  ];
  for (const file of files) {
    const src = readFile(file);
    const exportFns = src.match(/export async function \w+\(([^)]*)\)/g) ?? [];
    for (const fn of exportFns) {
      assert.ok(fn.includes("tenantId") || fn.includes("tx:"),
        `${file}: exported function must take tenantId — found: ${fn}`);
    }
  }
});

test("P6-41 – Journal queries include tenantId in where clauses", async () => {
  const src = readFile("lib/core/accounting-journal.ts");
  const findCalls = (src.match(/\.find(?:First|Many)\(\s*\{/g) ?? []).length;
  assert.ok(findCalls > 0, "Must have find queries");
  const whereWithTenant = (src.match(/where:\s*\{[^}]*tenantId/g) ?? []).length;
  assert.ok(whereWithTenant >= 3, "Must have at least 3 tenantId-scoped where clauses");
});

// ─── Section 13: Module gating (plan-based access) ──────────────────

test("P6-42 – Accounting layout uses ModuleGateLayout with 'accounting' key", async () => {
  const src = readFile("app/facturacion/accounting/layout.tsx");
  assert.ok(src.includes("ModuleGateLayout"));
  assert.ok(src.includes("accounting"));
});

test("P6-43 – All accounting API routes have module gating", async () => {
  const routes = [
    "app/api/accounting/journal/route.ts",
    "app/api/accounting/accounts/route.ts",
    "app/api/accounting/periods/route.ts",
    "app/api/accounting/settings/route.ts",
    "app/api/accounting/plans/route.ts",
    "app/api/accounting/reports/trial-balance/route.ts",
    "app/api/accounting/reports/balance-sheet/route.ts",
    "app/api/accounting/reports/income-statement/route.ts",
    "app/api/accounting/reports/ledger/route.ts",
    "app/api/accounting/reports/reconciliation/route.ts",
    "app/api/accounting/closing/preview/route.ts",
    "app/api/accounting/closing/execute/route.ts",
  ];
  for (const route of routes) {
    const src = readFile(route);
    assert.ok(
      src.includes("gateModuleApiAccess") || src.includes("requireModuleApiAccess"),
      `${route} must have module gating`,
    );
  }
});

// ─── Section 14: Cost centers ───────────────────────────────────────

test("P6-44 – Cost centers module exports CRUD functions", async () => {
  const src = readFile("lib/core/accounting-cost-centers.ts");
  assert.ok(src.includes("export async function getCostCenters"));
  assert.ok(src.includes("export async function createCostCenter"));
  assert.ok(src.includes("export async function updateCostCenter"));
});

test("P6-45 – Journal lines support costCenterId", async () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("costCenterId") && schema.includes("AccountingJournalLine"));
});

// ─── Section 15: Settings and configuration ─────────────────────────

test("P6-46 – AccountingSettings has autoPostingEnabled flag", async () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("autoPostingEnabled"));
});

test("P6-47 – Auto-posting checks enabled before creating entries", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("async function enabled("), "Must have enabled() check function");
  assert.ok(src.includes("autoPostingEnabled === true"), "Must check autoPostingEnabled flag");
});

// ─── Section 16: Enums and source types ─────────────────────────────

test("P6-48 – AccountingSourceType enum covers all required types", async () => {
  const schema = readFile("prisma/schema.prisma");
  const requiredTypes = [
    "MANUAL", "OPENING", "SALE", "SALE_CREDIT_NOTE", "SALE_DEBIT_NOTE",
    "PURCHASE", "PURCHASE_CREDIT_NOTE", "WITHHOLDING_EMITTED", "WITHHOLDING_RECEIVED",
    "TREASURY", "INVENTORY_ADJUSTMENT", "COGS", "CLOSING", "REVERSAL",
  ];
  for (const type of requiredTypes) {
    assert.ok(schema.includes(type), `AccountingSourceType must include ${type}`);
  }
});

test("P6-49 – AccountingJournalEntryStatus enum has DRAFT, POSTED, REVERSED", async () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("DRAFT") && schema.includes("POSTED") && schema.includes("REVERSED"));
});

// ─── Section 17: Migrations preserved ────────────────────────────────

test("P6-50 – All 8 prior migrations preserved", async () => {
  const migrations = [
    "20261201120000_phase_1_2_cancellation_fields",
    "20261201130000_phase_1_3_refunds",
    "20261201140000_phase_2_treasury_close",
    "20261201150000_phase_3_sales_import",
    "20261203100000_phase_4_2_credit_note_sri",
    "20261207100000_phase_4_5_additional_documents",
    "20261207110000_phase_4_6_debit_note_effects",
    "20261207120000_phase_4_7_email_delivery",
  ];
  for (const name of migrations) {
    assert.ok(fileExists(`prisma/migrations/${name}/migration.sql`),
      `Migration ${name} must be preserved`);
  }
});

// ─── Section 18: UI pages exist ──────────────────────────────────────

test("P6-51 – All accounting UI pages exist", async () => {
  const pages = [
    "app/facturacion/accounting/page.tsx",
    "app/facturacion/accounting/chart-of-accounts/page.tsx",
    "app/facturacion/accounting/journal/page.tsx",
    "app/facturacion/accounting/ledger/page.tsx",
    "app/facturacion/accounting/trial-balance/page.tsx",
    "app/facturacion/accounting/balance-sheet/page.tsx",
    "app/facturacion/accounting/income-statement/page.tsx",
    "app/facturacion/accounting/periods/page.tsx",
    "app/facturacion/accounting/parameters/page.tsx",
    "app/facturacion/accounting/cost-centers/page.tsx",
    "app/facturacion/accounting/costs-expenses/page.tsx",
  ];
  for (const page of pages) {
    assert.ok(fileExists(page), `UI page ${page} must exist`);
  }
});

// ─── Section 19: Bank reconciliation (treasury) ─────────────────────

test("P6-52 – Bank reconciliation service exists in treasury", async () => {
  const src = readFile("lib/core/treasury/reconciliation.ts");
  assert.ok(src.includes("createReconciliation"), "Must have createReconciliation");
  assert.ok(src.includes("confirmMatch"), "Must have confirmMatch");
  assert.ok(src.includes("completeReconciliation"), "Must have completeReconciliation");
  assert.ok(src.includes("unmatchStatement"), "Must have unmatchStatement");
});

// ─── Section 20: AccountingAccountMappingKey completeness ────────────

test("P6-53 – AccountingAccountMappingKey enum has all required keys for Ecuadorian accounting", async () => {
  const schema = readFile("prisma/schema.prisma");
  const requiredKeys = [
    "INVENTORY_TAXABLE", "INVENTORY_ZERO", "INVENTORY_NON_OBJECT", "INVENTORY_EXEMPT",
    "COGS_TAXABLE", "COGS_ZERO", "COGS_NON_OBJECT", "COGS_EXEMPT",
    "SALES_TAXABLE", "SALES_ZERO", "SALES_NON_OBJECT", "SALES_EXEMPT",
    "VAT_OUTPUT", "VAT_INPUT", "VAT_COST_EXPENSE",
    "CUSTOMER_RECEIVABLE_LOCAL", "SUPPLIER_PAYABLE_LOCAL",
    "CUSTOMER_ADVANCE_LOCAL", "SUPPLIER_ADVANCE_LOCAL",
    "CLOSING_PROFIT_LOSS", "CLOSING_ACCUMULATED_RESULTS",
    "PHYSICAL_COUNT_ADJUSTMENT",
  ];
  for (const key of requiredKeys) {
    assert.ok(schema.includes(key), `AccountingAccountMappingKey must include ${key}`);
  }
});

// ─── Section 21: Product-level account overrides ─────────────────────

test("P6-54 – LightweightProduct has product-level accounting overrides", async () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("salesAccountId"), "Must have salesAccountId");
  assert.ok(schema.includes("inventoryAccountId"), "Must have inventoryAccountId");
  assert.ok(schema.includes("cogsAccountId"), "Must have cogsAccountId");
  assert.ok(schema.includes("purchaseAccountId"), "Must have purchaseAccountId");
});

test("P6-55 – Auto-posting respects product-level account overrides", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("item.product.salesAccountId"), "postSaleJournal must check salesAccountId");
  assert.ok(src.includes("item.product.inventoryAccountId"), "postPurchaseJournal must check inventoryAccountId");
  assert.ok(src.includes("item.product.cogsAccountId"), "postCogsJournal must check cogsAccountId");
  assert.ok(src.includes("item.product.purchaseAccountId"), "postPurchaseJournal must check purchaseAccountId");
});

// ─── Section 22: Withholding account mappings ────────────────────────

test("P6-56 – TaxWithholdingAccountMapping exists in schema", async () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("model TaxWithholdingAccountMapping"));
  assert.ok(schema.includes("assetAccountId"));
  assert.ok(schema.includes("liabilityAccountId"));
  assert.ok(schema.includes("expenseAccountId"));
});

test("P6-57 – Withholding mapping CRUD exists", async () => {
  const src = readFile("lib/core/accounting-parameters.ts");
  assert.ok(src.includes("getTaxWithholdingMappings"));
  assert.ok(src.includes("upsertTaxWithholdingMapping"));
});

// ─── Section 23: Restrictions ───────────────────────────────────────

test("P6-58 – No hardcoded demo values in financial reports", async () => {
  const src = readFile("lib/core/accounting-reports.ts");
  assert.ok(!src.match(/\b(1000|999|12345|demo|test|example)\b/i),
    "Must not contain hardcoded demo values");
});

test("P6-59 – Journal creation checks period is open", async () => {
  const journalRoute = readFile("app/api/accounting/journal/route.ts");
  assert.ok(journalRoute.includes("ensurePeriodOpen"), "Must check period is open before creating manual entries");
});

test("P6-60 – Posted entries cannot be edited directly", async () => {
  const src = readFile("lib/core/accounting-journal.ts");
  assert.ok(src.includes("Solo se pueden contabilizar asientos en borrador"),
    "Must prevent posting non-DRAFT entries");
  assert.ok(src.includes("Solo se pueden reversar asientos contabilizados"),
    "Must prevent reversing non-POSTED entries");
});

// ─── Section 24: Audit trail ─────────────────────────────────────────

test("P6-61 – Treasury auto-posting audits journal creation", async () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("audit(tx, actor, \"journal_posted\""),
    "Must audit journal creation");
});

test("P6-62 – Journal entry has createdByUserId and postedByUserId", async () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("createdByUserId") && schema.includes("postedByUserId"));
  assert.ok(schema.includes("reversedByUserId"), "Must track who reversed");
});

// ─── Section 25: f101Code for Ecuadorian tax reporting ───────────────

test("P6-63 – AccountingAccount has f101Code field for SRI F101 mapping", async () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("f101Code"), "Must have f101Code for SRI tax form mapping");
});

test("P6-64 – Account import preserves f101Code", async () => {
  const src = readFile("lib/core/accounting-import.ts");
  assert.ok(src.includes("f101Code"), "Import must handle f101Code field");
});

// ─── Section 26: Balance sheet includes equity from P&L ──────────────

test("P6-65 – Balance sheet reads from start of time (not just period)", async () => {
  const src = readFile("lib/core/accounting-reports.ts");
  const start = src.indexOf("export async function getBalanceSheet");
  const nextFn = src.indexOf("export async function", start + 1);
  const bsFn = nextFn > start ? src.slice(start, nextFn) : src.slice(start);
  assert.ok(bsFn.includes("lte: filter.dateTo") && !bsFn.includes("gte: filter.dateFrom"),
    "Balance sheet must read from inception to dateTo, not just the period");
});
