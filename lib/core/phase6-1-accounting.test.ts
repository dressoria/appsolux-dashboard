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

// ─── Section 1: Seed data integrity ────────────────────────────────────

test("P6.1-01 – Ecuador seed file exists with all exports", () => {
  assert.ok(fileExists("lib/core/accounting-ecuador-seed.ts"));
  const src = readFile("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes("export const ECUADOR_NIIF_ACCOUNTS"));
  assert.ok(src.includes("export const ECUADOR_F101_MAPPINGS"));
  assert.ok(src.includes("export const DEFAULT_ACCOUNT_MAPPINGS"));
  assert.ok(src.includes("export const CATALOG_VERSION"));
  assert.ok(src.includes("export const CATALOG_SOURCE"));
});

test("P6.1-02 – Seed contains all five root types", () => {
  const src = readFile("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes('rootType: "ASSET"'));
  assert.ok(src.includes('rootType: "LIABILITY"'));
  assert.ok(src.includes('rootType: "EQUITY"'));
  assert.ok(src.includes('rootType: "INCOME"'));
  assert.ok(src.includes('rootType: "COST_EXPENSE"'));
});

test("P6.1-03 – Seed has accounts from all Supercias classes (1–5, 6, 7, 8)", () => {
  const src = readFile("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes('code: "1"'), "Class 1 — ACTIVO");
  assert.ok(src.includes('code: "2"'), "Class 2 — PASIVO");
  assert.ok(src.includes('code: "3"'), "Class 3 — PATRIMONIO");
  assert.ok(src.includes('code: "4.1"'), "Class 4 — INGRESOS");
  assert.ok(src.includes('code: "5.1"'), "Class 5 — COSTOS");
  assert.ok(src.includes('code: "6.0"'), "Class 6 — RESULTADOS");
  assert.ok(src.includes('code: "7.9"'), "Class 7 — GANANCIA NETA");
  assert.ok(src.includes('code: "8.1"'), "Class 8 — ORI");
});

test("P6.1-04 – Key Supercias accounts present", () => {
  const src = readFile("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes("EFECTIVO Y EQUIVALENTES AL EFECTIVO"), "10101");
  assert.ok(src.includes("CAPITAL SUSCRITO O ASIGNADO"), "30101");
  assert.ok(src.includes("VENTA DE BIENES"), "4101");
  assert.ok(src.includes("COMPRAS NETAS LOCALES DE BIENES NO PRODUCIDOS"), "510102");
  assert.ok(src.includes("SUELDOS, SALARIOS Y DEMÁS REMUNERACIONES"), "520101/520201");
});

test("P6.1-05 – Contra accounts have reverse normal balance", () => {
  const src = readFile("lib/core/accounting-ecuador-seed.ts");
  const provisiones = src.match(/PROVISIÓN.*normalBalance: "CREDIT"/g);
  assert.ok(provisiones && provisiones.length > 0, "Provision accounts must be CREDIT under ASSET");
  const capitalNoPagado = src.match(/CAPITAL SUSCRITO NO PAGADO.*normalBalance: "DEBIT"/);
  assert.ok(capitalNoPagado, "Capital suscrito no pagado must be DEBIT under EQUITY");
});

test("P6.1-06 – Auxiliary operational accounts exist", () => {
  const src = readFile("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes("CAJA GENERAL"));
  assert.ok(src.includes("CAJA CHICA"));
  assert.ok(src.includes("BANCOS"));
  assert.ok(src.includes("IVA EN VENTAS POR PAGAR"));
  assert.ok(src.includes("RETENCIONES DE IVA POR PAGAR"));
  assert.ok(src.includes("RETENCIONES DE RENTA POR PAGAR"));
  assert.ok(src.includes("RETENCIONES DE IVA RECIBIDAS"));
  assert.ok(src.includes("RETENCIONES DE RENTA RECIBIDAS"));
});

test("P6.1-07 – Auxiliary accounts marked with origin AUXILIARY", () => {
  const src = readFile("lib/core/accounting-ecuador-seed.ts");
  const cajaIdx = src.indexOf("CAJA GENERAL");
  const originIdx = src.indexOf('origin: "AUXILIARY"', cajaIdx);
  const auxMatches = cajaIdx >= 0 && originIdx >= 0 && originIdx - cajaIdx < 300;
  assert.ok(auxMatches, "CAJA GENERAL must have AUXILIARY origin");
});

test("P6.1-08 – F101 mappings cover key casilleros", () => {
  const src = readFile("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes('"311"'), "Casillero 311 — Efectivo");
  assert.ok(src.includes('"501"'), "Casillero 501 — Capital");
  assert.ok(src.includes('"601"'), "Casillero 601 — Ingresos ordinarios");
  assert.ok(src.includes('"701"'), "Casillero 701 — Inv. inicial");
  assert.ok(src.includes('"754"'), "Casillero 754 — Intereses");
});

test("P6.1-09 – Default mappings cover all 57 AccountingAccountMappingKey values", () => {
  const schema = readFile("prisma/schema.prisma");
  const keyBlock = schema.match(/enum AccountingAccountMappingKey \{([\s\S]*?)\}/);
  assert.ok(keyBlock, "AccountingAccountMappingKey enum must exist");
  const keys = keyBlock![1].match(/\b[A-Z_]+\b/g)?.filter((k) => !k.startsWith("//"));
  assert.ok(keys && keys.length > 0, "Must have enum keys");

  const seed = readFile("lib/core/accounting-ecuador-seed.ts");
  for (const key of keys!) {
    assert.ok(seed.includes(`${key}:`), `DEFAULT_ACCOUNT_MAPPINGS must include ${key}`);
  }
});

// ─── Section 2: Schema migration ──────────────────────────────────────

test("P6.1-10 – Migration adds superciaCode, origin, version fields", () => {
  const sql = readFile("prisma/migrations/20261208100000_phase_6_1_ecuador_catalog/migration.sql");
  assert.ok(sql.includes('"superciaCode"'), "Must add superciaCode column");
  assert.ok(sql.includes('"origin"'), "Must add origin column");
  assert.ok(sql.includes('"version"'), "Must add version column");
  assert.ok(sql.includes("IF NOT EXISTS"), "Must be idempotent with IF NOT EXISTS");
});

test("P6.1-11 – Schema has superciaCode and origin on AccountingAccount", () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("superciaCode  String?"), "AccountingAccount must have superciaCode");
  assert.ok(schema.includes("origin        String?"), "AccountingAccount must have origin");
});

test("P6.1-12 – Schema has version on AccountingPlan", () => {
  const schema = readFile("prisma/schema.prisma");
  assert.ok(schema.includes("version         String?"), "AccountingPlan must have version");
});

test("P6.1-13 – Preserves all 9 migrations", () => {
  const expected = [
    "20261201120000_phase_1_2_cancellation_fields",
    "20261201130000_phase_1_3_refunds",
    "20261201140000_phase_2_treasury_close",
    "20261201150000_phase_3_sales_import",
    "20261203100000_phase_4_2_credit_note_sri",
    "20261207100000_phase_4_5_additional_documents",
    "20261207110000_phase_4_6_debit_note_effects",
    "20261207120000_phase_4_7_email_delivery",
    "20261208100000_phase_6_1_ecuador_catalog",
  ];
  for (const name of expected) {
    assert.ok(fileExists(`prisma/migrations/${name}/migration.sql`), `Migration ${name} must exist`);
  }
});

// ─── Section 3: Initialization service ─────────────────────────────────

test("P6.1-14 – Initialization service exports required functions", () => {
  const src = readFile("lib/core/accounting-initialization.ts");
  assert.ok(src.includes("export async function initializeEcuadorCatalog"));
  assert.ok(src.includes("export async function previewInitialization"));
  assert.ok(src.includes("export async function addMissingAccounts"));
});

test("P6.1-15 – Initialization is idempotent (skips existing codes)", () => {
  const src = readFile("lib/core/accounting-initialization.ts");
  assert.ok(src.includes("codeToId.has(seed.code)"), "Must check existing accounts by code");
  assert.ok(src.includes("skipped++"), "Must track skipped accounts");
});

test("P6.1-16 – Initialization sets source as SUPERCIAS_NIIF", () => {
  const src = readFile("lib/core/accounting-initialization.ts");
  assert.ok(src.includes('source: "SUPERCIAS_NIIF"'));
});

test("P6.1-17 – Initialization preserves existing mappings", () => {
  const src = readFile("lib/core/accounting-initialization.ts");
  assert.ok(src.includes("existingKeys.has"), "Must skip mappings that already exist");
});

test("P6.1-18 – Initialize API route exists with GET/POST", () => {
  const src = readFile("app/api/accounting/initialize/route.ts");
  assert.ok(src.includes("export async function GET"));
  assert.ok(src.includes("export async function POST"));
  assert.ok(src.includes("previewInitialization"), "GET must call preview");
  assert.ok(src.includes("initializeEcuadorCatalog"), "POST must call initialize");
});

// ─── Section 4: Export service ─────────────────────────────────────────

test("P6.1-19 – Export service exists with Excel and PDF exports", () => {
  const src = readFile("lib/core/accounting-export.ts");
  assert.ok(src.includes("export async function exportTrialBalanceXlsx"));
  assert.ok(src.includes("export async function exportIncomeStatementXlsx"));
  assert.ok(src.includes("export async function exportBalanceSheetXlsx"));
  assert.ok(src.includes("export async function exportChartOfAccountsXlsx"));
  assert.ok(src.includes("export async function exportTrialBalancePdf"));
  assert.ok(src.includes("export async function exportGeneralReportPdf"));
});

test("P6.1-20 – Export route handles chart, trial-balance, income-statement, balance-sheet", () => {
  const src = readFile("app/api/accounting/reports/export/route.ts");
  assert.ok(src.includes('report === "chart"'));
  assert.ok(src.includes('report === "trial-balance"'));
  assert.ok(src.includes('report === "income-statement"'));
  assert.ok(src.includes('report === "balance-sheet"'));
  assert.ok(src.includes('format === "pdf"'), "Must support PDF format");
});

// ─── Section 5: Tax homologation ───────────────────────────────────────

test("P6.1-21 – Tax homologation service exists", () => {
  const src = readFile("lib/core/accounting-tax-homologation.ts");
  assert.ok(src.includes("export async function getF101Report"));
  assert.ok(src.includes("export async function getHomologationStatus"));
});

test("P6.1-22 – F101 matches by both superciaCode and f101Code", () => {
  const src = readFile("lib/core/accounting-tax-homologation.ts");
  assert.ok(src.includes("superciaCode"), "Must match by superciaCode");
  assert.ok(src.includes("f101Code"), "Must match by f101Code as fallback");
});

test("P6.1-23 – F101 API route exists", () => {
  assert.ok(fileExists("app/api/accounting/reports/f101/route.ts"));
  const src = readFile("app/api/accounting/reports/f101/route.ts");
  assert.ok(src.includes("export async function GET"));
  assert.ok(src.includes('mode === "status"'), "Must support status mode");
  assert.ok(src.includes("getF101Report"), "Must call getF101Report");
});

test("P6.1-24 – F101 UI page exists", () => {
  assert.ok(fileExists("app/facturacion/accounting/f101/page.tsx"));
  assert.ok(fileExists("app/facturacion/accounting/f101/f101-client.tsx"));
  const page = readFile("app/facturacion/accounting/f101/page.tsx");
  assert.ok(page.includes("F101Client"));
});

// ─── Section 6: Withholding journals (Phase 6 pending) ─────────────────

test("P6.1-25 – postWithholdingEmittedJournal exists", () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("export async function postWithholdingEmittedJournal"));
  assert.ok(src.includes("WITHHOLDING_EMITTED"));
  assert.ok(src.includes("withholdingLines"), "Must process withholding lines");
  assert.ok(src.includes("withholdingCodeId"), "Must use code-specific mapping");
  assert.ok(src.includes("ASSUMED_WITHHOLDING_LIABILITY"), "Must fall back to assumed liability");
});

test("P6.1-26 – postWithholdingReceivedJournal exists", () => {
  const src = readFile("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("export async function postWithholdingReceivedJournal"));
  assert.ok(src.includes("WITHHOLDING_RECEIVED"));
});

// ─── Section 7: Debit note journal (Phase 4.6 integration) ────────────

test("P6.1-27 – Debit note effects create journal with SALE_DEBIT_NOTE", () => {
  const src = readFile("lib/core/debit-note-effects.ts");
  assert.ok(src.includes('sourceType: "SALE_DEBIT_NOTE"'));
  assert.ok(src.includes("createJournalEntry"), "Must use journal service");
});

// ─── Section 8: Cash flow and equity changes reports ───────────────────

test("P6.1-28 – Cash flow statement report exists", () => {
  const src = readFile("lib/core/accounting-reports.ts");
  assert.ok(src.includes("export async function getCashFlowStatement"));
  assert.ok(src.includes("operatingActivities"));
  assert.ok(src.includes("investingActivities"));
  assert.ok(src.includes("financingActivities"));
  assert.ok(src.includes("openingCash"));
  assert.ok(src.includes("closingCash"));
});

test("P6.1-29 – Equity changes statement report exists", () => {
  const src = readFile("lib/core/accounting-reports.ts");
  assert.ok(src.includes("export async function getEquityChangesStatement"));
  assert.ok(src.includes("openingBalance"));
  assert.ok(src.includes("movements"));
  assert.ok(src.includes("closingBalance"));
});

test("P6.1-30 – Cash flow and equity changes have API routes and UI", () => {
  assert.ok(fileExists("app/api/accounting/reports/cash-flow/route.ts"));
  assert.ok(fileExists("app/api/accounting/reports/equity-changes/route.ts"));
  assert.ok(fileExists("app/facturacion/accounting/cash-flow/page.tsx"));
  assert.ok(fileExists("app/facturacion/accounting/equity-changes/page.tsx"));
});

// ─── Section 9: UI ─────────────────────────────────────────────────────

test("P6.1-31 – Chart of accounts has tree view with expand/collapse", () => {
  const src = readFile("app/facturacion/accounting/chart-of-accounts/chart-of-accounts-client.tsx");
  assert.ok(src.includes("expandedGroups"), "Must track expanded state");
  assert.ok(src.includes("toggleGroup"), "Must have toggle function");
  assert.ok(src.includes("expandAll"), "Must have expand all");
  assert.ok(src.includes("collapseAll"), "Must have collapse all");
  assert.ok(src.includes("isVisible"), "Must compute visibility");
});

test("P6.1-32 – Chart of accounts has initialization wizard", () => {
  const src = readFile("app/facturacion/accounting/chart-of-accounts/chart-of-accounts-client.tsx");
  assert.ok(src.includes("handleInitialize"), "Must have initialize handler");
  assert.ok(src.includes("Cargar Plan Ecuador"), "Must offer Ecuador plan");
  assert.ok(src.includes("Crear plan vacío"), "Must offer empty plan option");
  assert.ok(src.includes("/api/accounting/initialize"), "Must call initialize API");
});

test("P6.1-33 – Chart of accounts shows origin, f101Code, type badges", () => {
  const src = readFile("app/facturacion/accounting/chart-of-accounts/chart-of-accounts-client.tsx");
  assert.ok(src.includes("origin"), "Must display origin");
  assert.ok(src.includes("f101Code"), "Must display f101Code");
  assert.ok(src.includes("AUX"), "Must show AUX badge for auxiliary");
});

test("P6.1-34 – Export button exists on chart of accounts", () => {
  const src = readFile("app/facturacion/accounting/chart-of-accounts/chart-of-accounts-client.tsx");
  assert.ok(src.includes("handleExport") || src.includes("Exportar Excel"));
  assert.ok(src.includes("/api/accounting/reports/export"), "Must link to export API");
});

test("P6.1-35 – Accounting dashboard links all report pages", () => {
  const src = readFile("app/facturacion/accounting/page.tsx");
  assert.ok(src.includes("facturacionAccountingIncomeStatement"));
  assert.ok(src.includes("facturacionAccountingBalanceSheet"));
  assert.ok(src.includes("facturacionAccountingCashFlow"));
  assert.ok(src.includes("facturacionAccountingEquityChanges"));
  assert.ok(src.includes("facturacionAccountingF101"));
});

// ─── Section 10: Route configuration ──────────────────────────────────

test("P6.1-36 – F101 route registered in routes config", () => {
  const src = readFile("config/routes.ts");
  assert.ok(src.includes("facturacionAccountingF101"));
  assert.ok(src.includes("/facturacion/accounting/f101"));
});

// ─── Section 11: Module gating ─────────────────────────────────────────

test("P6.1-37 – All accounting API routes gate on accounting module", () => {
  const apiRoutes = [
    "app/api/accounting/initialize/route.ts",
    "app/api/accounting/reports/export/route.ts",
    "app/api/accounting/reports/f101/route.ts",
  ];
  for (const route of apiRoutes) {
    if (!fileExists(route)) continue;
    const src = readFile(route);
    assert.ok(src.includes("gateModuleApiAccess"), `${route} must gate on module`);
    assert.ok(src.includes('"accounting"'), `${route} must gate on "accounting"`);
  }
});

test("P6.1-38 – Accounting layout uses ModuleGateLayout", () => {
  const src = readFile("app/facturacion/accounting/layout.tsx");
  assert.ok(src.includes("ModuleGateLayout"));
  assert.ok(src.includes('"accounting"'));
});

// ─── Section 12: Dependencies ──────────────────────────────────────────

test("P6.1-39 – exceljs and pdf-lib packages installed", () => {
  const pkg = readFile("package.json");
  assert.ok(pkg.includes('"exceljs"'), "exceljs must be in dependencies");
  assert.ok(pkg.includes('"pdf-lib"'), "pdf-lib must be in dependencies");
});

// ─── Section 13: Security ──────────────────────────────────────────────

test("P6.1-40 – Server-only files import server-only guard", () => {
  const files = [
    "lib/core/accounting-initialization.ts",
    "lib/core/accounting-export.ts",
    "lib/core/accounting-tax-homologation.ts",
  ];
  for (const file of files) {
    const src = readFile(file);
    assert.ok(src.includes("server-only"), `${file} must import server-only`);
  }
});

test("P6.1-41 – All API routes require authentication", () => {
  const apiRoutes = [
    "app/api/accounting/initialize/route.ts",
    "app/api/accounting/reports/export/route.ts",
    "app/api/accounting/reports/f101/route.ts",
  ];
  for (const route of apiRoutes) {
    if (!fileExists(route)) continue;
    const src = readFile(route);
    assert.ok(src.includes("getCurrentUser"), `${route} must check authentication`);
    assert.ok(src.includes("getCurrentTenant"), `${route} must resolve tenant`);
  }
});

// ─── Section 14: Constraints ───────────────────────────────────────────

test("P6.1-42 – No hardcoded tenant IDs in accounting files", () => {
  const files = [
    "lib/core/accounting-initialization.ts",
    "lib/core/accounting-export.ts",
    "lib/core/accounting-tax-homologation.ts",
    "lib/core/accounting-ecuador-seed.ts",
  ];
  for (const file of files) {
    const src = readFile(file);
    assert.ok(!src.match(/tenantId\s*[:=]\s*["'][^"']+["']/), `${file} must not hardcode tenantId`);
  }
});

test("P6.1-43 – No demo/fictitious data in seed (amounts, balances)", () => {
  const src = readFile("lib/core/accounting-ecuador-seed.ts");
  assert.ok(!src.includes("balance:"), "Seed must not contain balance values");
  assert.ok(!src.includes("amount:"), "Seed must not contain amount values");
});

test("P6.1-44 – Initialization does not modify closed periods", () => {
  const src = readFile("lib/core/accounting-initialization.ts");
  assert.ok(!src.includes("accountingPeriod"), "Initialization must not touch periods");
  assert.ok(!src.includes("CLOSED"), "Initialization must not reference CLOSED status");
});
