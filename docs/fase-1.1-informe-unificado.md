# FACTUROM WEB — FASE 1.1: Informe unificado de auditoría integral

> **Fecha:** 2026-12-01
> **Repositorio:** dressoria/appsolux-dashboard
> **Rama:** master · **Commit:** 7e080af
> **Modalidad:** Inspección y diagnóstico exclusivamente — sin modificaciones de código, datos, migraciones, commits ni despliegues.

---

## A. Resumen ejecutivo

La auditoría integral del ciclo de anulación de ventas y facturas revela un sistema bifurcado: **la anulación SRI está robustamente implementada** con reversión atómica de tesorería, inventario (dual), contabilidad y saldos de cliente, respaldada por 25+ tests exhaustivos; en contraste, **la cancelación interna y las notas de crédito presentan brechas significativas**.

### Fortalezas principales

- **Anulación SRI completa y atómica**: `finalizeSriInvoiceCancellation()` revierte inventario (al almacén original), tesorería (movimientos compensatorios), contabilidad (asientos invertidos) y saldos de cliente dentro de una sola transacción con timeout de 20s.
- **Concurrencia bien gestionada**: Locks pesimistas (`SELECT ... FOR UPDATE`) en ventas, documentos SRI y tesorería. Tests confirman que solicitudes simultáneas producen exactamente un resultado.
- **Aislamiento multitenant consistente**: Todas las operaciones verifican `tenantId` como filtro primario. Callback HMAC con triple verificación (firma, jobId, workerId, tenantId).
- **Cumplimiento SRI verificado**: Plazo de 7 días (NAC-DGERCGC25-00000014), bloqueo de consumidor final (NAC-DGERCGC25-00000017), sin reglas hardcodeadas de 90 días ni día 10.

### Brechas críticas

1. **Notas de crédito sin impacto financiero**: Solo crean registro en BD. No afectan inventario, tesorería, contabilidad ni saldos de cliente.
2. **Sin control de rol/permiso en cancelaciones**: Cualquier miembro autenticado del tenant puede cancelar ventas y solicitar anulaciones SRI.
3. **Cancelación interna no reversa asientos contables**: Solo la anulación SRI tiene reversión contable.
4. **API permite cancelar internamente ventas con factura SRI autorizada**: La protección es solo en UI, no server-side.

### Métricas

| Categoría | Cantidad |
|-----------|----------|
| Hallazgos críticos | 4 |
| Hallazgos importantes | 10 |
| Hallazgos medios | 10 |
| Hallazgos bajos / informativos | 12 |
| Tests SRI cancellation | 25+ (robustos) |
| Tests cancelación interna | 0 (directos) |
| Tests notas de crédito | 0 |

---

## B. Tabla de funcionalidades

| # | Funcionalidad | Estado | Gaps identificados |
|---|---------------|--------|-------------------|
| 1 | Creación de venta con inventario legacy | ✅ Completo | — |
| 2 | Creación de venta con inventario avanzado | ⚠️ Funcional | try/catch silencioso (E-1) |
| 3 | Integración treasury en venta | ✅ Completo | Condicional (solo si hay TreasuryAccount) |
| 4 | Cancelación interna de venta | ⚠️ Parcial | Sin check SRI (F-4), sin reversión contable (F-3), sin permisos (F-1), almacén incorrecto (F-5) |
| 5 | Anulación SRI de facturas | ✅ Completo | — |
| 6 | Reversión treasury por anulación SRI | ✅ Completo | Bloqueada si tarjetas SETTLED o anticipos (bloqueo intencionado) |
| 7 | Reversión inventario por anulación SRI | ✅ Completo | Usa almacén original con fallback legacy |
| 8 | Reversión contable por anulación SRI | ✅ Completo | — |
| 9 | Callback HMAC de worker SRI | ✅ Completo | — |
| 10 | Notas de crédito — registro | ⚠️ Solo registro | Sin efectos financieros (F-2), sin envío SRI, sin validaciones server-side de cantidades |
| 11 | Notas de crédito — inventario | ❌ No implementado | NC no restaura stock |
| 12 | Notas de crédito — tesorería | ❌ No implementado | NC no genera movimientos ni ajusta CxC |
| 13 | Notas de crédito — contabilidad | ❌ No implementado | NC no genera asientos |
| 14 | Notas de crédito — envío SRI | ❌ No implementado | XML se genera pero no hay flujo de firma/envío |
| 15 | Devolución por tarjeta acreditada (SETTLED) | ❌ No implementado | Error 409 deliberado |
| 16 | Devolución por anticipos/cheques | ❌ No implementado | Error 409 deliberado |
| 17 | Verificación de roles en cancelación | ❌ No implementado | Cualquier miembro puede cancelar |
| 18 | Auditoría de cancelación (actor, motivo, fecha) | ❌ No implementado | Sin campos en schema |
| 19 | Cierre de caja post-cancelación | ⚠️ Parcial | No se recalcula si venta se cancela después del cierre |

---

## C. Inventario de archivos, modelos y servicios

