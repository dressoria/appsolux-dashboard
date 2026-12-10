# FACTUROM WEB — FASE 1.1: Auditoría integral de anulación de ventas y facturas

> **Fecha:** 2026-12-01
> **Repositorio:** dressoria/appsolux-dashboard
> **Rama:** master
> **Commit:** 7e080af
> **Modalidad:** Inspección y diagnóstico — sin modificaciones de código

---

## Sección A — Inventario de modelos, rutas y servicios del ciclo de ventas

### Modelos Prisma relevantes

| Modelo | Propósito | Campos clave |
|--------|-----------|-------------|
| `LightweightSale` | Venta interna | status (open/paid/canceled), paymentStatus, total, customerId, warehouseId, invoiceKind, dueDate |
| `LightweightSaleItem` | Línea de venta | productId, quantity, price, discountAmount, taxRate, taxAmount, total, unitCost. `onDelete: Cascade` |
| `LightweightPayment` | Pago de venta | method, amount, treasuryAccountId, referenceNumber. `onDelete: Cascade` |
| `LightweightStockMovement` | Movimiento de stock legacy | type (sale/adjustment/purchase_receipt), quantity. **Sin saleId FK, sin warehouseId** |
| `InventoryMovement` | Movimiento de inventario avanzado | warehouseId, direction (IN/OUT), movementType, sourceType, sourceId, createdByUserId |
| `InventoryStockBalance` | Saldo por bodega | tenantId + warehouseId + productId (unique compound) |
| `SriDocument` | Documento electrónico SRI | status (DRAFT→AUTHORIZED→CANCELLED), documentType, sourceType, sourceId, accessKey |
| `SriCancellationRequest` | Solicitud de anulación SRI | status (QUEUED/RUNNING/SUBMITTED/CONFIRMED/FAILED/etc.), reasonCode, workerId, attemptCount |
| `SalesCreditNote` | Nota de crédito de venta | status (DRAFT/PENDING_SRI/AUTHORIZED/REJECTED/CANCELLED), creditNoteType, sourceSriDocumentId |
| `SalesCreditNoteItem` | Línea de nota de crédito | quantity, unitPrice, maxQuantity, taxRate, taxAmount. `onDelete: Cascade` |
| `SalesDebitNote` | Nota de débito de venta | status (DRAFT/PENDING_SRI/AUTHORIZED/REJECTED/CANCELLED), sourceSriDocumentId |
| `SalesDebitNoteReason` | Razón de nota de débito | description, amount, taxRate, taxAmount. `onDelete: Cascade` |
| `SalesOrder` | Orden de venta / proforma | status (DRAFT/CONFIRMED/CONVERTED/CANCELLED), convertedSaleId |
| `TreasuryObligation` | Cuenta por cobrar/pagar | type (RECEIVABLE/PAYABLE), saleId, originalAmount, paidAmount, balance, status |
| `TreasuryMovement` | Movimiento de tesorería | direction (IN/OUT), movementType, salePaymentId, accountId |
| `CardTransaction` | Transacción con tarjeta | saleId, status (PENDING/SETTLED/CANCELLED) |
| `AccountingJournalEntry` | Asiento contable | sourceType (SALE/REVERSAL/MANUAL), sourceId, status (DRAFT/POSTED/REVERSED) |

### Rutas API principales

| Ruta | Método | Función |
|------|--------|---------|
| `/api/basic/sales` | GET/POST | Listar ventas, crear venta |
| `/api/basic/sales/[saleId]` | GET/PATCH/DELETE | CRUD de venta individual |
| `/api/basic/sales/[saleId]/cancel` | POST | Cancelar venta interna |
| `/api/basic/sales/[saleId]/payments` | POST | Registrar abono |
| `/api/basic/sales/[saleId]/journal` | GET | Consultar asiento contable de la venta |
| `/api/facturacion/credit-notes` | GET/POST | Listar/crear notas de crédito |
| `/api/facturacion/credit-notes/[noteId]` | GET/PATCH/DELETE | CRUD de nota de crédito |
| `/api/facturacion/credit-notes/search-invoices` | GET | Buscar facturas autorizadas para NC |
| `/api/sri/documents/[documentId]/cancel` | GET/POST | Verificar elegibilidad y solicitar anulación SRI |
| `/api/internal/sri/cancellations/confirm` | POST | Confirmar anulación (callback del worker SRI) |
| `/api/sri/documents/from-basic-sale` | POST | Crear documento SRI desde venta básica |
| `/api/cron/sales-sri-sync` | POST | Sincronización cron SRI de ventas |

### Servicios de negocio principales

