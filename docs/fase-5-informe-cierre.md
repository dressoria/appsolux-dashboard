# Fase 5 — Cierre integral de compras e inventario

Fecha: 2026-12-07. Trabajo local sin commit, push ni despliegue.

## Resumen ejecutivo

Fase 5 cierra definitivamente los módulos de compras e inventario. Se corrigieron las brechas críticas identificadas en la auditoría: recepción de compras reescrita con funciones compartidas de inventario, journal contable de compras creado, reversión de inventario para NC de compras implementada, protección de proveedores añadida, y validación de transiciones de pedidos reforzada.

## Cambios implementados

### 1. Recepción de compras (`confirmPurchaseReceipt`)

- **Antes**: usaba `tx.inventoryStockBalance.upsert` y `tx.inventoryMovement.create` directos, catch vacío silencioso, bodega por defecto, sin unitCost, sin costo promedio.
- **Después**: usa `updateBalance`/`syncLegacyStock` compartidos, requiere `warehouseId` en la recepción, valida bodega activa, movimientos idempotentes por `PURCHASE_RECEIPT`+`receiptId`, pasa `unitCost` del documento de compra, calcula costo promedio ponderado `newAvgCost = (currentCost × currentStock + unitCost × newQty) / totalQty`.

### 2. Journal contable de compras (`postPurchaseJournal`)

- Nueva función en `treasury/accounting.ts`.
- Patrón idéntico a `postSaleJournal`: verifica `autoPostingEnabled`, idempotente por sourceType/sourceId, respeta períodos cerrados.
- Distingue mercadería (`INVENTORY_TAXABLE/ZERO/NON_OBJECT/EXEMPT`) de servicios/gastos (`VAT_COST_EXPENSE`).
- Respeta cuentas contables configuradas por producto (`inventoryAccountId`, `purchaseAccountId`).
- Debita `VAT_INPUT` para IVA, acredita `SUPPLIER_PAYABLE_LOCAL` por el total.
- Integrada en `createPurchaseDocument` para origen MANUAL; fallo no bloquea la compra.

### 3. Reversión de inventario para NC de compra (`reversePurchaseInventory`)

- Nuevo módulo `purchase-inventory-reversal.ts`.
- Idempotente por `PURCHASE_RETURN` sourceType.
- Filtra ítems inventariables (no SERVICE, trackInventory=true).
- Usa `updateBalance` con cantidad negada, crea movimiento OUT/PURCHASE_RETURN.
- Sincroniza stock legacy vía `syncLegacyStock`.

### 4. Protección de proveedores (`deactivateSupplier`)

- Nueva función con protección: no permite desactivar proveedores con documentos de compra activos (REGISTERED/AUTHORIZED).
- Ruta DELETE agregada en `/api/basic/suppliers/[supplierId]` con gating de módulo.

### 5. Validación de órdenes (`updateOrderStatus`)

- Validación contra enum `InventoryOrderStatus` (DRAFT, PENDING, APPROVED, PARTIAL, RECEIVED, CANCELLED).
- Transiciones de estado enforced: DRAFT→PENDING/CANCELLED, PENDING→APPROVED/CANCELLED, APPROVED→PARTIAL/RECEIVED/CANCELLED, PARTIAL→RECEIVED/CANCELLED.
- Estados terminales (RECEIVED, CANCELLED) inmutables.

### 6. Fix TypeScript

- `item.taxRate > 0` → `dec(item.taxRate).gt(0)` para comparación correcta con Decimal.

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `lib/core/purchase-documents.ts` | Recepción reescrita, journal wired |
| `lib/core/treasury/accounting.ts` | `postPurchaseJournal` + fix Decimal |
| `lib/core/purchase-inventory-reversal.ts` | Nuevo: reversión NC compra |
| `lib/core/lightweight-suppliers.ts` | `deactivateSupplier` |
| `lib/core/inventory-orders.ts` | Validación status transitions |
| `app/api/basic/suppliers/[supplierId]/route.ts` | DELETE handler |
| `app/api/purchases/receipts/[receiptId]/route.ts` | userId passthrough |
| `lib/core/phase5-purchases-inventory.test.ts` | 60 tests nuevos |
| `docs/FACTUROM-CIERRE-MAESTRO.md` | Evidencia Fase 5 |

## Tests

- **60 tests nuevos** (P5-01 a P5-60): 15 secciones cubriendo documentos de compra, recepción, devolución NC, journal contable, proveedores, órdenes, gating, valuación, stock dual, migraciones, seguridad, mapping keys, restricciones, productos, bodegas.
- **Regresión**: 290 tests aprobados, 0 fallidos.
- **TypeScript**: 0 errores.
- **ESLint dirigido**: 0 errores (1 warning pre-existente).
- **Build Next.js**: exitoso.

## Migraciones

0 migraciones nuevas. Las 8 migraciones previas (Fases 1.2–4.7) preservadas sin cambios.

## Restricciones cumplidas

- No se modificó producción.
- No se realizó commit, push ni despliegue.
- No se modificó Mobile, Paddle, Clerk, planes ni precios.
- No se cambió el método de valoración ni se recalcularon costos históricos.
- No se generaron movimientos ficticios de dinero.
- No se contabilizó dos veces un mismo documento.
- No se duplicaron servicios existentes.
- No se eliminaron pendientes sin evidencia.
- No se inició Fase 6.
