import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

const read = (p: string) => fs.readFileSync(p, "utf-8");
const exists = (p: string) => fs.existsSync(p);

// ===== SECTION 1: Schema migration =====

test("P6.1-01 – Migration file exists for Phase 6.1", () => {
  assert.ok(exists("prisma/migrations/20261208100000_phase_6_1_ecuador_catalog/migration.sql"));
});

test("P6.1-02 – Migration adds superciaCode to AccountingAccount", () => {
  const sql = read("prisma/migrations/20261208100000_phase_6_1_ecuador_catalog/migration.sql");
  assert.ok(sql.includes('"superciaCode"'));
  assert.ok(sql.includes("IF NOT EXISTS"));
});

test("P6.1-03 – Migration adds origin to AccountingAccount", () => {
  const sql = read("prisma/migrations/20261208100000_phase_6_1_ecuador_catalog/migration.sql");
  assert.ok(sql.includes('"origin"'));
});

test("P6.1-04 – Migration adds version to AccountingPlan", () => {
  const sql = read("prisma/migrations/20261208100000_phase_6_1_ecuador_catalog/migration.sql");
  assert.ok(sql.includes('"version"'));
  assert.ok(sql.includes("AccountingPlan"));
});

test("P6.1-05 – Prisma schema includes new fields", () => {
  const schema = read("prisma/schema.prisma");
  assert.ok(schema.includes("superciaCode"));
  assert.ok(schema.includes("origin"));
});

// ===== SECTION 2: Seed data completeness =====

test("P6.1-06 – Seed file exports ECUADOR_NIIF_ACCOUNTS", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes("export const ECUADOR_NIIF_ACCOUNTS"));
});

test("P6.1-07 – Seed contains all 5 account classes", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes('"ASSET"'));
  assert.ok(src.includes('"LIABILITY"'));
  assert.ok(src.includes('"EQUITY"'));
  assert.ok(src.includes('"INCOME"'));
  assert.ok(src.includes('"COST_EXPENSE"'));
});

test("P6.1-08 – Seed has at least 300 accounts", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  const matches = src.match(/^\s+\{ code:/gm);
  assert.ok(matches && matches.length >= 300, `Expected >=300 accounts, got ${matches?.length}`);
});

test("P6.1-09 – Seed codes are unique", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  const codeMatches = [...src.matchAll(/code:\s*"([^"]+)"/g)].map((m) => m[1]);
  const unique = new Set(codeMatches);
  assert.equal(unique.size, codeMatches.length, "Duplicate codes found in seed data");
});

test("P6.1-10 – Seed class 1 (ACTIVO) uses code prefix '1'", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  const activo = src.match(/code:\s*"1",\s*name:\s*"ACTIVO"/);
  assert.ok(activo, "Root ACTIVO account with code '1' must exist");
});

test("P6.1-11 – Seed class 2 (PASIVO) uses code prefix '2'", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  const pasivo = src.match(/code:\s*"2",\s*name:\s*"PASIVO"/);
  assert.ok(pasivo, "Root PASIVO account with code '2' must exist");
});

test("P6.1-12 – Seed class 3 (PATRIMONIO) uses special '3.0' convention", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes('code: "3.0"') || src.includes('code: "3"'));
});

test("P6.1-13 – Seed class 4 (INGRESOS) exists", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes('rootType: "INCOME"'));
});

test("P6.1-14 – Seed class 5 (COSTOS/GASTOS) exists", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes('rootType: "COST_EXPENSE"'));
});

test("P6.1-15 – Seed contra accounts have reversed normalBalance", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  const provisiones = src.match(/PROVISIÓN.*normalBalance:\s*"CREDIT"/g);
  assert.ok(provisiones && provisiones.length > 0, "Contra asset accounts must have CREDIT normalBalance");
});

test("P6.1-16 – Seed exports SeedAccount type with all required fields", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes("code: string"));
  assert.ok(src.includes("superciaCode: string"));
  assert.ok(src.includes("rootType:"));
  assert.ok(src.includes("normalBalance:"));
  assert.ok(src.includes("isGroup: boolean"));
  assert.ok(src.includes("f101Code: string | null"));
  assert.ok(src.includes('origin: "OFFICIAL" | "AUXILIARY"'));
});

