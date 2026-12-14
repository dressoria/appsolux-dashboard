import "@/lib/security/server-only";
import { randomUUID } from "node:crypto";
import { getPrismaClient } from "@/lib/db/prisma";
import { IMAGE_CATEGORIES } from "./product-commercial-input";
import { inspectProductImage, productImageStorage, productImageDiskUsage, getImageMime } from "./product-image-storage";
import { ProductInputError } from "./inventory-product-input";
import type { ProductImage, Prisma } from "@prisma/client";
const db = getPrismaClient;
export function imageDto(image: ProductImage, external = false) {
  return { id: image.id, mimeType: image.mimeType, byteSize: image.byteSize, width: image.width, height: image.height, category: image.category, position: image.position, isPrimary: image.isPrimary, externalEnabled: image.externalEnabled,
    downloadUrl: external ? `/api/v1/products/${image.productId}/images/${image.id}` : `/api/inventory/products/${image.productId}/images/${image.id}` };
}
export async function requireImageProduct(tenantId: string, productId: string, tx = db()) {
  const product = await tx.lightweightProduct.findFirst({ where: { id: productId, tenantId } });
  if (!product) throw new ProductInputError("Producto no encontrado.", "id", "NOT_FOUND", 404);
  return product;
}
async function galleryLock(tx: Prisma.TransactionClient, tenantId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('product-images'))::text`;
}
export async function listProductImages(tenantId: string, productId: string, external = false) {
  await requireImageProduct(tenantId, productId);
  return db().productImage.findMany({ where: { tenantId, productId, ...(external ? { externalEnabled: true } : {}) }, orderBy: [{ position: "asc" }, { id: "asc" }] });
}
// Register the existing single image on first web use. No filesystem move and no
// automatic grant to external integrations. Invalid legacy files remain untouched.
export async function registerLegacyProductImage(tenantId: string, productId: string) {
  const product = await requireImageProduct(tenantId, productId);
  if (!product.imageStorageKey || !product.imageStorageKey.startsWith(`${tenantId}/`)) return;
  const key = product.imageStorageKey;
  if (await db().productImage.findUnique({ where: { storageKey: key } })) return;
  let inspected;
  try { inspected = await inspectProductImage(await productImageStorage.read(key), key, getImageMime(key)); } catch { return; }
  await db().$transaction(async tx => {
    await galleryLock(tx, tenantId);
    if (await tx.productImage.findUnique({ where: { storageKey: key } })) return;
    const count = await tx.productImage.count({ where: { tenantId, productId } });
    await tx.productImage.create({ data: { tenantId, productId, storageKey: key, mimeType: inspected.mimeType, byteSize: inspected.byteSize, width: inspected.width, height: inspected.height, position: count, isPrimary: count === 0 } });
  });
}
export async function uploadProductImages(tenantId: string, productId: string, files: File[]) {
  await requireImageProduct(tenantId, productId);
  if (!files.length || files.length > 20) throw new ProductInputError("Selecciona de 1 a 20 fotografías.");
  const inspected: Awaited<ReturnType<typeof inspectProductImage>>[] = [];
  for (const file of files) inspected.push(await inspectProductImage(Buffer.from(await file.arrayBuffer()), file.name, file.type));
  const written: string[] = [];
  try {
    return await db().$transaction(async tx => {
      await galleryLock(tx, tenantId);
      const count = await tx.productImage.count({ where: { tenantId, productId } });
      if (count + files.length > 20) throw new ProductInputError("Máximo 20 fotografías por producto.");
      const usage = await productImageDiskUsage(tenantId);
      const quota = Number(process.env.PRODUCT_IMAGE_TENANT_QUOTA_BYTES ?? 1073741824);
      if (!Number.isSafeInteger(quota) || quota <= 0 || usage + inspected.reduce((n, i) => n + i.byteSize, 0) > quota) throw new ProductInputError("Cuota de fotografías de la empresa agotada.");
      for (let i = 0; i < inspected.length; i++) {
        const image = inspected[i], storageKey = `${tenantId}/${productId}/${randomUUID()}${image.extension}`;
        await productImageStorage.write(storageKey, image.buffer); written.push(storageKey);
        await tx.productImage.create({ data: { tenantId, productId, storageKey, mimeType: image.mimeType, byteSize: image.byteSize, width: image.width, height: image.height, position: count + i, isPrimary: count === 0 && i === 0 } });
        if (count === 0 && i === 0) await tx.lightweightProduct.update({ where: { id: productId, tenantId }, data: { imageStorageKey: storageKey } });
      }
      return tx.productImage.findMany({ where: { tenantId, productId }, orderBy: { position: "asc" } });
    }, { timeout: 30000 });
  } catch (error) {
    for (const key of written) await productImageStorage.remove(key).catch(() => undefined);
    throw error;
  }
}
export async function editProductImage(tenantId: string, productId: string, imageId: string, body: Record<string, unknown>, remove = false) {
  return db().$transaction(async tx => {
    await galleryLock(tx, tenantId);
    const image = await tx.productImage.findFirst({ where: { id: imageId, tenantId, productId } });
    if (!image) throw new ProductInputError("Fotografía no encontrada.", "id", "NOT_FOUND", 404);
    const current = await tx.productImage.findMany({ where: { tenantId, productId }, orderBy: [{ position: "asc" }, { id: "asc" }] });
    if (remove) {
      // Files are retained for the grace period and removed by the orphan tool.
      await tx.productImage.delete({ where: { id: image.id } });
      if (image.isPrimary) {
        const next = current.find(i => i.id !== image.id);
        if (next) await tx.productImage.update({ where: { id: next.id }, data: { isPrimary: true } });
        await tx.lightweightProduct.update({ where: { id: productId, tenantId }, data: { imageStorageKey: next?.storageKey ?? null } });
      }
      return;
    }
    if (body.category !== undefined && !IMAGE_CATEGORIES.includes(body.category as typeof IMAGE_CATEGORIES[number])) throw new ProductInputError("Clasificación inválida.");
    if (body.externalEnabled !== undefined && typeof body.externalEnabled !== "boolean") throw new ProductInputError("Permiso de fotografía inválido.");
    if (body.isPrimary !== undefined && body.isPrimary !== true) throw new ProductInputError("Selecciona otra fotografía como principal.");
    if (body.position !== undefined) {
      if (!Number.isInteger(body.position) || Number(body.position) < 0 || Number(body.position) >= current.length) throw new ProductInputError("Posición inválida.");
      const sorted = current.filter(i => i.id !== image.id); sorted.splice(Number(body.position), 0, image);
      for (let i = 0; i < sorted.length; i++) await tx.productImage.update({ where: { id: sorted[i].id }, data: { position: i } });
    }
    if (body.isPrimary === true) {
      await tx.productImage.updateMany({ where: { tenantId, productId }, data: { isPrimary: false } });
      await tx.lightweightProduct.update({ where: { id: productId, tenantId }, data: { imageStorageKey: image.storageKey } });
    }
    await tx.productImage.update({ where: { id: image.id }, data: { ...(body.category !== undefined ? { category: String(body.category) } : {}), ...(body.externalEnabled !== undefined ? { externalEnabled: body.externalEnabled as boolean } : {}), ...(body.isPrimary === true ? { isPrimary: true } : {}) } });
  });
}
export async function downloadProductImage(tenantId: string, productId: string, imageId: string, external = false) {
  const image = await db().productImage.findFirst({ where: { id: imageId, tenantId, productId, ...(external ? { externalEnabled: true } : {}) } });
  if (!image || !image.storageKey.startsWith(`${tenantId}/`)) throw new ProductInputError("Fotografía no encontrada.", "id", "NOT_FOUND", 404);
  let buffer;
  try { buffer = await productImageStorage.read(image.storageKey); } catch { throw new ProductInputError("Fotografía no disponible.", "id", "NOT_FOUND", 404); }
  return new Response(new Uint8Array(buffer), { headers: { "Content-Type": image.mimeType, "Content-Length": String(buffer.length), "Content-Disposition": `attachment; filename="${image.id}.${image.mimeType === "image/jpeg" ? "jpg" : image.mimeType.split("/")[1]}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
