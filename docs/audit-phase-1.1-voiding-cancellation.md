# FACTUROM WEB — FASE 1.1: Auditoría integral de anulación de ventas y facturas

> Fecha: 2026-12-01
> Commit base: 7e080af (master)
> Modo: solo lectura — ningún archivo modificado, ninguna migración ejecutada, ningún dato alterado.

---

## A. Modelos de datos y campos asociados (Prisma)

### A.1 LightweightSale (línea 1315 de schema.prisma)

| Campo | Tipo | Relevancia para anulación |
|-------|------|--------------------------|
| `status` | `LightweightSaleStatus` (`open`, `paid`, `canceled`) | Estado terminal tras cancelación |
| `paymentStatus` | `LightweightPaymentStatus` (`paid`, `pending`, `partial`) | No se modifica al cancelar — solo `status` cambia |
| `customerId` | `String?` | Necesario para revertir `balance` del cliente |
| `warehouseId` | `String?` | No se usa en la reversión de cancelSale (usa default warehouse) |
| `tenantId` | `String` | Aislamiento multitenant |

Relaciones clave: `items → LightweightSaleItem`, `payments → LightweightPayment`, `treasuryObligation → TreasuryObligation`, `treasuryCardTransactions → CardTransaction[]`.

### A.2 LightweightSaleItem (línea 1359)

Campos de línea: `productId`, `quantity`, `price`, `discountAmount`, `taxRate`, `taxAmount`, `total`, `unitCost`, `taxCategory`. Cascada en eliminación (`onDelete: Cascade`).

### A.3 LightweightPayment (línea 1380)

Campos: `method`, `amount`, `treasuryAccountId`, `referenceNumber`, `batchNumber`, `voucherNumber`, `dueDate`. Cascada en eliminación. Relación con `treasuryMovement`.

### A.4 LightweightStockMovement (línea 1399)

Campos: `type` (`sale`, `adjustment`), `quantity` (entero, puede ser negativo para ventas). Registra historial de movimientos de inventario.

### A.5 SriDocument (línea 1791)

| Campo | Relevancia |
|-------|-----------|
| `status` | `SriDocumentStatus` — incluye `CANCELLED` como estado terminal |
| `sourceType` | `BASIC_SALE`, `ERP_SALES_INVOICE`, `MANUAL`, `PURCHASE_WITHHOLDING`, `PURCHASE_SETTLEMENT` |
| `sourceId` | Enlace a `LightweightSale.id` cuando `sourceType = BASIC_SALE` |
| `documentType` | `INVOICE`, `CREDIT_NOTE`, etc. |
| `customerIdentification` | Usado para validar consumidor final |

Relaciones: `cancellationRequests → SriCancellationRequest[]`, `creditNotes → SalesCreditNote[]`.

### A.6 SriCancellationRequest (línea 3587)

| Campo | Tipo | Función |
|-------|------|---------|
| `status` | `SriCancellationStatus` | 8 estados: `QUEUED`, `RUNNING`, `SUBMITTED`, `CONFIRMED`, `FAILED`, `HUMAN_VERIFICATION_REQUIRED`, `NOT_ELIGIBLE`, `CANCELLED_BY_USER` |
| `reasonCode` | `SriCancellationReason` | `EMISSION_ERROR`, `OPERATION_NOT_OCCURRED` |
| `workerId` | `String?` | Verificación de worker en confirmación |
| `requestedByUserId` | `String` | Actor para auditoría |
| `confirmedAt` | `DateTime?` | Timestamp de confirmación |
| `sriRequestNumber` | `String?` | Número de solicitud SRI |

### A.7 SalesCreditNote (línea 3691)

| Campo | Función |
|-------|---------|
| `sourceSriDocumentId` | Factura SRI origen (obligatorio) |
| `sriDocumentId` | Documento SRI de la NC (opcional, cuando se emite al SRI) |
| `status` | `DRAFT`, `PENDING_SRI`, `AUTHORIZED`, `REJECTED`, `CANCELLED` |
| `creditNoteType` | `RETURN`, `DISCOUNT`, `BONUS`, `ADJUSTMENT` |
| `items → SalesCreditNoteItem[]` | Incluye `maxQuantity` para control |

### A.8 CashClosing (línea 1591)

Registra cierre de caja con montos esperados vs contados. **No tiene relación directa con LightweightSale ni con la cancelación.** Se construye a partir de agregaciones de pagos del día.

### A.9 Hallazgos

- **HALLAZGO A-1**: `LightweightSale` no tiene campo `canceledAt`, `cancelReason` ni `canceledByUserId`. La cancelación no registra quién canceló ni por qué.
- **HALLAZGO A-2**: `LightweightStockMovementType` solo tiene `sale` y `adjustment` — no hay tipo `cancellation` o `sale_return` dedicado. Las reversiones de stock se registran como `adjustment`, lo que las hace indistinguibles de ajustes manuales.
- **HALLAZGO A-3**: No existe campo que vincule la `SriCancellationRequest` con la reversión de `LightweightSale`. La relación es solo a través de `SriDocument.sourceId → LightweightSale.id`.