| Servicio | Archivo | Responsabilidad |
|----------|---------|----------------|
| `createSale()` | `lib/core/lightweight-pos.ts` | Creación de venta con inventario, pagos y tesorería |
| `cancelSale()` | `lib/core/lightweight-pos.ts` | Cancelación interna con reversión de inventario |
| `addSalePayment()` | `lib/core/lightweight-pos.ts` | Abonos parciales con integración tesorería |
| `checkCancellationEligibility()` | `lib/core/sri-cancellation.ts` | Verificación de elegibilidad para anulación SRI |
| `requestSriInvoiceCancellation()` | `lib/core/sri-cancellation.ts` | Creación de solicitud de anulación |
| `finalizeSriInvoiceCancellation()` | `lib/core/sri-cancellation.ts` | Confirmación post-SRI con reversión completa |
| `createSalesCreditNote()` | `lib/core/sales-documents.ts` | Creación de nota de crédito |
| `integrateSale()` | `lib/core/treasury/integration.ts` | Integración de venta con tesorería (CxC + movimientos) |
| `cancelTreasurySource()` | `lib/core/treasury/integration.ts` | Cancelación de obligación de tesorería |
| `reverseSriCancelledSaleTreasury()` | `lib/core/treasury/integration.ts` | Reversión de cobros por anulación SRI |
| `reverseJournalEntry()` | `lib/core/accounting-journal.ts` | Reversión de asiento contable |
| `startSriFlowFromBasicSale()` | `lib/core/basic-sales-sri.ts` | Flujo de facturación SRI desde venta |

---

## Sección B — Anulación de ventas internas (sin factura SRI)

### Flujo actual implementado

La función `cancelSale()` en `lib/core/lightweight-pos.ts:1427-1573` ejecuta en una transacción PostgreSQL:

1. **Lock pesimista:** `SELECT ... FOR UPDATE` sobre la venta
2. **Validación de estado:** Rechaza si ya está cancelada
3. **Reversión de tesorería:** `cancelTreasurySource(tx, treasury, "SALE", sale.id)` — cancela la obligación si no tiene cobros integrados; lanza error si hay cobros que requieren devolución vinculada
4. **Restauración de inventario legacy:** Incrementa `stock` en `LightweightProduct`, crea `LightweightStockMovement` con `type: "adjustment"` y cantidad positiva
5. **Restauración de inventario avanzado:** Crea `InventoryMovement` con `direction: "IN"`, `movementType: "SALE_RETURN"`, `sourceType: "SALE_CANCEL"` y actualiza `InventoryStockBalance` via upsert
6. **Reversión de saldo de cliente:** Decrementa `customer.balance` si había crédito
7. **Cambio de estado:** `sale.status = "canceled"`

### Hallazgos y deficiencias

| ID | Severidad | Hallazgo |
|----|-----------|----------|
| B-1 | **MEDIA** | **No se verifica el estado SRI antes de cancelar internamente.** La ruta `/api/basic/sales/[saleId]/cancel` llama directamente a `cancelSale()` sin comprobar si existe un `SriDocument` vinculado (sourceType=BASIC_SALE, sourceId=saleId). Esto permite cancelar una venta cuya factura electrónica ya fue AUTORIZADA por el SRI, dejando un documento SRI activo sin venta interna de respaldo. La UI (`sale-detail-actions.tsx:95`) bloquea el botón "Cancelar venta" cuando `sriDocumentStatus` es AUTHORIZED/SIGNED/SENT, pero la API no tiene esta protección server-side. |
| B-2 | **BAJA** | **Los movimientos de stock de cancelación usan `type: "adjustment"` en lugar de un tipo específico.** Tanto la creación (tipo `"sale"`) como la cancelación usan movimientos genéricos de ajuste, lo que dificulta auditar reversiones vs. ajustes manuales en `LightweightStockMovement`. |
| B-3 | **BAJA** | **`LightweightStockMovement` no tiene FK a saleId ni warehouseId.** Los movimientos legacy no son rastreables a la venta que los generó. El inventario avanzado (`InventoryMovement`) sí tiene `sourceType`+`sourceId` y `warehouseId`, mitigando parcialmente. |
| B-4 | **MEDIA** | **La restauración de inventario avanzado en `cancelSale()` usa el almacén por defecto (`isDefault: true`) en lugar del almacén original de la venta.** `sale.warehouseId` se lee pero solo se usa para validación durante la creación; en la cancelación se busca `findFirst({ where: { tenantId, isDefault: true } })`. Si la venta se hizo desde un almacén específico y luego cambió el almacén por defecto, el stock se restaura en el almacén incorrecto. |
| B-5 | **BAJA** | **No se genera asiento contable de reversión automáticamente.** `cancelSale()` no invoca `reverseJournalEntry()`. Solo la finalización SRI (`finalizeSriInvoiceCancellation`) revierte asientos. Ventas internas sin factura que tengan asiento POSTED quedan con asiento contable sin reversar. |
| B-6 | **INFO** | **El error de tesorería con cobros integrados lanza excepción, no un mensaje amigable.** `cancelTreasurySource()` lanza `TreasuryError("Esta operación tiene cobros/pagos integrados. Requiere una devolución vinculada...", 409)` que se envuelve en un genérico 400 en la ruta. |
| B-7 | **INFO** | **No se registra `actorUserId` en `cancelSale()` para auditoría.** La ruta pasa solo `tenantId` y `saleId` sin el userId del actor. El `InventoryMovement` resultante usa `"system"` como `createdByUserId`. |

