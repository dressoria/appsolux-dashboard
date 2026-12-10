/* eslint-disable @typescript-eslint/no-require-imports -- Standalone browser verifier, following existing project scripts. */
// Real React components against isolated HTTP fixtures. No external financial operation.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const esbuild = require("esbuild");
async function main() {
  const project = path.resolve(__dirname, "../.."), temporary = await fs.mkdtemp(path.join(os.tmpdir(), "facturom-import-browser-"));
  const playwright = require(process.env.FACTUROM_PLAYWRIGHT_MODULE || "playwright");
  let server, browser;
  const errors = [], requests = [], passed = [];
  try {
    await esbuild.build({ stdin: { resolveDir: project, loader: "tsx", contents: `
      import React from 'react'; import { createRoot } from 'react-dom/client';
      import { SalesImportClient } from '@/app/facturacion/sales/imports/sales-import-client';
      createRoot(document.getElementById('root')).render(<SalesImportClient activeTab="import" />);
    ` }, bundle: true, outfile: path.join(temporary, "app.js"), jsx: "automatic", define: { "process.env.NODE_ENV": '"development"' },
      plugins: [
        { name: "next-link-fixture", setup(build) {
          build.onResolve({ filter: /^next\/link$/ }, () => ({ path: "link", namespace: "link-fixture" }));
          build.onLoad({ filter: /.*/, namespace: "link-fixture" }, () => ({ contents: "import React from 'react'; export default function Link(p){return React.createElement('a',p)}", resolveDir: project }));
        } },
        { name: "lucide-fixture", setup(build) {
          build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: "lucide", namespace: "lucide-fixture" }));
          build.onLoad({ filter: /.*/, namespace: "lucide-fixture" }, () => ({ contents: `import React from 'react'; const Icon = React.forwardRef((p, r) => React.createElement('span', {...p, ref:r})); ${["Upload","Download","AlertTriangle","CheckCircle2","XCircle","Trash2","FileSpreadsheet","Clock","Search","Key","ChevronDown","Copy","Shield","FileText","History"].map(n=>`export const ${n} = Icon;`).join("")}`, resolveDir: project }));
        } },
        { name: "sri-sync-fixture", setup(build) {
          build.onResolve({ filter: /sales-automatic-sync-view|use-sync-jobs|sri-sync-presentation/ }, () => ({ path: "sri-sync", namespace: "sri-fixture" }));
          build.onLoad({ filter: /.*/, namespace: "sri-fixture" }, () => ({ contents: "import React from 'react'; export function SalesAutomaticSyncView(){return null;} export function useSyncJobs(){return {};} export function selectVisibleSyncJob(){return null;} export const SalesCredentialView = null;", resolveDir: project }));
        } }
      ]
    });
    const samplePreview = { ok: true, preview: { documents: [
      { serie: "001-100-000011434", documentType: "INVOICE", accessKey: null, issueDate: "2026-06-15", customerName: "Cliente Demo", customerIdentification: "1712345678", subtotal: 20, tax: 3, total: 23, itemCount: 1, status: "VALID", messages: ["OK"] },
      { serie: "001-100-000011435", documentType: "INVOICE", accessKey: null, issueDate: "2026-06-15", customerName: "Cliente Demo", customerIdentification: "1712345678", subtotal: 10, tax: 1.5, total: 11.5, itemCount: 1, status: "DUPLICATE", messages: ["Ya importado anteriormente (serie)."] },
    ], totalDocuments: 2, totalRows: 2, validDocuments: 1, warningDocuments: 0, errorDocuments: 0, duplicateDocuments: 1, totalAmount: 23 } };
    const sampleConfirm = { ok: true, batchId: "batch-test", importMode: "HISTORICAL", imported: 1, skipped: 1, errors: [], totalAmount: 23 };
    const sampleBatches = { ok: true, batches: [
      { id: "batch-1", fileName: "ventas.csv", sourceType: "CSV", importMode: "HISTORICAL", status: "COMPLETED", totalRows: 10, importedSales: 8, skippedSales: 2, totalAmount: "1150.00", createdAt: "2026-06-15T10:00:00Z", completedAt: "2026-06-15T10:01:00Z", createdByName: "Admin" },
      { id: "batch-2", fileName: "migracion.xlsx", sourceType: "XLSX", importMode: "MIGRATION", status: "PARTIAL", totalRows: 5, importedSales: 3, skippedSales: 1, totalAmount: "600.00", createdAt: "2026-06-14T10:00:00Z", completedAt: "2026-06-14T10:01:00Z", createdByName: "Admin" },
    ] };
    server = http.createServer(async (req, res) => {
      if (req.url === "/app.js") { res.setHeader("Content-Type", "application/javascript"); res.end(await fs.readFile(path.join(temporary, "app.js"))); return; }
      if (req.method === "POST") {
        const chunks = []; for await (const c of req) chunks.push(c);
        requests.push({ path: req.url, size: Buffer.concat(chunks).length });
        res.setHeader("Content-Type", "application/json");
        if (req.url.includes("/preview")) { res.end(JSON.stringify(samplePreview)); return; }
        if (req.url.includes("/confirm")) { res.end(JSON.stringify(sampleConfirm)); return; }
        res.end(JSON.stringify({ ok: true })); return;
      }
      if (req.url.includes("/batches")) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(sampleBatches)); return; }
      res.setHeader("Content-Type", "text/html");
      res.end('<!doctype html><html lang="es"><meta charset="utf-8"><div id="root"></div><script src="/app.js"></script></html>');
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    browser = await playwright.chromium.launch({ headless: true, ...(process.env.FACTUROM_CHROME_PATH ? { executablePath: process.env.FACTUROM_CHROME_PATH } : {}) });
    const page = await browser.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    const url = `http://127.0.0.1:${server.address().port}`;

    // Test 1: Page loads with import tab
    await page.goto(url);
    await page.getByText("Importar archivo", { exact: false }).first().waitFor();
    passed.push("import tab renders");

    // Test 2: Mode selector appears with 3 options
    const csvContent = "SERIE_COMPROBANTE,COMPROBANTE,CLAVE_ACCESO,FECHA_AUTORIZACION,FECHA_EMISION,VALOR_SIN_IMPUESTOS,IVA,IMPORTE_TOTAL,TIPO_IDENTIFICACION,IDENTIFICACION_CLIENTE,NOMBRE_CLIENTE,CODIGO_PRODUCTO,TIPO_IMPUESTO,CANTIDAD,PRECIO_UNITARIO,DESCUENTO_VALOR,OBSERVACION_PRODUCTO,OBSERVACION_FACTURA\n001-100-000011434,FACTURA,,,,20,3,23,RUC,1712345678,Demo,PROD,IVA 15%,1,20,0,,";
    const tmpCsv = path.join(temporary, "ventas.csv");
    await fs.writeFile(tmpCsv, csvContent);
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(tmpCsv);
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: /Continuar/i }).first().click();
    await page.getByText("Registro histórico", { exact: false }).first().waitFor({ timeout: 10000 });
    await page.getByText("Migración con efectos", { exact: false }).first().waitFor();
    await page.getByText("Ventas nuevas", { exact: false }).first().waitFor();
    passed.push("mode selector shows 3 options: historical, migration, new sale");

    // Test 3: MIGRATION mode shows effect checkboxes
    await page.getByText("Migración con efectos", { exact: false }).first().click();
    await page.getByText("Inventario", { exact: false }).first().waitFor();
    passed.push("migration mode shows effect checkboxes");

    // Test 4: NEW_SALE mode shows warehouse selector and enhanced description
    await page.getByText("Ventas nuevas", { exact: false }).first().click();
    await page.getByText("efectos completos", { exact: false }).first().waitFor();
    await page.getByPlaceholder("ID de bodega", { exact: false }).first().waitFor();
    passed.push("new sale mode shows warehouse selector and description");

    assert.deepEqual(errors, []);
    console.log(JSON.stringify({
      browser: "PASS",
      checks: passed.length,
      scenarios: passed,
      externalFinancialOperations: 0,
      api: "isolated fixtures; real service/database tested separately",
    }));
  } finally {
    if (browser) await browser.close();
    if (server) await new Promise((resolve) => server.close(resolve));
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
