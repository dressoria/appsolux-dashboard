import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

const read = (p: string) => fs.readFileSync(p, "utf-8");
const exists = (p: string) => fs.existsSync(p);

// ===== SECTION 1: Purchase document core =====

test("P5-01 – createPurchaseDocument deduplicates by accessKey", () => {
  const src = read("lib/core/purchase-documents.ts");
  assert.ok(src.includes("DUPLICATE_ACCESS_KEY"));
  assert.ok(src.includes("accessKey"));
  assert.ok(src.includes("findFirst"));
});

test("P5-02 – createPurchaseDocument computes line amounts (subtotal, tax, total)", () => {
  const src = read("lib/core/purchase-documents.ts");
  assert.ok(src.includes("computeLineAmounts"));
  assert.ok(src.includes("taxRate"));
  assert.ok(src.includes("subtotal"));
});

test("P5-03 – createPurchaseDocument integrates with treasury for MANUAL origin", () => {
  const src = read("lib/core/purchase-documents.ts");
  assert.ok(src.includes("prepareTreasuryIntegration"));
  assert.ok(src.includes("integratePurchase"));
  assert.ok(src.includes('"MANUAL"'));
});

test("P5-04 – createPurchaseDocument calls postPurchaseJournal for MANUAL origin", () => {
  const src = read("lib/core/purchase-documents.ts");
  assert.ok(src.includes("postPurchaseJournal"));
  const journalCall = src.indexOf("postPurchaseJournal(tx");
  assert.ok(journalCall > 0, "postPurchaseJournal must be called with tx");
});

test("P5-05 – postPurchaseJournal auto-posting failure does not block purchase", () => {
  const src = read("lib/core/purchase-documents.ts");
  const journalSection = src.slice(src.indexOf("postPurchaseJournal(tx"));
  assert.ok(journalSection.includes("catch"), "postPurchaseJournal call must be wrapped in try/catch");
});

test("P5-06 – cancelPurchaseDocument cancels treasury source atomically", () => {
  const src = read("lib/core/purchase-documents.ts");
  assert.ok(src.includes("cancelTreasurySource"));
  assert.ok(src.includes("$transaction"));
  assert.ok(src.includes("FOR UPDATE"));
});

// ===== SECTION 2: Purchase receipt & inventory =====

test("P5-07 – confirmPurchaseReceipt requires warehouseId on receipt", () => {
  const src = read("lib/core/purchase-documents.ts");
  assert.ok(src.includes("La recepción debe tener una bodega destino asignada"));
  assert.ok(src.includes("receipt.warehouseId"));
});

test("P5-08 – confirmPurchaseReceipt validates warehouse is active", () => {
  const src = read("lib/core/purchase-documents.ts");
  assert.ok(src.includes("La bodega destino no existe o no está activa"));
  assert.ok(src.includes("active: true"));
});

test("P5-09 – confirmPurchaseReceipt uses shared updateBalance function", () => {
  const src = read("lib/core/purchase-documents.ts");
  assert.ok(src.includes('import { updateBalance, syncLegacyStock } from'));
  const fnBody = src.slice(src.indexOf("confirmPurchaseReceipt"));
  assert.ok(fnBody.includes("updateBalance(tx,"), "Must call updateBalance within transaction");
});

test("P5-10 – confirmPurchaseReceipt uses shared syncLegacyStock function", () => {
  const src = read("lib/core/purchase-documents.ts");
  const fnBody = src.slice(src.indexOf("confirmPurchaseReceipt"));
  assert.ok(fnBody.includes("syncLegacyStock(tx,"), "Must call syncLegacyStock within transaction");
});

test("P5-11 – confirmPurchaseReceipt creates idempotent inventory movements", () => {
  const src = read("lib/core/purchase-documents.ts");
  assert.ok(src.includes("PURCHASE_RECEIPT"));
  const fnBody = src.slice(src.indexOf("confirmPurchaseReceipt"));
  assert.ok(fnBody.includes("sourceType: \"PURCHASE_RECEIPT\""));
  assert.ok(fnBody.includes("sourceId: receiptId"));
  const existingCheck = fnBody.indexOf("findFirst");
  const createCall = fnBody.indexOf("inventoryMovement.create");
  assert.ok(existingCheck < createCall, "Must check for existing movement before creating");
});

