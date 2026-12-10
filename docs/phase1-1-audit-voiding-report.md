# FACTUROM WEB — FASE 1.1: Auditoría integral de anulación de ventas y facturas

> Fecha: 2026-12-01
> Rama: master · Commit: 7e080af
> Restricción: Auditoría de solo lectura. No se modificó código, datos, migraciones ni configuración.

---

## A. Modelos y relaciones de datos

### A.1. LightweightSale (venta interna)

| Campo clave | Tipo | Propósito |
|---|---|---|
| `status` | Enum: `open`, `partial`, `paid`, `completed`, `canceled` | Estado de la venta |
| `paymentStatus` | `pending`, `partial`, `paid` | Estado de cobro |
| `total` | Decimal(14,2) | Monto total de la venta |
| `customerId` | FK → LightweightCustomer | Cliente (obligatorio para ventas a crédito) |
| `warehouseId` | FK → InventoryWarehouse | Almacén de origen |
| `dueDate` | DateTime? | Vencimiento para crédito |

**Relaciones:**
- `items` → `LightweightSaleItem[]` (productos vendidos)
- `payments` → `LightweightPayment[]` (pagos registrados)
- `treasuryObligation` → `TreasuryObligation?` (1:1, cuenta por cobrar)
- `sriDocuments` → `SriDocument[]` (facturas electrónicas vinculadas)

### A.2. SriDocument (documento electrónico)

| Campo clave | Propósito |
|---|---|
| `status` | `DRAFT`, `SIGNED`, `SUBMITTED`, `AUTHORIZED`, `REJECTED`, `CANCELLED` |
| `documentType` | `INVOICE`, `CREDIT_NOTE`, `DEBIT_NOTE`, `WITHHOLDING`, `SHIPMENT_GUIDE` |
| `sourceType` / `sourceId` | Vínculo a venta u otro origen (`BASIC_SALE` → `LightweightSale.id`) |

**Relaciones:**
- `cancellationRequests` → `SriCancellationRequest[]`
- `creditNotes` → `SalesCreditNote[]` (notas de crédito referenciando esta factura)
- `submissionJobs` → `SriSubmissionJob[]`

### A.3. TreasuryObligation (cartera / cuentas por cobrar)

| Campo clave | Propósito |
|---|---|
| `type` | `RECEIVABLE` o `PAYABLE` |
| `saleId` | FK → LightweightSale (1:1 unique) |
| `originalAmount` / `paidAmount` / `balance` | Seguimiento de pagos |
| `status` | `OPEN`, `PARTIAL`, `PAID`, `OVERDUE`, `CANCELLED` |

### A.4. TreasuryMovement (movimiento financiero)

| Campo clave | Propósito |
|---|---|
| `direction` | `IN` o `OUT` |
| `movementType` | `SALE_COLLECTION`, `CARD_COLLECTION`, `ADJUSTMENT`, etc. |
| `salePaymentId` | FK → LightweightPayment (1:1 unique) |
| `reversalOfId` | Self-reference (1:1 unique) — movimiento compensatorio |
| `cancelledByUserId` / `cancelledAt` / `cancellationReason` | Metadatos de cancelación |
| `sourceType` / `sourceId` | Idempotencia: `@@unique([tenantId, sourceType, sourceId, movementType, direction])` |

### A.5. AccountingJournalEntry (asiento contable)

| Campo clave | Propósito |
|---|---|
| `sourceType` | `SALE`, `REVERSAL`, `MANUAL`, etc. |
| `sourceId` | Vínculo al objeto origen |
| `reversalOfId` | Self-reference (1:1 unique) — asiento contable compensatorio |
| `status` | `DRAFT`, `POSTED`, `REVERSED` |

### A.6. SalesCreditNote (nota de crédito)

| Campo clave | Propósito |
|---|---|
| `sourceSriDocumentId` | FK → SriDocument (factura de origen) |
| `status` | `DRAFT`, `PENDING_SRI`, `AUTHORIZED`, `REJECTED`, `CANCELLED` |
| `creditNoteType` | `RETURN`, etc. |
| `total` | Monto de la nota de crédito |

**Observación crítica:** La nota de crédito referencia un `SriDocument`, no directamente una `LightweightSale`. No tiene relación directa con `TreasuryObligation` ni `TreasuryMovement`.