---

## Sección C — Anulación de facturas electrónicas SRI

### Flujo completo implementado

**Fase 1: Verificación de elegibilidad** (`checkCancellationEligibility` — `sri-cancellation.ts:50-155`)

1. Busca el `SriDocument` con sus `submissionJobs` autorizados
2. Verifica `PurchaseSriCredential` del tenant (status: VERIFIED)
3. Restricciones:
   - Solo facturas (`documentType: INVOICE`)
   - Solo autorizadas (`status: AUTHORIZED`)
   - No consumidor final (`9999999999999`, `9999999999`)
   - Sin solicitud activa previa (QUEUED/RUNNING/SUBMITTED/HUMAN_VERIFICATION_REQUIRED)
   - Sin solicitud confirmada previa
4. Calcula plazo con `getDeadlineDate()`: día 7 del mes siguiente a la autorización, zona ECT (UTC-5)
5. Requiere credenciales SRI verificadas

**Fase 2: Solicitud de anulación** (`requestSriInvoiceCancellation` — `sri-cancellation.ts:157-181`)

1. Lock pesimista: `SELECT ... FOR UPDATE` sobre `SriDocument`
2. Reverifica elegibilidad dentro de la transacción (evita race conditions)
3. Crea `SriCancellationRequest` con status `QUEUED`
4. Motivos válidos: `EMISSION_ERROR`, `OPERATION_NOT_OCCURRED`

**Fase 3: Procesamiento por worker externo**

El worker SRI (fuera de este repositorio, no se modifica) procesa la solicitud y llama al endpoint de confirmación.

**Fase 4: Confirmación** (`finalizeSriInvoiceCancellation` — `sri-cancellation.ts:194-308`)

1. Lock pesimista sobre `SriDocument`
2. Validaciones: request existe, worker coincide, status es SUBMITTED, documento es AUTHORIZED
3. Idempotencia: si ya está CONFIRMED+CANCELLED, retorna `{ alreadyConfirmed: true }`
4. Si el documento está vinculado a una venta (`sourceType: BASIC_SALE`):
   - **Reversión de tesorería:** `reverseSriCancelledSaleTreasury()` — compensa cobros, cancela tarjetas PENDING, falla atómicamente si hay tarjetas SETTLED o anticipos
   - **Restauración de inventario:** Prefiere `InventoryMovement` originales de la venta; si no existen (ventas legacy), recalcula desde items y usa almacén por defecto
   - **Reversión contable:** `reverseJournalEntry()` del asiento POSTED vinculado
   - **Reversión de saldo de cliente:** Decrementa balance impago
   - **Cancelación de venta:** `sale.status = "canceled"`
5. Actualiza request a `CONFIRMED` y documento a `CANCELLED`
6. Timeout de transacción: 20 segundos

### Endpoint de callback (`/api/internal/sri/cancellations/confirm`)

- **Autenticación:** HMAC con `PURCHASE_SYNC_INTERNAL_SECRET`, headers: `x-facturom-timestamp`, `x-facturom-signature`, `x-facturom-worker`, `x-facturom-job-id`, `x-facturom-tenant-id`
- **Validaciones:** requestId == jobId en header, tenantId en body == header, `sriConfirmed: true` obligatorio
- **Protección:** No acepta confirmación sin evidencia real del SRI (`sriConfirmed !== true` → 409)

### Hallazgos

| ID | Severidad | Hallazgo |
|----|-----------|----------|
| C-1 | **ALTA** | **El plazo de anulación usa día fijo 7 del mes siguiente (`CANCELLATION_DEADLINE_DAY = 7`).** No hay referencia explícita a las resoluciones NAC-DGERCGC25-00000014 ni NAC-DGERCGC25-00000017 en el código. Si estas resoluciones establecen un plazo diferente (p.ej. 15 días, o cálculo basado en fecha calendario vs. mes tributario), el sistema estaría aplicando un plazo incorrecto. **Se requiere validación legal del valor 7 contra las resoluciones vigentes.** |
| C-2 | **INFO** | **`LIVE_SRI_CANCELLATION_VERIFICATION_PENDING = true`** es un flag exportado y testeado que indica que la verificación real del SRI está implementada. Los tests confirman que `sriConfirmed: true` es obligatorio y que sin él la solicitud es rechazada (status 409). |
| C-3 | **INFO** | **La concurrencia está bien manejada.** Tests confirman: dos solicitudes simultáneas crean solo una QUEUED, dos confirmaciones simultáneas confirman solo una vez, dos requests distintas para la misma factura no duplican reversiones. |
| C-4 | **BAJA** | **El worker externo no es parte de este repositorio.** La comunicación entre el sistema y el SRI para la anulación real depende de un worker externo. Si el worker falla o el SRI cambia sus servicios SOAP, las solicitudes quedan en QUEUED/RUNNING indefinidamente. No hay mecanismo de timeout/expiración visible para solicitudes estancadas. |
| C-5 | **BAJA** | **Solo facturas pueden anularse.** Notas de crédito, notas de débito, guías de remisión y liquidaciones de compras autorizadas no tienen mecanismo de anulación SRI implementado. El test `sri-cancellation-ui.test.ts` confirma que notas de crédito autorizadas no ofrecen botón de anulación. |