---

## B. Flujos de cancelación de venta interna (sin SRI)

### B.1 Ruta API

`POST /api/basic/sales/[saleId]/cancel` → llama a `cancelSale(tenant.id, saleId)` de `lib/core/lightweight-pos.ts`.

### B.2 Implementación de `cancelSale()` (línea 1427)

Flujo dentro de `prisma.$transaction()`:

1. **Lock de fila**: `SELECT ... FOR UPDATE` sobre `LightweightSale` — protección contra concurrencia ✅
2. **Validación**: Venta existe, pertenece al tenant, no está ya cancelada ✅
3. **Treasury**: Si treasury está integrada, `cancelTreasurySource()` cancela la obligación (solo si no hay cobros integrados; lanza error si los hay)
4. **Inventario Lightweight**: Restaura stock en `LightweightProduct.stock` con `increment` y crea `LightweightStockMovement` tipo `adjustment` con cantidad positiva
5. **Inventario Core** (try/catch): Crea `InventoryMovement` tipo `SALE_RETURN` y actualiza `InventoryStockBalance` usando **default warehouse** (no el warehouse original de la venta)
6. **Balance cliente**: Decrementa balance pendiente del cliente si había saldo por cobrar
7. **Status**: Actualiza `LightweightSale.status = "canceled"`

### B.3 Hallazgos del flujo de cancelación interna

- **HALLAZGO B-1 (CRÍTICO)**: No hay verificación de rol/permiso más allá de autenticación. Cualquier miembro autenticado del tenant puede cancelar cualquier venta. No existe `requireRole("owner")` ni verificación de permisos.
- **HALLAZGO B-2 (IMPORTANTE)**: No se captura motivo de cancelación. El endpoint no parsea el body — no hay campo `reason` ni registro de quién canceló.
- **HALLAZGO B-3 (IMPORTANTE)**: La reversión de inventario Core usa `defaultWarehouse` en lugar de `sale.warehouseId` o el warehouse del movimiento original. Si la venta se hizo contra un warehouse específico, el stock se restaura en el default.
- **HALLAZGO B-4 (MEDIO)**: `paymentStatus` no se actualiza al cancelar. Una venta que estaba `paid` pasa a `status: "canceled"` pero retiene `paymentStatus: "paid"`. Puede confundir reportes que filtren por `paymentStatus`.
- **HALLAZGO B-5 (MEDIO)**: Los pagos (`LightweightPayment`) no se eliminan ni se marcan. Quedan como registros "fantasma" vinculados a una venta cancelada.
- **HALLAZGO B-6 (MEDIO)**: No hay validación de si la venta tiene un `SriDocument` asociado. Una venta con factura SRI AUTORIZADA puede cancelarse internamente sin pasar por el flujo SRI, dejando la factura SRI en estado inconsistente (SRI dice autorizada, POS dice cancelada).
- **HALLAZGO B-7 (BAJO)**: El `catch {}` vacío alrededor de `InventoryMovement/InventoryStockBalance` silencia errores silenciosamente. Si la tabla existe pero el query falla por otra razón, se perderá la actualización de inventario sin advertencia.
- **HALLAZGO B-8 (BAJO)**: `cancelSale()` recibe `actorUserId?: string` como parámetro opcional pero la ruta API no lo envía — el cancel interno no registra al actor.

---

## C. Flujo de anulación SRI (factura electrónica)

### C.1 Arquitectura

```
UI (SriCancellationModal)
  → GET /api/sri/documents/[documentId]/cancel  ← elegibilidad + historial
  → POST /api/sri/documents/[documentId]/cancel  ← crea solicitud
    → requestSriInvoiceCancellation() [lib/core/sri-cancellation.ts]
      → Eligibility check → SriCancellationRequest.status = "QUEUED"
        → Worker externo recoge la solicitud
          → Worker procesa ante el SRI
            → POST /api/internal/sri/cancellations/confirm  ← callback HMAC-autenticado
              → finalizeSriInvoiceCancellation()
                → SriDocument.status = "CANCELLED"
                → LightweightSale.status = "canceled"
                → Reversión de inventario, tesorería, contabilidad
```

### C.2 Verificación de elegibilidad (`checkCancellationEligibility`, línea 50)