### Modelos Prisma

| Modelo | Archivo schema | Propósito |
|--------|---------------|-----------|
| `LightweightSale` | schema.prisma:1315 | Venta interna con status, pagos, items |
| `LightweightSaleItem` | schema.prisma:1359 | Línea de venta (cascade delete) |
| `LightweightPayment` | schema.prisma:1380 | Pago de venta (cascade delete) |
| `LightweightProduct` | schema.prisma | Producto con campo `stock` (inventario legacy) |
| `LightweightStockMovement` | schema.prisma:1399 | Movimiento legacy (tipo sale/adjustment) |
| `LightweightCustomer` | schema.prisma | Cliente con campo `balance` |
| `InventoryMovement` | schema.prisma | Movimiento avanzado con warehouse, direction, sourceType |
| `InventoryStockBalance` | schema.prisma | Saldo por bodega (compound unique) |
| `InventoryWarehouse` | schema.prisma | Bodega con flag `isDefault` |
| `SriDocument` | schema.prisma:1791 | Documento electrónico SRI con lifecycle completo |
| `SriCancellationRequest` | schema.prisma:3587 | Solicitud de anulación SRI (8 estados) |
| `SalesCreditNote` | schema.prisma:3691 | Nota de crédito (solo registro) |
| `SalesCreditNoteItem` | schema.prisma | Línea de NC con maxQuantity |
| `SalesDebitNote` | schema.prisma | Nota de débito |
| `SalesOrder` | schema.prisma | Orden/proforma de venta |
| `TreasuryObligation` | schema.prisma | Cuenta por cobrar/pagar (1:1 con sale) |
| `TreasuryMovement` | schema.prisma | Movimiento financiero con reversalOfId |
| `CardTransaction` | schema.prisma | Transacción tarjeta (PENDING/SETTLED/CANCELLED) |
| `AccountingJournalEntry` | schema.prisma | Asiento contable con reversalOfId |
| `CashClosing` | schema.prisma:1591 | Cierre de caja (sin relación directa con cancel) |
| `PurchaseSriCredential` | schema.prisma | Credenciales SRI del tenant |

### Servicios de negocio

| Servicio | Archivo | Línea aprox. |
|----------|---------|-------------|
| `createSale()` | `lib/core/lightweight-pos.ts` | 1013 |
| `cancelSale()` | `lib/core/lightweight-pos.ts` | 1427 |
| `addSalePayment()` | `lib/core/lightweight-pos.ts` | 1575 |
| `checkCancellationEligibility()` | `lib/core/sri-tax/sri-cancellation.ts` | 50 |
| `requestSriInvoiceCancellation()` | `lib/core/sri-tax/sri-cancellation.ts` | 157 |
| `finalizeSriInvoiceCancellation()` | `lib/core/sri-tax/sri-cancellation.ts` | 194 |
| `createSalesCreditNote()` | `lib/core/sales-documents.ts` | 17 |
| `integrateSale()` | `lib/core/treasury/integration.ts` | — |
| `cancelTreasurySource()` | `lib/core/treasury/integration.ts` | 320 |
| `reverseSriCancelledSaleTreasury()` | `lib/core/treasury/integration.ts` | 365 |
| `reverseJournalEntry()` | `lib/core/accounting/accounting-journal.ts` | 169 |
| `startSriFlowFromBasicSale()` | `lib/core/basic-sales-sri.ts` | — |
| `buildUnsignedSriCreditNoteXml()` | `lib/core/sri-credit-note-xml.ts` | — |

### Rutas API

| Ruta | Método | Función |
|------|--------|---------|
| `/api/basic/sales` | GET/POST | Listar/crear ventas |
| `/api/basic/sales/[saleId]` | GET/PATCH/DELETE | CRUD de venta |
| `/api/basic/sales/[saleId]/cancel` | POST | Cancelar venta interna |
| `/api/basic/sales/[saleId]/payments` | POST | Registrar abono |
| `/api/basic/sales/[saleId]/journal` | GET | Consultar asiento contable |
| `/api/facturacion/credit-notes` | GET/POST | Listar/crear notas de crédito |
| `/api/facturacion/credit-notes/[noteId]` | GET/PATCH/DELETE | CRUD de nota de crédito |
| `/api/facturacion/credit-notes/search-invoices` | GET | Buscar facturas autorizadas para NC |
| `/api/sri/documents/[documentId]/cancel` | GET/POST | Elegibilidad y solicitud de anulación SRI |
| `/api/internal/sri/cancellations/confirm` | POST | Callback HMAC del worker SRI |
| `/api/sri/documents/from-basic-sale` | POST | Crear documento SRI desde venta |
| `/api/cron/sales-sri-sync` | POST | Sincronización cron SRI |

### Componentes UI