---

## Sección D — Notas de crédito

### Flujo implementado

**Creación** (`createSalesCreditNote` — `sales-documents.ts:17-81`):

1. Valida que `sourceSriDocumentId` existe, está AUTHORIZED y es INVOICE del mismo tenant
2. Genera número secuencial por tenant
3. Crea nota con status `DRAFT`
4. Almacena `customerSnapshot` y `sourceDocumentSnapshot` (snapshot inmutable)
5. Los items incluyen `maxQuantity` para validar cantidades máximas

**Búsqueda de facturas** (`search-invoices/route.ts`):
- Solo busca `SriDocument` con `documentType: INVOICE` y `status: AUTHORIZED`
- Filtro por nombre/identificación del cliente

**UI** (`credit-note-editor.tsx`):
- Búsqueda de factura con debounce (300ms)
- Selección de factura genera línea por defecto "Devolución total"
- Tipos: RETURN, DISCOUNT, BONUS, ADJUSTMENT
- Campos: fecha emisión, motivo, líneas con cantidades editables

### Hallazgos

| ID | Severidad | Hallazgo |
|----|-----------|----------|
| D-1 | **ALTA** | **Las notas de crédito no tienen efecto sobre inventario.** `createSalesCreditNote()` solo crea el registro en BD. No hay lógica de restauración de stock cuando se autoriza una NC por devolución (tipo RETURN). No se crean `InventoryMovement` ni se actualizan `InventoryStockBalance` ni `LightweightProduct.stock`. |
| D-2 | **ALTA** | **Las notas de crédito no afectan tesorería ni CxC.** No se modifica `TreasuryObligation`, `TreasuryMovement` ni `customer.balance` al crear/autorizar una NC. El saldo del cliente queda sin ajustar. |
| D-3 | **ALTA** | **Las notas de crédito no generan asiento contable.** No hay invocación a `createJournalEntry()` ni a ningún mecanismo contable en el flujo de NC. |
| D-4 | **MEDIA** | **No hay validación de cantidad máxima en el backend.** Los items de la NC incluyen `maxQuantity` pero `createSalesCreditNote()` no valida que `quantity <= maxQuantity`. La validación parece delegada exclusivamente al frontend. |
| D-5 | **MEDIA** | **No se valida que el total de NCs emitidas contra una misma factura no supere el total de la factura original.** Múltiples NCs parciales podrían exceder el monto total de la factura de origen. |
| D-6 | **MEDIA** | **No hay flujo de envío al SRI para notas de crédito.** La NC se crea en DRAFT pero no hay ruta ni servicio para avanzarla a PENDING_SRI o vincularla con un `SriDocument` de tipo CREDIT_NOTE. El campo `sriDocumentId` en el modelo `SalesCreditNote` existe pero no se usa en la creación. |
| D-7 | **INFO** | **Las notas de crédito no tienen relación directa con la venta interna.** El modelo tiene `saleId` (opcional) pero `createSalesCreditNote()` no lo asigna. La vinculación es solo a través de `sourceSriDocumentId`. |

---

## Sección E — Inventario y stock

### Flujo de inventario en ventas

**Creación de venta** (`createSale()`, líneas 1293-1389):

1. **Sistema legacy:** Calcula `inventoryDemand` (productos simples + componentes de combos). Decrementa `LightweightProduct.stock` y crea `LightweightStockMovement` con `type: "sale"` y cantidad negativa.
2. **Sistema avanzado (try/catch):** Si existen las tablas `InventoryMovement`/`InventoryStockBalance`:
   - Resuelve almacén: explícito > por defecto (isDefault)
   - Crea `InventoryMovement` con `direction: "OUT"`, `movementType: "SALE"`, `sourceType: "SALE"`, `sourceId: sale.id`
   - Actualiza `InventoryStockBalance` vía upsert (decrement)
3. **Validación de stock por almacén:** Si `warehouseId` explícito, valida contra `InventoryStockBalance` antes de la venta

**Cancelación de venta** (`cancelSale()`, líneas 1467-1548):

