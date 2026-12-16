import assert from "node:assert/strict";
import { before, after, test, mock } from "node:test";
import { randomUUID, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import ExcelJS from "exceljs";
import { NextRequest } from "next/server";
import { getPrismaClient } from "@/lib/db/prisma";
import { readCustomerImport, processImportRows } from "./customer-import";
import { readSupplierImport, processSupplierImportRows } from "./supplier-import";
import { confirmPeopleImport } from "./people-import-confirm";
import { createCatalogProduct } from "./quick-product";
import { readProductImportFileV2, productImportTemplate } from "./inventory-import-file";
import { processProductImportRows, loadProductImportContext, confirmProductImport } from "./product-import";
import { startSupportSession, endSupportSession, getActiveSupportSession } from "./admin-support-session";
import { supportBoundary } from "./admin-support-boundary";
import { canSupportRequest } from "./admin-support-policy";
import { parseFlexibleNumber, parseFlexibleDate, parseFlexibleBool, csvBuffer } from "./import-export-contracts";
import { readTabularFile } from "./tabular-file";
import { exportChartOfAccountsXlsx } from "./accounting-export";
import { readAccountsFile, confirmAccountsFile } from "./accounting-import";
import type { AppsoluxUser } from "@/types/user";
const cookies = new Map<string, string>(); let requestHeaders = new Headers();
mock.module("next/navigation", { namedExports: { redirect: (url: string) => { throw new Error(`Redirect: ${url}`); } } });
mock.module("next/headers", { namedExports: { cookies: async () => ({ get: (name: string) => cookies.has(name) ? { value: cookies.get(name)! } : undefined, set: (name: string, value: string) => { cookies.set(name, value); }, delete: (name: string) => { cookies.delete(name); } }), headers: async () => requestHeaders } });
const url = process.env.FACTUROM_PHASE12_TEST_DATABASE_URL;
const it = (name: string, action: () => Promise<void> | void) => test(name, { skip: !url }, action);
const run = randomUUID().slice(0, 8).toUpperCase(); let db: ReturnType<typeof getPrismaClient>, a: string, b: string, user: AppsoluxUser, viewer: AppsoluxUser, warehouse: string, otherWarehouse: string, plan: string;
const fixturePath = process.env.FACTUROM_PHASE12_BROWSER_FIXTURE;
async function file(headers: string[], values: unknown[][], format: "xlsx" | "csv" = "xlsx") {
  if (format === "csv") return new File([new Uint8Array(csvBuffer(headers, values))], "facturom.csv", { type: "text/csv" });
  const workbook = new ExcelJS.Workbook(), sheet = workbook.addWorksheet("Datos"); sheet.addRow(headers); values.forEach(row => sheet.addRow(row));
  return new File([new Uint8Array(await workbook.xlsx.writeBuffer())], "facturom.xlsx");
}
async function api(path: string, method = "GET", body?: BodyInit) {
  requestHeaders = new Headers({ "x-facturom-path": path.split("?")[0], "x-facturom-method": method });
  const request = new NextRequest(`http://localhost${path}`, { method, headers: { cookie: [...cookies].map(([key,value]) => `${key}=${value}`).join("; "), ...(body instanceof FormData ? {} : body ? { "Content-Type": "application/json" } : {}) }, body });
  const boundary = await supportBoundary(request); if (boundary) return boundary;
  const route = path.split("?")[0];
  if (route === "/api/inventory/products") return method === "POST" ? (await import("../../app/api/inventory/products/route")).POST(request) : (await import("../../app/api/inventory/products/route")).GET(request);
  if (route === "/api/basic/suppliers/import/preview") return (await import("../../app/api/basic/suppliers/import/preview/route")).POST(request);
  if (route === "/api/accounting/reports/export") return (await import("../../app/api/accounting/reports/export/route")).GET(request);
  if (route === "/api/basic/customers/export") return (await import("../../app/api/basic/customers/export/route")).GET(request);
  if (route === "/api/basic/suppliers/export") return (await import("../../app/api/basic/suppliers/export/route")).GET(request);
  if (route === "/api/inventory/products/export") return (await import("../../app/api/inventory/products/export/route")).GET(request);
  if (route === "/api/admin/support-sessions") return (await import("../../app/api/admin/support-sessions/route")).POST(request);
  if (route === "/api/admin/support-sessions/active") return (await import("../../app/api/admin/support-sessions/active/route")).DELETE(request);
  if (route === "/api/basic/customers/import/template") return (await import("../../app/api/basic/customers/import/template/route")).GET();
  if (route === "/api/basic/suppliers/import/template") return (await import("../../app/api/basic/suppliers/import/template/route")).GET();
  throw new Error("Ruta de prueba no configurada.");
}
before(async () => {
  if (!url) return; const target = new URL(url); if (!["localhost", "127.0.0.1"].includes(target.hostname) || !target.pathname.endsWith("_test")) throw new Error("Solo DB local *_test explícita.");
  process.env.DATABASE_URL = url; process.env.APPSOLUX_AUTH_PROVIDER = "current"; process.env.APPSOLUX_ENABLE_DEV_SESSION = "false"; process.env.APPSOLUX_AUTH_SECRET = randomBytes(32).toString("hex");
  db = getPrismaClient(); const { defaultPlanDefinitions } = await import("./plans");
  const p = await db.plan.upsert({ where: { key: "enterprise" }, update: {}, create: { key: "enterprise", name: "Enterprise test", limits: defaultPlanDefinitions.enterprise.limits, features: defaultPlanDefinitions.enterprise.features } });
  const tenant = await db.tenant.create({ data: { name: `Fase12 ${run}`, slug: `phase12-${run}`, status: "active", planKey: "enterprise", subscriptions: { create: { planId: p.id, status: "manual" } } } }); a = tenant.id;
  const other = await db.tenant.create({ data: { name: `Destino ${run}`, slug: `phase12-other-${run}`, status: "active", planKey: "enterprise", subscriptions: { create: { planId: p.id, status: "manual" } } } }); b = other.id;
  const u = await db.user.create({ data: { name: "Administrador real de prueba", email: `admin-${run}@example.test`, status: "active", memberships: { create: { tenantId: a, role: "owner", status: "active" } } } });
  user = { id: u.id, name: u.name, email: u.email, role: "owner", tenant: { id: a, name: tenant.name, slug: tenant.slug, chatwoot_account_id: 0, channels: {} } };
  const v = await db.user.create({ data: { name: "Lectura", email: `viewer-${run}@example.test`, status: "active", memberships: { create: { tenantId: a, role: "viewer", status: "active" } } } }); viewer = { ...user, id: v.id, email: v.email, role: "viewer" };
  process.env.APPSOLUX_INTERNAL_ADMIN_EMAILS = user.email;
  warehouse = (await db.inventoryWarehouse.create({ data: { tenantId: a, code: "MAIN", name: "Principal", isDefault: true } })).id;
  otherWarehouse = (await db.inventoryWarehouse.create({ data: { tenantId: b, code: "MAIN", name: "Principal", isDefault: true } })).id;
  plan = (await db.accountingPlan.create({ data: { tenantId: a, name: "Plan test", status: "ACTIVE", createdByUserId: user.id } })).id;
  const { createSessionToken } = await import("@/lib/auth/session");
  const token = createSessionToken({ userId: user.id, tenantId: a, expiresAt: Date.now() + 3600000 }); cookies.set("appsolux_session", token);
  if (fixturePath) await fs.writeFile(fixturePath, JSON.stringify({ tenantId: a, otherTenantId: b, userId: user.id, email: user.email, tenantName: tenant.name, otherTenantName: other.name, secret: process.env.APPSOLUX_AUTH_SECRET, token, warehouseId: warehouse }), { mode: 0o600 });
});
after(async () => { if (db) await db.$disconnect(); });
it("normalización: números ambiguos, booleanos inválidos y fechas inexistentes se rechazan", () => {
  for (const value of ["1,234", "1.234", "NaN", "1,2,3"]) assert.throws(() => parseFlexibleNumber(value, "precio"));
  assert.equal(parseFlexibleNumber("1.234,56", "precio"), 1234.56); assert.equal(parseFlexibleNumber("1,234.56", "precio"), 1234.56);
  assert.throws(() => parseFlexibleBool("quizá", true)); assert.equal(parseFlexibleBool("no", true), false);
  for (const value of ["2026-02-30", "01/02/2026", "31/11/2026", "30/10/2026 99:99"]) assert.throws(() => parseFlexibleDate(value));
  assert.equal(parseFlexibleDate("2026-10-30")?.toISOString(), "2026-10-30T05:00:00.000Z");
});
it("archivos reales: rechazo de fórmulas, enlaces, XLSX falsos, columnas duplicadas e IDs internos", async () => {
  const wb = new ExcelJS.Workbook(), sheet = wb.addWorksheet("Datos"); sheet.addRow(["identification", "name"]); sheet.addRow(["001", { formula: "1+1", result: 2 }]);
  await assert.rejects(readCustomerImport(new File([new Uint8Array(await wb.xlsx.writeBuffer())], "unsafe.xlsx")));
  await assert.rejects(readCustomerImport(new File(["malformed"], "unsafe.xlsx")));
  await assert.rejects(readCustomerImport(await file(["nombre", "name", "identification"], [["A", "B", "X"]])));
  await assert.rejects(readCustomerImport(await file(["name", "identification", "tenant_id"], [["A", "X", b]])));
  const cells = await readTabularFile(await file(["phone", "code"], [["+593999999999", "000123"]], "csv")); assert.deepEqual(cells[1], ["+593999999999", "000123"]);
  const JSZip = (await import("jszip")).default;
  const archive = new JSZip(); archive.file("xl/workbook.xml", "<workbook/>".repeat(150000));
  await assert.rejects(readTabularFile(new File([new Uint8Array(await archive.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } }))], "bomba.xlsx")), /descompresión/);
  const external = new JSZip(); external.file("xl/workbook.xml", "<workbook/>"); external.file("xl/externalLinks/link.xml", "<externalLink/>");
  await assert.rejects(readTabularFile(new File([new Uint8Array(await external.generateAsync({ type: "nodebuffer" }))], "externo.xlsx")), /referencias externas/);
  await assert.rejects(readTabularFile(await file(["name"], Array.from({ length: 2001 }, () => ["Exceso"]), "csv")), /2000 filas/);
  const { boundedJson } = await import("./tabular-file"); await assert.rejects(boundedJson(new Request("http://localhost", { method: "POST", body: JSON.stringify({ text: "a".repeat(100) }) }), 64), /demasiado grande/);
});
it("clientes XLSX oficial → crear → exportar → importar sin cambios → actualizar sin vaciar contactos", async () => {
  const response = await api("/api/basic/customers/import/template"); assert.equal(response.status, 200);
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(Buffer.from(await response.arrayBuffer()) as never);
  workbook.worksheets[0].spliceRows(2, 1, ["PASSPORT", `P-${run}`, "Cliente real", "", "cliente@example.test", "+593999999999", "Dirección"]);
  const rows = await readCustomerImport(new File([new Uint8Array(await workbook.xlsx.writeBuffer())], "clientes.xlsx"));
  const preview = processImportRows(rows, new Set()); assert.equal(preview.rows[0].status, "READY");
  assert.equal((await confirmPeopleImport("customers", a, user.id, { rows: preview.rows })).imported, 1);
  const exported = await api("/api/basic/customers/export"); assert.equal(exported.status, 200);
  const back = await readCustomerImport(new File([new Uint8Array(await exported.arrayBuffer())], "clientes.xlsx"));
  const unchanged = processImportRows(back, new Set([`P-${run}`]), "upsert"); assert.equal((await confirmPeopleImport("customers", a, user.id, { rows: unchanged.rows, importMode: "upsert" })).updated, 1);
  const patch = { ...back[0], name: "Nombre actualizado", email: "", phone: "" };
  await confirmPeopleImport("customers", a, user.id, { rows: processImportRows([patch], new Set([`P-${run}`]), "upsert").rows, importMode: "upsert" });
  const saved = await db.lightweightCustomer.findFirstOrThrow({ where: { tenantId: a, identification: `P-${run}` } }); assert.equal(saved.email, "cliente@example.test"); assert.equal(saved.phone, "+593999999999");
  await confirmPeopleImport("customers", a, user.id, { rows: processImportRows([patch], new Set([`P-${run}`]), "upsert").rows, importMode: "upsert", overwriteBlanks: true });
  assert.equal((await db.lightweightCustomer.findUniqueOrThrow({ where: { id: saved.id } })).email, null);
});
it("clientes CSV, solo actualizar, nombres sin identificación y datos entre empresas", async () => {
  await db.lightweightCustomer.create({ data: { tenantId: a, name: "Cliente sin identificación" } });
  const response = await api("/api/basic/customers/export?format=csv"); assert.equal(response.status, 200);
  const rows = await readCustomerImport(new File([new Uint8Array(await response.arrayBuffer())], "clientes.csv"));
  const existing = new Set([`P-${run}`, "@name:cliente sin identificación"]);
  const result = await confirmPeopleImport("customers", a, user.id, { rows: processImportRows(rows, existing, "upsert").rows, importMode: "upsert" }); assert.equal(result.imported, 0); assert.equal(result.updated, 2);
  const destination = await confirmPeopleImport("customers", b, user.id, { rows: processImportRows(rows, new Set()).rows }); assert.equal(destination.imported, 2);
  assert.ok(!(await db.lightweightCustomer.findMany({ where: { tenantId: b } })).some(c => c.id === a));
  const fresh = { ...rows[0], identificationType: "PASSPORT", identification: `NEW-${run}`, name: "Nuevo" };
  assert.equal((await confirmPeopleImport("customers", a, user.id, { rows: processImportRows([fresh], existing, "update_only").rows, importMode: "update_only" })).imported, 0);
});
it("proveedores oficiales XLSX/CSV, actualización, concurrencia y sin datos de contacto inventados", async () => {
  const res = await api("/api/basic/suppliers/import/template"); assert.equal(res.status, 200);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as never); wb.worksheets[0].spliceRows(2, 1, ["PASSPORT", `SUP-${run}`, "Proveedor real"]);
  const rows = await readSupplierImport(new File([new Uint8Array(await wb.xlsx.writeBuffer())], "proveedores.xlsx"));
  const preview = processSupplierImportRows(rows, new Set());
  const results = await Promise.all([confirmPeopleImport("suppliers", a, user.id, { rows: preview.rows }), confirmPeopleImport("suppliers", a, user.id, { rows: preview.rows })]); assert.equal(results.reduce((sum, r) => sum + r.imported, 0), 1);
  const saved = await db.lightweightSupplier.findFirstOrThrow({ where: { tenantId: a, identification: `SUP-${run}` } }); assert.equal(saved.email, null); assert.equal(saved.phone, null);
  for (const format of ["xlsx", "csv"]) { const exported = await api(`/api/basic/suppliers/export?format=${format}`); const back = await readSupplierImport(new File([new Uint8Array(await exported.arrayBuffer())], `suppliers.${format}`)); const result = await confirmPeopleImport("suppliers", a, user.id, { rows: processSupplierImportRows(back, new Set([`SUP-${run}`]), "upsert").rows, importMode: "upsert" }); assert.equal(result.updated, 1); }
});
it("productos: stock inicial por motor oficial y vuelta completa sin movimientos o costos extra", async () => {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await productImportTemplate() as never);
  const sheet = wb.worksheets[0], headers = (sheet.getRow(1).values as string[]).slice(1);
  const values: Record<string, ExcelJS.CellValue> = { tipo: "PRODUCTO", codigo: `SKU-${run}`, nombre: "Producto real", costo: 2, pvp_publico: 4, stock_inicial: 5, iva: "0", controlar_inventario: "true", activo: "true" };
  sheet.getRow(2).values = headers.map(h => values[h] ?? "");
  const rows = await readProductImportFileV2(new File([new Uint8Array(await wb.xlsx.writeBuffer())], "productos.xlsx"));
  const preview = processProductImportRows(rows, await loadProductImportContext(a)); assert.equal(preview.rows[0].status, "READY");
  await confirmProductImport(a, preview.rows, user.id, "create_skip_existing", { applyInitialStock: true });
  const product = await db.lightweightProduct.findFirstOrThrow({ where: { tenantId: a, primaryCode: `SKU-${run}` } }); assert.equal(product.stock, 5);
  const order = await db.salesOrder.create({ data: { tenantId: a, number: 1, createdByUserId: user.id, warehouseId: warehouse, status: "CONFIRMED", items: { create: { productId: product.id, productName: product.name, quantity: 1, unitPrice: 1, subtotal: 1, total: 1 } } } });
  const { reserveOrder } = await import("./inventory-reservations"); await db.$transaction(tx => reserveOrder(tx, a, order.id));
  const reservations = JSON.stringify(await db.inventoryReservation.findMany({ where: { tenantId: a } }));
  const before = await db.inventoryMovement.count({ where: { tenantId: a } });
  for (const format of ["xlsx", "csv"]) {
    const exported = await api(`/api/inventory/products/export?format=${format}`); assert.equal(exported.status, 200);
    const back = await readProductImportFileV2(new File([new Uint8Array(await exported.arrayBuffer())], `products.${format}`)); assert.equal(back[0].stock_inicial, "");
    const result = await confirmProductImport(a, processProductImportRows(back, await loadProductImportContext(a), "upsert").rows, user.id, "upsert", { applyInitialStock: true }); assert.equal(result.updated, 1);
  }
  assert.equal(await db.inventoryMovement.count({ where: { tenantId: a } }), before); assert.equal((await db.lightweightProduct.findUniqueOrThrow({ where: { id: product.id } })).stock, 5); assert.equal(JSON.stringify(await db.inventoryReservation.findMany({ where: { tenantId: a } })), reservations);
});
it("creación rápida: doble clic/reintento persistente y fallo parcial revierte producto y stock", async () => {
  const input = { name: "Rápido", primaryCode: `QUICK-${run}`, price: 4, taxRate: 0, initialStock: 3, initialWarehouseId: warehouse };
  const key = randomUUID(), result = await Promise.all([createCatalogProduct(a, user.id, input, key), createCatalogProduct(a, user.id, input, key)]); assert.equal(result[0].id, result[1].id); assert.equal(result[0].stock, 3);
  assert.equal(await db.inventoryMovement.count({ where: { tenantId: a, productId: result[0].id } }), 1);
  await assert.rejects(createCatalogProduct(a, user.id, { ...input, primaryCode: `FAIL-${run}`, initialWarehouseId: otherWarehouse }, randomUUID())); assert.equal(await db.lightweightProduct.count({ where: { tenantId: a, primaryCode: `FAIL-${run}` } }), 0);
  const service = await createCatalogProduct(a, user.id, { name: "Servicio", type: "SERVICE", trackInventory: false, price: 2, taxRate: 0 }, randomUUID()); assert.equal(await db.inventoryMovement.count({ where: { productId: service.id } }), 0);
});
it("soporte: autorización documentada, una sesión concurrente y tenant destino con identidad real", async () => {
  await assert.rejects(startSupportSession(user, { tenantId: b, reason: "Importar inventario", scope: ["products"] }));
  const results = await Promise.allSettled([startSupportSession(user, { tenantId: b, reason: "Importar inventario autorizado", authorizationRef: "TICKET-123", scope: ["products", "inventory", "customers", "suppliers", "warehouses"] }), startSupportSession(user, { tenantId: b, reason: "Otra sesión simultánea", authorizationRef: "TICKET-124", scope: ["products"] })]); assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  const session = await getActiveSupportSession(user); assert.ok(session); cookies.set("facturom_support", session.id);
  const created = await api("/api/inventory/products", "POST", JSON.stringify({ name: "Creado por soporte", price: 2, taxRate: 0, type: "SERVICE", trackInventory: false })); assert.equal(created.status, 201, await created.clone().text());
  const record = await created.json(); assert.equal(record.tenantId, b); assert.equal((await db.auditLog.findFirstOrThrow({ where: { tenantId: b, action: "catalog.product_created" } })).userId, user.id);
  for (const path of ["/api/sri/certificates", "/api/treasury/transfers", "/api/legal/acceptances", "/api/v1/products", "/api/admin/users"]) assert.equal((await api(path, "POST", "{}")).status, 403, path);
  await endSupportSession(session.id, user); assert.equal((await api("/api/inventory/products")).status, 403); cookies.delete("facturom_support");
});
it("soporte: alcance cerrado, identidad de otro usuario, lectura y revocación", async () => {
  assert.equal(canSupportRequest(["products"], "/api/basic/customers", "GET"), false); assert.equal(canSupportRequest(["troubleshooting"], "/api/inventory/products", "POST"), false); assert.equal(canSupportRequest(["configuration"], "/api/sri/certificates", "POST"), false);
  await assert.rejects(startSupportSession(viewer, { tenantId: b, reason: "Acceso no autorizado", authorizationRef: "TICKET-xxx", scope: ["products"] }));
  const session = await startSupportSession(user, { tenantId: b, reason: "Revisión temporal autorizada", authorizationRef: "TICKET-125", scope: ["products"] }); cookies.set("facturom_support", session.id);
  await db.adminSupportSession.update({ where: { id: session.id }, data: { expiresAt: new Date(Date.now() - 1000) } }); assert.equal((await api("/api/inventory/products")).status, 403);
  const exit = await api("/api/admin/support-sessions/active", "DELETE"); assert.equal(exit.status, 200); assert.equal(cookies.has("facturom_support"), false);
});
it("contabilidad: exportación oficial XLSX → tres modalidades sin asientos nuevos", async () => {
  await confirmAccountsFile(a, plan, user.id, [{ code: "1", name: "Activos", rootType: "ASSET", normalBalance: "DEBIT", isGroup: "true" }], "create_skip_existing");
  const all = await db.accountingAccount.findMany({ where: { tenantId: a, planId: plan } });
  const exported = await exportChartOfAccountsXlsx(all, { tenantName: "Prueba", planName: "Plan" });
  const rows = await readAccountsFile(new File([new Uint8Array(exported)], "plan.xlsx")); assert.equal((await confirmAccountsFile(a, plan, user.id, rows, "create_skip_existing")).created, 0);
  const csvExport = await api("/api/accounting/reports/export?report=chart&format=csv"); assert.equal(csvExport.status, 200);
  const csvRows = await readAccountsFile(new File([new Uint8Array(await csvExport.arrayBuffer())], "plan.csv")); assert.equal((await confirmAccountsFile(a, plan, user.id, csvRows, "create_skip_existing")).created, 0);
  rows[0].name = "Activo actualizado"; assert.equal((await confirmAccountsFile(a, plan, user.id, rows, "upsert")).updated, 1);
  assert.equal(await db.accountingJournalEntry.count({ where: { tenantId: a } }), 0);
});
it("ventas históricas: plantilla oficial y exportaciones XLSX/CSV se reimportan sin duplicar documentos ni movimientos", async () => {
  const { generateImportTemplate, IMPORT_COLUMNS } = await import("./sales-import-template");
  const { readImportFile, buildImportPreview, confirmImportV2 } = await import("./sales-import-v2");
  const { exportImportedSales } = await import("./sales-import-export");
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(await generateImportTemplate() as never);
  const sheet = workbook.worksheets[0]; for (let index = 2; index <= sheet.rowCount; index++) sheet.getRow(index).values = [];
  const values = ["Factura", "001-100-000000001", "", "", "2026-12-01", "10.00", "0.00", "10.00", "PASSPORT", `P-${run}`, "Cliente real", "HIST-01", "0", "1.0000", "10.000000", "0.00", "Detalle", "Histórico"];
  sheet.getRow(2).values = values; const rows = await readImportFile(Buffer.from(await workbook.xlsx.writeBuffer()), "ventas.xlsx");
  const preview = await buildImportPreview(a, rows); assert.equal(preview.errorDocuments, 0, JSON.stringify(preview));
  const movements = await db.inventoryMovement.count({ where: { tenantId: a } }); const journals = await db.accountingJournalEntry.count({ where: { tenantId: a } });
  async function confirm(tenantId: string, data: typeof rows) { const batch = await db.salesImportBatch.create({ data: { tenantId, createdByUserId: user.id, fileName: "real.xlsx", status: "PROCESSING" } }); return confirmImportV2(tenantId, user.id, batch.id, data, { importMode: "HISTORICAL" }); }
  const imported = await confirm(a, rows); assert.equal(imported.imported, 1, JSON.stringify({ imported, rows }));
  for (const format of ["xlsx", "csv"] as const) {
    const exported = await exportImportedSales(a, format); const back = await readImportFile(exported, `ventas.${format}`);
    assert.equal((await buildImportPreview(a, back)).errorDocuments, 0); assert.equal((await confirm(a, back)).imported, 0);
    assert.equal(back[0].SERIE_COMPROBANTE, "001-100-000000001");
  }
  const updated = { ...rows[0], OBSERVACION_FACTURA: "Documento inmutable" }; assert.equal((await confirm(a, [updated])).imported, 0);
  assert.equal((await confirm(b, rows)).imported, 1); assert.equal(await db.externalSalesDocument.count({ where: { tenantId: a } }), 1);
  assert.equal(await db.inventoryMovement.count({ where: { tenantId: a } }), movements); assert.equal(await db.accountingJournalEntry.count({ where: { tenantId: a } }), journals);
  assert.equal(IMPORT_COLUMNS.length, 18);
});
it("saldos iniciales: plantilla oficial, exportación XLSX/CSV, reintento y concurrencia sin asientos ni dinero duplicados", async () => {
  const { obligationFile, OBLIGATION_COLUMNS } = await import("./treasury/import-files");
  const { readImportFile, previewObligations, confirmObligations } = await import("./treasury/imports");
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(await obligationFile(a, "xlsx", true) as never);
  workbook.worksheets[0].addRow(["RECEIVABLE", `P-${run}`, "Cliente real", "OPENING-01", "2026-12-01", "2026-12-31", "100.00", "80.00", "Saldo inicial"]);
  const rows = await readImportFile(new File([new Uint8Array(await workbook.xlsx.writeBuffer())], "saldos.xlsx"));
  assert.equal((await previewObligations(a, rows)).valid, true);
  const actor = { tenantId: a, userId: user.id }, movements = await db.treasuryMovement.count({ where: { tenantId: a } });
  const results = await Promise.all([confirmObligations(actor, rows), confirmObligations(actor, rows)]); assert.equal(results.reduce((sum, result) => sum + result.imported, 0), 1);
  for (const format of ["xlsx", "csv"] as const) {
    const buffer = await obligationFile(a, format); const back = await readImportFile(new File([new Uint8Array(buffer)], `saldos.${format}`));
    assert.equal((await previewObligations(a, back)).valid, true); assert.equal((await confirmObligations(actor, back)).imported, 0);
  }
  assert.equal(await db.treasuryObligation.count({ where: { tenantId: a } }), 1); assert.equal(await db.treasuryMovement.count({ where: { tenantId: a } }), movements);
  assert.equal((await previewObligations(b, [{ ...rows[0], identificacion: "FOREIGN-NOT-IN-TENANT" }])).valid, false); assert.equal(OBLIGATION_COLUMNS.length, 9);
});
it("actualización parcial conserva columnas ausentes incluso con autorización para vaciar celdas", async () => {
  const original = await db.lightweightCustomer.findFirstOrThrow({ where: { tenantId: a, identification: `P-${run}` } });
  await db.lightweightCustomer.update({ where: { id: original.id }, data: { phone: "+593999999999", email: "preservar@example.test" } });
  const rows = await readCustomerImport(await file(["identificationType", "identification", "name"], [["PASSPORT", `P-${run}`, "Nombre parcial"]], "csv"));
  const result = await confirmPeopleImport("customers", a, user.id, { importMode: "upsert", overwriteBlanks: true, rows: processImportRows(rows, new Set([`P-${run}`]), "upsert").rows }); assert.equal(result.updated, 1);
  const after = await db.lightweightCustomer.findUniqueOrThrow({ where: { id: original.id } }); assert.equal(after.email, "preservar@example.test"); assert.equal(after.phone, "+593999999999");
  const product = await db.lightweightProduct.findFirstOrThrow({ where: { tenantId: a, primaryCode: `SKU-${run}` } });
  const productRows = [{ codigo: product.primaryCode!, nombre: "", descripcion: "Descripción parcial" }] as import("./product-import").ProductImportRow[];
  const preview = processProductImportRows(productRows, await loadProductImportContext(a), "upsert");
  assert.equal((await confirmProductImport(a, preview.rows, user.id, "upsert")).updated, 1);
  const updated = await db.lightweightProduct.findUniqueOrThrow({ where: { id: product.id } }); assert.equal(updated.description, "Descripción parcial"); assert.equal(Number(updated.taxRate), Number(product.taxRate)); assert.equal(updated.type, product.type); assert.equal(updated.stock, product.stock);
  assert.equal(parseFlexibleDate("2026-12-01T10:00:00Z")!.toISOString(), "2026-12-01T10:00:00.000Z");
});

