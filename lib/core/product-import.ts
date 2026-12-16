import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma } from "@prisma/client";
import { createMovementInTransaction } from "./inventory-movements";
import { getLimit } from "./plans";
import { createProduct, updateProduct } from "./inventory-products";
import {
  normalizeProductInput,
  parseProductTax,
  productNumber,
  ProductInputError,
} from "./inventory-product-input";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import { parseFlexibleNumber, parseFlexibleBool, type ImportMode } from "./import-export-contracts";

export const productImportColumns = [
  "tipo",
  "codigo",
  "codigo_auxiliar",
  "codigo_barras",
  "nombre",
  "descripcion",
  "categoria",
  "unidad",
  "marca",
  "bodega",
  "costo",
  "pvp_publico",
  "pvp_distribuidor",
  "pvp_mayorista",
  "pvp_tarjeta",
  "iva",
  "stock_inicial",
  "stock_minimo",
  "controlar_inventario",
  "activo",
] as const;

export type ProductImportColumn = (typeof productImportColumns)[number];
export type ProductImportRow = Record<ProductImportColumn, string>;

export type ProductImportRowStatus =
  | "READY"
  | "SKIP_EXISTING"
  | "SKIP_DUPLICATE_FILE"
  | "UPDATE_EXISTING"
  | "NEEDS_REVIEW"
  | "EXCLUDED";

export type ProductImportIssue = {
  field: string;
  message: string;
};

export type ProductImportPreviewRow = {
  rowNumber: number;
  data: ProductImportRow;
  status: ProductImportRowStatus;
  issues: ProductImportIssue[];
  selectedForImport: boolean;
  autofilledFields: string[];
  providedFields?: string[];
};

export type ProductImportPreviewResult = {
  rows: ProductImportPreviewRow[];
  importMode: ImportMode;
  counts: {
    ready: number;
    skipExisting: number;
    skipDuplicateFile: number;
    updateExisting: number;
    needsReview: number;
  };
};

export const MAX_PRODUCT_IMPORT_ROWS = 2000;

const TYPE_MAP: Record<string, string> = {
  PRODUCTO: "PRODUCT",
  SERVICIO: "SERVICE",
  COMBO: "COMBO",
  PRODUCT: "PRODUCT",
  SERVICE: "SERVICE",
};

const MONEY_FIELDS = ["costo", "pvp_publico", "pvp_distribuidor", "pvp_mayorista", "pvp_tarjeta"] as const;
const MONEY_FIELD_MAP: Record<string, string> = {
  costo: "cost",
  pvp_publico: "price",
  pvp_distribuidor: "price2",
  pvp_mayorista: "price3",
  pvp_tarjeta: "price4",
};

function parseBool(value: string, defaultValue: boolean): boolean {
  return parseFlexibleBool(value, defaultValue);
}

export function resolveTrackInventory(type: string, raw: string): boolean {
  if (type === "SERVICE") return false;
  if (type === "COMBO") return false;
  if (!raw.trim()) return true;
  return parseBool(raw, true);
}

function normalizeProductRow(
  row: ProductImportRow,
): { data: ProductImportRow; autofilledFields: string[] } {
  const data = { ...row };
  const autofilledFields: string[] = [];

  data.nombre = data.nombre?.trim() ?? "";
  data.tipo = data.tipo?.trim().toUpperCase() ?? "";
  data.codigo = data.codigo?.trim() ?? "";
  data.codigo_auxiliar = data.codigo_auxiliar?.trim() ?? "";
  data.codigo_barras = data.codigo_barras?.trim() ?? "";
  data.descripcion = data.descripcion?.trim() ?? "";
  data.categoria = data.categoria?.trim() ?? "";
  data.unidad = data.unidad?.trim() ?? "";
  data.marca = data.marca?.trim() ?? "";
  data.bodega = data.bodega?.trim() ?? "";
  data.iva = data.iva?.trim() ?? "";
  data.activo = data.activo?.trim() ?? "";
  data.controlar_inventario = data.controlar_inventario?.trim() ?? "";

  if (!data.tipo) {
    data.tipo = "PRODUCTO";
    autofilledFields.push("tipo");
  }

  if (!data.iva) {
    data.iva = "15";
    autofilledFields.push("iva");
  }

  if (!data.activo) {
    data.activo = "true";
    autofilledFields.push("activo");
  }

  const resolvedType = TYPE_MAP[data.tipo.toUpperCase()] ?? "";
  if ((resolvedType === "COMBO" || resolvedType === "SERVICE") && data.controlar_inventario) {
    const wantsTracking = ["true", "1", "si", "sí"].includes(data.controlar_inventario.toLowerCase());
    if (wantsTracking) {
      data.controlar_inventario = "false";
      autofilledFields.push("controlar_inventario");
    }
  }

  return { data, autofilledFields };
}

