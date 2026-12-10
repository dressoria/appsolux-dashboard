# Fase 6 — Cierre integral de contabilidad

Fecha: 2026-12-07. Trabajo local sin commit, push ni despliegue.

## Resumen ejecutivo

Fase 6 cierra el módulo de contabilidad. Se corrigieron los asientos automáticos para notas de crédito (IVA se debitaba a cuenta de ventas en lugar de VAT_OUTPUT), se crearon los asientos automáticos faltantes (costo de ventas, NC de compra, ajustes de inventario), se fortaleció la protección del catálogo de cuentas, se implementó la conciliación contable y se añadió el soporte para saldos iniciales con reapertura auditada de períodos.

## Cambios implementados

### 1. Corrección de asiento de NC de venta

- **Antes**: IVA se debitaba a `SALES_TAXABLE` (cuenta de ingresos), no distinguía tipo devolucion/descuento.
- **Después**: IVA se debita a `VAT_OUTPUT` (cuenta de IVA en ventas). Distingue entre `SALES_CREDIT_NOTE_RETURN_TAXABLE` y `SALES_CREDIT_NOTE_DISCOUNT_TAXABLE` según tipo de NC.

### 2. Asiento de costo de ventas (`postCogsJournal`)

- Nueva función en `treasury/accounting.ts`.
- Debita `COGS_TAXABLE/ZERO/NON_OBJECT/EXEMPT` y acredita `INVENTORY_*` correspondiente.
- Respeta overrides por producto (`cogsAccountId`, `inventoryAccountId`).
- Solo para items con `trackInventory=true` y tipo PRODUCT.
- Integrada en `lightweight-pos.ts` al crear la venta.

### 3. Asiento de NC de compra (`postPurchaseCreditNoteJournal`)

- Debita `SUPPLIER_PAYABLE_LOCAL` por el total.
- Acredita inventario o gasto según tipo de item.
- Revierte `VAT_INPUT` si aplica.
- Idempotente por `PURCHASE_CREDIT_NOTE` sourceType.

### 4. Asiento de ajuste de inventario (`postInventoryAdjustmentJournal`)

- Calcula valor usando `product.cost × |cantidad|`.
- Debita inventario/acredita ajuste (ingreso) o viceversa (egreso).
- Usa mapping key `PHYSICAL_COUNT_ADJUSTMENT`.

### 5. Saldos iniciales (`createOpeningBalanceEntry`)

- Crea asiento con sourceType `OPENING`, idempotente por año.
- Validación de partida doble.
- Status automático POSTED.

### 6. Reapertura de períodos auditada

- Cuando un período CLOSED se reabre a OPEN, se crea `auditLog` con acción `accounting.period_reopened`.
- Períodos LOCKED siguen sin poder reabrirse.

### 7. Protección del catálogo de cuentas fortalecida

- No permite desactivar cuentas con movimientos contables (existente).
- **Nuevo**: No permite desactivar cuentas con subcuentas activas.
- **Nuevo**: No permite desactivar cuentas asignadas como parámetros contables.
- **Nuevo**: No permite desactivar cuentas con `systemLocked=true`.

### 8. Conciliación contable

- Nuevo servicio `accounting-reconciliation.ts`: detecta operaciones sin contabilizar (ventas, compras, movimientos de tesorería).
- Ruta API `GET /api/accounting/reports/reconciliation?dateFrom=&dateTo=` con gating de módulo.
- Retorna: conteos posted/unposted por tipo + lista de items pendientes.

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `lib/core/treasury/accounting.ts` | +`postCogsJournal`, +`postPurchaseCreditNoteJournal`, +`postInventoryAdjustmentJournal`, fix Decimal null |
| `lib/core/credit-note-effects.ts` | Fix IVA→VAT_OUTPUT, distingue return/discount |
| `lib/core/lightweight-pos.ts` | Wire COGS journal en creación de venta |
| `lib/core/accounting-journal.ts` | +`createOpeningBalanceEntry` |
| `lib/core/accounting-periods.ts` | +audit log en reapertura de período |
| `lib/core/accounting-accounts.ts` | +validación children, mappings, systemLocked |
| `lib/core/accounting-reconciliation.ts` | Nuevo: servicio de conciliación contable |
| `app/api/accounting/reports/reconciliation/route.ts` | Nuevo: API de conciliación |
| `lib/core/phase6-accounting.test.ts` | 65 tests nuevos |

## Tests