| Verificación | Implementada | Detalles |
|-------------|-------------|----------|
| Documento existe y pertenece al tenant | ✅ | `findFirst` con `tenantId` |
| Solo facturas (`INVOICE`) | ✅ | Rechaza otros tipos |
| Solo autorizadas (`AUTHORIZED`) | ✅ | |
| Consumidor final bloqueado | ✅ | `9999999999999` y `9999999999` — cumple NAC-DGERCGC25-00000017 |
| Sin solicitud activa previa | ✅ | Verifica QUEUED, RUNNING, SUBMITTED, HUMAN_VERIFICATION_REQUIRED |
| Sin solicitud confirmada previa | ✅ | Verifica CONFIRMED |
| Dentro del plazo | ✅ | `CANCELLATION_DEADLINE_DAY = 7` → día 7 del mes siguiente |
| Credenciales SRI configuradas | ✅ | Verifica `PurchaseSriCredential.status = "VERIFIED"` |

### C.3 Plazo de anulación (cumplimiento NAC-DGERCGC25-00000014)

`getDeadlineDate()` calcula: fecha de autorización → día 7 del mes siguiente, 23:59:59.999 ECT (UTC-5).

**Verificado en tests** (línea 48 de sri-cancellation.test.ts):
- `2027-01-01T03:00:00Z` → deadline `2027-01-08T04:59:59.999Z` (rollover de año en zona Guayaquil)
- `2026-02-28T18:30:00Z` → deadline `2026-03-08T04:59:59.999Z` (febrero a marzo)
- `2026-01-15T10:00:00Z` → deadline `2026-02-08T04:59:59.999Z`

**HALLAZGO C-1**: El deadline usa `CANCELLATION_DEADLINE_DAY = 7` como constante. Es correcto para NAC-DGERCGC25-00000014. No hay regla de 90 días ni de día 10 hardcodeada en el código.

### C.4 Creación de solicitud (`requestSriInvoiceCancellation`, línea 157)

- Lock: `SELECT ... FOR UPDATE` sobre `SriDocument` ✅
- Re-chequeo de elegibilidad dentro de la transacción ✅
- Concurrencia: Tests confirman que dos solicitudes concurrentes crean solo una (`QUEUED`) ✅
- `requireTenantOperationalAccess()` ✅

### C.5 Confirmación (`finalizeSriInvoiceCancellation`, línea 194)

| Aspecto | Estado |
|---------|--------|
| Verificación de worker (`confirmation.workerId`) | ✅ |
| Verificación real de SRI (`sriConfirmed === true`) | ✅ |
| Lock de documento y venta | ✅ `FOR UPDATE` |
| Idempotencia (doble confirmación) | ✅ `alreadyConfirmed: true` |
| Estado pre-requerido: `SUBMITTED` + doc `AUTHORIZED` | ✅ |
| Reversión de inventario con warehouse original | ✅ Usa movimientos originales (`InventoryMovement`), con fallback a cálculo legacy |
| Reversión de tesorería | ✅ `reverseSriCancelledSaleTreasury()` |
| Reversión contable | ✅ `reverseJournalEntry()` |
| Balance de cliente | ✅ Decrementa saldo pendiente |
| `LightweightSale.status = "canceled"` | ✅ |
| `SriDocument.status = "CANCELLED"` | ✅ |
| Transacción atómica (timeout 20s) | ✅ |

### C.6 Callback externo (`/api/internal/sri/cancellations/confirm`)

- Autenticación: HMAC con `PURCHASE_SYNC_INTERNAL_SECRET` ✅
- Validación de headers: timestamp, signature, workerId, jobId, tenantId ✅
- `sriConfirmed !== true` → 409 ✅
- Worker mismatch / tenant mismatch → error ✅

### C.7 Hallazgos del flujo SRI

- **HALLAZGO C-2 (IMPORTANTE)**: La API de solicitud de anulación (`POST /api/sri/documents/[documentId]/cancel`) no valida roles. Cualquier miembro autenticado puede solicitar la anulación de una factura. Solo `getCurrentUser()` + `getCurrentTenant()`.
- **HALLAZGO C-3 (MEDIO)**: La variable `LIVE_SRI_CANCELLATION_VERIFICATION_PENDING = true` indica que la verificación real del SRI aún no está habilitada en producción. El worker debe confirmar antes de que la factura se marque como anulada, pero la integración con el portal SRI real aún necesita validación.
- **HALLAZGO C-4 (BAJO)**: Los motivos de anulación son solo `EMISSION_ERROR` y `OPERATION_NOT_OCCURRED`. Podrían necesitarse más según evolucione la normativa.

---

## D. Notas de crédito

### D.1 Creación

`POST /api/facturacion/credit-notes` → `createSalesCreditNote()` en `lib/core/sales-documents.ts`.

| Validación | Estado |
|-----------|--------|
| `sourceSriDocumentId` requerido | ✅ |
| Documento origen debe ser `AUTHORIZED` + `INVOICE` + mismo `tenantId` | ✅ |
| Auto-numeración secuencial | ✅ |
| Auth con `requireDashboardSession()` | ✅ |
| Tipos soportados | `RETURN`, `DISCOUNT`, `BONUS`, `ADJUSTMENT` |

