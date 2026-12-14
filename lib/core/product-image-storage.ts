import "@/lib/security/server-only";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import sharp from "sharp";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const root = () => path.resolve(/* turbopackIgnore: true */ process.env.PRODUCT_IMAGE_STORAGE_PATH ?? "/app/.appsolux-secure/product-images");
const segment = /^[a-zA-Z0-9_-]{1,128}$/;
const keyPattern = /^[a-zA-Z0-9_-]{1,128}\/(?:[a-zA-Z0-9_-]{1,128}\/)?[a-zA-Z0-9_-]{1,128}\.(?:jpg|jpeg|png|webp)$/;
export function validateImageUpload(file: { name: string; type: string; size: number }) {
  const valid = /\.(jpe?g|png|webp)$/i.test(file.name) && ["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size > 0 && file.size <= MAX_IMAGE_BYTES;
  return { valid, error: valid ? null : "Selecciona JPG, PNG o WEBP de hasta 5 MB." };
}
export async function inspectProductImage(buffer: Buffer, name: string, mime: string) {
  if (!validateImageUpload({ name, type: mime, size: buffer.length }).valid) throw new Error("Imagen inválida o mayor de 5 MB.");
  try {
    const image = sharp(buffer, { limitInputPixels: 40000000, failOn: "warning", animated: true });
    const metadata = await image.metadata();
    const format = metadata.format;
    const expected = format === "jpeg" ? "image/jpeg" : format === "png" ? "image/png" : format === "webp" ? "image/webp" : null;
    if (!expected || expected !== mime || !metadata.width || !metadata.height || metadata.width < 16 || metadata.height < 16 || metadata.width > 12000 || metadata.height > 12000 || (metadata.pages ?? 1) !== 1) throw new Error("invalid");
    const extension = path.extname(name).toLowerCase();
    if (!(format === "jpeg" ? [".jpg", ".jpeg"] : [`.${format}`]).includes(extension)) throw new Error("invalid");
    // Decode and re-encode without resizing: strips metadata and trailing payloads,
    // preserves label resolution, rejects malformed files. Lossless WebP for WebP.
    const output = format === "jpeg" ? image.rotate().jpeg({ quality: 95 }) : format === "png" ? image.rotate().png({ compressionLevel: 9 }) : image.rotate().webp({ lossless: true });
    const { data, info } = await output.toBuffer({ resolveWithObject: true });
    if (data.length > MAX_IMAGE_BYTES) throw new Error("invalid");
    return { buffer: data, mimeType: expected, width: info.width, height: info.height, byteSize: data.length, extension: format === "jpeg" ? ".jpg" : `.${format}` };
  } catch { throw new Error("Contenido, formato o dimensiones de imagen inválidos."); }
}
async function safePath(key: string, create = false) {
  if (!keyPattern.test(key)) throw new Error("Referencia de imagen inválida.");
  const base = root();
  if (create) await fs.mkdir(base, { recursive: true, mode: 0o700 });
  const realRoot = await fs.realpath(/* turbopackIgnore: true */ base);
  const dir = path.dirname(path.join(realRoot, key));
  if (create) await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const realDir = await fs.realpath(/* turbopackIgnore: true */ dir);
  if (!realDir.startsWith(`${realRoot}${path.sep}`)) throw new Error("Referencia de imagen inválida.");
  // Reject symlinked tenant/product directories, even within the storage root.
  if (realDir !== dir) throw new Error("Referencia de imagen inválida.");
  return path.join(realDir, path.basename(key));
}
export interface ProductImageStorage {
  write(key: string, data: Buffer): Promise<void>;
  read(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}
export const productImageStorage: ProductImageStorage = {
  async write(key, data) {
    const target = await safePath(key, true);
    const capacity = await fs.statfs(path.dirname(target));
    if (capacity.bavail * capacity.bsize < data.length + 100 * 1024 * 1024) throw new Error("Capacidad de almacenamiento insuficiente.");
    const handle = await fs.open(target, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(data); await handle.sync(); } finally { await handle.close(); }
  },
  async read(key) {
    const handle = await fs.open(await safePath(key), constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > MAX_IMAGE_BYTES) throw new Error("Imagen no disponible.");
      return await handle.readFile();
    } finally { await handle.close(); }
  },
  async remove(key) {
    try { await fs.unlink(await safePath(key)); }
    catch (error) { if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error; }
  },
};
export async function saveProductImage(tenantId: string, buffer: Buffer, originalName: string, mimeType: string, productId?: string) {
  if (!segment.test(tenantId) || (productId && !segment.test(productId))) throw new Error("Referencia de imagen inválida.");
  const image = await inspectProductImage(buffer, originalName, mimeType);
  const key = `${tenantId}/${productId ? `${productId}/` : ""}${randomUUID()}${image.extension}`;
  await productImageStorage.write(key, image.buffer);
  return key;
}
export async function deleteProductImage(storageKey: string) { await productImageStorage.remove(storageKey); }
export async function getImagePath(storageKey: string): Promise<string | null> {
  try { const target = await safePath(storageKey); const stat = await fs.lstat(target); return stat.isFile() && !stat.isSymbolicLink() ? target : null; } catch { return null; }
}
export function getImageMime(key: string) { return /\.jpe?g$/i.test(key) ? "image/jpeg" : /\.png$/i.test(key) ? "image/png" : /\.webp$/i.test(key) ? "image/webp" : "application/octet-stream"; }
// Includes grace-period orphan files, so deleting/replacing metadata cannot
// bypass the tenant's disk quota before cleanup has reclaimed the bytes.
export async function productImageDiskUsage(tenantId: string): Promise<number> {
  if (!segment.test(tenantId)) throw new Error("Empresa inválida.");
  const dir = path.join(/* turbopackIgnore: true */ root(), tenantId);
  async function size(directory: string): Promise<number> {
    let entries;
    try { entries = await fs.readdir(directory, { withFileTypes: true }); } catch (e) { if (e instanceof Error && "code" in e && e.code === "ENOENT") return 0; throw e; }
    let total = 0;
    for (const entry of entries) {
      if (entry.isSymbolicLink()) throw new Error("Almacenamiento no válido.");
      const file = path.join(directory, entry.name);
      total += entry.isDirectory() ? await size(file) : (await fs.stat(file)).size;
    }
    return total;
  }
  const stat = await fs.lstat(dir).catch(() => null);
  if (stat?.isSymbolicLink()) throw new Error("Almacenamiento no válido.");
  return size(dir);
}
