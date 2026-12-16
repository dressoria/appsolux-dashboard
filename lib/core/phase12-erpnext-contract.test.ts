import assert from "node:assert/strict";
import { before, beforeEach, test, mock } from "node:test";
import { resolve } from "node:path";
let domain: typeof import("./business-suite/billing-imports");
const calls: { name: string; data?: Record<string, unknown> }[] = [];
const items = [{ name: "remote-existing", item_code: "SKU-1", item_name: "Existente", barcode: "00123" }];
before(async () => {
  const mockDependency = (file: string, namedExports: Record<string, unknown>) => mock.module(resolve(file), { namedExports });
  mockDependency("lib/api/erpnext/items.ts", { getErpnextItems: async () => items, updateErpnextItem: async (_id: string, data: Record<string, unknown>) => { calls.push({ name: "update", data }); }, createErpnextItem: async (data: Record<string, unknown>) => { calls.push({ name: "create", data }); return { name: "new-remote" }; }, disableErpnextItem: async () => undefined });
  mockDependency("lib/api/erpnext/customers.ts", { getErpnextCustomers: async () => [], updateErpnextCustomer: async () => undefined, createErpnextCustomer: async () => ({ name: "customer" }), createErpnextCustomerAddress: async () => undefined, disableErpnextCustomer: async () => undefined });
  mockDependency("lib/api/erpnext/inventory.ts", { getErpnextInventoryBin: async () => ({ actual_qty: 0 }) });
  mockDependency("lib/api/erpnext/masters.ts", { getErpnextTerritories: async () => [{ name: "Ecuador" }] });
  mockDependency("lib/api/erpnext/warehouses.ts", { getErpnextWarehouses: async () => [{ name: "Principal", warehouse_name: "Principal", disabled: 0, is_group: 0 }] });
  mockDependency("lib/api/erpnext/stock-entries.ts", { createAndSubmitErpnextStockEntry: async () => { calls.push({ name: "stock" }); } });
  mockDependency("lib/core/business-suite/erpnext-master-data.ts", { resolveBusinessSuiteErpMasterData: async () => ({ companyName: "Fixture", warehouseName: "Principal", uomName: "Unidad", itemGroupName: "Productos", territory: "Ecuador", warnings: [], blockers: [] }) });
  mockDependency("lib/db/prisma.ts", { getPrismaClient: () => ({ erpProductPricing: { upsert: async (data: Record<string, unknown>) => { calls.push({ name: "pricing", data }); } } }) });
  domain = await import("./business-suite/billing-imports");
});
beforeEach(() => { calls.length = 0; });
const csv = "nombre,sku,precio,stock_inicial\nExistente,SKU-1,,20\nNuevo,SKU-2,5.00,0";
test("contrato ERPNext aislado: tres modos visibles coinciden con confirmación sin tocar la integración real", async () => {
  const create = await domain.buildBillingImportPreview("tenant-fixture", "products", csv, "create_skip_existing"); assert.deepEqual(create.rows.map(row => row.action), ["skip", "create"]);
  const result = await domain.confirmBillingImport("tenant-fixture", "products", csv, { importMode: "create_skip_existing" }); assert.equal(result.created, 1); assert.equal(result.skipped, 1); assert.equal(calls.filter(c => c.name === "update").length, 0);
  calls.length = 0; const update = await domain.confirmBillingImport("tenant-fixture", "products", csv, { importMode: "update_only" }); assert.equal(update.updated, 1); assert.equal(update.created, 0); assert.equal(update.skipped, 1); assert.equal(calls.filter(c => c.name === "stock").length, 0); assert.equal(calls.filter(c => c.name === "pricing").length, 0);
  assert.equal(calls.find(c => c.name === "update")!.data!.item_group, undefined); assert.equal(calls.find(c => c.name === "update")!.data!.stock_uom, undefined);
  calls.length = 0; const upsert = await domain.confirmBillingImport("tenant-fixture", "products", csv, { importMode: "upsert" }); assert.equal(upsert.updated, 1); assert.equal(upsert.created, 1); assert.equal(calls.filter(c => c.name === "stock").length, 0);
});