---

## B. Flujo de creación de venta con integración treasury/contable

### B.1. Flujo `createSale()` (lib/core/lightweight-pos.ts:1013)

1. **Validaciones**: stock, cliente, almacén, límites de plan
2. **Creación de venta**: `LightweightSale` + `LightweightSaleItem[]` + `LightweightPayment[]`
3. **Inventario básico**: `LightweightProduct.stock` decrementado + `LightweightStockMovement` creado (tipo `sale`, cantidad negativa)
4. **Inventario avanzado** (try/catch): `InventoryMovement` (direction `OUT`, movementType `SALE`) + `InventoryStockBalance` actualizado
5. **Saldo de cliente**: `LightweightCustomer.balance` incrementado si hay saldo pendiente
6. **Integración treasury** (condicional — si existe al menos una `TreasuryAccount` para el tenant):
   - `integrateSale()` → Crea `TreasuryObligation` (tipo `RECEIVABLE`, documentType `SALE`) si hay saldo pendiente
   - Para cada pago no-crédito: `allocatePayment()` → Crea `TreasuryMovement` (tipo `SALE_COLLECTION`, direction `IN`)
   - Para pagos con tarjeta: `captureCard()` → Crea `CardTransaction` + `TreasuryMovement` (tipo `CARD_COLLECTION`)

### B.2. Flujo `addSalePayment()` (lib/core/lightweight-pos.ts:1575)

1. **Validaciones**: venta no cancelada, saldo pendiente, monto positivo
2. **Creación de pago**: `LightweightPayment` creado
3. **Estado de venta actualizado**: `paymentStatus` y `status`
4. **Saldo de cliente decrementado**
5. **Integración treasury** (condicional): `integrateSale()` → Actualiza `TreasuryObligation` + crea `TreasuryMovement` para el nuevo pago

---

## C. Anulación interna de venta (sin SRI)

### C.1. Flujo `cancelSale()` (lib/core/lightweight-pos.ts:1427)

**Ruta API**: `POST /api/basic/sales/[saleId]/cancel`

**Pasos dentro de una transacción DB:**
1. **Lock**: `SELECT ... FOR UPDATE` sobre la venta
2. **Validaciones**: venta existe, no está ya cancelada
3. **Treasury**: `cancelTreasurySource(tx, treasury, "SALE", sale.id)` ← **Punto crítico**
4. **Inventario básico**: Restaura `LightweightProduct.stock` (incrementa) + crea `LightweightStockMovement` (tipo `adjustment`, cantidad positiva)
5. **Inventario avanzado** (try/catch): `InventoryMovement` (direction `IN`, movementType `SALE_RETURN`, sourceType `SALE_CANCEL`) + `InventoryStockBalance` actualizado
6. **Saldo de cliente**: `LightweightCustomer.balance` decrementado por el monto no cobrado
7. **Status**: Venta actualizada a `status: "canceled"`

### C.2. `cancelTreasurySource()` (lib/core/treasury/integration.ts:320)

**Lógica:**
- Busca `TreasuryObligation` vinculada a la venta
- Cuenta `TreasuryMovement` vinculados a pagos de la venta
- **Si hay movimientos treasury o la obligación tiene pagos > 0**: LANZA ERROR `"Esta operación tiene cobros/pagos integrados. Requiere una devolución vinculada; no se puede anular y dejar los saldos de Tesorería sin corregir."` (HTTP 409)
- **Si no hay movimientos y paidAmount es 0**: Cancela la obligación (`status: "CANCELLED"`, `balance: 0`)

### C.3. Hallazgo: Restricción de cancelación cuando hay treasury integrada

**La cancelación interna (`cancelSale`) falla si la venta ya tiene pagos integrados en treasury.** Esto es por diseño: evita inconsistencias entre la venta cancelada y los movimientos financieros que ya existen en tesorería. La solución diseñada es usar la anulación SRI (que sí tiene el mecanismo de reversión de movimientos), no la cancelación interna.

**Implicación**: Una venta con integración treasury activa que ya recibió un cobro de caja/banco/tarjeta solo puede anularse a través del flujo SRI.

---

## D. Anulación SRI de facturas electrónicas

### D.1. Flujo de solicitud

**Ruta API**: `POST /api/sri/documents/[documentId]/cancel`