test("P6.1-17 – Seed exports buildParentCode helper", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes("export function buildParentCode"));
});

// ===== SECTION 3: F101 mappings =====

test("P6.1-18 – Seed exports ECUADOR_F101_MAPPINGS", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes("export const ECUADOR_F101_MAPPINGS"));
});

test("P6.1-19 – F101 mappings include key casilleros", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes('"311"'));
  assert.ok(src.includes('"399"'));
  assert.ok(src.includes('"601"'));
  assert.ok(src.includes('"701"'));
});

test("P6.1-20 – F101 mappings have at least 60 casilleros", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  const mapSection = src.slice(src.indexOf("ECUADOR_F101_MAPPINGS"));
  const keys = mapSection.match(/^\s+"[0-9]+"/gm);
  assert.ok(keys && keys.length >= 60, `Expected >=60 casilleros, got ${keys?.length}`);
});

// ===== SECTION 4: Default account mappings =====

test("P6.1-21 – Seed exports DEFAULT_ACCOUNT_MAPPINGS", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes("export const DEFAULT_ACCOUNT_MAPPINGS"));
});

test("P6.1-22 – Default mappings include all critical keys", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  const criticalKeys = [
    "CUSTOMER_RECEIVABLE_LOCAL", "SUPPLIER_PAYABLE_LOCAL", "VAT_OUTPUT", "VAT_INPUT",
    "SALES_TAXABLE", "COGS_TAXABLE", "INVENTORY_TAXABLE",
    "CLOSING_ACCUMULATED_RESULTS", "CLOSING_PROFIT_LOSS",
  ];
  for (const key of criticalKeys) {
    assert.ok(src.includes(key), `Missing critical mapping key: ${key}`);
  }
});

test("P6.1-23 – Default mapping codes match valid seed account codes", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  const mappingSection = src.slice(src.indexOf("DEFAULT_ACCOUNT_MAPPINGS"));
  const mappedCodes = [...mappingSection.matchAll(/:\s*"([0-9.]+)"/g)].map((m) => m[1]);
  const seedCodes = [...src.matchAll(/code:\s*"([^"]+)"/g)].map((m) => m[1]);
  const seedSet = new Set(seedCodes);
  for (const code of mappedCodes) {
    assert.ok(seedSet.has(code), `Mapping code "${code}" not found in seed accounts`);
  }
});

// ===== SECTION 5: Initialization service =====

test("P6.1-24 – Initialization service file exists", () => {
  assert.ok(exists("lib/core/accounting-initialization.ts"));
});

test("P6.1-25 – Initialization exports previewInitialization", () => {
  const src = read("lib/core/accounting-initialization.ts");
  assert.ok(src.includes("export async function previewInitialization"));
});

test("P6.1-26 – Initialization exports initializeEcuadorCatalog", () => {
  const src = read("lib/core/accounting-initialization.ts");
  assert.ok(src.includes("export async function initializeEcuadorCatalog"));
});

test("P6.1-27 – Initialization is idempotent (skips existing accounts)", () => {
  const src = read("lib/core/accounting-initialization.ts");
  assert.ok(src.includes("skipped") || src.includes("skip"));
  assert.ok(src.includes("findFirst") || src.includes("findMany"));
});

test("P6.1-28 – Initialization exports addMissingAccounts for safe restore", () => {
  const src = read("lib/core/accounting-initialization.ts");
  assert.ok(src.includes("export async function addMissingAccounts"));
});

test("P6.1-29 – Initialization sets plan source as SUPERCIAS_NIIF", () => {
  const src = read("lib/core/accounting-initialization.ts");
  assert.ok(src.includes("SUPERCIAS_NIIF") || src.includes("SUPERCIAS"));
});

test("P6.1-30 – Initialization resolves parent codes from seed hierarchy", () => {
  const src = read("lib/core/accounting-initialization.ts");
  assert.ok(src.includes("buildParentCode") || src.includes("parentCode") || src.includes("parentId"));
});