### D.2 XML de nota de crédito

`buildUnsignedSriCreditNoteXml()` en `lib/core/sri-credit-note-xml.ts`:
- Genera XML SRI versión 1.1.0 para `notaCredito` (codDoc 04)
- Resuelve clave de acceso, identificación del comprador, códigos IVA
- Soporta contribuyente RIMPE
- Incluye información adicional (proveedor, sistema, emails, dirección)

### D.3 Cancelación de NC

`PATCH /api/facturacion/credit-notes/[noteId]` con `action: "cancel"`:
- Solo cancela si `status !== "AUTHORIZED"` ✅
- NC autorizada no puede cancelarse via PATCH ✅

### D.4 Búsqueda de facturas para NC

`GET /api/facturacion/credit-notes/search-invoices`:
- Busca `SriDocument` tipo `INVOICE` con status `AUTHORIZED`
- Filtrado por tenant ✅

### D.5 Hallazgos de notas de crédito

- **HALLAZGO D-1 (CRÍTICO)**: La creación de nota de crédito **no revierte inventario ni balance de cliente**. Solo crea el registro `SalesCreditNote` en estado `DRAFT`. La NC no tiene efecto contable, de inventario ni de cobros hasta que sea enviada al SRI y autorizada — pero **no hay flujo implementado que procese esos efectos después de la autorización SRI de la NC**.
- **HALLAZGO D-2 (IMPORTANTE)**: No hay validación de que la cantidad en la NC no exceda la cantidad original de la factura. `maxQuantity` se guarda pero no se verifica server-side.
- **HALLAZGO D-3 (IMPORTANTE)**: No hay validación de que la suma total de NCs emitidas contra una misma factura no exceda el total de la factura.
- **HALLAZGO D-4 (MEDIO)**: No hay flujo para emitir la NC al SRI. El registro queda en `DRAFT` y el campo `sriDocumentId` está vacío. El XML se genera pero no hay endpoint que lo firme y envíe al SRI como se hace con facturas (`startSriFlowFromBasicSale`).
- **HALLAZGO D-5 (BAJO)**: La NC no tiene `saleId` vinculado (campo existe pero no se llena en `createSalesCreditNote`). La relación es solo vía `sourceSriDocumentId`.

---

## E. Reversión de inventario

### E.1 Cancelación interna (`cancelSale` en lightweight-pos.ts, línea 1467)

```
1. Recorre items de la venta
2. Para PRODUCT con trackInventory: acumula quantity
3. Para COMBO: descompone en componentes
4. Restaura stock en LightweightProduct.stock (increment)
5. Crea LightweightStockMovement tipo "adjustment" (positivo)
6. try/catch: Crea InventoryMovement tipo SALE_RETURN en default warehouse
7. try/catch: Actualiza InventoryStockBalance (increment/upsert)
```

### E.2 Cancelación SRI (`finalizeSriInvoiceCancellation`, línea 243)

```
1. Busca InventoryMovement originales (sourceType SALE, sourceId sale.id, direction OUT)
2. Si hay movimientos originales: restaura en warehouse ORIGINAL ✅ (superior a cancel interno)
3. Si no hay (ventas legacy): calcula desde items con combo decomposition, usa default warehouse
4. Para cada producto: increment stock, crea StockMovement, crea InventoryMovement SALE_RETURN,
   actualiza InventoryStockBalance
```

### E.3 Hallazgos de inventario

- **HALLAZGO E-1 (IMPORTANTE)**: Duplicación de lógica. `cancelSale()` y `finalizeSriInvoiceCancellation()` tienen implementaciones independientes de reversión de inventario. La versión SRI es más robusta (usa warehouse original), la interna siempre usa default warehouse.
- **HALLAZGO E-2 (MEDIO)**: En `cancelSale()`, si la venta tenía `warehouseId` explícito, la reversión de `InventoryMovement/InventoryStockBalance` ignora ese dato y usa `defaultWarehouse`. El stock Lightweight se restaura correctamente, pero los balances por almacén quedan inconsistentes.
- **HALLAZGO E-3 (MEDIO)**: El tipo de movimiento Lightweight es `adjustment` tanto para cancelación como para ajustes manuales. No hay forma de auditar qué ajustes provienen de cancelaciones vs. ajustes reales.
- **HALLAZGO E-4 (BAJO)**: No hay verificación de que el producto siga existiendo o esté activo al revertir. Si el producto fue eliminado entre la venta y la cancelación, el `update` fallaría. (Mitigado por `onDelete: Cascade` en StockMovement, pero no en Product.update).

---

## F. Cobros, pagos y tesorería

### F.1 Cancelación interna con tesorería