test("P5-12 – confirmPurchaseReceipt calculates weighted average cost", () => {
  const src = read("lib/core/purchase-documents.ts");
  const fnBody = src.slice(src.indexOf("confirmPurchaseReceipt"));
  assert.ok(fnBody.includes("newAvgCost"), "Must calculate new average cost");
  assert.ok(fnBody.includes(".mul("), "Must use Decimal arithmetic");
  assert.ok(fnBody.includes(".div("), "Must divide for average");
  assert.ok(fnBody.includes("lightweightProduct.update"), "Must update product cost");
});

test("P5-13 – confirmPurchaseReceipt passes unitCost from purchase document", () => {
  const src = read("lib/core/purchase-documents.ts");
  const fnBody = src.slice(src.indexOf("confirmPurchaseReceipt"));
  assert.ok(fnBody.includes("docItemCosts"), "Must build costs map from purchase document items");
  assert.ok(fnBody.includes("unitCost"), "Must pass unitCost to inventory movement");
});

test("P5-14 – receipt confirmation route passes userId", () => {
  const src = read("app/api/purchases/receipts/[receiptId]/route.ts");
  assert.ok(src.includes("user.id"), "Must pass user.id to confirmPurchaseReceipt");
});

// ===== SECTION 3: Purchase return / credit note inventory reversal =====

test("P5-15 – purchase-inventory-reversal module exists", () => {
  assert.ok(exists("lib/core/purchase-inventory-reversal.ts"));
});

test("P5-16 – reversePurchaseInventory is idempotent via PURCHASE_RETURN check", () => {
  const src = read("lib/core/purchase-inventory-reversal.ts");
  assert.ok(src.includes("PURCHASE_RETURN"));
  assert.ok(src.includes("Ya se aplicó la devolución"));
});

test("P5-17 – reversePurchaseInventory filters inventoriable items only", () => {
  const src = read("lib/core/purchase-inventory-reversal.ts");
  assert.ok(src.includes('type !== "SERVICE"'));
  assert.ok(src.includes("trackInventory"));
});

test("P5-18 – reversePurchaseInventory uses shared inventory functions", () => {
  const src = read("lib/core/purchase-inventory-reversal.ts");
  assert.ok(src.includes("updateBalance"));
  assert.ok(src.includes("syncLegacyStock"));
  assert.ok(src.includes("qty.negated()"), "Must negate quantity for OUT movement");
});

test("P5-19 – reversePurchaseInventory creates OUT movement with correct type", () => {
  const src = read("lib/core/purchase-inventory-reversal.ts");
  assert.ok(src.includes('direction: "OUT"'));
  assert.ok(src.includes('movementType: "PURCHASE_RETURN"'));
  assert.ok(src.includes('sourceType: "PURCHASE_RETURN"'));
});

// ===== SECTION 4: Purchase journal / accounting integration =====