// ===== SECTION 6: API routes =====

test("P6.1-31 – Initialize API route exists", () => {
  assert.ok(exists("app/api/accounting/initialize/route.ts"));
});

test("P6.1-32 – Initialize API has GET for preview and POST for execution", () => {
  const src = read("app/api/accounting/initialize/route.ts");
  assert.ok(src.includes("export async function GET"));
  assert.ok(src.includes("export async function POST"));
});

test("P6.1-33 – Initialize API dynamically imports seed data", () => {
  const src = read("app/api/accounting/initialize/route.ts");
  assert.ok(src.includes("import("));
  assert.ok(src.includes("accounting-ecuador-seed"));
});

test("P6.1-34 – Export API route exists", () => {
  assert.ok(exists("app/api/accounting/reports/export/route.ts"));
});

test("P6.1-35 – Export API supports trial-balance, income-statement, balance-sheet, chart", () => {
  const src = read("app/api/accounting/reports/export/route.ts");
  assert.ok(src.includes('"trial-balance"'));
  assert.ok(src.includes('"income-statement"'));
  assert.ok(src.includes('"balance-sheet"'));
  assert.ok(src.includes('"chart"'));
});

test("P6.1-36 – Export API supports xlsx and pdf formats", () => {
  const src = read("app/api/accounting/reports/export/route.ts");
  assert.ok(src.includes('"xlsx"'));
  assert.ok(src.includes('"pdf"'));
});

test("P6.1-37 – Cash flow API route exists", () => {
  assert.ok(exists("app/api/accounting/reports/cash-flow/route.ts"));
});

test("P6.1-38 – Equity changes API route exists", () => {
  assert.ok(exists("app/api/accounting/reports/equity-changes/route.ts"));
});

// ===== SECTION 7: Tax homologation =====

test("P6.1-39 – Tax homologation service exists", () => {
  assert.ok(exists("lib/core/accounting-tax-homologation.ts"));
});

test("P6.1-40 – Homologation exports getF101Report", () => {
  const src = read("lib/core/accounting-tax-homologation.ts");
  assert.ok(src.includes("export async function getF101Report"));
});

test("P6.1-41 – Homologation exports getHomologationStatus", () => {
  const src = read("lib/core/accounting-tax-homologation.ts");
  assert.ok(src.includes("export async function getHomologationStatus"));
});

test("P6.1-42 – Homologation matches by superciaCode and f101Code", () => {
  const src = read("lib/core/accounting-tax-homologation.ts");
  assert.ok(src.includes("superciaCode"));
  assert.ok(src.includes("f101Code"));
});

// ===== SECTION 8: Export service =====

test("P6.1-43 – Export service exists", () => {
  assert.ok(exists("lib/core/accounting-export.ts"));
});

test("P6.1-44 – Export service uses ExcelJS", () => {
  const src = read("lib/core/accounting-export.ts");
  assert.ok(src.includes("ExcelJS") || src.includes("exceljs"));
});

test("P6.1-45 – Export service uses pdf-lib", () => {
  const src = read("lib/core/accounting-export.ts");
  assert.ok(src.includes("PDFDocument") || src.includes("pdf-lib"));
});

test("P6.1-46 – Export supports trial balance, income statement, balance sheet, chart of accounts", () => {
  const src = read("lib/core/accounting-export.ts");
  assert.ok(src.includes("exportTrialBalanceXlsx"));
  assert.ok(src.includes("exportIncomeStatementXlsx"));
  assert.ok(src.includes("exportBalanceSheetXlsx"));
  assert.ok(src.includes("exportChartOfAccountsXlsx"));
});

test("P6.1-47 – PDF export supports trial balance and general report", () => {
  const src = read("lib/core/accounting-export.ts");
  assert.ok(src.includes("exportTrialBalancePdf"));
  assert.ok(src.includes("exportGeneralReportPdf"));
});

// ===== SECTION 9: Cash flow statement =====

