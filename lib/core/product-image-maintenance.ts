import "@/lib/security/server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { getPrismaClient } from "@/lib/db/prisma";
import { productImageStorage } from "./product-image-storage";
export function imageStorageRoot() { return path.resolve(process.env.PRODUCT_IMAGE_STORAGE_PATH ?? "/app/.appsolux-secure/product-images"); }
// Shared with backups: do not remove retained files while a DB/files snapshot is
// being copied. A stale lock requires an operator to verify and clear it.
export async function withImageMaintenanceLock<T>(action: () => Promise<T>): Promise<T> {
  const root = imageStorageRoot(); await fs.mkdir(root, { recursive: true, mode: 0o700 });
  const file = path.join(root, ".maintenance.lock"), handle = await fs.open(file, "wx", 0o600);
  try { await handle.writeFile(JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); return await action(); }
  finally { await handle.close(); await fs.unlink(file); }
}
export async function cleanupProductImageOrphans(apply = false) {
  return withImageMaintenanceLock(async () => {
    const db = getPrismaClient(), root = imageStorageRoot(), candidates: { key: string; bytes: number }[] = [];
    const entries = await fs.readdir(root, { withFileTypes: true });
    for (const tenant of entries) {
      if (!tenant.isDirectory() || !/^[a-zA-Z0-9_-]{1,128}$/.test(tenant.name)) continue;
      await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenant.name}), hashtext('product-images'))::text`;
        const [images, products] = await Promise.all([tx.productImage.findMany({ where: { tenantId: tenant.name }, select: { storageKey: true } }), tx.lightweightProduct.findMany({ where: { tenantId: tenant.name, imageStorageKey: { not: null } }, select: { imageStorageKey: true } })]);
        const references = new Set([...images.map(i => i.storageKey), ...products.map(p => p.imageStorageKey)]);
        async function inspect(directory: string) {
          for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
            if (entry.isSymbolicLink()) continue;
            const filename = path.join(directory, entry.name);
            if (entry.isDirectory()) { await inspect(filename); continue; }
            const key = path.relative(root, filename).split(path.sep).join("/");
            if (!/^[a-zA-Z0-9_-]+\/(?:[a-zA-Z0-9_-]+\/)?[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(key) || references.has(key)) continue;
            const stat = await fs.stat(filename);
            if (stat.mtimeMs > Date.now() - 86400000) continue;
            candidates.push({ key, bytes: stat.size });
            if (apply) await productImageStorage.remove(key);
          }
        }
        await inspect(path.join(root, tenant.name));
      }, { timeout: 120000 });
    }
    return { apply, count: candidates.length, bytes: candidates.reduce((n, c) => n + c.bytes, 0), candidates };
  });
}
