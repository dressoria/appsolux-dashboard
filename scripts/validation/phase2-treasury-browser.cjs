/* eslint-disable @typescript-eslint/no-require-imports -- Standalone browser verifier, following existing project scripts. */
// Real React components against isolated HTTP fixtures. No external financial operation.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const esbuild = require("esbuild");
async function main() {
  const project = path.resolve(__dirname, "../.."), temporary = await fs.mkdtemp(path.join(os.tmpdir(), "facturom-treasury-browser-"));
  const playwright = require(process.env.FACTUROM_PLAYWRIGHT_MODULE || "playwright");
  let server, browser;
  const errors = [], requests = [], passed = [];
  try {
    await esbuild.build({ stdin: { resolveDir: project, loader: "tsx", contents: `
      import React from 'react'; import { createRoot } from 'react-dom/client';
      import { TreasuryClient } from '@/components/appsolux/treasury/treasury-client';
      import { SaleRefundPanel } from '@/components/appsolux/basic/sale-refund-panel';
      const view = new URLSearchParams(location.search).get('view') || 'portfolio/receivables';
      createRoot(document.getElementById('root')).render(view === 'refund' ? <SaleRefundPanel saleId="sale-a" /> : <TreasuryClient view={view} />);
    ` }, bundle: true, outfile: path.join(temporary, "app.js"), jsx: "automatic", define: { "process.env.NODE_ENV": '"development"' },
      plugins: [{ name: "next-link-fixture", setup(build) {
        build.onResolve({ filter: /^next\/link$/ }, () => ({ path: "link", namespace: "fixture" }));
        build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: "import React from 'react'; export default function Link(p){return React.createElement('a',p)}", resolveDir: project }));
      } }] });
    server = http.createServer(async (req, res) => {
      res.setHeader("Content-Type", req.url === "/app.js" ? "application/javascript" : "text/html");
      res.end(req.url === "/app.js" ? await fs.readFile(path.join(temporary, "app.js")) : '<!doctype html><html lang="es"><meta charset="utf-8"><div id="root"></div><script src="/app.js"></script></html>');
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    browser = await playwright.chromium.launch({ headless: true, ...(process.env.FACTUROM_CHROME_PATH ? { executablePath: process.env.FACTUROM_CHROME_PATH } : {}) });
    const page = await browser.newPage(); page.on("pageerror", (e) => errors.push(e.message));
    const accounts = [{ id: "cash-a", name: "Caja prueba", type: "CASH", active: true, balance: "100.00", lastSession: { id: "session-a", status: "OPEN" }, accountingAccountId: "ledger-cash" }, { id: "bank-a", name: "Banco prueba", type: "BANK", balance: "1000.00", active: true }];
    const doc = { id: "doc-a", documentNumber: "FACT-001", balance: "100.00", status: "OPEN", dueDate: "2025-01-01T05:00:00Z", customerId: "customer-a" };
    const list = (items) => ({ items, total: items.length, page: 1, pageSize: 20, totalPages: 1 });
    const options = { accounts, canManage: true, customers: [{ id: "customer-a", name: "Cliente prueba" }], suppliers: [{ id: "supplier-a", name: "Proveedor prueba" }], users: [], accountingAccounts: [{ id: "ledger-cash", name: "Fondos", rootType: "ASSET" }, { id: "expense-a", name: "Gasto", rootType: "COST_EXPENSE" }] };
    let batchAttempts = 0;
    await page.route("**/api/**", async (route) => {
      const req = route.request(), pathname = new URL(req.url()).pathname;
      if (req.method() !== "GET") {
        const body = req.postDataJSON(); requests.push({ path: pathname, body });
        if (pathname.endsWith("/obligations/batch") && ++batchAttempts === 1) return route.fulfill({ status: 409, json: { error: "Conflicto temporal; reintente con la misma operación." } });
        return route.fulfill({ json: { ok: true } });
      }
      if (pathname.endsWith("/options")) return route.fulfill({ json: options });
      if (pathname.includes("/statements/")) return route.fulfill({ json: { ...list([doc]), documents: [doc], outstanding: "100.00", overdue: "100.00", availableCredit: "25.00", payments: [], advanceApplications: [] } });
      if (pathname.endsWith("/cash/accounts")) return route.fulfill({ json: list([accounts[0]]) });
      if (pathname.endsWith("/banks/movements")) return route.fulfill({ json: list([{ id: "pending-a", accountId: "bank-a", account: accounts[1], status: "PENDING", sourceType: "MANUAL", movementType: "BANK_FEE", direction: "OUT", amount: "10.00", runningBalance: "1000.00", description: "Comisión pendiente", date: "2025-01-01T05:00:00Z" }]) });
      if (pathname.endsWith("/sales/sale-a/refunds")) return route.fulfill({ json: { ok: true, obligation: { balance: "20.00", refundStatus: "PENDING", payments: [{ id: "payment-a", method: "cash", amount: "20.00" }], refunds: [] } } });
      return route.fulfill({ json: list([doc]) });
    });
    const url = `http://127.0.0.1:${server.address().port}`;
    await page.goto(url); await page.getByText("Estado de cuenta, aplicación múltiple y devoluciones", { exact: true }).click();
    await page.getByLabel("Tercero", { exact: true }).selectOption("customer-a"); await page.getByRole("button", { name: "Consultar", exact: true }).click();
    await page.getByText("FACT-001", { exact: true }).first().waitFor();
    const batch = page.locator("form").filter({ hasText: "Registrar cobro de varios documentos" });
    await batch.locator('input[name="allocation:doc-a"]').fill("30.00"); await batch.getByLabel("Importe total").fill("30.00"); await batch.locator('[name="accountId"]').selectOption("bank-a"); await batch.getByLabel("Referencia / comprobante").fill("UI-BANK-RECEIPT");
    await batch.getByRole("button", { name: "Confirmar importe y aplicaciones" }).click();
    await page.getByText("Conflicto temporal; reintente con la misma operación.", { exact: true }).waitFor();
    await batch.getByRole("button", { name: "Confirmar importe y aplicaciones" }).click(); await page.getByText("Operación registrada. El historial anterior se conserva.", { exact: true }).waitFor();
    const batches = requests.filter((r) => r.path.endsWith("/obligations/batch")); assert.equal(batches.length, 2); assert.equal(batches[0].body.requestKey, batches[1].body.requestKey); assert.equal(batches[1].body.allocations[0].amount, "30.00"); passed.push("portfolio, multi-document payment, clear errors and stable retry key");
    await page.goto(`${url}/?view=cash/accounts`); await page.getByRole("button", { name: "Cerrar caja", exact: true }).click();
    await page.getByLabel("Efectivo contado").fill("99.00"); await page.getByLabel("Motivo de diferencia de arqueo").fill("Diferencia física verificada"); await page.locator("form").filter({ hasText: "Cerrar Caja prueba" }).getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.waitForFunction(() => document.body.textContent.includes("Operación registrada correctamente."));
    assert.equal(requests.find((r) => r.path.endsWith("/cash/sessions")).body.sessionId, "session-a"); passed.push("cash closing submits exact session and physical count reason");
    await page.goto(`${url}/?view=banks/movements`); await page.getByRole("button", { name: "Confirmar realizada" }).click();
    const confirm = page.locator("form").filter({ hasText: "Confirmar movimiento bancario realizado" });
    await confirm.locator('[name="date"]').fill("2025-01-02T10:00"); await confirm.getByLabel("Referencia", { exact: true }).fill("BANK-CONFIRMED"); await confirm.getByLabel("Comprobante de la operación realizada").fill("statement.pdf"); await confirm.getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.waitForFunction(() => document.body.textContent.includes("Operación registrada correctamente."));
    assert.equal(requests.find((r) => r.path.endsWith("/pending-a/confirm")).body.evidence, "statement.pdf"); passed.push("pending bank movement requires actual confirmation evidence");
    await page.goto(`${url}/?view=refund`); await page.getByRole("button", { name: "Consultar y registrar devolución" }).click();
    const refund = page.locator("form").filter({ hasText: "Registrar devolución efectivamente realizada" });
    await refund.locator('[name="salePaymentId"]').selectOption("payment-a"); await refund.locator('[name="method"]').selectOption("transfer"); await refund.locator('[name="accountId"]').selectOption("bank-a"); await refund.locator('[name="ledgerAccountId"]').selectOption("ledger-cash"); await refund.locator('[name="expenseAccountId"]').selectOption("expense-a");
    await refund.getByLabel("Referencia de devolución").fill("REFUND-UI"); await refund.getByLabel("Comprobante o evidencia de la devolución realizada").fill("refund.pdf"); await refund.getByLabel("Fecha efectiva (Ecuador)").fill("2025-01-02T10:00"); await refund.getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.waitForTimeout(200); const recorded = requests.find((r) => r.path.endsWith("/sales/sale-a/refunds")); assert.ok(recorded); assert.equal(recorded.body.salePaymentId, "payment-a"); assert.equal(recorded.body.amount, "20.00"); passed.push("sale refund is available from UI and submits amount, original payment and evidence");
    assert.deepEqual(errors, []); console.log(JSON.stringify({ browser: "PASS", checks: passed.length, scenarios: passed, externalFinancialOperations: 0, api: "isolated fixtures; real service/database tested separately" }));
  } finally { if (browser) await browser.close(); if (server) await new Promise((resolve) => server.close(resolve)); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