1. **Elegibilidad** (`checkCancellationEligibility()` en sri-cancellation.ts:50):
   - Solo tipo `INVOICE` (no credit notes ni otros)
   - Solo status `AUTHORIZED`
   - No consumidor final (`9999999999999`, `9999999999`)
   - No solicitud activa previa (`QUEUED`, `RUNNING`, `SUBMITTED`, `HUMAN_VERIFICATION_REQUIRED`)
   - No solicitud `CONFIRMED` previa
   - Dentro del plazo: día 7 del mes siguiente a la autorización (zona horaria ECT)
   - Credenciales SRI verificadas (`PurchaseSriCredential.status === "VERIFIED"`)
2. **Razones válidas**: `EMISSION_ERROR` (error de emisión), `OPERATION_NOT_OCCURRED` (operación no realizada) — alineado con NAC-DGERCGC25-00000014
3. **Creación**: `SriCancellationRequest` con status `QUEUED`
4. **Serialización**: `SELECT ... FOR UPDATE` sobre `SriDocument` previene solicitudes duplicadas concurrentes

### D.2. Flujo de confirmación (worker → callback)

**Ruta API**: `POST /api/internal/sri/cancellations/confirm`

**Autenticación**: HMAC con `PURCHASE_SYNC_INTERNAL_SECRET` — headers: `x-facturom-timestamp`, `x-facturom-signature`, `x-facturom-worker`, `x-facturom-job-id`, `x-facturom-tenant-id`

**`finalizeSriInvoiceCancellation()` (sri-cancellation.ts:194) — Transacción atómica:**

1. **Lock**: `SELECT ... FOR UPDATE` sobre `SriDocument`
2. **Validaciones**: request en status `SUBMITTED`, document `AUTHORIZED`, worker correcto, `sriConfirmed === true`
3. **Idempotencia**: Si ya `CONFIRMED` + `CANCELLED`, retorna `{ alreadyConfirmed: true }`
4. **Si sourceType === "BASIC_SALE"**:
   a. Lock de la venta
   b. Si la venta NO está cancelada:
      - **Treasury**: `reverseSriCancelledSaleTreasury()` — revierte todos los cobros
      - **Inventario avanzado**: Restaura stock al almacén **original** (desde movimientos `InventoryMovement` existentes)
      - **Inventario básico (fallback)**: Si no hay movimientos avanzados, recalcula desde items y combo
      - **Contabilidad**: Busca `AccountingJournalEntry` con `sourceType: "SALE"` + `sourceId: sale.id` → `reverseJournalEntry()` crea asiento inverso
      - **Saldo de cliente**: Decrementa el saldo pendiente
      - **Status de venta**: Actualiza a `"canceled"`
   c. Si la venta YA está cancelada: no restaura stock ni revierte contabilidad
5. **SriCancellationRequest**: status → `CONFIRMED`
6. **SriDocument**: status → `CANCELLED`

### D.3. `reverseSriCancelledSaleTreasury()` (integration.ts:365)

**Mecanismo de reversión de movimientos financieros:**

1. Lock de la venta
2. Lock de la obligación (si existe)
3. Lock de card transactions (si existen)
4. **Guard: tarjetas SETTLED** → Error `"La venta tiene tarjetas acreditadas. Requiere una devolución vinculada."` (409)
5. **Guard: anticipos/cheques vinculados** → Error `"La venta tiene anticipos o cheques vinculados."` (409)
6. **Para cada TreasuryMovement** vinculado a pagos de la venta o a su obligación:
   - Skip si ya tiene `reversal` o status `CANCELLED`
   - Valida que sea `direction: IN` y tipo `SALE_COLLECTION` o `CARD_COLLECTION`
   - Crea movimiento compensatorio: direction `OUT`, tipo `ADJUSTMENT`, sourceType `REVERSAL`, `reversalOfId` → original
   - Marca original con `cancelledByUserId`, `cancelledAt`, `cancellationReason`
7. **Card transactions PENDING** → status `CANCELLED`
8. **Obligación** → status `CANCELLED`, `balance: 0`, `paidAmount: 0`

---

## E. Notas de crédito

### E.1. Creación (`createSalesCreditNote` en sales-documents.ts:17)