export async function replaceProductImage(tenantId: string, productId: string, imageId: string, files: File[]) {
  if (files.length !== 1) throw new ProductInputError("Selecciona una fotografía para reemplazar.");
  const image = await inspectProductImage(Buffer.from(await files[0].arrayBuffer()), files[0].name, files[0].type);
  const key = `${tenantId}/${productId}/${randomUUID()}${image.extension}`;
  let written = false;
  try {
    await db().$transaction(async tx => {
      await galleryLock(tx, tenantId);
      const current = await tx.productImage.findFirst({ where: { id: imageId, tenantId, productId } });
      if (!current) throw new ProductInputError("Fotografía no encontrada.", undefined, "NOT_FOUND", 404);
      const usage = await productImageDiskUsage(tenantId);
      const quota = Number(process.env.PRODUCT_IMAGE_TENANT_QUOTA_BYTES ?? 1073741824);
      if (!Number.isSafeInteger(quota) || quota <= 0 || usage + image.byteSize > quota) throw new ProductInputError("Cuota de fotografías agotada.");
      await productImageStorage.write(key, image.buffer); written = true;
      await tx.productImage.update({ where: { id: imageId }, data: { storageKey: key, mimeType: image.mimeType, byteSize: image.byteSize, width: image.width, height: image.height, externalEnabled: false } });
      if (current.isPrimary) await tx.lightweightProduct.update({ where: { id: productId, tenantId }, data: { imageStorageKey: key } });
    });
  } catch (error) { if (written) await productImageStorage.remove(key).catch(() => undefined); throw error; }
}
