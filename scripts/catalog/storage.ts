// Local/server maintenance only. No credentials or paths exposed by API v1.
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { cleanupProductImageOrphans, imageStorageRoot, withImageMaintenanceLock } from "@/lib/core/product-image-maintenance";
import { getPrismaClient } from "@/lib/db/prisma";
async function run(command: string, args: string[], env = process.env) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: ["ignore", "ignore", "ignore"] });
    child.on("error", () => reject(new Error(`No se pudo ejecutar ${command}.`)));
    child.on("exit", code => code === 0 ? resolve() : reject(new Error(`Falló ${command}. Verifica permisos y configuración local.`)));
  });
}
async function main() {
  const command = process.argv[2];
  if (command === "orphans") { console.log(JSON.stringify(await cleanupProductImageOrphans(process.argv.includes("--apply")), null, 2)); return; }
  if (command !== "backup" || !process.argv[3]) throw new Error("Uso: storage.ts orphans [--apply] | backup DIRECTORIO_NUEVO");
  const destination = path.resolve(process.argv[3]);
  if (destination.startsWith(`${imageStorageRoot()}${path.sep}`) || destination === imageStorageRoot()) throw new Error("El respaldo debe quedar fuera del volumen de fotografías.");
  await fs.mkdir(destination, { mode: 0o700 });
  const url = new URL(process.env.DATABASE_URL ?? "");
  // Do not place the database password in command arguments or logs.
  const pgEnv = { ...process.env, PGHOST: url.hostname, PGPORT: url.port || "5432", PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: url.pathname.slice(1), ...(url.searchParams.get("sslmode") ? { PGSSLMODE: url.searchParams.get("sslmode")! } : {}) };
  await withImageMaintenanceLock(async () => {
    await run("pg_dump", ["--format=custom", "--file", path.join(destination, "database.dump")], pgEnv);
    // DB snapshot first; retained replaced/deleted files remain available until
    // the copy finishes. Concurrent uploads only add unreferenced extra files.
    await run("tar", ["--exclude=.maintenance.lock", "-czf", path.join(destination, "product-images.tar.gz"), "-C", imageStorageRoot(), "."]);
    await fs.chmod(path.join(destination, "database.dump"), 0o600);
    await fs.chmod(path.join(destination, "product-images.tar.gz"), 0o600);
    await fs.writeFile(path.join(destination, "manifest.json"), JSON.stringify({ format: 1, createdAt: new Date().toISOString(), catalog: "commercial-catalog-v1", files: ["database.dump", "product-images.tar.gz"], status: "complete" }, null, 2), { mode: 0o600 });
  });
  console.log("Respaldo de PostgreSQL y fotografías completado. Verifica la restauración en un entorno aislado.");
}
main().catch(() => { console.error("No se completó el mantenimiento. Verifica destino, permisos, bloqueo y configuración; no se registran credenciales."); process.exitCode = 1; }).finally(async () => { if (process.env.DATABASE_URL) await getPrismaClient().$disconnect(); });