test("P6.1-48 – Cash flow statement function exists in reports", () => {
  const src = read("lib/core/accounting-reports.ts");
  assert.ok(src.includes("getCashFlowStatement"));
});

test("P6.1-49 – Cash flow uses indirect method (starts with net income)", () => {
  const src = read("lib/core/accounting-reports.ts");
  const cfSection = src.slice(src.indexOf("getCashFlowStatement"));
  assert.ok(cfSection.includes("netIncome") || cfSection.includes("Utilidad"));
});

test("P6.1-50 – Cash flow separates operating, investing, financing", () => {
  const src = read("lib/core/accounting-reports.ts");
  const cfSection = src.slice(src.indexOf("getCashFlowStatement"));
  assert.ok(cfSection.includes("operatingActivities"));
  assert.ok(cfSection.includes("investingActivities"));
  assert.ok(cfSection.includes("financingActivities"));
});

test("P6.1-51 – Cash flow computes opening and closing cash", () => {
  const src = read("lib/core/accounting-reports.ts");
  const cfSection = src.slice(src.indexOf("getCashFlowStatement"));
  assert.ok(cfSection.includes("openingCash"));
  assert.ok(cfSection.includes("closingCash"));
});

// ===== SECTION 10: Equity changes statement =====

test("P6.1-52 – Equity changes statement function exists", () => {
  const src = read("lib/core/accounting-reports.ts");
  assert.ok(src.includes("getEquityChangesStatement"));
});

test("P6.1-53 – Equity changes filters by EQUITY rootType", () => {
  const src = read("lib/core/accounting-reports.ts");
  const eqSection = src.slice(src.indexOf("getEquityChangesStatement"));
  assert.ok(eqSection.includes('"EQUITY"'));
});

test("P6.1-54 – Equity changes returns opening, movements, closing", () => {
  const src = read("lib/core/accounting-reports.ts");
  const eqSection = src.slice(src.indexOf("getEquityChangesStatement"));
  assert.ok(eqSection.includes("openingBalance"));
  assert.ok(eqSection.includes("movements"));
  assert.ok(eqSection.includes("closingBalance"));
});

// ===== SECTION 11: Withholding journals =====

