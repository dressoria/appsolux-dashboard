import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { Prisma } from "@prisma/client";
import { treasuryStore } from "./treasury/test-store";
import { reverseSaleInventory } from "./sale-inventory-reversal";

const source = { tenantId: "tenant-a", actorUserId: "actor-a", sourceType: "SALE_CANCEL" as const, sourceId: "sale-a" };
const stockProduct = { tenantId: "tenant-a", type: "PRODUCT", trackInventory: true, comboItems: [] };
function sale() { return { id: "sale-a", warehouseId: "sale-warehouse" as string | null, items: [{ productId: "product-a", quantity: 9, product: { ...stockProduct } }] }; }
function setup(t: TestContext) {
  const store = treasuryStore(t, ["lightweightProduct", "lightweightStockMovement", "inventoryMovement", "inventoryStockBalance", "inventoryWarehouse"]);
  store.seed("lightweightProduct", { id: "product-a", stock: 8 });
  store.seed("inventoryWarehouse", { id: "original-warehouse", active: true });
  store.seed("inventoryWarehouse", { id: "sale-warehouse", active: true });
  store.seed("inventoryWarehouse", { id: "default-warehouse", active: true, isDefault: true });
  return store;
}
function original(store: ReturnType<typeof setup>, quantity = 2, warehouseId = "original-warehouse", productId = "product-a") {
  store.seed("inventoryMovement", { tenantId: "tenant-a", productId, warehouseId, quantity: new Prisma.Decimal(quantity), sourceType: "SALE", sourceId: "sale-a", direction: "OUT", movementType: "SALE" });
}
async function run(store: ReturnType<typeof setup>, snapshot = sale()) {
  await store.db.$transaction((tx) => reverseSaleInventory(tx, snapshot, source));
}

test("F9 both inventories restore original quantities even after combo or tracking changes", async (t) => {
  const store = setup(t); original(store);
  const snapshot = sale(); snapshot.items[0].product.trackInventory = false;
  await run(store, snapshot);
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 10);
  assert.equal(Number(store.rows("lightweightStockMovement")[0].quantity), 2);
  const restored = store.rows("inventoryMovement").filter((row) => row.direction === "IN");
  assert.equal(restored[0].warehouseId, "original-warehouse"); assert.equal(Number(restored[0].quantity), 2);
  assert.equal(restored[0].createdByUserId, "actor-a");
});
test("F9 aggregates original rows by warehouse and product without losing split warehouses", async (t) => {
  const store = setup(t); original(store, 1); original(store, 2); original(store, 3, "sale-warehouse");
  await run(store);
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 14);
  const rows = store.rows("inventoryMovement").filter((row) => row.direction === "IN");
  assert.equal(rows.length, 2); assert.deepEqual(rows.map((row) => Number(row.quantity)), [3, 3]);
});
test("F9 legacy fallback uses sale warehouse before current default", async (t) => {
  const store = setup(t); await run(store);
  assert.equal(store.rows("inventoryMovement")[0].warehouseId, "sale-warehouse");
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 17);
});
test("F9 legacy fallback uses active default when sale has no warehouse", async (t) => {
  const store = setup(t); await run(store, { ...sale(), warehouseId: null });
  assert.equal(store.rows("inventoryMovement")[0].warehouseId, "default-warehouse");
});
test("F9 missing warehouse blocks reversal and leaves both inventories unchanged", async (t) => {
  const store = setup(t); t.mock.method(store.db.inventoryWarehouse, "findFirst", async () => null);
  await assert.rejects(run(store), /bodega/);
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 8); assert.equal(store.rows("lightweightStockMovement").length, 0);
});
test("F9 original movement cannot restore a foreign tenant product", async (t) => {
  const store = setup(t); store.seed("lightweightProduct", { id: "foreign-product", tenantId: "tenant-b", stock: 5 }); original(store, 2, "original-warehouse", "foreign-product");
  await assert.rejects(run(store), /Producto original/); assert.equal(Number(store.rows("lightweightProduct")[1].stock), 5);
});
test("F9 original movement cannot restore into a foreign tenant warehouse", async (t) => {
  const store = setup(t); store.seed("inventoryWarehouse", { id: "foreign-warehouse", tenantId: "tenant-b" }); original(store, 2, "foreign-warehouse");
  await assert.rejects(run(store), /Bodega original/); assert.equal(Number(store.rows("lightweightProduct")[0].stock), 8);
});
test("F9 legacy fallback refuses a foreign tenant combo component", async (t) => {
  const store = setup(t);
  const snapshot = { id: "sale-a", warehouseId: "sale-warehouse" as string | null, items: [{ productId: "combo-a", quantity: 1, product: {
    tenantId: "tenant-a", type: "COMBO", trackInventory: false, comboItems: [{ componentProductId: "product-a", quantity: 1, componentProduct: { ...stockProduct, tenantId: "tenant-b" } }],
  } }] };
  await store.db.$transaction(async (tx) => { await assert.rejects(reverseSaleInventory(tx, snapshot, source), /Componente/); });
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 8);
});
test("F9 inventory write failure rolls back the legacy stock increment", async (t) => {
  const store = setup(t); original(store); store.failAfter("inventoryMovement", 0);
  await assert.rejects(run(store), /INJECTED_FAILURE/);
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 8); assert.equal(store.rows("lightweightStockMovement").length, 0);
  assert.equal(store.rows("inventoryMovement").length, 1);
});
test("F9 a service-only sale requires no warehouse and generates no stock movements", async (t) => {
  const store = setup(t); t.mock.method(store.db.inventoryWarehouse, "findFirst", async () => null);
  const snapshot = sale(); snapshot.items[0].product.type = "SERVICE";
  await run(store, snapshot); assert.equal(store.rows("inventoryMovement").length, 0);
});