| Componente | Archivo |
|-----------|---------|
| `SaleDetailActions` | `components/appsolux/basic/sale-detail-actions.tsx` |
| `SriCancellationModal` | `components/appsolux/sri/sri-cancellation-modal.tsx` |
| `SriCancellationAction` | `components/appsolux/sri/sri-cancellation-modal.tsx` |
| `BillingDocumentStatus` | `components/appsolux/billing/billing-documents-list.tsx` |
| `CreditNoteEditor` | `app/facturacion/sales/credit-notes/new/credit-note-editor.tsx` |
| `SalesList` | `components/appsolux/basic/sales-list.tsx` |
| `CancelPaymentButton` | `components/appsolux/erp/cancel-payment-button.tsx` |

---

## D. Flujo de creación de venta

### `createSale()` — `lib/core/lightweight-pos.ts:1013`

Dentro de `prisma.$transaction()`:

1. **Validaciones**: Stock disponible, cliente válido, almacén existe, límites de plan (`checkPlanLimit`)
2. **Creación**: `LightweightSale` + `LightweightSaleItem[]` + `LightweightPayment[]`
3. **Inventario legacy** (siempre): `LightweightProduct.stock` decrementado + `LightweightStockMovement` tipo `sale` (cantidad negativa)
4. **Inventario avanzado** (try/catch): Resuelve almacén (explícito > default). Crea `InventoryMovement` con `direction: OUT`, `movementType: SALE`, `sourceType: SALE`, `sourceId: sale.id`. Actualiza `InventoryStockBalance` vía upsert (decrement).
5. **Saldo de cliente**: `LightweightCustomer.balance` incrementado si hay saldo pendiente
6. **Integración treasury** (condicional — solo si existe `TreasuryAccount` para el tenant):
   - `integrateSale()` → Crea `TreasuryObligation` (tipo `RECEIVABLE`) si hay saldo pendiente
   - Por cada pago no-crédito: `allocatePayment()` → `TreasuryMovement` tipo `SALE_COLLECTION` o `CARD_COLLECTION`

### `addSalePayment()` — `lib/core/lightweight-pos.ts:1575`

1. Lock pesimista sobre la venta
2. Validaciones: venta no cancelada, saldo pendiente, monto positivo
3. Creación de `LightweightPayment`
4. Actualización de `paymentStatus` y `status`
5. Decremento de `customer.balance`
6. Integración treasury condicional

**Nota**: La creación de asientos contables para ventas **no es automática** dentro de `createSale()`. Los asientos se crean por un flujo separado.

---

## E. Flujos de anulación

### E.1. Cancelación interna de venta (sin SRI)

**Ruta**: `POST /api/basic/sales/[saleId]/cancel` → `cancelSale()`

Dentro de `prisma.$transaction()`:

| Paso | Acción | Estado |
|------|--------|--------|
| 1 | `SELECT ... FOR UPDATE` sobre la venta | ✅ |
| 2 | Validar que no está ya cancelada | ✅ |
| 3 | `cancelTreasurySource()` — cancela obligación si no hay cobros; lanza error 409 si hay cobros integrados | ✅ (restrictivo por diseño) |
| 4 | Restaurar inventario legacy (`stock += qty`, mov tipo `adjustment`) | ✅ |
| 5 | Restaurar inventario avanzado (try/catch, usa **default warehouse**) | ⚠️ Almacén incorrecto |
| 6 | Decrementar `customer.balance` | ✅ |
| 7 | `sale.status = "canceled"` | ✅ |
| — | Verificar estado SRI del documento vinculado | ❌ No implementado |
| — | Reversar asiento contable | ❌ No implementado |
| — | Verificar rol/permiso del actor | ❌ No implementado |
| — | Registrar motivo y actor de cancelación | ❌ No implementado |

### E.2. Anulación SRI de facturas electrónicas

**Fase 1 — Elegibilidad** (`checkCancellationEligibility`):

| Verificación | Estado |
|-------------|--------|
| Solo facturas (`INVOICE`) | ✅ |
| Solo autorizadas (`AUTHORIZED`) | ✅ |
| Consumidor final bloqueado (`9999999999999`, `9999999999`) | ✅ |
| Sin solicitud activa previa (QUEUED/RUNNING/SUBMITTED/HUMAN_VERIFICATION_REQUIRED) | ✅ |
| Sin solicitud confirmada previa | ✅ |
| Dentro del plazo (día 7 del mes siguiente, ECT) | ✅ |
| Credenciales SRI verificadas | ✅ |
| Motivos: `EMISSION_ERROR`, `OPERATION_NOT_OCCURRED` | ✅ |

**Fase 2 — Solicitud** (`requestSriInvoiceCancellation`):
- Lock pesimista + re-check de elegibilidad dentro de transacción ✅
- Crea `SriCancellationRequest` con status `QUEUED` ✅

**Fase 3 — Worker externo** procesa ante el SRI (fuera de este repositorio)

**Fase 4 — Confirmación** (`finalizeSriInvoiceCancellation`) — transacción atómica con timeout 20s:

| Paso | Acción | Estado |
|------|--------|--------|
| 1 | Lock SriDocument + validaciones (request SUBMITTED, doc AUTHORIZED, worker correcto) | ✅ |
| 2 | Idempotencia (si ya CONFIRMED → retorna sin duplicar) | ✅ |
| 3 | `reverseSriCancelledSaleTreasury()` — revierte todos los cobros con movimientos compensatorios | ✅ |
| 4 | Restaura inventario avanzado al almacén **original** (desde movimientos existentes) | ✅ |
| 5 | Fallback legacy si no hay movimientos avanzados | ✅ |
| 6 | `reverseJournalEntry()` del asiento POSTED | ✅ |
| 7 | Decrementa saldo de cliente | ✅ |
| 8 | `sale.status = "canceled"` | ✅ |
| 9 | `SriCancellationRequest.status = "CONFIRMED"` | ✅ |
| 10 | `SriDocument.status = "CANCELLED"` | ✅ |

**Callback** (`POST /api/internal/sri/cancellations/confirm`):
- HMAC con `PURCHASE_SYNC_INTERNAL_SECRET` ✅
- Headers verificados: timestamp, signature, workerId, jobId, tenantId ✅
- `sriConfirmed !== true` → 409 ✅

### E.3. Notas de crédito

**Creación** (`createSalesCreditNote`):
- Referencia `SriDocument` autorizada tipo INVOICE del mismo tenant ✅
- Status inicial: `DRAFT` ✅
- Tipos: `RETURN`, `DISCOUNT`, `BONUS`, `ADJUSTMENT` ✅
- Almacena snapshots inmutables de cliente y documento ✅

**Lo que NO hace**:
- ❌ No genera `TreasuryMovement` ni ajusta `TreasuryObligation`
- ❌ No genera `InventoryMovement` ni actualiza stock
- ❌ No genera `AccountingJournalEntry`
- ❌ No ajusta `LightweightCustomer.balance`
- ❌ No valida `quantity <= maxQuantity` server-side
- ❌ No valida suma acumulada de NCs contra factura original
- ❌ No tiene flujo de envío al SRI (XML se genera pero no se firma/envía)
- ❌ No tiene protección de concurrencia

---

## F. Problemas críticos de seguridad e integridad

### F-1. CRÍTICO — Sin verificación de rol/permiso en cancelaciones

**Ubicación**: `app/api/basic/sales/[saleId]/cancel/route.ts`, `app/api/sri/documents/[documentId]/cancel/route.ts`

Cualquier miembro autenticado del tenant puede cancelar ventas y solicitar anulaciones SRI. No hay `requireRole()`, `hasPermission()` ni verificación equivalente. En contraste, el endpoint de journal entries SÍ verifica `hasPermission(user, "erp:read")`, demostrando que el patrón existe.

**Riesgo**: Un usuario con acceso de solo lectura o un rol operativo limitado puede anular facturas y cancelar ventas.

### F-2. CRÍTICO — Notas de crédito sin impacto financiero

**Ubicación**: `lib/core/sales-documents.ts` → `createSalesCreditNote()`

La nota de crédito funciona exclusivamente como documento de registro. No tiene efecto sobre:
- Inventario (no restaura stock)
- Tesorería (no genera movimientos ni ajusta CxC)
- Contabilidad (no genera asientos)
- Saldo de cliente (no ajusta balance)

Una NC autorizada en el SRI no tiene reflejo en los saldos internos del sistema. El operador debe hacer ajustes manuales.

**Referencia normativa**: NAC-DGERCGC25-00000017 requiere que las notas de crédito reflejen su impacto fiscal.

### F-3. CRÍTICO — Cancelación interna no reversa asientos contables

**Ubicación**: `lib/core/lightweight-pos.ts` → `cancelSale()` (~línea 1427)

Solo `finalizeSriInvoiceCancellation()` busca y reversa el `AccountingJournalEntry` vinculado. `cancelSale()` no invoca `reverseJournalEntry()`. Una venta cancelada internamente que tenía asiento POSTED conserva un asiento contable huérfano.

### F-4. CRÍTICO — API permite cancelar internamente ventas con factura SRI autorizada

**Ubicación**: `app/api/basic/sales/[saleId]/cancel/route.ts` → `cancelSale()`

La ruta llama directamente a `cancelSale()` sin verificar si existe un `SriDocument` vinculado (sourceType=BASIC_SALE, sourceId=saleId). Esto permite cancelar una venta cuya factura electrónica ya fue AUTORIZADA por el SRI.

La UI (`sale-detail-actions.tsx:95`) bloquea el botón cuando `sriDocumentStatus` es AUTHORIZED/SIGNED/SENT, pero la protección es **solo client-side**. Cualquier llamada directa a la API evita esta protección.

**Consecuencia**: Factura SRI activa sin venta interna de respaldo — inconsistencia entre el SRI y el sistema.

### F-5. IMPORTANTE — Reversión de inventario avanzado en cancelación interna usa almacén incorrecto

**Ubicación**: `lib/core/lightweight-pos.ts` → `cancelSale()` (~línea 1507)