test("P5-20 – postPurchaseJournal exists in treasury/accounting", () => {
  const src = read("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("export async function postPurchaseJournal"));
});

test("P5-21 – postPurchaseJournal checks autoPostingEnabled", () => {
  const src = read("lib/core/treasury/accounting.ts");
  const fn = src.slice(src.indexOf("postPurchaseJournal"));
  assert.ok(fn.includes("enabled(tx,"), "Must check autoPostingEnabled");
});

test("P5-22 – postPurchaseJournal is idempotent (checks existing entry)", () => {
  const src = read("lib/core/treasury/accounting.ts");
  const fn = src.slice(src.indexOf("postPurchaseJournal"));
  assert.ok(fn.includes('sourceType: "PURCHASE"'));
  assert.ok(fn.includes("sourceId: purchaseId"));
});

test("P5-23 – postPurchaseJournal distinguishes merchandise vs service/expense", () => {
  const src = read("lib/core/treasury/accounting.ts");
  const fn = src.slice(src.indexOf("postPurchaseJournal"));
  assert.ok(fn.includes("isMerchandise"));
  assert.ok(fn.includes("INVENTORY_TAXABLE"));
  assert.ok(fn.includes("VAT_COST_EXPENSE"));
});

test("P5-24 – postPurchaseJournal posts VAT_INPUT for IVA", () => {
  const src = read("lib/core/treasury/accounting.ts");
  const fn = src.slice(src.indexOf("postPurchaseJournal"));
  assert.ok(fn.includes("VAT_INPUT"));
  assert.ok(fn.includes("ivaTotal"));
});

test("P5-25 – postPurchaseJournal credits SUPPLIER_PAYABLE_LOCAL", () => {
  const src = read("lib/core/treasury/accounting.ts");
  const fn = src.slice(src.indexOf("postPurchaseJournal"));
  assert.ok(fn.includes("SUPPLIER_PAYABLE_LOCAL"));
  assert.ok(fn.includes("purchase.total"));
});

test("P5-26 – postPurchaseJournal uses product-level accounting overrides", () => {
  const src = read("lib/core/treasury/accounting.ts");
  const fn = src.slice(src.indexOf("postPurchaseJournal"));
  assert.ok(fn.includes("inventoryAccountId"), "Must check product inventoryAccountId");
  assert.ok(fn.includes("purchaseAccountId"), "Must check product purchaseAccountId");
});

// ===== SECTION 5: Supplier module =====

test("P5-27 – supplier CRUD functions exist", () => {
  const src = read("lib/core/lightweight-suppliers.ts");
  assert.ok(src.includes("export async function createSupplier"));
  assert.ok(src.includes("export async function updateSupplier"));
  assert.ok(src.includes("export async function listSuppliers"));
  assert.ok(src.includes("export async function deactivateSupplier"));
});

test("P5-28 – deactivateSupplier protects suppliers with active purchases", () => {
  const src = read("lib/core/lightweight-suppliers.ts");
  const fn = src.slice(src.indexOf("deactivateSupplier"));
  assert.ok(fn.includes("purchaseDocument.count"));
  assert.ok(fn.includes("documentos de compra activos"));
});

test("P5-29 – supplier identification validation exists", () => {
  const src = read("lib/core/lightweight-suppliers.ts");
  assert.ok(src.includes("validateSupplierIdentification"));
  assert.ok(src.includes("validateIdentification"));
});

test("P5-30 – supplier uniqueness enforced by identification", () => {
  const src = read("lib/core/lightweight-suppliers.ts");
  assert.ok(src.includes("assertUnique"));
  assert.ok(src.includes("Ya existe un proveedor con esta identificación"));
});

test("P5-31 – supplier DELETE route exists with gating", () => {
  const src = read("app/api/basic/suppliers/[supplierId]/route.ts");
  assert.ok(src.includes("export async function DELETE"));
  assert.ok(src.includes("deactivateSupplier"));
  assert.ok(src.includes("gateModuleApiAccess"));
});

test("P5-32 – supplier export supports PDF and Excel", () => {
  const src = read("app/api/basic/suppliers/export/route.ts");
  assert.ok(src.includes("generatePdfTable"));
  assert.ok(src.includes("ExcelJS"));
  assert.ok(src.includes("proveedores.pdf"));
  assert.ok(src.includes("proveedores.xlsx"));
});

// ===== SECTION 6: Inventory order status validation =====

test("P5-33 – updateOrderStatus validates against InventoryOrderStatus enum", () => {
  const src = read("lib/core/inventory-orders.ts");
  assert.ok(src.includes("VALID_ORDER_STATUSES"));
  assert.ok(src.includes("Estado de pedido inválido"));
});

test("P5-34 – updateOrderStatus enforces status transitions", () => {
  const src = read("lib/core/inventory-orders.ts");
  assert.ok(src.includes("ORDER_STATUS_TRANSITIONS"));
  assert.ok(src.includes("No se puede cambiar de"));
});

test("P5-35 – order status transitions are logically correct", () => {
  const src = read("lib/core/inventory-orders.ts");
  assert.ok(src.includes('DRAFT: ["PENDING", "CANCELLED"]'));
  assert.ok(src.includes('PENDING: ["APPROVED", "CANCELLED"]'));
  assert.ok(src.includes('RECEIVED: []'));
  assert.ok(src.includes('CANCELLED: []'));
});

// ===== SECTION 7: Module gating =====

test("P5-36 – purchases API route is gated to PLUS plan", () => {
  const src = read("app/api/purchases/receipts/[receiptId]/route.ts");
  assert.ok(src.includes('gateModuleApiAccess(tenant.id, "purchases")'));
});

test("P5-37 – supplier API routes are gated", () => {
  const createRoute = read("app/api/basic/suppliers/route.ts");
  assert.ok(createRoute.includes("gateModuleApiAccess"));
  const updateRoute = read("app/api/basic/suppliers/[supplierId]/route.ts");
  assert.ok(updateRoute.includes("gateModuleApiAccess"));
});

// ===== SECTION 8: Inventory valuation and kardex =====

test("P5-38 – inventory valuation module uses CURRENT_COST method", () => {
  const src = read("lib/core/inventory-valuation.ts");
  assert.ok(src.includes("CURRENT_COST"));
  assert.ok(src.includes("product.cost"), "Valuation reads from product.cost field");
});

test("P5-39 – inventory kardex computes opening balance from movements", () => {
  const src = read("lib/core/inventory-kardex.ts");
  assert.ok(src.includes("openingBalance"), "Must compute openingBalance");
  assert.ok(src.includes("inventoryMovement.findMany"), "Must query inventory movements");
});

test("P5-40 – inventory transfers use atomic movements", () => {
  const src = read("lib/core/inventory-transfers.ts");
  assert.ok(src.includes("$transaction"));
  assert.ok(src.includes("updateBalance"));
  assert.ok(src.includes("syncLegacyStock"));
});

// ===== SECTION 9: Dual stock system integrity =====

test("P5-41 – inventory-stock exports updateBalance and syncLegacyStock", () => {
  const src = read("lib/core/inventory-stock.ts");
  assert.ok(src.includes("export async function updateBalance"));
  assert.ok(src.includes("export async function syncLegacyStock"));
});

test("P5-42 – syncLegacyStock reconciles LightweightProduct.stock from balances", () => {
  const src = read("lib/core/inventory-stock.ts");
  const fn = src.slice(src.indexOf("syncLegacyStock"));
  assert.ok(fn.includes("InventoryStockBalance") || fn.includes("inventoryStockBalance"));
  assert.ok(fn.includes("lightweightProduct.update") || fn.includes("LightweightProduct"));
});

// ===== SECTION 10: Schema and migrations integrity =====

test("P5-43 – all 8 pending migrations exist and are preserved", () => {
  const migrationsDir = "prisma/migrations";
  const expected = [
    "20261201120000_phase_1_2_cancellation_fields",
    "20261201130000_phase_1_3_refunds",
    "20261201140000_phase_2_treasury_close",
    "20261201150000_phase_3_sales_import",
    "20261203100000_phase_4_2_credit_note_sri",
    "20261207100000_phase_4_5_additional_documents",
    "20261207110000_phase_4_6_debit_note_effects",
    "20261207120000_phase_4_7_email_delivery",
  ];
  for (const name of expected) {
    const dir = `${migrationsDir}/${name}`;
    assert.ok(exists(dir), `Migration ${name} must exist`);
    assert.ok(exists(`${dir}/migration.sql`), `Migration ${name} must have migration.sql`);
  }
});

test("P5-44 – PurchaseDocument model has purchaseType field", () => {
  const schema = read("prisma/schema.prisma");
  assert.ok(schema.includes("purchaseType"));
});

test("P5-45 – AccountingSourceType includes PURCHASE and PURCHASE_CREDIT_NOTE", () => {
  const schema = read("prisma/schema.prisma");
  const enumBlock = schema.slice(
    schema.indexOf("enum AccountingSourceType"),
    schema.indexOf("}", schema.indexOf("enum AccountingSourceType")) + 1,
  );
  assert.ok(enumBlock.includes("PURCHASE"));
  assert.ok(enumBlock.includes("PURCHASE_CREDIT_NOTE"));
});

test("P5-46 – InventoryOrderStatus enum has valid values", () => {
  const schema = read("prisma/schema.prisma");
  const enumBlock = schema.slice(
    schema.indexOf("enum InventoryOrderStatus"),
    schema.indexOf("}", schema.indexOf("enum InventoryOrderStatus")) + 1,
  );
  for (const v of ["DRAFT", "PENDING", "APPROVED", "PARTIAL", "RECEIVED", "CANCELLED"]) {
    assert.ok(enumBlock.includes(v), `InventoryOrderStatus must include ${v}`);
  }
});

// ===== SECTION 11: Security and constraints =====

test("P5-47 – purchase-documents uses server-only import", () => {
  const src = read("lib/core/purchase-documents.ts");
  assert.ok(src.includes("server-only") || src.includes("@/lib/security/server-only"));
});

test("P5-48 – purchase-inventory-reversal uses server-only import", () => {
  const src = read("lib/core/purchase-inventory-reversal.ts");
  assert.ok(src.includes("@/lib/security/server-only"));
});

test("P5-49 – supplier module validates tenant operational access", () => {
  const src = read("lib/core/lightweight-suppliers.ts");
  assert.ok(src.includes("requireTenantOperationalAccess"));
});

// ===== SECTION 12: Mapping keys for purchases =====

test("P5-50 – schema has all purchase-related mapping keys", () => {
  const schema = read("prisma/schema.prisma");
  const keys = [
    "INVENTORY_TAXABLE", "INVENTORY_ZERO", "INVENTORY_NON_OBJECT", "INVENTORY_EXEMPT",
    "VAT_INPUT", "VAT_COST_EXPENSE",
    "SUPPLIER_PAYABLE_LOCAL",
    "PURCHASE_CREDIT_NOTE_DISCOUNT_TAXABLE", "PURCHASE_CREDIT_NOTE_RETURN_TAXABLE",
  ];
  for (const key of keys) {
    assert.ok(schema.includes(key), `Mapping key ${key} must exist in schema`);
  }
});

// ===== SECTION 13: Restrictions compliance =====

test("P5-51 – no hardcoded warehouse IDs in purchase receipt code", () => {
  const src = read("lib/core/purchase-documents.ts");
  const fn = src.slice(src.indexOf("confirmPurchaseReceipt"));
  assert.ok(!fn.includes('warehouseId: "'), "Must not hardcode warehouse IDs");
});

test("P5-52 – purchase journal does not modify closed periods", () => {
  const src = read("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("período contable está cerrado"));
  assert.ok(src.includes("CLOSED"));
  assert.ok(src.includes("LOCKED"));
});

test("P5-53 – journal entries balance debits and credits", () => {
  const src = read("lib/core/treasury/accounting.ts");
  assert.ok(src.includes("debit.eq(credit)"));
});

test("P5-54 – no duplicate journal entries (idempotency in journal helper)", () => {
  const src = read("lib/core/treasury/accounting.ts");
  const journalFn = src.slice(src.indexOf("async function journal("));
  const findFirst = journalFn.indexOf("findFirst");
  const create = journalFn.indexOf("create");
  assert.ok(findFirst < create, "journal helper must check for existing entry before creating");
});

// ===== SECTION 14: Product catalog =====

test("P5-55 – product CRUD functions exist", () => {
  const src = read("lib/core/inventory-products.ts");
  assert.ok(src.includes("export async function getProducts"));
  assert.ok(src.includes("export async function getProductById"));
  assert.ok(src.includes("export async function createProduct"));
  assert.ok(src.includes("export async function updateProduct"));
});

test("P5-56 – product export route exists", () => {
  assert.ok(exists("app/api/inventory/products/export/route.ts"));
});

test("P5-57 – product import routes exist", () => {
  assert.ok(exists("app/api/inventory/products/import/route.ts"));
  assert.ok(exists("app/api/inventory/products/import/preview/route.ts"));
  assert.ok(exists("app/api/inventory/products/import/confirm/route.ts"));
  assert.ok(exists("app/api/inventory/products/import/template/route.ts"));
});

// ===== SECTION 15: Warehouse operations =====

test("P5-58 – canDeleteWarehouse checks for stock and movements", () => {
  const src = read("lib/core/inventory-warehouses.ts");
  assert.ok(src.includes("canDeleteWarehouse"));
});

test("P5-59 – physical count completion generates inventory movements", () => {
  const src = read("lib/core/inventory-physical-counts.ts");
  assert.ok(src.includes("completePhysicalCount"));
  assert.ok(src.includes("PHYSICAL_COUNT"), "Must create PHYSICAL_COUNT movement type");
  assert.ok(src.includes("updateBalance"), "Must use shared updateBalance");
});

test("P5-60 – inventory movements module has createMovement and createAdjustment", () => {
  const src = read("lib/core/inventory-movements.ts");
  assert.ok(src.includes("export async function createMovement"));
  assert.ok(src.includes("export async function createAdjustment"));
});