`cancelTreasurySource()` en `lib/core/treasury/integration.ts` (línea 320):
- Si hay movimientos de tesorería o la obligación tiene `paidAmount > 0`: **lanza error** (409)
- Solo cancela obligaciones sin cobros integrados
- **Consecuencia**: Una venta con cobros en tesorería NO puede cancelarse internamente — requiere devolución vinculada primero.

### F.2 Cancelación SRI con tesorería

`reverseSriCancelledSaleTreasury()` (línea 365):
- Lock de venta, obligación y tarjetas
- Si hay tarjetas `SETTLED`: lanza error (requiere devolución)
- Si hay anticipos o cheques vinculados: lanza error
- Para cada movimiento tipo `SALE_COLLECTION` o `CARD_COLLECTION`: crea movimiento reverso `OUT`/`ADJUSTMENT` + marca cancelado
- Cancela tarjetas `PENDING`
- Cancela obligación

### F.3 Balance de cliente

| Escenario | `cancelSale()` | `finalizeSriInvoiceCancellation()` |
|-----------|---------------|------------------------------------|
| Cliente con saldo pendiente | Decrementa balance por `total - paidAmount` | Decrementa balance por `total - paidAmount` |
| Cliente sin saldo | No-op (balanceImpact = 0) | No-op |

### F.4 CashClosing

`CashClosing` no tiene relación directa con la cancelación. Se calcula desde agregaciones. Ventas canceladas (`status = "canceled"`) son excluidas por los queries del dashboard diario (`getDailyCashSummary` filtra `status: { not: "canceled" }`).

**HALLAZGO F-1 (MEDIO)**: Si una venta se cancela DESPUÉS del cierre de caja del día, el cierre ya registrado no se actualiza. No hay mecanismo de recálculo de cierres históricos.

### F.5 Hallazgos de tesorería

- **HALLAZGO F-2 (MEDIO)**: La cancelación interna (`cancelSale`) es más restrictiva que la SRI. Si hay cobros en tesorería, la interna falla completamente mientras que la SRI puede reversar los cobros. Esto crea una asimetría: ventas con cobros solo pueden anularse via SRI.
- **HALLAZGO F-3 (BAJO)**: Los pagos de tipo `credit` no suman al `paidAmount` (filtrados en `resolvePaymentStatus`), pero quedan vinculados a la venta. Al cancelar, no se anulan explícitamente.

---

## G. Contabilidad

### G.1 Generación de asientos

`createJournalEntry()` en `lib/core/accounting-journal.ts`:
- Validación de partida doble (`totalDebit === totalCredit`) ✅
- Auto-numeración `ASICOM-000000XXX` ✅
- Vinculación por `sourceType: "SALE"`, `sourceId: sale.id` ✅

### G.2 Reversión por cancelación SRI

`reverseJournalEntry()` (línea 169):
- Lock del asiento original (`FOR UPDATE`) ✅
- Solo reversa asientos `POSTED` ✅
- Crea nuevo asiento con débitos/créditos invertidos ✅
- Marca original como `REVERSED` ✅
- Acepta transacción externa (compartir con la transacción SRI) ✅

### G.3 Hallazgos contables

- **HALLAZGO G-1 (CRÍTICO)**: La cancelación interna (`cancelSale()`) **NO reversa asientos contables**. Solo la cancelación SRI (`finalizeSriInvoiceCancellation`) busca y reversa el `AccountingJournalEntry`. Si una venta tiene asiento contable posteado y se cancela internamente, el asiento queda huérfano en estado `POSTED`.
- **HALLAZGO G-2 (MEDIO)**: No hay generación automática de asiento contable al crear una venta. El `journal` endpoint solo consulta asientos existentes. Los asientos se crean por otro flujo (posiblemente manual o por integración). Esto significa que no toda venta tiene asiento, y la reversión en SRI solo aplica si existe.

---

## H. Integración SRI / Workers

### H.1 Flujo de emisión de factura SRI desde venta

`startSriFlowFromBasicSale()` en `lib/core/basic-sales-sri.ts`:
1. Crea draft SRI document desde venta
2. Valida checklist técnico
3. Reserva numeración
4. Cambia status a `READY_FOR_TESTING`
5. Crea signing job → worker firma
6. Crea submission job → worker envía al SRI

### H.2 Cron de sincronización

`app/api/cron/sales-sri-sync/route.ts`:
- Autenticado con `CRON_SECRET` (Bearer token)
- Llama a `runDailySriSyncScheduler()` que crea jobs de sync para tenants elegibles
- Respeta feature flag `sales_auto_sync`

### H.3 Workers SRI

Los workers de firma y envío son procesos externos que:
- Firman documentos vía certificado P12
- Envían al SRI y reciben autorización
- Para anulación: procesan ante el portal SRI y llaman al callback HMAC

### H.4 Hallazgos SRI