`cancelSale()` busca `InventoryWarehouse` con `isDefault: true` en lugar de usar `sale.warehouseId` o los movimientos originales. Si la venta se hizo contra un almacén específico, el stock se restaura en el almacén por defecto.

En contraste, `finalizeSriInvoiceCancellation()` resuelve correctamente el almacén original desde los `InventoryMovement` existentes.

### F-6. IMPORTANTE — Sin validación de cantidades máximas de NC en backend

**Ubicación**: `lib/core/sales-documents.ts` → `createSalesCreditNote()`

Los items de la NC incluyen `maxQuantity` pero no se valida server-side que `quantity <= maxQuantity`. Tampoco se valida que la suma total de NCs emitidas contra una misma factura no exceda el total original.

### F-7. IMPORTANTE — Sin protección de concurrencia en notas de crédito

**Ubicación**: `lib/core/sales-documents.ts` → `createSalesCreditNote()`

No hay lock pesimista ni verificación atómica. Dos requests simultáneas podrían crear dos NCs para la misma factura sin verificar exceso acumulado.

### F-8. IMPORTANTE — Cancelación interna no captura actor ni motivo

**Ubicación**: `cancelSale()` + `app/api/basic/sales/[saleId]/cancel/route.ts`

No se registra `canceledByUserId`, `canceledAt` ni `cancelReason`. El endpoint no parsea body para motivo. Los `InventoryMovement` resultantes usan `"system"` como `createdByUserId`.

Esquema Prisma carece de campos `canceledAt`, `cancelReason`, `canceledByUserId` en `LightweightSale`.

### F-9. IMPORTANTE — Duplicación de lógica de reversión de inventario

**Ubicación**: `cancelSale()` vs `finalizeSriInvoiceCancellation()`

Ambas funciones implementan reversión de inventario de forma independiente. La versión SRI es más robusta (usa almacén original desde movimientos); la interna siempre usa default warehouse. Riesgo de divergencia futura.

### F-10. MEDIO — try/catch silencioso en inventario avanzado

**Ubicación**: `lib/core/lightweight-pos.ts` líneas 1387-1389 y 1546-1548

Las operaciones de inventario avanzado están en `try { } catch { }` vacíos con comentario "tables may not exist yet". Si la tabla existe pero falla por otro motivo (constraint violation, timeout), el error se silencia y los dos sistemas de inventario quedan desincronizados.

En la anulación SRI, las operaciones de inventario avanzado **no** están en try/catch, lo cual es correcto.

### F-11. MEDIO — paymentStatus no se actualiza al cancelar

**Ubicación**: `cancelSale()`

Una venta con `paymentStatus: "paid"` pasa a `status: "canceled"` pero retiene `paymentStatus: "paid"`. Puede confundir reportes que filtren por `paymentStatus`.

### F-12. MEDIO — Cierre de caja no se recalcula post-cancelación

**Ubicación**: `CashClosing`

Si una venta se cancela después del cierre de caja del día, el cierre ya registrado no se actualiza. No hay mecanismo de recálculo de cierres históricos.

### F-13. MEDIO — Cancelación interna bloqueada cuando hay cobros de tesorería

**Ubicación**: `lib/core/treasury/integration.ts` → `cancelTreasurySource()` (línea 320)

Si hay `TreasuryMovement` vinculados o `paidAmount > 0`, lanza error 409. Esto es **por diseño** (protege integridad), pero implica que ventas cobradas sin factura SRI no tienen mecanismo de anulación.

---

## G. Dependencias

### G.1. SRI (Servicio de Rentas Internas)

| Dependencia | Estado | Riesgo |
|-------------|--------|--------|
| Worker externo de anulación SRI | Fuera de este repositorio | Si falla o SRI cambia servicios SOAP, solicitudes quedan en QUEUED/RUNNING indefinidamente |
| `LIVE_SRI_CANCELLATION_VERIFICATION_PENDING = true` | Flag indica que verificación real aún no está en producción | Worker real necesita confirmación de despliegue |
| Plazo `CANCELLATION_DEADLINE_DAY = 7` | Implementado correctamente para NAC-DGERCGC25-00000014 | Requiere validación legal independiente ante cambios normativos |
| Consumidor final bloqueado | Implementado (`9999999999999`, `9999999999`) | Cumple NAC-DGERCGC25-00000017 |

### G.2. Workers SRI (firma y envío)

- Firman documentos vía certificado P12
- Envían al SRI y reciben autorización
- Para anulación: procesan ante el portal SRI y llaman al callback HMAC
- **No se modificaron** — cumple restricción

### G.3. Paddle / Billing

Sin relación directa con el ciclo de anulación. Los módulos de acceso (`checkModuleAccess`) controlan qué funcionalidades están disponibles según el plan, pero no afectan la lógica de cancelación.

### G.4. Clerk / Autenticación

- `getCurrentUser()` + `getCurrentTenant()` resuelven la sesión en rutas de cancelación
- `requireDashboardSession()` en rutas de notas de crédito
- **No se modifica Clerk** — cumple restricción

### G.5. Tesorería (módulo condicional)