type ImportContext = {
  products?: Array<{ id: string; name: string; type: string; trackInventory?: boolean; primaryCode: string | null; barcode: string | null }>;
  existingCodes: Set<string>;
  existingBarcodes: Set<string>;
  categories: Array<{ id: string; name: string }>;
  brands: Array<{ id: string; name: string }>;
  units: Array<{ id: string; name: string; code?: string }>;
  warehouses: Array<{ id: string; name: string; code?: string; isDefault: boolean }>;
};

export async function loadProductImportContext(tenantId: string, prisma: Prisma.TransactionClient = getPrismaClient()): Promise<ImportContext> {
  const [products, categories, brands, units, warehouses] = await Promise.all([
    prisma.lightweightProduct.findMany({
      where: { tenantId },
      select: { id: true, name: true, type: true, trackInventory: true, primaryCode: true, barcode: true },
    }),
    prisma.lightweightProductCategory.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    prisma.inventoryBrand.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    prisma.inventoryUnit.findMany({ where: { tenantId }, select: { id: true, name: true, code: true } }),
    prisma.inventoryWarehouse.findMany({
      where: { tenantId, active: true },
      select: { id: true, name: true, code: true, isDefault: true },
    }),
  ]);
  return {
    products,
    existingCodes: new Set(products.map((p) => p.primaryCode).filter(Boolean) as string[]),
    existingBarcodes: new Set(products.map((p) => p.barcode).filter(Boolean) as string[]),
    categories,
    brands,
    units,
    warehouses,
  };
}

function findCatalogItem(
  catalog: Array<{ id: string; name: string; code?: string }>,
  value: string,
): string | null {
  if (!value) return null;
  const lower = value.toLowerCase();
  const match = catalog.find(
    (item) =>
      item.name.toLowerCase() === lower ||
      ("code" in item && String(item.code ?? "").toLowerCase() === lower),
  );
  return match?.id ?? null;
}