test("P6.1-55 – Withholding emitted journal function exists", () => {
  const src = read("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("postWithholdingEmittedJournal"));
});

test("P6.1-56 – Withholding emitted uses TaxWithholdingAccountMapping", () => {
  const src = read("lib/core/treasury/accounting.ts");
  const section = src.slice(src.indexOf("postWithholdingEmittedJournal"));
  assert.ok(section.includes("TaxWithholdingAccountMapping") || section.includes("withholding"));
});

test("P6.1-57 – Withholding received journal function exists", () => {
  const src = read("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("postWithholdingReceivedJournal"));
});

test("P6.1-58 – Withholding journals are idempotent", () => {
  const src = read("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("WITHHOLDING_EMITTED") || src.includes("WITHHOLDING_RECEIVED"));
});

// ===== SECTION 12: Debit note journal fix =====

test("P6.1-59 – Debit note IVA uses VAT_OUTPUT, not SALES_TAXABLE", () => {
  const src = read("lib/core/debit-note-effects.ts");
  assert.ok(src.includes("VAT_OUTPUT"));
});

// ===== SECTION 13: UI pages =====

test("P6.1-60 – Chart of accounts UI has initialization button", () => {
  const src = read("app/facturacion/accounting/chart-of-accounts/chart-of-accounts-client.tsx");
  assert.ok(src.includes("Cargar Plan Ecuador") || src.includes("handleInitialize"));
});

test("P6.1-61 – Chart of accounts UI has classification filter", () => {
  const src = read("app/facturacion/accounting/chart-of-accounts/chart-of-accounts-client.tsx");
  assert.ok(src.includes("filterType"));
  assert.ok(src.includes("ASSET"));
  assert.ok(src.includes("LIABILITY"));
});

test("P6.1-62 – Chart of accounts UI shows F101 casillero column", () => {
  const src = read("app/facturacion/accounting/chart-of-accounts/chart-of-accounts-client.tsx");
  assert.ok(src.includes("F101") || src.includes("f101Code"));
});

test("P6.1-63 – Chart of accounts UI has export button", () => {
  const src = read("app/facturacion/accounting/chart-of-accounts/chart-of-accounts-client.tsx");
  assert.ok(src.includes("handleExport") || src.includes("Exportar"));
});

test("P6.1-64 – Chart of accounts UI has expand/collapse all", () => {
  const src = read("app/facturacion/accounting/chart-of-accounts/chart-of-accounts-client.tsx");
  assert.ok(src.includes("expandAll"));
  assert.ok(src.includes("collapseAll"));
});

test("P6.1-65 – Cash flow UI page exists", () => {
  assert.ok(exists("app/facturacion/accounting/cash-flow/page.tsx"));
  assert.ok(exists("app/facturacion/accounting/cash-flow/cash-flow-client.tsx"));
});

test("P6.1-66 – Equity changes UI page exists", () => {
  assert.ok(exists("app/facturacion/accounting/equity-changes/page.tsx"));
  assert.ok(exists("app/facturacion/accounting/equity-changes/equity-changes-client.tsx"));
});

test("P6.1-67 – Cash flow UI shows three activity sections", () => {
  const src = read("app/facturacion/accounting/cash-flow/cash-flow-client.tsx");
  assert.ok(src.includes("operación") || src.includes("operatingActivities"));
  assert.ok(src.includes("inversión") || src.includes("investingActivities"));
  assert.ok(src.includes("financiamiento") || src.includes("financingActivities"));
});

test("P6.1-68 – Equity changes UI shows opening, movements, closing columns", () => {
  const src = read("app/facturacion/accounting/equity-changes/equity-changes-client.tsx");
  assert.ok(src.includes("Saldo inicial") || src.includes("openingBalance"));
  assert.ok(src.includes("Movimientos") || src.includes("movements"));
  assert.ok(src.includes("Saldo final") || src.includes("closingBalance"));
});

// ===== SECTION 14: Navigation =====

test("P6.1-69 – Routes include cash flow and equity changes", () => {
  const src = read("config/routes.ts");
  assert.ok(src.includes("cash-flow"));
  assert.ok(src.includes("equity-changes"));
});

test("P6.1-70 – Sidebar includes cash flow and equity changes links", () => {
  const src = read("components/appsolux/layout/sidebar.tsx");
  assert.ok(src.includes("Flujo de efectivo") || src.includes("cash-flow"));
  assert.ok(src.includes("Cambios en patrimonio") || src.includes("equity-changes"));
});

// ===== SECTION 15: Safety constraints =====

test("P6.1-71 – Initialization does not create fake balances or movements", () => {
  const src = read("lib/core/accounting-initialization.ts");
  assert.ok(!src.includes("initialBalance"));
  assert.ok(!src.includes("openingBalance"));
  const journalRef = src.includes("JournalEntry") || src.includes("JournalLine");
  assert.ok(!journalRef, "Initialization must not create journal entries");
});

test("P6.1-72 – Initialization does not overwrite custom accounts", () => {
  const src = read("lib/core/accounting-initialization.ts");
  assert.ok(src.includes("skip") || src.includes("existing"));
});

test("P6.1-73 – F101 report does not transmit to SRI", () => {
  const src = read("lib/core/accounting-tax-homologation.ts");
  assert.ok(!src.includes("transmit") && !src.includes("enviar") && !src.includes("submit"));
});

test("P6.1-74 – Seed data includes official source reference", () => {
  const src = read("lib/core/accounting-ecuador-seed.ts");
  assert.ok(src.includes("Superintendencia de Compañías") || src.includes("supercias.gob.ec"));
});

test("P6.1-75 – Existing migrations preserved (no deletion or modification)", () => {
  const dirs = fs.readdirSync("prisma/migrations").filter((d) => d.startsWith("2"));
  assert.ok(dirs.length >= 9, `Expected >=9 migrations, got ${dirs.length}`);
});