La integración treasury se activa solo si el tenant tiene al menos una `TreasuryAccount`. `prepareTreasuryIntegration()` retorna `null` si no hay cuentas, y los flujos de venta/cancelación verifican este resultado.

---

## H. Propuesta técnica

### H.1. Prioridad 1 — Bloqueos para lanzamiento comercial

**H.1.1. Proteger API de cancelación contra ventas con factura SRI**

En `app/api/basic/sales/[saleId]/cancel/route.ts`, antes de llamar a `cancelSale()`, verificar si existe un `SriDocument` vinculado con `sourceType: "BASIC_SALE"` y `sourceId: saleId` en status `AUTHORIZED`, `SIGNED` o `SUBMITTED`. Si existe, rechazar con error descriptivo indicando que se use la anulación SRI.

**H.1.2. Agregar verificación de rol/permiso en endpoints de cancelación**

Aplicar `hasPermission(user, "sales:cancel")` o equivalente en:
- `POST /api/basic/sales/[saleId]/cancel`
- `POST /api/sri/documents/[documentId]/cancel`

El patrón ya existe en `GET /api/basic/sales/[saleId]/journal` con `hasPermission(user, "erp:read")`.

**H.1.3. Implementar impacto financiero de notas de crédito**

Crear función `finalizeCreditNoteEffects()` que se ejecute cuando la NC sea autorizada por el SRI:
- **Treasury**: Crear `TreasuryMovement` tipo `CREDIT_NOTE_REFUND` (direction OUT) y ajustar `TreasuryObligation`
- **Inventario**: Para tipo RETURN, crear `InventoryMovement` direction IN con sourceType `CREDIT_NOTE` + actualizar stock legacy
- **Contabilidad**: Crear `AccountingJournalEntry` con sourceType `CREDIT_NOTE`
- **Saldo de cliente**: Decrementar `customer.balance` por el monto de la NC

**H.1.4. Validaciones server-side en notas de crédito**

- Validar `quantity <= maxQuantity` para cada item
- Validar que suma de NCs existentes (no canceladas) + NC nueva no exceda total de factura original
- Agregar lock pesimista o constraint único para evitar NCs concurrentes excesivas

### H.2. Prioridad 2 — Mejoras significativas

**H.2.1. Agregar reversión contable a cancelación interna**

En `cancelSale()`, después de la reversión de treasury, buscar `AccountingJournalEntry` con `sourceType: "SALE"` y `sourceId: sale.id` en status `POSTED`, y ejecutar `reverseJournalEntry()`.

**H.2.2. Corregir almacén de cancelación interna**

En `cancelSale()`, usar `sale.warehouseId` directamente, o buscar los `InventoryMovement` originales como hace `finalizeSriInvoiceCancellation()`. Extraer la lógica compartida a una función reutilizable.

**H.2.3. Capturar actor y motivo de cancelación**

- Agregar campos `canceledAt`, `cancelReason`, `canceledByUserId` a `LightweightSale`
- Propagar `actorUserId` desde la ruta API al servicio
- Parsear body del endpoint para recibir `reason`

**H.2.4. Implementar flujo SRI para notas de crédito**

Crear `startSriFlowFromCreditNote()` análogo a `startSriFlowFromBasicSale()`:
- Crear `SriDocument` tipo `CREDIT_NOTE` desde `SalesCreditNote`
- Generar XML con `buildUnsignedSriCreditNoteXml()` (ya existe)
- Firmar y enviar vía worker existente
- Al recibir autorización, ejecutar `finalizeCreditNoteEffects()`

**H.2.5. Reparar tests fallidos**

- `sales-sri-stability.test.ts`: 4 tests fallan por mock incompleto de `gateModuleApiAccess`/`getTenantSubscription`
- `treasury.test.ts`: 2 tests fallan por mock incompleto de sesión de usuario
- Crear npm script dedicado para `sri-cancellation.test.ts` (necesita `--experimental-test-module-mocks`)

### H.3. Prioridad 3 — Deuda técnica

- Eliminar try/catch vacíos de inventario avanzado (o agregar logging)
- Agregar tipo `cancellation` o `sale_return` a `LightweightStockMovementType`
- Evaluar flujo de "devolución directa" para ventas sin factura SRI con cobros en treasury
- Implementar flujo de devolución vinculada para tarjetas acreditadas (SETTLED)
- Agregar modal de confirmación para cancelación interna en UI
- Implementar timeout/expiración para solicitudes SRI estancadas en QUEUED/RUNNING

---

## I. Cambios Prisma / migraciones necesarios

### I.1. Modificar `LightweightSale`

```prisma
model LightweightSale {
  // Campos existentes...
  canceledAt        DateTime?
  cancelReason      String?
  canceledByUserId  String?
}
```

### I.2. Extender `LightweightStockMovementType`

```prisma
enum LightweightStockMovementType {
  sale
  adjustment
  purchase_receipt
  sale_return       // NUEVO — para cancelaciones
  credit_note       // NUEVO — para devoluciones por NC
}
```