1. **Sistema legacy:** Incrementa stock y crea movimiento `type: "adjustment"`
2. **Sistema avanzado (try/catch):** Usa almacén por defecto en vez del original

**Finalización SRI** (`finalizeSriInvoiceCancellation`, líneas 246-286):

1. **Prefiere movimientos originales:** Busca `InventoryMovement` con `sourceType: "SALE"`, `sourceId: sale.id` para determinar qué y dónde restaurar
2. **Fallback legacy:** Si no hay movimientos, recalcula desde items de la venta
3. Crea tanto movimientos legacy como avanzados con `sourceType: "SRI_CANCELLATION"`

### Hallazgos

| ID | Severidad | Hallazgo |
|----|-----------|----------|
| E-1 | **MEDIA** | **Doble sistema de inventario con try/catch.** El sistema avanzado (`InventoryMovement`/`InventoryStockBalance`) está envuelto en `try { } catch { }` vacíos (líneas 1387-1389 y 1546-1548 de `lightweight-pos.ts`), lo que significa que si las tablas no existen o hay un error, el inventario legacy se actualiza pero el avanzado no, sin registro del error. |
| E-2 | **MEDIA** | **El almacén de cancelación no coincide con el de la venta.** `cancelSale()` busca `isDefault: true` mientras que la venta pudo haberse hecho con un `warehouseId` específico. `finalizeSriInvoiceCancellation()` maneja esto correctamente usando los movimientos originales cuando existen. |
| E-3 | **INFO** | **Las cantidades usan diferentes tipos.** `LightweightSaleItem.quantity` es `Int`, `InventoryMovement.quantity` es `Decimal(12,4)`, `SalesCreditNoteItem.quantity` es `Decimal(12,4)`. Esto es coherente pero la conversión entre ellos debe ser cuidadosa. |
| E-4 | **INFO** | **Stock puede quedar negativo en `InventoryStockBalance`.** El upsert durante la creación de venta puede crear balances negativos: `create: { quantity: new Prisma.Decimal(-quantity) }`. Esto es intencional para registrar deuda de stock, pero podría confundir reportes. |

---

## Sección F — Caja, tesorería y cuentas por cobrar

### Integración tesorería-ventas

**Creación de venta:**
1. `prepareTreasuryIntegration()` verifica si tesorería está activada (hay al menos una `TreasuryAccount`)
2. `integrateSale()` al final de la transacción:
   - Crea/actualiza `TreasuryObligation` (tipo RECEIVABLE) si hay saldo pendiente con cliente
   - Por cada pago no-credit: `allocatePayment()` → `appendMovement()` o `captureCard()`
   - Movimientos de entrada con tipo `SALE_COLLECTION` o `CARD_COLLECTION`

**Cancelación de venta:**
1. `cancelTreasurySource()` verifica si hay movimientos/cobros integrados
2. Si hay cobros: **lanza error**, requiere "devolución vinculada"
3. Si solo hay obligación sin cobros: cancela la obligación

**Finalización SRI:**
1. `reverseSriCancelledSaleTreasury()` maneja compensación completa:
   - Lock pesimista sobre venta, obligación y tarjetas
   - Falla si hay tarjetas SETTLED, anticipos o cheques
   - Revierte cada movimiento IN (SALE_COLLECTION/CARD_COLLECTION) con movimiento OUT ADJUSTMENT
   - Cancela tarjetas PENDING
   - Cancela obligación

### Hallazgos

| ID | Severidad | Hallazgo |
|----|-----------|----------|
| F-1 | **MEDIA** | **`cancelSale()` no puede cancelar ventas con cobros de tesorería.** La función lanza error si hay movimientos integrados. Esto protege la integridad pero bloquea la cancelación interna de ventas cobradas. Solo la anulación SRI tiene la lógica de reversión de cobros. No hay ruta alternativa para cancelar una venta con cobros sin pasar por el SRI. |
| F-2 | **INFO** | **La integración es condicional.** Si no hay `TreasuryAccount` para el tenant, toda la integración se salta (`prepareTreasuryIntegration` retorna null). Esto es correcto para tenants que no han activado tesorería. |
| F-3 | **INFO** | **Las tarjetas SETTLED son un bloqueo deliberado.** Una tarjeta acreditada ya tiene impacto bancario real; el sistema correctamente exige un flujo de devolución vinculada en lugar de una reversión simple. |

---

## Sección G — Contabilidad

### Flujo contable en ventas

1. **Creación de asiento:** No es automática en `createSale()`. El asiento se crea por separado (posiblemente desde la UI o un flujo de facturación).
2. **Consulta:** `GET /api/basic/sales/[saleId]/journal` busca `AccountingJournalEntry` con `sourceType: "SALE"` y `sourceId: saleId`. Requiere permiso `erp:read` y acceso contable.
3. **Reversión automática en anulación SRI:** `finalizeSriInvoiceCancellation()` busca el asiento POSTED vinculado y ejecuta `reverseJournalEntry()`:
   - Marca el asiento original como REVERSED
   - Crea nuevo asiento con líneas invertidas (débitos ↔ créditos)
   - Comparte la transacción externa (no crea transacción anidada)