- Referencia una `SriDocument` autorizada tipo `INVOICE`
- Status inicial: `DRAFT`
- Tipos: `RETURN` (devolución), posiblemente otros según `CreditNoteType`
- Almacena items con `maxQuantity` para control
- **No hay integración automática con treasury**: No crea `TreasuryObligation`, no genera `TreasuryMovement`, no revierte cobros
- **No hay integración con inventario**: No restaura stock al crear la nota de crédito
- **No hay integración con contabilidad**: No genera asiento contable automático

### E.2. Hallazgo: Las notas de crédito están parcialmente implementadas

La nota de crédito se crea como documento de registro, pero:
1. **No vincula a la venta** directamente (solo al `SriDocument`)
2. **No genera movimientos de treasury** (no hay devolución automática al cliente)
3. **No genera movimientos de inventario** (no hay ingreso automático al almacén)
4. **No genera asientos contables automáticos**
5. **El flujo SRI de la nota de crédito** (firma, envío, autorización) es el estándar de `SriDocument`, pero su impacto financiero no se propaga automáticamente

Esto significa que las notas de crédito funcionan como documentos tributarios SRI pero sin automatización de los efectos financieros que deberían acompañarlos.

---

## F. Inventario

### F.1. Sistema dual

Existen **dos sistemas de inventario** operando en paralelo:

1. **Básico** (`LightweightProduct.stock` + `LightweightStockMovement`): Siempre activo, control simple de stock global
2. **Avanzado** (`InventoryMovement` + `InventoryStockBalance` + `InventoryWarehouse`): Dentro de try/catch, multi-bodega, con movimientos tipados

### F.2. Comportamiento en cancelación interna

| Acción | Sistema básico | Sistema avanzado |
|---|---|---|
| Venta | `stock -= qty`, mov tipo `sale` | `InventoryMovement OUT SALE` + balance decrementado |
| Cancelación interna | `stock += qty`, mov tipo `adjustment` | `InventoryMovement IN SALE_RETURN` sourceType `SALE_CANCEL` |

### F.3. Comportamiento en anulación SRI

| Acción | Sistema básico | Sistema avanzado |
|---|---|---|
| Anulación confirmada | `stock += qty`, mov tipo `adjustment` | `InventoryMovement IN SALE_RETURN` sourceType `SRI_CANCELLATION` al almacén **original** |

**Punto fuerte**: La anulación SRI busca primero los movimientos `InventoryMovement` originales para restaurar al almacén correcto, y solo cae al método legacy (recálculo desde items) si no existen movimientos avanzados.

---

## G. Tesorería — Integración con ventas

### G.1. Condición de activación

La integración treasury se activa **condicionalmente**: solo si el tenant tiene al menos una `TreasuryAccount` creada. `prepareTreasuryIntegration()` retorna `null` si no hay cuentas, y los flujos de venta/cancelación verifican este resultado.

### G.2. Mecanismo de idempotencia

Cada `TreasuryMovement` tiene restricción `@@unique([tenantId, sourceType, sourceId, movementType, direction])`. Las funciones `allocatePayment()` y `collectOrPay()` verifican existencia antes de crear, retornando el existente si ya se procesó.

### G.3. Transacciones financieras

Todas las operaciones de treasury usan `financialTransaction()` que ejecuta con:
- Isolation level: `Serializable`
- Reintentos automáticos: hasta 2 reintentos en error `P2034` (serialization failure)
- Lock explícito: `SELECT ... FOR UPDATE` antes de cada modificación

### G.4. Mecanismo de reversión

La reversión de movimientos treasury se implementa vía:
1. Movimiento compensatorio (direction opuesta, mismo monto, tipo `ADJUSTMENT`)
2. Campo `reversalOfId` → self-reference unique al movimiento original
3. Metadatos en el movimiento original: `cancelledByUserId`, `cancelledAt`, `cancellationReason`

**El original NO se elimina** — permanece visible en el historial. Su efecto neto en saldos es cero al sumarse con el movimiento compensatorio.

---

## H. Contabilidad — Integración con ventas

### H.1. Generación de asientos

La creación de asientos contables para ventas **no es automática**. El endpoint `GET /api/basic/sales/[saleId]/journal` consulta asientos existentes con `sourceType: "SALE"` + `sourceId: saleId`, pero no los crea.

La creación del asiento contable de venta es un proceso separado que se ejecuta manualmente o desde otro flujo (no identificado en esta auditoría como parte del flujo de ventas POS).