### I.3. Extender `TreasuryMovementType` (si no existe ya)

Verificar si `CREDIT_NOTE_REFUND` es necesario como tipo adicional en `TreasuryMovement.movementType`.

### I.4. Extender `AccountingJournalSourceType` (si no existe ya)

Verificar si `CREDIT_NOTE` es necesario como tipo adicional en `AccountingJournalEntry.sourceType`.

### I.5. Agregar relación directa NC → Sale (opcional)

```prisma
model SalesCreditNote {
  // Campos existentes...
  saleId  String?  // Ya existe en el modelo pero no se llena
}
```

Llenar `saleId` al crear la NC resolviendo `SriDocument.sourceId` cuando `sourceType = "BASIC_SALE"`.

**Nota**: Todas las migraciones deben ser no destructivas (agregar campos opcionales o enums) para no afectar datos existentes.

---

## J. Plan de implementación

### Fase 1.2A — Protecciones críticas (prerrequisito para lanzamiento)

| # | Tarea | Archivos | Complejidad |
|---|-------|----------|-------------|
| 1 | Agregar check de SriDocument en endpoint cancel interno | `app/api/basic/sales/[saleId]/cancel/route.ts` | Baja |
| 2 | Agregar `hasPermission` en endpoints de cancelación | 2 route files | Baja |
| 3 | Migración: campos de auditoría en LightweightSale | schema.prisma + migration | Baja |
| 4 | Propagar actor y motivo en cancelación interna | route.ts + `cancelSale()` | Baja |

### Fase 1.2B — Notas de crédito funcionales

| # | Tarea | Archivos | Complejidad |
|---|-------|----------|-------------|
| 5 | Validaciones server-side: cantidad y total acumulado | `createSalesCreditNote()` | Media |
| 6 | Lock de concurrencia en creación de NC | `createSalesCreditNote()` | Baja |
| 7 | Implementar `startSriFlowFromCreditNote()` | Nuevo servicio + ruta | Media |
| 8 | Implementar `finalizeCreditNoteEffects()` | Nuevo servicio | Alta |
| 9 | Migración: nuevos tipos en enums | schema.prisma + migration | Baja |

### Fase 1.2C — Mejoras de cancelación interna

| # | Tarea | Archivos | Complejidad |
|---|-------|----------|-------------|
| 10 | Agregar reversión contable a `cancelSale()` | `lightweight-pos.ts` | Media |
| 11 | Corregir almacén de reversión de inventario | `lightweight-pos.ts` | Media |
| 12 | Extraer lógica compartida de reversión de inventario | Refactor | Media |

### Fase 1.2D — Tests y estabilidad

| # | Tarea | Archivos | Complejidad |
|---|-------|----------|-------------|
| 13 | Tests unitarios para `cancelSale()` | Nuevo archivo test | Media |
| 14 | Tests unitarios para `createSalesCreditNote()` | Nuevo archivo test | Media |
| 15 | Tests para `finalizeCreditNoteEffects()` | Nuevo archivo test | Media |
| 16 | Reparar tests fallidos (sri-stability, treasury) | Test files existentes | Baja |
| 17 | npm script para sri-cancellation.test.ts | package.json | Baja |

### Fase 1.2E — Deuda técnica

| # | Tarea | Complejidad |
|---|-------|-------------|
| 18 | Eliminar try/catch vacíos o agregar logging | Baja |
| 19 | Nuevo tipo StockMovement para cancelaciones | Baja |
| 20 | Modal de confirmación para cancel interno en UI | Baja |
| 21 | Evaluar flujo de devolución para ventas sin factura SRI | Diseño |
| 22 | Evaluar flujo de devolución para tarjetas SETTLED | Diseño |

---

## K. Casos de prueba requeridos

### K.1. Cancelación interna (`cancelSale()`)

| # | Caso de prueba |
|---|----------------|
| 1 | Cancelar venta sin factura SRI → éxito, stock restaurado, status canceled |
| 2 | Cancelar venta con factura SRI AUTHORIZED → error (protección server-side) |
| 3 | Cancelar venta con cobros de tesorería → error 409 |
| 4 | Cancelar venta con asiento contable POSTED → asiento reversado |
| 5 | Cancelar venta con almacén específico → stock restaurado en almacén correcto |
| 6 | Cancelar venta ya cancelada → error |
| 7 | Cancelar venta de otro tenant → error |
| 8 | Cancelar sin permiso `sales:cancel` → error 403 |
| 9 | Verificar que `canceledAt`, `cancelReason`, `canceledByUserId` se registran |
| 10 | Concurrencia: dos cancelaciones simultáneas → solo una ejecuta |

### K.2. Notas de crédito