- **65 tests nuevos** (P6-01 a P6-65): 26 secciones cubriendo partida doble, asientos manuales/automáticos, COGS, NC venta/compra, saldos iniciales, reversiones, períodos, cierre, balance, estado de resultados, mayor, conciliación, catálogo, mapping keys, precisión Decimal, concurrencia, idempotencia, aislamiento multitenant, gating, centros de costos, configuración, enums, migraciones, UI, retenciones, restricciones, auditoría, f101Code.
- **Regresión**: 1003 tests aprobados, 0 nuevos fallidos (251 pre-existentes por server-only/ESM).
- **TypeScript**: 0 errores.
- **ESLint**: 0 errores (2 warnings pre-existentes).
- **Build Next.js**: exitoso.

## Migraciones

0 migraciones nuevas. Las 8 migraciones previas (Fases 1.2–4.7) preservadas sin cambios.

## Estado del módulo contable

### Funcionalidades completas

- Catálogo de cuentas: CRUD, jerarquía, importación, f101Code, protección fortalecida.
- Asientos: manuales (DRAFT→POSTED), automáticos (ventas, compras, COGS, cobros, pagos, anticipos, transferencias, NC venta, NC compra, ajustes inventario, cierre).
- Libro diario: paginado, filtrado, búsqueda.
- Libro mayor: saldos por cuenta con balance acumulado.
- Balance de comprobación: desde journal lines reales.
- Estado de resultados: ingresos vs costos/gastos con utilidad neta.
- Balance general: activos, pasivos, patrimonio desde inicio del ejercicio.
- Períodos: mensuales y anuales, apertura/cierre/bloqueo, reapertura auditada.
- Cierre de ejercicio: asiento de cierre idempotente con utilidad/pérdida.
- Conciliación contable: detección de operaciones sin contabilizar.
- Conciliación bancaria: existente en treasury (createReconciliation, importStatement, confirmMatch, completeReconciliation).
- Saldos iniciales: asiento de apertura por año.
- Centros de costos: CRUD, asignación a líneas de asiento.
- Parámetros: 60+ mapping keys con labels, tabs, withholding mappings.
- Configuración: autoPostingEnabled, settings por tenant.
- Exportaciones: infraestructura en UI client pages.

### Asientos automáticos implementados

| Operación | sourceType | Función |
|---|---|---|
| Ventas | SALE | `postSaleJournal` |
| Costo de ventas | COGS | `postCogsJournal` |
| Compras | PURCHASE | `postPurchaseJournal` |
| NC compra | PURCHASE_CREDIT_NOTE | `postPurchaseCreditNoteJournal` |
| Cobros/pagos | TREASURY | `postTreasuryMovementJournal` |
| Anticipos | TREASURY | `postAdvanceApplicationJournal` |
| Ajuste inventario | INVENTORY_ADJUSTMENT | `postInventoryAdjustmentJournal` |
| NC venta | SALE_CREDIT_NOTE | vía `credit-note-effects.ts` |
| Cierre | CLOSING | `executeClosing` |
| Saldos iniciales | OPENING | `createOpeningBalanceEntry` |

### Pendientes técnicos

- Asiento automático de retenciones emitidas/recibidas: mapping keys y schema existen (`TaxWithholdingAccountMapping`), pero la función de auto-posting no está wired al flujo de retenciones.
- Asiento automático de nota de débito de venta: sourceType `SALE_DEBIT_NOTE` en enum, no hay función.
- Asiento automático de liquidación de compra: se contabiliza como compra regular via `postPurchaseJournal`.
- Exportación Excel/PDF de estados financieros: infraestructura de UI existe, reportes entregan datos, pero no hay endpoint de exportación dedicado.
- Pruebas PostgreSQL reales y pruebas de navegador: pendientes de ambiente.

## Restricciones cumplidas

- No se modificó producción.
- No se realizó commit, push ni despliegue.
- No se modificó Mobile, Paddle, Clerk, planes ni precios.
- No se eliminó información financiera histórica.
- No se duplicaron servicios existentes.
- No se utilizaron cifras ficticias ni datos hardcodeados.
- No se contabilizó dos veces un mismo documento (idempotencia en todos los auto-postings).
- No se inició Fase 7.
- Las 8 migraciones previas están preservadas.

## Pendientes heredados (registro)

Los siguientes pendientes se mantienen sin resolución y se transfieren a la auditoría definitiva:

1. Validación local XSD de los seis comprobantes SRI.
2. Recovery post-autorización para todos los efectos aplicables.
3. Concurrencia del envío de correos.
4. Permiso correcto para reenvío de comprobantes.
5. Pruebas PostgreSQL y navegador no confirmadas de Fase 5.
6. Pruebas omitidas acumuladas.
7. Migraciones sobre bases con datos preexistentes.
8. 23 hallazgos sin trazabilidad del registro maestro.