function validateRow(
  data: ProductImportRow,
  ctx: ImportContext,
): ProductImportIssue[] {
  const issues: ProductImportIssue[] = [];

  if (!data.nombre) {
    issues.push({ field: "nombre", message: "Nombre es obligatorio." });
  }

  const typeKey = data.tipo.toUpperCase();
  if (!TYPE_MAP[typeKey]) {
    issues.push({ field: "tipo", message: `Tipo inválido: ${data.tipo}. Usa PRODUCTO, SERVICIO o COMBO.` });
  }

  for (const field of MONEY_FIELDS) {
    const raw = data[field];
    if (raw) {
      try {
        const value = parseFlexibleNumber(raw, field);
        if (Math.abs(Math.round(value * 100) - value * 100) > 0.000001) throw new Error("Usa como máximo dos decimales monetarios.");
        data[field] = String(value);
        productNumber(value, field);
      } catch (error) {
        issues.push({ field, message: error instanceof Error ? error.message : "Valor inválido." });
      }
    }
  }

  if (data.iva) {
    try {
      parseProductTax(data.iva);
    } catch (error) {
      issues.push({ field: "iva", message: error instanceof Error ? error.message : "IVA inválido." });
    }
  }

  if (data.stock_inicial) {
    try {
      const stock = productNumber(data.stock_inicial, "stock_inicial", true);
      const resolvedType = TYPE_MAP[typeKey];
      if (resolvedType === "SERVICE" && stock !== 0) {
        issues.push({ field: "stock_inicial", message: "Un servicio no puede tener stock inicial." });
      }
      if (resolvedType === "COMBO" && stock !== 0) {
        issues.push({ field: "stock_inicial", message: "Un combo virtual no puede tener stock inicial propio." });
      }
    } catch (error) {
      issues.push({ field: "stock_inicial", message: error instanceof Error ? error.message : "Valor inválido." });
    }
  }

  if (data.stock_minimo) {
    try {
      productNumber(data.stock_minimo, "stock_minimo", true);
    } catch (error) {
      issues.push({ field: "stock_minimo", message: error instanceof Error ? error.message : "Valor inválido." });
    }
  }

  if (data.activo) {
    const v = data.activo.toLowerCase();
    if (!["true", "false", "1", "0", "si", "sí", "no", ""].includes(v)) {
      issues.push({ field: "activo", message: "Valor inválido para activo." });
    }
  }

  if (data.controlar_inventario) {
    const v = data.controlar_inventario.toLowerCase();
    if (!["true", "false", "1", "0", "si", "sí", "no", ""].includes(v)) {
      issues.push({ field: "controlar_inventario", message: "Valor inválido." });
    }
  }

  if (data.categoria && !findCatalogItem(ctx.categories, data.categoria)) {
    issues.push({ field: "categoria", message: `Categoría "${data.categoria}" no encontrada.` });
  }

  if (data.marca && !findCatalogItem(ctx.brands, data.marca)) {
    issues.push({ field: "marca", message: `Marca "${data.marca}" no encontrada.` });
  }

  if (data.unidad && !findCatalogItem(ctx.units, data.unidad)) {
    issues.push({ field: "unidad", message: `Unidad "${data.unidad}" no encontrada.` });
  }

  const resolvedType = TYPE_MAP[typeKey];
  const needsWarehouse = resolvedType === "PRODUCT" && !issues.some(issue => issue.field === "controlar_inventario") && resolveTrackInventory(resolvedType, data.controlar_inventario);
  if (resolvedType === "PRODUCT" && data.bodega && !findCatalogItem(ctx.warehouses, data.bodega)) {
    issues.push({ field: "bodega", message: `Bodega "${data.bodega}" no encontrada.` });
  }

  if (needsWarehouse && !data.bodega) {
    const hasDefault = ctx.warehouses.some((w) => w.isDefault);
    if (!hasDefault) {
      issues.push({ field: "bodega", message: "Configura una bodega predeterminada o especifica una." });
    }
  }

  return issues;
}