- **HALLAZGO H-1 (INFO)**: El flag `LIVE_SRI_CANCELLATION_VERIFICATION_PENDING = true` indica que la verificación real del portal SRI por el worker aún no está en producción. Los tests verifican el flujo completo, pero la integración real con el portal SRI necesita confirmación de despliegue del worker.
- **HALLAZGO H-2 (INFO)**: No se modifica el worker SRI ni sus cron jobs — solo se auditan. Cumple con la restricción.

---

## I. Seguridad

### I.1 Autenticación

| Endpoint | Mecanismo | Hallazgo |
|----------|-----------|----------|
| `POST /api/basic/sales/[saleId]/cancel` | `getCurrentUser()` + `getCurrentTenant()` | Sin verificación de rol |
| `GET/POST /api/sri/documents/[documentId]/cancel` | `getCurrentUser()` + `getCurrentTenant()` | Sin verificación de rol |
| `POST /api/internal/sri/cancellations/confirm` | HMAC con `PURCHASE_SYNC_INTERNAL_SECRET` | ✅ Seguro |
| `GET/POST /api/facturacion/credit-notes/` | `requireDashboardSession()` | ✅ |
| `GET /api/basic/sales/[saleId]/journal` | `hasPermission(user, "erp:read")` + accounting access | ✅ Con permisos |

### I.2 Aislamiento multitenant

| Operación | Verificación |
|-----------|-------------|
| `cancelSale()` | `sale.tenantId === tenantId` vía `findFirst` con `tenantId` ✅ |
| `checkCancellationEligibility()` | `sriDocument.tenantId === tenantId` ✅ |
| `requestSriInvoiceCancellation()` | Lock con `tenantId` ✅ |
| `finalizeSriInvoiceCancellation()` | Verifica `request.sriDocument.tenantId !== tenantId` ✅ |
| `createSalesCreditNote()` | `sourceDoc.tenantId === tenantId` ✅ |

### I.3 Concurrencia

| Operación | Protección |
|-----------|-----------|
| `cancelSale()` | `SELECT ... FOR UPDATE` sobre LightweightSale ✅ |
| `addSalePayment()` | `SELECT ... FOR UPDATE` sobre LightweightSale ✅ |
| `requestSriInvoiceCancellation()` | `SELECT ... FOR UPDATE` sobre SriDocument ✅ |
| `finalizeSriInvoiceCancellation()` | Lock SriDocument + LightweightSale + treasury locks ✅ |
| `createSalesCreditNote()` | Sin lock — riesgo de NCs concurrentes para misma factura ⚠️ |

### I.4 Hallazgos de seguridad

- **HALLAZGO I-1 (CRÍTICO)**: Sin verificación de rol/permiso en cancelación de venta ni en anulación SRI. Todo miembro autenticado del tenant puede cancelar ventas y solicitar anulaciones SRI. El endpoint de journal entries SÍ verifica permisos (`erp:read`), lo que demuestra que el patrón existe pero no se aplicó a cancel.
- **HALLAZGO I-2 (IMPORTANTE)**: `createSalesCreditNote()` no tiene protección de concurrencia. Dos requests simultáneos podrían crear dos NCs para la misma factura sin verificar que la suma total no exceda.
- **HALLAZGO I-3 (MEDIO)**: `finalizeSriInvoiceCancellation()` confía en `confirmedByUserId = request.requestedByUserId` sin opción de que el body del callback sobreescriba al actor real. El test verifica que `forged-user` del body es ignorado ✅.

---

## J. Interfaz de usuario

### J.1 Cancelación interna (POS / Sales)

**`SaleDetailActions`** (`components/appsolux/basic/sale-detail-actions.tsx`):
- Botón "Cancelar venta" visible si `canCancel && !sriBlocked`
- SRI bloqueado si `sriDocumentStatus` es `AUTHORIZED`, `SIGNED` o `SENT`
- Si es `AUTHORIZED` y tiene `sriDocumentId`: muestra "Anular factura SRI" separado
- Mensajes informativos cuando SRI está en proceso

**`SalesList`** (`components/appsolux/basic/sales-list.tsx`):
- Integra `SriCancellationModal` compartido
- Muestra estados de cancelación SRI con labels apropiados
- `CancelButton` condicional según estado

### J.2 Anulación SRI

**`SriCancellationModal`** (`components/appsolux/sri/sri-cancellation-modal.tsx`):
- Carga elegibilidad al abrir (GET)
- Muestra deadline, estado de solicitudes previas
- Selector de motivo (error de emisión / operación no realizada)
- Checkbox de confirmación obligatorio
- Protección contra doble envío (`submittingRef`)
- Accesibilidad: `dialog`, `aria-labelledby`, `role="status"`, `role="alert"` ✅