it("permisos efectivos: sin sesión 401, lector no importa, superadmin conserva identidad y no acepta tenant arbitrario", async () => {
  const original = cookies.get("appsolux_session"); cookies.delete("appsolux_session");
  assert.equal((await api("/api/basic/suppliers/import/preview", "POST", new FormData())).status, 401);
  const { createSessionToken } = await import("@/lib/auth/session");
  cookies.set("appsolux_session", createSessionToken({ userId: viewer.id, tenantId: a, expiresAt: Date.now() + 3600000 }));
  assert.equal((await api("/api/basic/suppliers/import/preview", "POST", new FormData())).status, 403);
  cookies.set("appsolux_session", original!);
  const session = await startSupportSession(user, { tenantId: b, reason: "Validar aislamiento de referencias", authorizationRef: "LOCAL-SECURITY-TICKET", scope: ["products"] }); cookies.set("facturom_support", session.id);
  assert.equal((await api("/api/inventory/products", "POST", JSON.stringify({ name: "Ataque de tenant", tenantId: a }))).status, 403);
  assert.equal((await api(`/api/inventory/products?tenantId=${a}`)).status, 403);
  assert.equal((await api("/api/inventory/products", "POST", JSON.stringify({ name: "Alcance de inventario", initialStock: 1, type: "PRODUCT" }))).status, 403);
  const { readSessionToken } = await import("@/lib/auth/session"); assert.equal(readSessionToken(original!)!.userId, user.id);
  assert.ok(await db.adminSupportAuditEntry.count({ where: { sessionId: session.id, result: "denied" } }) >= 2);
  await endSupportSession(session.id, user); cookies.delete("facturom_support");
});
it("catálogo entre empresas autorizadas resuelve categoría, unidad y bodega por referencias del destino", async () => {
  const product = await db.lightweightProduct.findFirstOrThrow({ where: { tenantId: a, primaryCode: `SKU-${run}` } });
  const sourceCategory = await db.lightweightProductCategory.create({ data: { tenantId: a, name: "Categoría compartida" } });
  const targetCategory = await db.lightweightProductCategory.create({ data: { tenantId: b, name: "Categoría compartida" } });
  const sourceUnit = await db.inventoryUnit.create({ data: { tenantId: a, name: "Caja comercial", code: "BOX" } });
  const targetUnit = await db.inventoryUnit.create({ data: { tenantId: b, name: "Caja comercial", code: "BOX" } });
  await db.lightweightProduct.update({ where: { id: product.id }, data: { categoryId: sourceCategory.id, unitId: sourceUnit.id } });
  const exported = await api(`/api/inventory/products/export?scope=selected&ids=${product.id}&format=csv`); assert.equal(exported.status, 200);
  const rows = await readProductImportFileV2(new File([new Uint8Array(await exported.arrayBuffer())], "catalogo.csv"));
  const preview = processProductImportRows(rows, await loadProductImportContext(b)); assert.equal(preview.counts.needsReview, 0, JSON.stringify(preview));
  assert.equal((await confirmProductImport(b, preview.rows, user.id)).imported, 1);
  const target = await db.lightweightProduct.findFirstOrThrow({ where: { tenantId: b, primaryCode: product.primaryCode } });
  assert.equal(target.categoryId, targetCategory.id); assert.equal(target.unitId, targetUnit.id); assert.equal(target.defaultWarehouseId, otherWarehouse); assert.notEqual(target.id, product.id); assert.equal(target.stock, 0);
  assert.equal(await db.inventoryMovement.count({ where: { tenantId: b, productId: target.id } }), 0);
  const supplierExport = await api("/api/basic/suppliers/export?format=csv"); assert.equal(supplierExport.status, 200);
  const suppliers = await readSupplierImport(new File([new Uint8Array(await supplierExport.arrayBuffer())], "proveedores.csv"));
  const result = await confirmPeopleImport("suppliers", b, user.id, { rows: processSupplierImportRows(suppliers, new Set()).rows }); assert.equal(result.imported, suppliers.length);
});
it("límites reales del plan se aplican dentro de creación e importación serializadas", async () => {
  const { getLimit, defaultPlanDefinitions } = await import("./plans");
  const bounded = await db.plan.upsert({ where: { key: "free" }, update: {}, create: { key: "free", name: "Plan de prueba", limits: defaultPlanDefinitions.free.limits, features: defaultPlanDefinitions.free.features } });
  const tenant = await db.tenant.create({ data: { name: "Límite aislado", slug: `limit-${run.toLowerCase()}`, status: "active", subscriptions: { create: { planId: bounded.id, status: "manual" } } } });
  const limit = await getLimit(tenant.id, "products"); assert.ok(limit > 0 && limit <= 1000);
  await db.lightweightProduct.createMany({ data: Array.from({ length: limit }, (_, index) => ({ tenantId: tenant.id, name: `Existente ${index}`, type: "SERVICE" as const, trackInventory: false, price: 1 })) });
  await assert.rejects(createCatalogProduct(tenant.id, user.id, { name: "Fuera del plan", type: "SERVICE", trackInventory: false }, randomUUID()), /límite de productos/);
  const preview = processProductImportRows([{ nombre: "Servicio", tipo: "SERVICIO" } as import("./product-import").ProductImportRow], await loadProductImportContext(tenant.id));
  await assert.rejects(confirmProductImport(tenant.id, preview.rows, user.id), /límite del plan/);
  assert.equal(await db.lightweightProduct.count({ where: { tenantId: tenant.id } }), limit);
});
it("coincidencias ambiguas por nombre requieren revisión antes de confirmar", async () => {
  await db.lightweightCustomer.createMany({ data: [{ tenantId: a, name: "Nombre ambiguo" }, { tenantId: a, name: "Nombre ambiguo" }] });
  const { existingPeopleImportKeys } = await import("./customer-import");
  const existing = await db.lightweightCustomer.findMany({ where: { tenantId: a } });
  const rows = await readCustomerImport(await file(["identification", "name"], [["", "Nombre ambiguo"]], "csv"));
  const preview = processImportRows(rows, existingPeopleImportKeys(existing), "upsert"); assert.equal(preview.rows[0].status, "NEEDS_REVIEW"); assert.match(preview.rows[0].issues[0].message, /coincidencias/);
  await assert.rejects(confirmPeopleImport("customers", a, user.id, { rows: preview.rows, importMode: "upsert" }), /ambiguas/);
  assert.equal(await db.lightweightCustomer.count({ where: { tenantId: a, name: "Nombre ambiguo" } }), 2);
});