export function processProductImportRows(
  rows: ProductImportRow[],
  ctx: ImportContext,
  importMode: ImportMode = "create_skip_existing",
): ProductImportPreviewResult {
  if (rows.length === 0 || rows.length > MAX_PRODUCT_IMPORT_ROWS) {
    throw new ProductInputError(`Envía entre 1 y ${MAX_PRODUCT_IMPORT_ROWS} filas.`);
  }
  const seenCodes = new Set<string>();
  const seenBarcodes = new Set<string>();
  const result: ProductImportPreviewRow[] = [];

  for (let i = 0; i < rows.length; i++) {
    const rowNumber = i + 2;
    const { data, autofilledFields } = normalizeProductRow(rows[i]);
    const candidates = ctx.products?.filter(product => (data.codigo && product.primaryCode === data.codigo) || (data.codigo_barras && product.barcode === data.codigo_barras)) ?? [];
    if (candidates.length === 1) {
      const previous = candidates[0];
      if (!rows[i].nombre) { data.nombre = previous.name; autofilledFields.push("nombre"); }
      if (!rows[i].tipo) data.tipo = previous.type;
      if (!rows[i].controlar_inventario && previous.trackInventory !== undefined) { data.controlar_inventario = String(previous.trackInventory); autofilledFields.push("controlar_inventario"); }
    }
    const issues = validateRow(data, ctx);
    let status: ProductImportRowStatus = issues.length > 0 ? "NEEDS_REVIEW" : "READY";

    if (status === "READY") {
      const matchesByCode = data.codigo && ctx.existingCodes.has(data.codigo);
      const matchesByBarcode = data.codigo_barras && ctx.existingBarcodes.has(data.codigo_barras);
      const matches = ctx.products?.filter(p => (data.codigo && p.primaryCode === data.codigo) || (data.codigo_barras && p.barcode === data.codigo_barras) || (!data.codigo && !data.codigo_barras && p.name.toLowerCase() === data.nombre.toLowerCase() && p.type === TYPE_MAP[data.tipo])) ?? [];
      const isExisting = matchesByCode || matchesByBarcode || matches.length === 1;
      if (matches.length > 1) { issues.push({ field: "codigo", message: "Coincidencia ambigua entre código, código de barras o nombre. Revisa los registros." }); status = "NEEDS_REVIEW"; }

      if (data.codigo) {
        if (seenCodes.has(data.codigo)) {
          status = "SKIP_DUPLICATE_FILE";
        } else {
          seenCodes.add(data.codigo);
        }
      }

      if (data.codigo_barras && status === "READY") {
        if (seenBarcodes.has(data.codigo_barras)) {
          status = "SKIP_DUPLICATE_FILE";
        } else {
          seenBarcodes.add(data.codigo_barras);
        }
      }

      if (status === "READY" && isExisting) {
        if (importMode === "upsert") {
          status = "UPDATE_EXISTING";
        } else if (importMode === "update_only") {
          status = "UPDATE_EXISTING";
        } else {
          status = "SKIP_EXISTING";
        }
      }

      if (status === "READY" && importMode === "update_only" && !isExisting) {
        status = "SKIP_EXISTING";
      }
    }

    result.push({
      rowNumber,
      providedFields: Object.keys(rows[i]),
      data,
      status,
      issues,
      selectedForImport: status === "READY" || status === "UPDATE_EXISTING" || status === "NEEDS_REVIEW",
      autofilledFields,
    });
  }

  return {
    rows: result,
    importMode,
    counts: {
      ready: result.filter((r) => r.status === "READY").length,
      skipExisting: result.filter((r) => r.status === "SKIP_EXISTING").length,
      skipDuplicateFile: result.filter((r) => r.status === "SKIP_DUPLICATE_FILE").length,
      updateExisting: result.filter((r) => r.status === "UPDATE_EXISTING").length,
      needsReview: result.filter((r) => r.status === "NEEDS_REVIEW").length,
    },
  };
}

export function revalidateProductRows(
  rows: ProductImportPreviewRow[],
  ctx: ImportContext,
  importMode: ImportMode = "create_skip_existing",
): ProductImportPreviewResult {
  const rawRows = rows.map((r) => r.data);
  const result = processProductImportRows(rawRows, ctx, importMode);

  for (let i = 0; i < result.rows.length; i++) {
    result.rows[i].providedFields = rows[i].providedFields ?? Object.keys(rows[i].data);
    result.rows[i].autofilledFields = [...new Set([...result.rows[i].autofilledFields, ...(rows[i].autofilledFields ?? [])])];
    if (rows[i].status === "EXCLUDED") {
      result.rows[i].status = "EXCLUDED";
      result.rows[i].selectedForImport = false;
    }
  }
  result.counts.ready = result.rows.filter((r) => r.status === "READY").length;
  return result;
}