**`SriCancellationAction`**: Componente compartido que solo se muestra si `canRequestSriCancellation()` es true (factura AUTHORIZED sin solicitud bloqueante).

### J.3 Notas de crédito

Búsqueda de facturas → creación de NC → listado de NCs con estados.

### J.4 UI compartida

Según test `sri-cancellation-ui.test.ts`, el modal se usa desde tres pantallas:
1. `components/appsolux/basic/sales-list.tsx`
2. `components/appsolux/basic/sale-detail-actions.tsx`
3. `components/appsolux/billing/billing-documents-list.tsx`

### J.5 Hallazgos de UI

- **HALLAZGO J-1 (MEDIO)**: La cancelación interna ("Cancelar venta") no pide confirmación — un click y se cancela. Debería tener al menos un modal de confirmación, especialmente si no hay forma de revertir una cancelación.
- **HALLAZGO J-2 (BAJO)**: No hay UI para cancelar una solicitud de anulación SRI que esté en `QUEUED` o `RUNNING`. Solo el worker puede cambiar esos estados.

---

## K. Tests existentes

### K.1 Inventario de tests

| Archivo | Tests | Cobertura |
|---------|-------|-----------|
| `lib/core/sri-cancellation.test.ts` | 22 | Deadline, elegibilidad, concurrencia, confirmación, treasury, inventario, contabilidad, rollback, idempotencia, HMAC, tenant isolation |
| `lib/core/sri-cancellation-ui.test.ts` | 6 | Labels, estados, modal compartido, credit notes, botones condicionales |
| `lib/core/pos-checkout.test.ts` | 4 | (checkout, no cancel) |
| `lib/core/sales-sri-stability.test.ts` | 18 | Estabilidad del flujo SRI |
| `lib/core/sales-sri-sync-worker.test.ts` | 39 | Sync worker |
| `components/appsolux/basic/pos-client.test.ts` | 11 | POS client |
| `lib/core/billing-documents.test.ts` | — | Verifica que cancelados aparecen en historial |
| `lib/core/inventory-core.test.ts` | — | Verifica que cancelSale usa SALE_RETURN |

### K.2 Cobertura específica de anulación SRI

Los tests en `sri-cancellation.test.ts` son **muy completos**:
- Deadline timezone Guayaquil con rollover de año ✅
- Elegibilidad: duplicados, consumidor final, status, credenciales, deadline, tenant ✅
- Concurrencia: dos requests crean solo una ✅
- Confirmación verificada vs sin verificar ✅
- Confirmación restaura warehouse original, balances, stock, contabilidad ✅
- Rollback atómico (accounting failure rolls back everything) ✅
- Idempotencia (doble confirmación) ✅
- HMAC, job, worker, tenant checks ✅
- Treasury: bank y card collections, compensación, settled cards fail, advances fail ✅
- Tenant isolation en finalize ✅
- Dos requests distintas para misma factura no duplican reversiones ✅

### K.3 Hallazgos de tests

- **HALLAZGO K-1 (IMPORTANTE)**: No hay tests para `cancelSale()` directamente. La función solo se verifica indirectamente (source code grep en inventory-core.test.ts, state check en billing-documents.test.ts).
- **HALLAZGO K-2 (MEDIO)**: No hay tests para `createSalesCreditNote()` ni para el flujo completo de NC.
- **HALLAZGO K-3 (BAJO)**: No hay test de integración HTTP para el endpoint `POST /api/basic/sales/[saleId]/cancel`.

---

## L. Cumplimiento normativo SRI

### L.1 NAC-DGERCGC25-00000014 (plazo de anulación)

| Requisito | Estado |
|-----------|--------|
| Plazo: día 7 del mes siguiente a la autorización | ✅ `CANCELLATION_DEADLINE_DAY = 7` |
| Cálculo en zona horaria Ecuador (ECT, UTC-5) | ✅ `Intl.DateTimeFormat` con `America/Guayaquil` |
| Inclusión del último milisegundo del día 7 | ✅ `04:59:59.999 UTC` = `23:59:59.999 ECT` |
| Después del plazo: solo nota de crédito | ✅ Mensaje indica "mediante nota de crédito" |

### L.2 NAC-DGERCGC25-00000017 (consumidor final)

| Requisito | Estado |
|-----------|--------|
| Facturas a consumidor final no pueden anularse | ✅ `CONSUMER_FINAL_IDS = {"9999999999999", "9999999999"}` |
| Vigencia desde enero 2026 | ✅ Implementado sin fecha de corte (siempre activo) |

### L.3 Motivos de anulación

Solo se permiten dos motivos validados en el enum SRI:
- `EMISSION_ERROR`: Error de emisión
- `OPERATION_NOT_OCCURRED`: La operación no se realizó

### L.4 Reglas no encontradas