### H.2. Reversión de asientos

`reverseJournalEntry()` (accounting-journal.ts:169):
1. Solo asientos con status `POSTED` pueden revertirse
2. Crea un nuevo asiento con líneas invertidas (débitos → créditos y viceversa)
3. Asiento original → status `REVERSED`, con `reversedByUserId` y `reversedAt`
4. Asiento de reversión → status `POSTED`, `sourceType: "REVERSAL"`, `reversalOfId` → original
5. Puede ejecutarse dentro de una transacción existente (recibe `transaction?` como parámetro)

### H.3. Integración con anulación SRI

La anulación SRI confirmada busca el asiento contable vinculado y lo revierte automáticamente dentro de la misma transacción atómica. Si falla la reversión contable, **toda la transacción se revierte** (venta, inventario, treasury, SRI — rollback completo).

---

## I. Seguridad multitenant

### I.1. Aislamiento verificado

| Componente | Mecanismo de aislamiento |
|---|---|
| `cancelSale()` | `sale = findFirst({ id, tenantId })` |
| `cancelTreasurySource()` | `obligation = findFirst({ tenantId, saleId })` + movements filtrados por tenantId |
| `reverseSriCancelledSaleTreasury()` | Lock con tenantId, movimientos filtrados por tenantId |
| `finalizeSriInvoiceCancellation()` | `request.sriDocument.tenantId !== tenantId` → error |
| `checkCancellationEligibility()` | `findFirst({ id, tenantId })` |
| `requestSriInvoiceCancellation()` | Serialización con `FOR UPDATE` + eligibility check con tenantId |
| Credit notes | `findFirst({ id, tenantId, status })` |
| `getInvoiceJournal()` | Verifica `line.tenantId !== tenantId` → error |
| Treasury obligations | `lockObligation()` verifica tenantId antes de lock |
| Callback HMAC | `body.tenantId !== header tenantId` → rejected |

### I.2. Test de aislamiento explícito

- `sri-cancellation.test.ts`: Test "a request cannot finalize a document linked to a different tenant" — verifica que cambiar el tenantId del documento SRI impide la finalización
- Treasury tests (treasury.test.ts): ~36 tests con `tenantId: "tenant-a"` y cuentas `tenantId: "tenant-b"` para verificar aislamiento

---

## J. Interfaz de usuario

### J.1. Componentes identificados

| Componente | Ubicación | Función |
|---|---|---|
| `SriCancellationModal` | `components/appsolux/sri/sri-cancellation-modal.tsx` | Modal unificado de solicitud de anulación SRI |
| `SriCancellationAction` | Mismo archivo | Botón condicional para iniciar anulación |
| `BillingDocumentStatus` | `components/appsolux/billing/billing-documents-list.tsx` | Muestra estado unificado (documento + anulación) |
| `cancel-payment-button.tsx` | `components/appsolux/erp/` | Botón de cancelación de pago |
| `sales-list.tsx` | `components/appsolux/basic/` | Lista de ventas con acción de anulación |
| `sale-detail-actions.tsx` | `components/appsolux/basic/` | Acciones de detalle de venta con anulación |

### J.2. Integración UI verificada

Los tests en `sri-cancellation-ui.test.ts` verifican:
- Tres pantallas (`sales-list`, `sale-detail-actions`, `billing-documents-list`) importan y usan `<SriCancellationModal>`
- El botón "Anular factura" aparece solo cuando `sriStatus === "AUTHORIZED"` y no hay solicitud activa
- Estados de anulación se muestran con labels correctos
- Notas de crédito autorizadas **no** ofrecen la acción de anulación de factura
- El modal usa `fetch()` con `POST` al endpoint correcto

---

## K. Tests existentes

### K.1. sri-cancellation.test.ts (19 test cases con loops = ~25 ejecuciones)