export async function confirmProductImport(
  tenantId: string,
  previewRows: ProductImportPreviewRow[],
  userId: string,
  importMode: ImportMode = "create_skip_existing",
  options: { applyInitialStock?: boolean; overwriteBlanks?: boolean; supportSessionId?: string; supportScopes?: string[] } = {},
): Promise<{ imported: number; updated: number; skippedExisting: number; skippedDuplicateFile: number }> {
  await requireTenantOperationalAccess(tenantId);
  const prisma = getPrismaClient();

  if (!Array.isArray(previewRows) || previewRows.length > MAX_PRODUCT_IMPORT_ROWS) throw new ProductInputError("Demasiadas filas.");
  const limit = await getLimit(tenantId, "products");
  for (const row of previewRows) if (!row || typeof row !== "object" || !row.data || typeof row.data !== "object" || Object.entries(row.data).some(([key, value]) => !productImportColumns.includes(key as ProductImportColumn) || typeof value !== "string" || value.length > 20000)) throw new ProductInputError("Fila de importación inválida o con identificadores internos.");
  const selected = previewRows.filter(
    (r) =>
      r.selectedForImport &&
      r.status !== "EXCLUDED" &&
      r.status !== "SKIP_EXISTING" &&
      r.status !== "SKIP_DUPLICATE_FILE",
  );

  if (selected.length === 0) {
    throw new ProductInputError("No hay filas seleccionadas para importar.");
  }

  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('catalog-products'))::text`;
      const ctx = await loadProductImportContext(tenantId, tx);
      const revalidated = processProductImportRows(
        selected.map((r) => r.data),
        ctx,
        importMode,
      );

      if (revalidated.rows.some((r) => r.status === "NEEDS_REVIEW")) {
        throw new ProductInputError("Algunas filas tienen errores. Revisa la vista previa.");
      }

      const toCreate = revalidated.rows.filter((r) => r.status === "READY");
      const toUpdate = revalidated.rows.filter((r) => r.status === "UPDATE_EXISTING");
      if (await tx.lightweightProduct.count({ where: { tenantId } }) + toCreate.length > limit) throw new ProductInputError("La importación supera el límite del plan.");
      let imported = 0;
      let updated = 0;

      for (const row of toCreate) {
        const d = row.data;
        const typeKey = d.tipo.toUpperCase();
        const type = TYPE_MAP[typeKey] ?? "PRODUCT";
        const tax = parseProductTax(d.iva || "15");
        const trackInventory = resolveTrackInventory(type, d.controlar_inventario);

        const categoryId = findCatalogItem(ctx.categories, d.categoria);
        const brandId = findCatalogItem(ctx.brands, d.marca);
        const unitId = findCatalogItem(ctx.units, d.unidad);
        const warehouseId =
          (type === "SERVICE" || type === "COMBO")
            ? null
            : findCatalogItem(ctx.warehouses, d.bodega) ??
              ctx.warehouses.find((w) => w.isDefault)?.id ??
              null;

        const input = normalizeProductInput({
          name: d.nombre,
          type,
          primaryCode: d.codigo || null,
          auxiliaryCode: d.codigo_auxiliar || null,
          barcode: d.codigo_barras || null,
          description: d.descripcion || null,
          categoryId,
          brandId,
          unitId,
          defaultWarehouseId: warehouseId,
          cost: productNumber(d.costo, "costo"),
          price: productNumber(d.pvp_publico, "pvp_publico"),
          price2: productNumber(d.pvp_distribuidor, "pvp_distribuidor"),
          price3: productNumber(d.pvp_mayorista, "pvp_mayorista"),
          price4: productNumber(d.pvp_tarjeta, "pvp_tarjeta"),
          ...tax,
          minStock:
            d.stock_minimo ? productNumber(d.stock_minimo, "stock_minimo", true) : null,
          isActive: parseBool(d.activo, true),
          trackInventory,
        });

        const product = await createProduct(tenantId, input, tx);

        const stock = productNumber(d.stock_inicial, "stock_inicial", true);
        if (options.applyInitialStock && stock > 0 && trackInventory && warehouseId) {
          if (options.supportSessionId && !options.supportScopes?.includes("inventory")) throw new ProductInputError("El alcance de soporte no autoriza cargar inventario.");
          await createMovementInTransaction(tx, tenantId, { productId: product.id, warehouseId, direction: "IN", quantity: new Decimal(stock), movementType: "OPENING", date: new Date(), description: "Stock inicial importado con autorización explícita", sourceType: "import", sourceId: product.id, createdByUserId: userId, unitCost: product.cost ?? undefined });
        }

        imported++;
      }

      for (const row of toUpdate) {
        const d = row.data;
        const typeKey = d.tipo.toUpperCase();
        const type = TYPE_MAP[typeKey] ?? "PRODUCT";
        const tax = parseProductTax(d.iva || "15");

        const matches = await tx.lightweightProduct.findMany({ where: { tenantId, OR: [ ...(d.codigo ? [{ primaryCode: d.codigo }] : []), ...(d.codigo_barras ? [{ barcode: d.codigo_barras }] : []), ...(!d.codigo && !d.codigo_barras ? [{ name: { equals: d.nombre, mode: "insensitive" as const }, type: type as "PRODUCT" | "SERVICE" | "COMBO" }] : []) ] } });
        if (matches.length !== 1) throw new ProductInputError("Coincidencia ambigua; vuelve a previsualizar.");
        const existing = matches[0];
        if (!existing) continue;

        const categoryId = findCatalogItem(ctx.categories, d.categoria);
        const brandId = findCatalogItem(ctx.brands, d.marca);
        const unitId = findCatalogItem(ctx.units, d.unidad);

        const submitted = selected[row.rowNumber - 2];
        const source = submitted?.data ?? d;
        const autofilled = new Set(submitted?.autofilledFields ?? []);
        const updateData: Record<string, unknown> = { name: d.nombre || existing.name };
        if (source.tipo && !autofilled.has("tipo")) updateData.type = type;
        if (source.iva && !autofilled.has("iva")) Object.assign(updateData, tax);
        if (source.activo && !autofilled.has("activo")) updateData.isActive = parseBool(d.activo, existing.isActive);
        if (source.controlar_inventario && !autofilled.has("controlar_inventario")) updateData.trackInventory = resolveTrackInventory(type, d.controlar_inventario);
        if ((updateData.type && updateData.type !== existing.type) || (updateData.trackInventory !== undefined && updateData.trackInventory !== existing.trackInventory)) {
          const stock = await tx.inventoryStockBalance.count({ where: { tenantId, productId: existing.id, quantity: { not: 0 } } });
          const reserved = await tx.inventoryReservation.count({ where: { tenantId, productId: existing.id, expiresAt: { gt: new Date() } } });
          if (stock || reserved) throw new ProductInputError("No se puede cambiar el tipo o control de un producto con existencias o reservas.");
        }
        for (const [column, field] of [["descripcion", "description"], ["codigo_auxiliar", "auxiliaryCode"], ["codigo_barras", "barcode"]] as const) if (source[column] || (options.overwriteBlanks && (submitted?.providedFields ?? Object.keys(source)).includes(column))) updateData[field] = d[column] || null;
        if (categoryId) updateData.categoryId = categoryId;
        if (brandId) updateData.brandId = brandId;
        if (unitId) updateData.unitId = unitId;
        for (const [column, field] of Object.entries(MONEY_FIELD_MAP)) if (source[column as keyof ProductImportRow] !== "" && source[column as keyof ProductImportRow] !== undefined) updateData[field] = productNumber(d[column as keyof ProductImportRow], column);
        if (source.stock_minimo) updateData.minStock = productNumber(d.stock_minimo, "stock_minimo", true);
        await updateProduct(tenantId, existing.id, updateData, tx);
        updated++;
      }

      await tx.auditLog.create({ data: { tenantId, userId, action: "products.imported", entityType: "Import", metadata: { importMode, imported, updated, applyInitialStock: options.applyInitialStock ?? false, overwriteBlanks: options.overwriteBlanks ?? false, supportSessionId: options.supportSessionId ?? null } } });
      return {
        imported,
        updated,
        skippedExisting: revalidated.counts.skipExisting,
        skippedDuplicateFile: revalidated.counts.skipDuplicateFile,
      };
    },
    { timeout: 60000 },
  );
}
