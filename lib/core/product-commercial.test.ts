import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { normalizeProductInput } from "./inventory-product-input";
import { normalizeCustomerTerms } from "./customer-commercial-terms";
import { inspectProductImage, productImageStorage, saveProductImage, productImageDiskUsage } from "./product-image-storage";
import { publicPayload } from "@/lib/integration-api/serialization";
let dir: string;
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "facturom-images-unit-")); process.env.PRODUCT_IMAGE_STORAGE_PATH = dir; });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });
const image = () => sharp({ create: { width: 100, height: 80, channels: 3, background: "white" } }).png().toBuffer();
test("existing products accept optional empty catalog and reuse description/additionalComment", () => {
  const p = normalizeProductInput({ name: "Anterior", description: "Descripción", additionalComment: "Más información", trackInventory: false });
  assert.equal(p.commercialName, null); assert.deepEqual(p.searchAliases, []); assert.equal(p.wholesaleEnabled, null); assert.equal(p.description, "Descripción"); assert.equal(p.additionalComment, "Más información");
});
test("commercial aliases normalize and selected prices only reference existing tiers", () => {
  const p = normalizeProductInput({ name: "Crema", searchAliases: [" HIDRATANTE ", "hidratante", "Body"], wholesaleEnabled: true, wholesaleMinimum: "6", wholesalePriceLevels: ["price3"] });
  assert.deepEqual(p.searchAliases, ["hidratante", "body"]); assert.equal(p.wholesaleMinimum, 6);
  for (const value of [["cost"], ["fake"], "price3"]) assert.throws(() => normalizeProductInput({ name: "X", wholesalePriceLevels: value }));
  assert.throws(() => normalizeProductInput({ name: "X", wholesaleMinimum: -1 }));
});
test("customer credit requires explicit consistent administrative authorization", () => {
  const base = { customerType: null, dispatchWithoutAdvance: false, prepaymentRequired: true, commercialBlocked: false };
  assert.equal(normalizeCustomerTerms(base).creditLimit, null);
  assert.throws(() => normalizeCustomerTerms({ ...base, prepaymentRequired: false }));
  assert.throws(() => normalizeCustomerTerms({ ...base, creditLimit: -1 }));
  assert.throws(() => normalizeCustomerTerms({ ...base, creditTermsDays: 0.5 }));
});
for (const format of ["png", "jpeg", "webp"] as const) test(`decode, validate and retain readable dimensions for ${format}`, async () => {
  const input = await sharp(await image()).toFormat(format).toBuffer();
  const result = await inspectProductImage(input, `label.${format === "jpeg" ? "jpg" : format}`, `image/${format}`);
  assert.equal(result.width, 100); assert.equal(result.height, 80); assert.equal((await sharp(result.buffer).metadata()).format, format);
});
test("reject spoofed content, MIME, extension, oversized input and decompression dimensions", async () => {
  await assert.rejects(inspectProductImage(Buffer.from("<svg onload=alert(1) />"), "evil.png", "image/png"));
  await assert.rejects(inspectProductImage(await image(), "evil.jpg", "image/jpeg"));
  await assert.rejects(inspectProductImage(await image(), "evil.svg", "image/png"));
  await assert.rejects(inspectProductImage(Buffer.alloc(6 * 1024 * 1024), "large.png", "image/png"));
  const tiny = await sharp({ create: { width: 1, height: 1, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(inspectProductImage(tiny, "tiny.png", "image/png"));
});
test("persistent storage survives module use, restricts modes and rejects traversal/symlinks", async () => {
  const key = await saveProductImage("tenant-a", await image(), "label.png", "image/png", "product-a");
  assert.ok((await productImageStorage.read(key)).length > 0); assert.ok(await productImageDiskUsage("tenant-a") > 0);
  assert.equal((await fs.stat(path.join(dir, key))).mode & 0o777, 0o600);
  for (const key of ["../private.png", "/etc/passwd", "tenant-a/../../x.png", "tenant-b/x/../x.png"]) await assert.rejects(productImageStorage.read(key));
  await fs.symlink(path.join(dir, key), path.join(dir, "tenant-a", "linked.png"));
  await assert.rejects(productImageStorage.read("tenant-a/linked.png"));
  await productImageStorage.remove(key); await assert.rejects(productImageStorage.read(key));
});
test("public payload hides private references and nested credit terms without scope", () => {
  const value = { imageStorageKey: "/private/path", images: [{ storageKey: "private", downloadUrl: "/api/v1/products/p/images/i" }], customer: { creditLimit: "100", dispatchWithoutAdvance: true, name: "Cliente" } };
  const result = JSON.stringify(publicPayload(value, ["products:read"]));
  assert.ok(!result.includes("private")); assert.ok(!result.includes("creditLimit")); assert.ok(result.includes("downloadUrl"));
  assert.ok(JSON.stringify(publicPayload(value, ["customers:terms:read"])).includes("creditLimit"));
});