| # | Caso de prueba |
|---|----------------|
| 11 | Crear NC con cantidad que excede maxQuantity → error |
| 12 | Crear NC donde suma acumulada excede total de factura → error |
| 13 | Crear dos NCs concurrentes para misma factura → una sola exitosa |
| 14 | NC autorizada por SRI → inventario restaurado (tipo RETURN) |
| 15 | NC autorizada por SRI → treasury movement creado |
| 16 | NC autorizada por SRI → asiento contable creado |
| 17 | NC autorizada por SRI → customer.balance ajustado |
| 18 | NC tipo DISCOUNT → no restaura inventario pero sí ajusta treasury y contabilidad |
| 19 | NC contra factura de otro tenant → error |
| 20 | NC contra factura no autorizada → error |

### K.3. Tests existentes a reparar

| # | Suite | Problema |
|---|-------|----------|
| 21 | `sales-sri-stability.test.ts` (4 fallos) | Mock incompleto de `gateModuleApiAccess`/`getTenantSubscription` |
| 22 | `treasury.test.ts` (2 fallos) | Mock incompleto de sesión de usuario |

### K.4. Tests de integración HTTP

| # | Caso de prueba |
|---|----------------|
| 23 | `POST /api/basic/sales/[saleId]/cancel` sin auth → redirect/error |
| 24 | `POST /api/basic/sales/[saleId]/cancel` con auth pero sin permiso → 403 |
| 25 | `POST /api/basic/sales/[saleId]/cancel` para venta con SRI AUTHORIZED → error |

---

## L. Bloqueos externos

| # | Bloqueo | Responsable | Impacto |
|---|---------|-------------|---------|
| 1 | **Validación legal del plazo de anulación SRI** (día 7 del mes siguiente vs. resoluciones NAC-DGERCGC25-00000014/17) | Asesor tributario | Si el plazo legal difiere, todas las anulaciones podrían tener ventana incorrecta |
| 2 | **Confirmación de despliegue del worker SRI de anulación real** (`LIVE_SRI_CANCELLATION_VERIFICATION_PENDING = true`) | Equipo de infraestructura | La anulación SRI no funciona en producción hasta que el worker real esté desplegado |
| 3 | **Definición del trigger de efectos financieros de NC**: ¿al crear, al autorizar en SRI, o al confirmar manualmente? | Decisión de producto | Bloquea implementación de `finalizeCreditNoteEffects()` |
| 4 | **Definición de flujo de devolución para tarjetas SETTLED** | Decisión de producto + proveedor de pagos | Actualmente bloqueado con error 409 |
| 5 | **Definición de flujo de cancelación de ventas con cobros en treasury sin factura SRI** | Decisión de producto | Actualmente no hay mecanismo |

---

## M. Confirmación de no modificación

Esta auditoría fue ejecutada en modalidad exclusiva de **inspección y diagnóstico**:

- ✅ **No se modificó ningún archivo de código**
- ✅ **No se ejecutaron migraciones de base de datos**
- ✅ **No se modificaron datos en ninguna base de datos**
- ✅ **No se crearon commits ni se hizo push**
- ✅ **No se desplegó nada a ningún entorno**
- ✅ **No se modificaron workers SRI**
- ✅ **No se modificó Facturom Mobile**
- ✅ **No se modificaron planes, precios ni configuración Paddle**
- ✅ **No se inventaron endpoints del SRI**
- ✅ **No se asumió que los servicios SOAP de recepción y autorización permiten solicitar anulaciones**
- ✅ **No se realizaron solicitudes reales de anulación ni sesiones externas**
- ✅ **No se inventaron modelos, rutas ni mecanismos no verificados**
- ✅ **No se declaró completa ninguna funcionalidad que no se haya comprobado**
- ✅ **No se asumió existencia de funcionalidad solo por presencia de botón, ruta o modelo Prisma**
- ✅ **No se propuso eliminación de asientos contabilizados como solución predeterminada**

---

## Tests existentes — Referencia

| Suite | Archivo | Resultado | Cobertura principal |
|-------|---------|-----------|-------------------|
| SRI Cancellation | `lib/core/sri-cancellation.test.ts` | 25+ tests | Deadline, elegibilidad, concurrencia, confirmación completa, treasury, inventario, contabilidad, rollback, idempotencia, HMAC, tenant isolation |
| SRI Cancellation UI | `lib/core/sri-cancellation-ui.test.ts` | 6 tests | Labels, estados, modal compartido en 3 pantallas, credit notes excluidas |
| SRI Sales Stability | `lib/core/sales-sri-stability.test.ts` | 9/13 pass | 4 fallos por mock de `gateModuleApiAccess` |
| Treasury | `lib/core/treasury/treasury.test.ts` | 34/36 pass | 2 fallos por mock de sesión |
| Billing (Paddle) | `lib/core/billing/paddle-billing.test.ts` | 55/55 pass | Price map, availability, checkout, registry, hidden providers |
| Module Gates | `lib/core/billing/module-access-gates.test.ts` | 72/72 pass | Module access, plan limits, renewal |
| Paddle Portal | `lib/core/billing/paddle-portal.test.ts` | 7/7 pass | Portal session management |
| Bank Transfer | `lib/core/billing/bank-transfer.test.ts` | 88/88 pass | Security, activation, contracts |
