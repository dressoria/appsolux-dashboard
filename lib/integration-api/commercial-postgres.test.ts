import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { PrismaClient, Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { integrationApi } from "./gateway";
import { generateApiKey } from "./crypto";
import { API_SCOPES } from "./catalog";
import { uploadProductImages, editProductImage, listProductImages, replaceProductImage, registerLegacyProductImage } from "@/lib/core/product-images";
import { productImageStorage, saveProductImage } from "@/lib/core/product-image-storage";
import { createSalesOrder, transitionSalesOrder } from "@/lib/core/sales-documents";
import { createSale } from "@/lib/core/lightweight-pos";
import { createMovement } from "@/lib/core/inventory-movements";
import { updateCustomerTerms } from "@/lib/core/customer-commercial-terms";
const url = process.env.FACTUROM_API_TEST_DATABASE_URL;
const it = (name: string, fn: () => Promise<void>) => test(name, { skip: !url }, fn);
let db: PrismaClient, tenant: string, other: string, user: string, warehouse: string, warehouse2: string, product: string, foreignProduct: string, customer: string, secret: string, keyId: string, dir: string;
const run = randomUUID().slice(0, 8);
const blob = async () => new File([new Uint8Array(await sharp({ create: { width: 240, height: 120, channels: 3, background: "white" } }).png().toBuffer())], "etiqueta.png", { type: "image/png" });
async function call(endpoint: string, method = "GET", body?: unknown, token = secret, idem: string = randomUUID()) {
  return integrationApi(new Request(`http://localhost/api/v1/${endpoint}`, { method, headers: { Authorization: `Bearer ${token}`, ...(method !== "GET" ? { "Content-Type": "application/json", "Idempotency-Key": idem } : {}) }, ...(method !== "GET" ? { body: JSON.stringify(body ?? {}) } : {}) }), endpoint.split("?")[0]);
}
async function responseData(endpoint: string, method = "GET", body?: unknown, token = secret, idem?: string) {
  const res = await call(endpoint, method, body, token, idem); const json = await res.json(); assert.ok(res.ok, JSON.stringify(json)); return { res, data: json.data };
}
async function stocked(quantity = 5) {
  const p = await db.lightweightProduct.create({ data: { tenantId: tenant, name: "Reservable", price: 10, stock: quantity, defaultWarehouseId: warehouse } });
  await db.inventoryStockBalance.create({ data: { tenantId: tenant, productId: p.id, warehouseId: warehouse, quantity } }); return p.id;
}
async function order(id: string, qty: number, wh = warehouse) {
  return createSalesOrder(tenant, user, { customerId: customer, warehouseId: wh, items: [{ productId: id, productName: "Producto", quantity: qty, unitPrice: 10, subtotal: qty * 10, total: qty * 10 }] });
}
before(async () => {
  if (!url) return;
  const target = new URL(url); if (!["127.0.0.1", "localhost"].includes(target.hostname) || !target.pathname.endsWith("_test")) throw new Error("Se requiere PostgreSQL local *_test explícito.");
  process.env.DATABASE_URL = url; dir = await fs.mkdtemp(path.join(os.tmpdir(), "facturom-catalog-pg-")); process.env.PRODUCT_IMAGE_STORAGE_PATH = dir;
  db = getPrismaClient();
  const { defaultPlanDefinitions } = await import("@/lib/core/plans");
  const plan = await db.plan.upsert({ where: { key: "pro" }, update: {}, create: { key: "pro", name: "Test", limits: defaultPlanDefinitions.pro.limits, features: defaultPlanDefinitions.pro.features } });
  tenant = (await db.tenant.create({ data: { name: "Catálogo", slug: `catalog-${run}`, status: "active", planKey: "pro", subscriptions: { create: { planId: plan.id, status: "manual" } } } })).id;
  other = (await db.tenant.create({ data: { name: "Privado", slug: `catalog-other-${run}`, status: "active" } })).id;
  user = (await db.user.create({ data: { name: "Admin", email: `catalog-${run}@example.test`, status: "active", memberships: { create: { tenantId: tenant, role: "owner", status: "active" } } } })).id;
  warehouse = (await db.inventoryWarehouse.create({ data: { tenantId: tenant, code: "MAIN", name: "Principal", isDefault: true } })).id;
  warehouse2 = (await db.inventoryWarehouse.create({ data: { tenantId: tenant, code: "OTHER", name: "Otra" } })).id;
  product = (await db.lightweightProduct.create({ data: { tenantId: tenant, name: "Anterior", commercialName: "Nombre comercial", searchAliases: ["alias"], price: 12, price3: 8, wholesaleEnabled: true, wholesaleMinimum: 6, wholesalePriceLevels: ["price3"], type: "SERVICE", trackInventory: false } })).id;
  foreignProduct = (await db.lightweightProduct.create({ data: { tenantId: other, name: "Privado", price: 99, type: "SERVICE", trackInventory: false } })).id;
  customer = (await db.lightweightCustomer.create({ data: { tenantId: tenant, name: "Cliente nuevo" } })).id;
  const generated = generateApiKey(); secret = generated.secret;
  keyId = (await db.userApiKey.create({ data: { tenantId: tenant, userId: user, name: "Catálogo", keyHash: generated.keyHash, keyPrefix: generated.keyPrefix, fullAccess: true, scopes: API_SCOPES.map(s => s.id), catalogVersion: 2 } })).id;
});
after(async () => { if (db) await db.$disconnect(); if (dir) await fs.rm(dir, { recursive: true, force: true }); });
it("PostgreSQL: multi-upload, real binary download, metadata editing, reorder, replacement and removal", async () => {
  const images = await uploadProductImages(tenant, product, [await blob(), await blob()]);
  assert.equal(images.length, 2); assert.equal(images[0].isPrimary, true); assert.equal(images[0].externalEnabled, false);
  assert.equal((await call(`products/${product}/images/${images[0].id}`)).status, 404);
  await editProductImage(tenant, product, images[1].id, { category: "INGREDIENTS", externalEnabled: true, isPrimary: true, position: 0 });
  const listed = (await responseData(`products/${product}/images`)).data;
  assert.equal(listed.length, 1); assert.equal(listed[0].category, "INGREDIENTS"); assert.ok(!JSON.stringify(listed).includes("storageKey"));
  const binary = await call(`products/${product}/images/${images[1].id}`); assert.equal(binary.status, 200); assert.equal(binary.headers.get("Content-Type"), "image/png");
  assert.equal((await sharp(Buffer.from(await binary.arrayBuffer())).metadata()).width, 240);
  const independent = new PrismaClient({ datasourceUrl: url }); const persisted = await independent.productImage.findUniqueOrThrow({ where: { id: images[1].id } }); await independent.$disconnect();
  assert.ok((await productImageStorage.read(persisted.storageKey)).length > 0);
  await replaceProductImage(tenant, product, images[1].id, [await blob()]);
  assert.equal((await call(`products/${product}/images/${images[1].id}`)).status, 404, "replacement revokes external use");
  await editProductImage(tenant, product, images[1].id, {}, true);
  assert.equal((await listProductImages(tenant, product)).length, 1); assert.equal((await db.lightweightProduct.findUniqueOrThrow({ where: { id: product } })).imageStorageKey, images[0].storageKey);
});
it("PostgreSQL: gallery rejects foreign tenants, invalid content and quota exhaustion without partial data", async () => {
  await assert.rejects(uploadProductImages(tenant, foreignProduct, [await blob()]));
  await assert.rejects(uploadProductImages(tenant, product, [new File(["malicious"], "fake.png", { type: "image/png" })]));
  const images = await listProductImages(tenant, product);
  assert.equal((await call(`products/${foreignProduct}/images/${images[0].id}`)).status, 404);
  await assert.rejects(editProductImage(other, product, images[0].id, { externalEnabled: true }));
  process.env.PRODUCT_IMAGE_TENANT_QUOTA_BYTES = "1";
  try { await assert.rejects(uploadProductImages(tenant, product, [await blob()])); } finally { delete process.env.PRODUCT_IMAGE_TENANT_QUOTA_BYTES; }
  assert.equal((await listProductImages(tenant, product)).length, images.length);
});
it("PostgreSQL: legacy image stays readable, registers once and remains private", async () => {
  const file = await blob(), key = await saveProductImage(tenant, Buffer.from(await file.arrayBuffer()), file.name, file.type);
  const p = await db.lightweightProduct.create({ data: { tenantId: tenant, name: "Legacy", price: 1, imageStorageKey: key } });
  await Promise.all([registerLegacyProductImage(tenant, p.id), registerLegacyProductImage(tenant, p.id)]);
  const images = await listProductImages(tenant, p.id); assert.equal(images.length, 1); assert.equal(images[0].storageKey, key); assert.equal(images[0].externalEnabled, false);
});
it("PostgreSQL: old full-access key gains no image or credit-term scope, revocation is immediate", async () => {
  const old = generateApiKey(); const key = await db.userApiKey.create({ data: { tenantId: tenant, userId: user, name: "Anterior", keyHash: old.keyHash, keyPrefix: old.keyPrefix, scopes: ["products:read", "customers:read"], fullAccess: true, catalogVersion: 1 } });
  assert.equal((await call(`products/${product}/images`, "GET", undefined, old.secret)).status, 403);
  const res = await responseData(`customers/${customer}`, "GET", undefined, old.secret); assert.equal(res.data.customer.creditLimit, undefined);
  await db.userApiKey.update({ where: { id: key.id }, data: { revokedAt: new Date() } });
  assert.equal((await call(`products/${product}`, "GET", undefined, old.secret)).status, 401);
  await db.userApiKey.update({ where: { id: keyId }, data: { scopes: API_SCOPES.filter(s => s.id !== "products:images:read").map(s => s.id) } });
  assert.equal((await call(`products/${product}/images`)).status, 403);
  await db.userApiKey.update({ where: { id: keyId }, data: { scopes: API_SCOPES.map(s => s.id) } });
});
it("PostgreSQL: alias search, wholesale prices and safe customer defaults with read-only terms", async () => {
  const p = (await responseData(`products?q=alias&channel=wholesale`)).data.items[0]; assert.equal(p.id, product); assert.deepEqual(p.authorizedPrices, { price3: "8" }); assert.equal(p.price, undefined); assert.equal(p.wholesaleMinimum, "6");
  const c = (await responseData(`customers/${customer}`)).data.customer; assert.equal(c.prepaymentRequired, true); assert.equal(c.dispatchWithoutAdvance, false); assert.equal(c.creditLimit, null);
  assert.equal((await call(`customers/${customer}`, "PATCH", { dispatchWithoutAdvance: true })).status, 403);
  assert.equal((await call("sales", "POST", { customerId: customer, paymentMethod: "credit", items: [{ productId: product, quantity: 1 }] })).status, 422);
  await updateCustomerTerms(tenant, customer, user, { customerType: "Mayorista", dispatchWithoutAdvance: true, prepaymentRequired: false, creditTermsDays: 30, creditLimit: 1000, commercialBlocked: false });
  assert.equal((await db.auditLog.count({ where: { tenantId: tenant, action: "customer.commercial_terms_updated" } })), 1);
});
it("PostgreSQL: competing confirmations serialize and cannot reserve the same units", async () => {
  const id = await stocked(5), a = await order(id, 4), b = await order(id, 4);
  const results = await Promise.allSettled([transitionSalesOrder(tenant, a.id, "confirm"), transitionSalesOrder(tenant, b.id, "confirm")]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  const stock = (await responseData(`inventory/stock?productId=${id}&warehouseId=${warehouse}`)).data.items[0];
  assert.equal(stock.physicalQuantity, "5"); assert.equal(stock.reservedQuantity, "4"); assert.equal(stock.availableQuantity, "1");
  const active = await db.salesOrder.findFirstOrThrow({ where: { tenantId: tenant, status: "CONFIRMED", items: { some: { productId: id } } } });
  await transitionSalesOrder(tenant, active.id, "cancel"); assert.equal(await db.inventoryReservation.count({ where: { orderId: active.id } }), 0);
});
it("PostgreSQL: API confirmations are idempotent and expired reservations release availability", async () => {
  const id = await stocked(2), a = await order(id, 2); const idem = randomUUID();
  await responseData(`sales/orders/${a.id}/confirm`, "POST", {}, secret, idem);
  const replay = await call(`sales/orders/${a.id}/confirm`, "POST", {}, secret, idem); assert.equal(replay.headers.get("Idempotency-Replayed"), "true");
  await db.inventoryReservation.updateMany({ where: { orderId: a.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const b = await order(id, 2); await transitionSalesOrder(tenant, b.id, "confirm");
  assert.equal((await db.salesOrder.findUniqueOrThrow({ where: { id: b.id } })).status, "CONFIRMED");
});
it("PostgreSQL: reservations protect POS and adjustments, conversion deducts once and rolls back on mismatch", async () => {
  const id = await stocked(5), a = await order(id, 4); await transitionSalesOrder(tenant, a.id, "confirm");
  const sale = (items: { productId: string; quantity: number }[], sourceOrderId?: string) => createSale({ tenantId: tenant, createdByUserId: user, customerId: customer, warehouseId: warehouse, paymentMethod: "credit", items, sourceOrderId });
  await assert.rejects(sale([{ productId: id, quantity: 2 }]));
  await assert.rejects(createMovement(tenant, { productId: id, warehouseId: warehouse, movementType: "ADJUSTMENT_OUT", direction: "OUT", quantity: new Prisma.Decimal(2), date: new Date(), createdByUserId: user }));
  await assert.rejects(sale([{ productId: id, quantity: 3 }], a.id));
  assert.equal(await db.inventoryReservation.count({ where: { orderId: a.id } }), 1);
  const result = await sale([{ productId: id, quantity: 4 }], a.id);
  assert.equal((await db.salesOrder.findUniqueOrThrow({ where: { id: a.id } })).convertedSaleId, result.id);
  assert.equal(Number((await db.inventoryStockBalance.findFirstOrThrow({ where: { tenantId: tenant, productId: id, warehouseId: warehouse } })).quantity), 1);
  await assert.rejects(sale([{ productId: id, quantity: 4 }], a.id));
  assert.equal(await db.inventoryReservation.count({ where: { orderId: a.id } }), 0);
});
it("PostgreSQL: combo components, duplicate demands, untracked products and warehouse isolation", async () => {
  const id = await stocked(5);
  const combo = await db.lightweightProduct.create({ data: { tenantId: tenant, name: "Combo", type: "COMBO", price: 10, comboItems: { create: [{ componentProductId: id, quantity: 2 }] } } });
  const a = await order(combo.id, 2); await transitionSalesOrder(tenant, a.id, "confirm");
  assert.equal(Number((await db.inventoryReservation.findFirstOrThrow({ where: { orderId: a.id } })).quantity), 4);
  const b = await order(id, 2, warehouse2); await assert.rejects(transitionSalesOrder(tenant, b.id, "confirm"));
  const untracked = await db.lightweightProduct.create({ data: { tenantId: tenant, name: "No control", price: 1, trackInventory: false } });
  const c = await order(untracked.id, 100); await transitionSalesOrder(tenant, c.id, "confirm"); assert.equal(await db.inventoryReservation.count({ where: { orderId: c.id } }), 0);
  const duplicate = await createSalesOrder(tenant, user, { warehouseId: warehouse, items: [1, 2].map(() => ({ productId: id, productName: "X", quantity: 1, unitPrice: 10, subtotal: 10, total: 10 })) });
  await assert.rejects(transitionSalesOrder(tenant, duplicate.id, "confirm"));
});
it("PostgreSQL: simultaneous sale and confirmation cannot commit the same units", async () => {
  const id = await stocked(5), a = await order(id, 4);
  const results = await Promise.allSettled([
    transitionSalesOrder(tenant, a.id, "confirm"),
    createSale({ tenantId: tenant, createdByUserId: user, customerId: customer, warehouseId: warehouse, paymentMethod: "credit", items: [{ productId: id, quantity: 3 }] }),
  ]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  const balance = await db.inventoryStockBalance.findFirstOrThrow({ where: { tenantId: tenant, productId: id, warehouseId: warehouse } });
  const reserved = await db.inventoryReservation.aggregate({ where: { tenantId: tenant, productId: id, expiresAt: { gt: new Date() } }, _sum: { quantity: true } });
  assert.ok(balance.quantity.sub(reserved._sum.quantity ?? 0).gte(0));
});
it("PostgreSQL: balance guard rejects direct depletion, warehouse move and deletion under reservations", async () => {
  const id = await stocked(5), a = await order(id, 4); await transitionSalesOrder(tenant, a.id, "confirm");
  const balance = await db.inventoryStockBalance.findFirstOrThrow({ where: { tenantId: tenant, productId: id, warehouseId: warehouse } });
  const independent = new PrismaClient({ datasourceUrl: url });
  try {
    await assert.rejects(independent.inventoryStockBalance.update({ where: { id: balance.id }, data: { quantity: 1 } }));
    await assert.rejects(independent.inventoryStockBalance.update({ where: { id: balance.id }, data: { warehouseId: warehouse2 } }));
    await assert.rejects(independent.inventoryStockBalance.delete({ where: { id: balance.id } }));
  } finally { await independent.$disconnect(); }
});
it("PostgreSQL: orphan cleanup has a grace period, defaults to preview and preserves legacy/current references", async () => {
  const { cleanupProductImageOrphans } = await import("@/lib/core/product-image-maintenance");
  const file = await blob(); const key = await saveProductImage(tenant, Buffer.from(await file.arrayBuffer()), file.name, file.type, product);
  const previewFresh = await cleanupProductImageOrphans(); assert.ok(!previewFresh.candidates.some(c => c.key === key));
  await fs.utimes(path.join(dir, key), new Date(Date.now() - 90000000), new Date(Date.now() - 90000000));
  const preview = await cleanupProductImageOrphans(); assert.ok(preview.candidates.some(c => c.key === key)); assert.ok((await productImageStorage.read(key)).length > 0);
  const current = await db.productImage.findFirstOrThrow({ where: { tenantId: tenant, productId: product } });
  await fs.utimes(path.join(dir, current.storageKey), new Date(Date.now() - 90000000), new Date(Date.now() - 90000000));
  const applied = await cleanupProductImageOrphans(true); assert.ok(applied.apply); await assert.rejects(productImageStorage.read(key));
  assert.ok((await productImageStorage.read(current.storageKey)).length > 0);
});
it("PostgreSQL: legacy free-text lines remain editable drafts and cannot promise catalog stock", async () => {
  const draft = await createSalesOrder(tenant, user, { items: [{ productName: "Línea libre anterior", quantity: 1, unitPrice: 10, subtotal: 10, total: 10 }] });
  assert.equal((await db.salesOrder.findUniqueOrThrow({ where: { id: draft.id } })).status, "DRAFT");
  await assert.rejects(transitionSalesOrder(tenant, draft.id, "confirm"));
  assert.equal((await db.salesOrder.findUniqueOrThrow({ where: { id: draft.id } })).status, "DRAFT");
});