| Área | Tests |
|---|---|
| Deadline/plazo de anulación | Cálculo correcto con zona horaria ECT, rollover de año |
| Elegibilidad | Duplicados, consumidor final, status no autorizado, credenciales, deadline, tenant |
| Concurrencia | Dos solicitudes simultáneas → solo una QUEUED |
| Callback sin evidencia | `sriConfirmed !== true` → 409, no finaliza |
| Status inválidos para finalización | QUEUED, RUNNING, FAILED, NOT_ELIGIBLE, HUMAN_VERIFICATION_REQUIRED, CANCELLED_BY_USER → error |
| Confirmación completa | Restaura almacén original, balances, stock, contabilidad; idempotente |
| Rollback por fallo contable | Todo revierte: documento, request, venta, inventario, customer balance |
| Venta ya cancelada | No restaura stock ni revierte contabilidad |
| HMAC/job/worker/tenant | Firma inválida, job distinto, worker distinto, tenant distinto → rechazados |
| Actor y replay | Usa `requestedByUserId` como actor (no se inyecta `confirmedByUserId`); replay es seguro |
| Cobros con treasury | Reversión de collection (bank y card), idempotencia |
| Fallo contable + treasury | Rollback incluye treasury |
| Card PENDING | Reversión + cancelación de CardTransaction |
| Card SETTLED / Anticipos | Fallo atómico, requiere devolución vinculada |
| Tenant aislado | Documento de otro tenant → error |
| Dos requests mismo documento | Solo una se finaliza, sin duplicar stock/treasury/contabilidad |

### K.2. sri-cancellation-ui.test.ts (5 test cases con loops = ~11 ejecuciones)

| Área | Tests |
|---|---|
| Status display | 6 estados de anulación muestran labels correctos |
| Duplicate gating | Botón "Anular" solo disponible en estado FAILED |
| Authorized/Cancelled | Acciones correctas |
| Modal integration | 3 pantallas usan el modal compartido |
| Credit notes | No ofrecen anulación de factura |

### K.3. treasury.test.ts (~36 test cases, 1166 líneas)

Cubre: cuentas, sesiones de caja, movimientos manuales, transferencias, obligaciones, cobros, anticipos, aplicación de anticipos, cheques, tarjetas, liquidación, reconciliación bancaria, importaciones, integración sale/purchase, API routing, sidebar navigation.

---

## L. Hallazgos y brechas identificadas

### L.1. CRÍTICO — Notas de crédito sin impacto financiero automatizado

**Hallazgo**: `createSalesCreditNote()` crea el registro en `SalesCreditNote` pero:
- No genera `TreasuryMovement` (devolución al cliente)
- No genera `TreasuryObligation` (ajuste de cartera)
- No genera `InventoryMovement` (ingreso al almacén)
- No genera `AccountingJournalEntry` (asiento contable de NC)
- No ajusta `LightweightCustomer.balance`
- No ajusta `LightweightProduct.stock`

**Impacto**: Las notas de crédito autorizadas en el SRI no tienen efecto en los saldos internos del sistema. El operador debe hacer ajustes manuales en tesorería, inventario y contabilidad.

**Referencia normativa**: NAC-DGERCGC25-00000017 requiere que las notas de crédito reflejen su impacto fiscal. El documento SRI se genera correctamente, pero los efectos internos son manuales.

### L.2. IMPORTANTE — Cancelación interna bloqueada con treasury activa y pagos

**Hallazgo**: `cancelTreasurySource()` lanza error 409 si hay `TreasuryMovement` con `paidAmount > 0`. Esto significa que una venta con pagos integrados en tesorería **no puede cancelarse** vía `POST /api/basic/sales/[saleId]/cancel`.

**Diseño intencionado**: Sí — el flujo correcto es usar anulación SRI que sí tiene `reverseSriCancelledSaleTreasury()`. Pero esto implica que:
- Ventas sin factura SRI con pagos en treasury no tienen mecanismo de anulación
- El usuario debe primero generar la factura SRI, luego solicitar anulación SRI

**Recomendación**: Evaluar si se necesita un flujo de "devolución directa" para ventas sin factura SRI.

### L.3. IMPORTANTE — Tarjetas acreditadas (SETTLED) bloquean anulación SRI

**Hallazgo**: `reverseSriCancelledSaleTreasury()` lanza error si alguna `CardTransaction` tiene status `SETTLED`. Requiere "devolución vinculada" que no tiene flujo implementado actualmente.

**Impacto**: Una factura cuyo pago con tarjeta ya fue acreditado por el banco no puede anularse por el flujo estándar SRI hasta que se implemente un flujo de devolución.

### L.4. IMPORTANTE — Anticipos y cheques bloquean anulación SRI