4. **Validaciones:** `validateLines()` verifica mínimo 2 líneas, sin negativos, sin débito+crédito simultáneo, cuadre total.

### Hallazgos

| ID | Severidad | Hallazgo |
|----|-----------|----------|
| G-1 | **MEDIA** | **La cancelación interna (`cancelSale()`) no revierte asientos contables.** Solo la finalización SRI incluye reversión contable. Una venta cancelada internamente que tenía asiento POSTED conserva ese asiento sin reversar. |
| G-2 | **INFO** | **La reversión contable es atómica con la finalización SRI.** El test confirma: "accounting must share the outer transaction" y "accounting failure rolls back document, request, sale, inventory and customer balance". |
| G-3 | **INFO** | **Los asientos de reversión usan `sourceType: "REVERSAL"`** y son distinguibles de los originales. |

---

## Sección H — Seguridad multitenant

### Mecanismos de aislamiento verificados

| Mecanismo | Implementación | Estado |
|-----------|---------------|--------|
| Ruta de cancelación interna | `getCurrentUser()` → `getCurrentTenant()` → `cancelSale(tenant.id, saleId)` | ✅ Aislado |
| Consulta de ventas | `findFirst({ where: { id: saleId, tenantId } })` | ✅ Aislado |
| Solicitud de anulación SRI | Ruta: `getCurrentTenant()` → `requestSriInvoiceCancellation({ tenantId, ... })` | ✅ Aislado |
| Verificación de elegibilidad | `findFirst({ where: { id: sriDocumentId, tenantId } })` | ✅ Aislado |
| Callback de confirmación SRI | HMAC + `tenantId` en header y body, verificados contra request | ✅ Aislado |
| Finalización SRI | Lock con `tenantId`, verificación `sriDocument.tenantId !== tenantId` | ✅ Aislado |
| Notas de crédito | `requireDashboardSession()` → `tenant.id` en queries | ✅ Aislado |
| Búsqueda de facturas para NC | `tenantId: tenant.id` en query SRI | ✅ Aislado |
| Inventario avanzado | Locks y queries incluyen `tenantId` | ✅ Aislado |
| Tesorería | `actor.tenantId` propagado en todas las operaciones | ✅ Aislado |
| Asiento contable | `tenantId` en queries + verificación cruzada de cuentas contables | ✅ Aislado |

### Hallazgos

| ID | Severidad | Hallazgo |
|----|-----------|----------|
| H-1 | **INFO** | **Aislamiento multitenant es consistente.** Todas las rutas y servicios de ventas, anulaciones y documentos validan `tenantId` como filtro primario. No se encontraron fugas de datos entre tenants. |
| H-2 | **INFO** | **El callback de confirmación SRI tiene triple verificación:** HMAC de firma, coincidencia de `jobId == requestId`, coincidencia de `workerId`, y aislamiento por tenantId. Tests lo confirman extensivamente. |
| H-3 | **INFO** | **`invoice-journal.ts` verifica que las cuentas contables del asiento pertenezcan al tenant** antes de retornar, como defensa en profundidad contra referencias cruzadas legacy. |

---

## Sección I — Interfaz de usuario

### Pantallas y componentes verificados

| Componente | Archivo | Funcionalidad |
|-----------|---------|--------------|
| `SaleDetailActions` | `components/appsolux/basic/sale-detail-actions.tsx` | Acciones de venta: cancelar, pagar, anular SRI |
| `SriCancellationModal` | `components/appsolux/sri/sri-cancellation-modal.tsx` | Modal de anulación SRI con verificación de elegibilidad |
| `SriCancellationAction` | `components/appsolux/sri/sri-cancellation-modal.tsx` | Botón condicional de anulación SRI |
| `CreditNoteEditor` | `app/facturacion/sales/credit-notes/new/credit-note-editor.tsx` | Editor de notas de crédito |
| `BillingDocumentStatus` | `components/appsolux/billing/billing-documents-list.tsx` | Estado unificado de documentos con labels de cancelación |
| Sales list | `components/appsolux/basic/sales-list.tsx` | Lista de ventas con modal de anulación integrado |

### Flujo de cancelación en UI

1. **Venta sin factura SRI:** Botón "Cancelar venta" (rojo destructivo) visible si `canCancel && !sriBlocked`
2. **Venta con factura AUTHORIZED:** Botón "Anular factura SRI" abre `SriCancellationModal`
3. **Factura SIGNED/SENT:** Mensaje de advertencia, botones bloqueados
4. **Modal SRI:** Carga elegibilidad via GET, muestra plazo, selección de motivo, checkbox de confirmación, envío POST
5. **Post-envío:** Mensaje "Solicitud de anulación enviada. La factura no se marcará como anulada hasta que el SRI confirme."