- **No hay regla de 90 días hardcodeada** en el código. ✅
- **No hay regla de día 10 hardcodeada** en el código. ✅
- El único deadline es `CANCELLATION_DEADLINE_DAY = 7`, correcto.

---

## M. Resumen ejecutivo de hallazgos

### Críticos (requieren resolución antes de producción)

| # | Hallazgo | Ubicación |
|---|----------|-----------|
| B-1 | Sin verificación de rol/permiso para cancelar ventas | `app/api/basic/sales/[saleId]/cancel/route.ts` |
| I-1 | Sin verificación de rol/permiso para anular facturas SRI | `app/api/sri/documents/[documentId]/cancel/route.ts` |
| D-1 | NC no revierte inventario, balance ni contabilidad (ni al crear ni al autorizar) | `lib/core/sales-documents.ts` |
| G-1 | Cancelación interna no reversa asientos contables | `lib/core/lightweight-pos.ts:cancelSale()` |

### Importantes (riesgo operacional significativo)

| # | Hallazgo | Ubicación |
|---|----------|-----------|
| B-2 | No se captura motivo ni actor de cancelación interna | `cancelSale()` + route |
| B-3 | Reversión de inventario Core usa default warehouse, no el original | `cancelSale()` línea 1507 |
| B-6 | Venta con factura SRI autorizada puede cancelarse internamente | `cancelSale()` — sin check de SriDocument |
| D-2 | NC no valida que cantidad no exceda original server-side | `createSalesCreditNote()` |
| D-3 | NC no valida suma total acumulada contra factura | `createSalesCreditNote()` |
| E-1 | Duplicación de lógica de reversión de inventario | `cancelSale()` vs `finalizeSriInvoiceCancellation()` |
| I-2 | NC sin protección de concurrencia | `createSalesCreditNote()` |
| K-1 | Sin tests para cancelSale() | — |

### Medios (mejora de calidad y consistencia)

| # | Hallazgo | Ubicación |
|---|----------|-----------|
| B-4 | paymentStatus no se actualiza al cancelar | `cancelSale()` |
| B-5 | Pagos no se eliminan ni marcan al cancelar | `cancelSale()` |
| E-2 | Warehouse inconsistency en cancelación interna | `cancelSale()` |
| E-3 | Movimiento tipo `adjustment` indistinguible de ajustes manuales | `LightweightStockMovementType` enum |
| F-1 | Cierre de caja no se recalcula si venta se cancela después | `CashClosing` |
| F-2 | Asimetría: cancel interno falla con cobros, SRI puede reversar | Diseño |
| G-2 | No toda venta genera asiento automático | Flujo contable |
| C-3 | LIVE_SRI_CANCELLATION_VERIFICATION_PENDING = true | Despliegue |
| J-1 | Cancelación interna sin modal de confirmación | UI |
| K-2 | Sin tests para notas de crédito | — |

### Bajos (mejora cosmética o de auditoría)

| # | Hallazgo | Ubicación |
|---|----------|-----------|
| A-1 | Sin campos canceledAt/cancelReason/canceledByUserId | Prisma schema |
| A-2 | StockMovementType sin tipo dedicado para cancelación | Prisma schema |
| A-3 | Sin vínculo directo SriCancellationRequest ↔ LightweightSale reversal | Prisma schema |
| B-7 | catch {} vacío silencia errores de InventoryMovement | `cancelSale()` |
| B-8 | actorUserId no se pasa en la ruta cancel | route.ts |
| D-4 | NC sin flujo de emisión SRI implementado | `createSalesCreditNote()` |
| D-5 | NC sin saleId vinculado | `createSalesCreditNote()` |
| E-4 | Sin verificación de producto activo al revertir | `cancelSale()` |
| F-3 | Pagos tipo credit no se anulan explícitamente | `cancelSale()` |
| J-2 | Sin UI para cancelar solicitud SRI en QUEUED/RUNNING | UI |
| K-3 | Sin test HTTP para cancel endpoint | — |

### Informativos

| # | Hallazgo |
|---|----------|
| C-1 | Deadline usa CANCELLATION_DEADLINE_DAY = 7 — correcto para NAC-DGERCGC25-00000014 |
| H-1 | LIVE_SRI_CANCELLATION_VERIFICATION_PENDING = true — worker real pendiente de validación |
| H-2 | Workers SRI no modificados — cumple restricción |

---

## Restricciones cumplidas

- ❌ No se modificó ningún archivo de código
- ❌ No se ejecutaron migraciones
- ❌ No se modificaron datos
- ❌ No se crearon commits ni se desplegó
- ❌ No se modificaron workers SRI
- ❌ No se modificaron planes, precios ni Paddle
- ❌ No se inventaron modelos, rutas ni mecanismos
- ❌ No se declaró completa ninguna funcionalidad no comprobada
- ❌ No se asumió existencia de funcionalidad solo por presencia de botón, ruta o modelo