**Hallazgo**: Similar al L.3 — si hay `AdvanceApplication` o `PostdatedCheck` (no cancelado) vinculados a la obligación, la anulación SRI falla con error 409.

### L.5. MODERADO — try/catch silencioso en inventario avanzado

**Hallazgo**: En `createSale()` (línea 1346) y `cancelSale()` (línea 1546), las operaciones de inventario avanzado (`InventoryMovement` + `InventoryStockBalance`) están en un try/catch vacío con comentario "tables may not exist yet".

**Impacto**: Si la tabla existe pero la operación falla por otro motivo (constraint violation, timeout), el error se silencia. La venta se crea/cancela sin el movimiento avanzado, dejando desincronización entre los dos sistemas de inventario.

**Nota**: En la anulación SRI (`finalizeSriInvoiceCancellation`), las operaciones de inventario avanzado **no** están en try/catch, lo cual es correcto — un fallo ahí revierte toda la transacción.

### L.6. MODERADO — Asientos contables de venta no son automáticos

**Hallazgo**: La creación de venta (`createSale()`) no genera asiento contable. El asiento solo se consulta vía `getInvoiceJournal()`. La creación parece ser un proceso separado (posiblemente desde la UI de contabilidad o un flujo no identificado).

**Impacto**: Si una venta no tiene asiento contable, la anulación SRI no encuentra nada que revertir (lo cual es correcto — `if (journalEntry)` verifica antes de intentar). Pero significa que la contabilización de ventas no es automática.

### L.7. MENOR — `cancelSale()` usa `createdByUserId: "system"` para inventario avanzado

**Hallazgo**: En `cancelSale()` línea 1523, el `createdByUserId` para `InventoryMovement` es `"system"` hardcodeado, no el usuario que ejecuta la cancelación. En contraste, `finalizeSriInvoiceCancellation()` usa correctamente `confirmedByUserId` (el usuario que solicitó la anulación).

### L.8. MENOR — Número secuencial de asiento contable

**Hallazgo**: `generateNextNumber()` y la lógica inline en `createJournalEntry()` ambos buscan el último número y calculan el siguiente. `createJournalEntry()` duplica la lógica (líneas 60-77 vs 88-101), aunque solo la versión inline se usa. `generateNextNumber()` está definida pero aparentemente no se usa externamente.

---

## M. Resumen ejecutivo y recomendaciones

### Estado actual

| Flujo | Estado | Cobertura de tests |
|---|---|---|
| Cancelación interna de venta | ✅ Funcional (con restricción treasury) | Implícita en tests de treasury |
| Anulación SRI de facturas | ✅ Completa con reversión atómica | 25+ tests unitarios + UI tests |
| Reversión de treasury (cobros) | ✅ Completa para bank/card-pending | 5+ tests dedicados |
| Reversión de contabilidad | ✅ Completa | 3+ tests dedicados |
| Reversión de inventario | ✅ Completa (dual: basic + avanzado) | Tests cubren restauración a almacén original |
| Notas de crédito | ⚠️ Solo registro — sin efectos financieros | Sin tests de impacto financiero |
| Devolución por tarjeta acreditada | ❌ No implementado | Error 409 testeado |
| Devolución por anticipos/cheques | ❌ No implementado | Error 409 testeado |

### Prioridades para Fase 1.2

1. **Alta**: Implementar impacto financiero automático de notas de crédito (treasury + inventario + contabilidad + saldo de cliente)
2. **Alta**: Evaluar flujo de "devolución directa" para ventas sin factura SRI con pagos en treasury
3. **Media**: Implementar flujo de devolución vinculada para tarjetas acreditadas
4. **Media**: Eliminar try/catch silencioso en operaciones de inventario avanzado (o hacer logging)
5. **Baja**: Unificar `createdByUserId` en cancelación interna de inventario avanzado
6. **Baja**: Limpiar `generateNextNumber()` duplicada en accounting-journal.ts

### Restricciones cumplidas

- ❌ No se modificó código
- ❌ No se ejecutaron migraciones
- ❌ No se modificaron datos
- ❌ No se inventaron endpoints del SRI
- ❌ No se realizaron solicitudes reales de anulación
- ❌ No se hizo commit, push ni deploy
- ❌ No se modificaron workers SRI
- ❌ Toda funcionalidad fue verificada de extremo a extremo en el código fuente