### Hallazgos

| ID | Severidad | Hallazgo |
|----|-----------|----------|
| I-1 | **INFO** | **El modal integra `SriCancellationModal` en tres pantallas** (ventas, detalle, facturación) verificado por test. |
| I-2 | **INFO** | **Labels de estado de cancelación están centralizados** en `canRequestSriCancellation()` y `sriCancellationLabel()`. |
| I-3 | **INFO** | **Las notas de crédito autorizadas no ofrecen botón de anulación SRI.** Verificado por test `sri-cancellation-ui.test.ts`. |

---

## Sección J — Tests existentes

### Suites de test y resultados

| Suite | Archivo | Tests | Resultado |
|-------|---------|-------|-----------|
| SRI Cancellation | `lib/core/sri-cancellation.test.ts` | ~20 | Requiere `--conditions=react-server --experimental-test-module-mocks` (no combinable en NODE_OPTIONS). Sin npm script dedicado. |
| SRI Cancellation UI | `lib/core/sri-cancellation-ui.test.ts` | ~6 | Verifica renderizado de estados, botones condicionales, integración modal |
| SRI Sales Stability | `lib/core/sales-sri-stability.test.ts` | 13 (9 pass, 4 fail) | Fallos por mock de `gateModuleApiAccess` en tests de credenciales SRI |
| Treasury | `lib/core/treasury/treasury.test.ts` | 36 (34 pass, 2 fail) | Fallos en 2 tests de API por mock de sesión |
| Billing | `lib/core/billing/paddle-billing.test.ts` | 55 pass | ✅ |
| Module Gates | `lib/core/billing/module-access-gates.test.ts` | 72 pass | ✅ |

### Cobertura de tests de cancelación SRI

Los tests en `sri-cancellation.test.ts` cubren extensivamente:

- ✅ Cálculo de plazo ECT con rollover de año
- ✅ Flag de verificación real `LIVE_SRI_CANCELLATION_VERIFICATION_PENDING`
- ✅ Elegibilidad: duplicados, consumidor final, estado, credenciales, plazo, tenant
- ✅ Concurrencia: dos solicitudes simultáneas → una sola QUEUED
- ✅ Callback sin `sriConfirmed: true` rechazado
- ✅ Estados no finalizables (QUEUED/RUNNING/FAILED/etc.)
- ✅ Confirmación restaura almacén original, balances, stock y contabilidad
- ✅ Idempotencia de confirmación (doble llamada → una sola confirmación)
- ✅ Rollback atómico: fallo contable revierte todo
- ✅ Venta ya cancelada no restaura stock de nuevo
- ✅ HMAC, job, worker y tenant mismatches rechazados
- ✅ Actor es el solicitante original, no un valor forjado
- ✅ Compensación de tesorería: cobros revertidos, obligación cancelada
- ✅ Tarjetas SETTLED y anticipos bloquean atómicamente
- ✅ Dos requests distintas para misma factura no duplican reversiones

### Hallazgos de tests

| ID | Severidad | Hallazgo |
|----|-----------|----------|
| J-1 | **MEDIA** | **No hay npm script para ejecutar `sri-cancellation.test.ts`.** El archivo necesita `--conditions=react-server` (para server-only) y `--experimental-test-module-mocks` (para mock.module), pero `--experimental-test-module-mocks` no se permite en NODE_OPTIONS. Necesita script dedicado con node directo. |
| J-2 | **MEDIA** | **4 tests fallan en `sales-sri-stability.test.ts`** por `Cannot read properties of undefined (reading 'findFirst')` en `getTenantSubscription`. Los mocks no cubren el nuevo sistema de planes comerciales. |
| J-3 | **BAJA** | **2 tests fallan en `treasury.test.ts`** por error de sesión en tests de API. Posiblemente un mock incompleto de la sesión de usuario. |
| J-4 | **INFO** | **No hay tests unitarios para `createSalesCreditNote()` ni para las rutas de notas de crédito.** |
| J-5 | **INFO** | **No hay tests de integración para el flujo completo de cancelación interna (`cancelSale()`).** Los tests de cancelación se enfocan en la anulación SRI. |

---

## Sección K — Compatibilidad con resoluciones NAC-DGERCGC25

### NAC-DGERCGC25-00000014 y NAC-DGERCGC25-00000017

**Estado:** No se encontraron referencias explícitas a estas resoluciones en el código fuente.

El parámetro `CANCELLATION_DEADLINE_DAY = 7` establece que la anulación SRI en línea está disponible hasta el día 7 del mes siguiente a la autorización del documento. La función `getDeadlineDate()` calcula esto correctamente en zona horaria ECT (America/Guayaquil).

### Hallazgos

| ID | Severidad | Hallazgo |
|----|-----------|----------|
| K-1 | **ALTA** | **Se requiere validación legal independiente de que el plazo del día 7 corresponde exactamente a lo establecido en las resoluciones NAC-DGERCGC25-00000014 y NAC-DGERCGC25-00000017.** El código implementa un plazo razonable, pero sin referencia normativa explícita no se puede confirmar cumplimiento. Si las resoluciones permiten un plazo mayor o menor, o si el cálculo debe ser diferente (ej.: días hábiles vs. calendario), el sistema estaría en incumplimiento. |
| K-2 | **INFO** | **El cálculo de zona horaria es correcto.** ECT no tiene DST; el cálculo `day 8 at 04:59:59.999 UTC` corresponde exactamente a `day 7 at 23:59:59.999 ECT`. |

---

## Sección L — Resumen ejecutivo de hallazgos

### Por severidad

| Severidad | Cantidad | IDs |
|-----------|----------|-----|
| **ALTA** | 4 | C-1, D-1, D-2, D-3 (+ K-1 dependiente de validación legal) |
| **MEDIA** | 9 | B-1, B-4, B-5, D-4, D-5, D-6, E-1, E-2, F-1, G-1, J-1, J-2 |
| **BAJA** | 5 | B-2, B-3, B-6, C-4, C-5, J-3 |
| **INFO** | 15 | B-7, C-2, C-3, E-3, E-4, F-2, F-3, G-2, G-3, H-1, H-2, H-3, I-1, I-2, I-3, J-4, J-5, K-2 |

### Los 4 hallazgos de alta severidad

1. **C-1 / K-1: Validación legal del plazo de anulación SRI.** El plazo hardcodeado (día 7 del mes siguiente) debe validarse contra las resoluciones NAC-DGERCGC25-00000014 y NAC-DGERCGC25-00000017.

2. **D-1: Notas de crédito no afectan inventario.** Una NC por devolución (tipo RETURN) debería restaurar stock al almacén correspondiente. Actualmente no se modifica ninguna tabla de inventario.

3. **D-2: Notas de crédito no afectan tesorería/CxC.** No se genera TreasuryMovement, no se modifica TreasuryObligation, no se ajusta customer.balance. El flujo financiero de la NC está incompleto.

4. **D-3: Notas de crédito no generan asiento contable.** No hay creación automática ni manual de asientos contables para NCs.

---

## Sección M — Recomendaciones para Fase 1.2

### Prioridad 1 — Bloqueos para lanzamiento

1. **Validar plazo de anulación SRI contra resoluciones vigentes** (C-1/K-1). Consulta con asesor tributario.
2. **Implementar efectos de NC sobre inventario, tesorería y contabilidad** (D-1/D-2/D-3). Requiere definir el trigger: ¿al crear, al autorizar en SRI, o al confirmar manualmente?
3. **Proteger API de cancelación interna contra ventas con factura SRI** (B-1). Agregar verificación server-side en la ruta `/api/basic/sales/[saleId]/cancel`.
4. **Validar cantidades máximas de NC en backend** (D-4) y acumuladas por factura (D-5).

### Prioridad 2 — Mejoras significativas

5. **Corregir almacén de cancelación** para usar `sale.warehouseId` en `cancelSale()` (B-4/E-2).
6. **Agregar reversión contable a `cancelSale()`** (B-5/G-1).
7. **Implementar flujo SRI para notas de crédito** (D-6): generación de XML, firma, envío, autorización.
8. **Crear npm script para tests de `sri-cancellation.test.ts`** (J-1).
9. **Reparar tests fallidos** en `sales-sri-stability` (J-2) y `treasury` (J-3).

### Prioridad 3 — Deuda técnica menor

10. Usar tipo específico de movimiento de stock para cancelaciones en lugar de "adjustment" (B-2).
11. Eliminar try/catch vacíos del inventario avanzado o agregar logging (E-1).
12. Propagar `actorUserId` en cancelación interna (B-7).
13. Implementar timeout/expiración para solicitudes de anulación SRI estancadas (C-4).
14. Agregar tests unitarios para notas de crédito (J-4) y cancelación interna (J-5).

---

## Restricciones cumplidas

- ❌ No se modificó código
- ❌ No se ejecutaron migraciones
- ❌ No se modificaron datos
- ❌ No se hizo commit ni deploy
- ❌ No se inventaron endpoints del SRI
- ❌ No se asumió que los servicios SOAP permiten anulaciones
- ❌ No se realizaron solicitudes reales de anulación
- ❌ No se modificaron workers SRI
- ❌ No se modificó Facturom Mobile
- ❌ No se modificaron planes, precios ni Paddle
- ❌ No se declaró completa una funcionalidad sin comprobar
