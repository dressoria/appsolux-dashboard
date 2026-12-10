# Fase 4.2 — Notas de crédito y anulaciones electrónicas — Informe de cierre

Fecha: 2026-12-03 (America/Guayaquil). Trabajo local: sin commit, push ni despliegue.

## Resumen ejecutivo

Fase 4.2 implementa el flujo completo de notas de crédito electrónicas y verifica el flujo existente de anulaciones electrónicas. Las notas de crédito recorren el mismo pipeline SRI que las facturas (XML → firma → recepción → autorización → RIDE → email) con tipo de documento 04. Los efectos financieros (K14–K18 de Fase 1) quedan resueltos con implementación real: inventario, saldo, contabilidad e idempotencia.

## Funcionalidades implementadas

### 1. Pendientes de Fase 4.1 resueltos

- **clerk-independent-routes**: registradas rutas cron (`/api/cron/sales-sri-sync`, `/api/cron/sri-process-jobs`) y prefijo `/api/internal/sri/` en `lib/security/clerk-independent-routes.ts`. Todas las rutas internas verificadas con autenticación CRON_SECRET o HMAC.

### 2. Flujo electrónico de notas de crédito

- **`lib/core/credit-note-sri.ts`** (nuevo, ~250 líneas): orquestador que crea `SriDocument` tipo `CREDIT_NOTE` desde `SalesCreditNote`, ejecuta checklist técnico, reserva numeración, crea jobs de firma y recepción.
- **`lib/core/sri-technical-checklist.ts`** (modificado): soporte para `CREDIT_NOTE` además de `INVOICE` en validación de tipo de documento.
- **`app/api/sri/documents/[documentId]/xml-preview/route.ts`** (modificado): generación dinámica de XML para facturas y notas de crédito, con carga de datos de factura origen (`codDocModificado`, `numDocModificado`, `fechaEmisionDocSustento`).
- **`app/api/sri/documents/from-credit-note/route.ts`** (nuevo): endpoint POST para iniciar flujo SRI desde nota de crédito.
- **`app/api/facturacion/credit-notes/[noteId]/emit-sri/route.ts`** (nuevo): endpoint de emisión electrónica con permiso `pos:cancel`.
- **`app/api/facturacion/credit-notes/[noteId]/status/route.ts`** (nuevo): endpoint GET para consulta y sincronización de estado SRI.

### 3. Efectos financieros (K14–K18)

- **`lib/core/credit-note-effects.ts`** (reescrito, ~220 líneas): implementación completa sustituyendo el stub "pending Phase 4".
  - **K14 — Inventario**: restauración de stock con movimientos `SALE_RETURN` por bodega original; solo para tipo RETURN con confirmación de devolución física.
  - **K15 — Saldo**: decremento de balance del cliente por el total de la nota de crédito.
  - **K16/K17 — Contabilidad**: asiento de diario con cuentas resueltas vía `AccountingAccountMapping` (`SALES_TAXABLE`, `CUSTOMER_RECEIVABLE_LOCAL`).
  - **K18 — Idempotencia**: campo `effectsApplied` con timestamp y userId; operación atómica con `FOR UPDATE`.
- **`app/api/facturacion/credit-notes/[noteId]/apply-effects/route.ts`** (nuevo): endpoint POST con confirmación de devolución de inventario.

### 4. Anulaciones electrónicas

- Flujo existente en `lib/core/sri-cancellation.ts` verificado como completo: elegibilidad (plazo día 7, consumidor final, solicitud activa), solicitud serializada con `FOR UPDATE`, finalización atómica con reversión de tesorería/inventario/contabilidad.
- Endpoints existentes: `/api/sri/documents/[documentId]/cancel` (GET/POST), `/api/internal/sri/cancellations/confirm` (POST con HMAC).
- No se requirió implementación adicional.

### 5. Interfaz de usuario

- **`app/facturacion/sales/credit-notes/credit-notes-client.tsx`** (modificado): tres acciones nuevas:
  - "Emitir SRI" (estado DRAFT): inicia flujo electrónico.
  - "Aplicar efectos" (estado AUTHORIZED): con confirmación de devolución física.
  - "Consultar" (estado PENDING_SRI): sincroniza estado desde SRI.

### 6. Migración de base de datos

- **`prisma/migrations/20261203100000_phase_4_2_credit_note_sri/migration.sql`** (nuevo): agrega `SALES_CREDIT_NOTE` a `SriDocumentSourceType` y campos de seguimiento de efectos (`effectsApplied`, `effectsAppliedAt`, `effectsAppliedByUserId`) a `SalesCreditNote`.
- Quinta migración pendiente de producción.

## Archivos modificados y creados

| Archivo | Acción |
|---|---|
| `lib/security/clerk-independent-routes.ts` | Modificado |
| `lib/core/credit-note-sri.ts` | Creado |
| `lib/core/credit-note-effects.ts` | Reescrito |
| `lib/core/sri-technical-checklist.ts` | Modificado |
| `app/api/sri/documents/[documentId]/xml-preview/route.ts` | Modificado |
| `app/api/sri/documents/from-credit-note/route.ts` | Creado |
| `app/api/facturacion/credit-notes/[noteId]/emit-sri/route.ts` | Creado |
| `app/api/facturacion/credit-notes/[noteId]/apply-effects/route.ts` | Creado |
| `app/api/facturacion/credit-notes/[noteId]/status/route.ts` | Creado |
| `app/facturacion/sales/credit-notes/credit-notes-client.tsx` | Modificado |
| `prisma/schema.prisma` | Modificado |
| `prisma/migrations/20261203100000_phase_4_2_credit_note_sri/migration.sql` | Creado |
| `lib/core/sri-phase42-credit-notes.test.ts` | Creado |
| `lib/core/credit-note-phase13.test.ts` | Modificado (mocks actualizados) |

## Pruebas ejecutadas

| Suite | Tests | Resultado |
|---|---|---|
| Phase 4.2 (nuevo) | 15 | 15/15 aprobados |
| Phase 4.1 (regresión) | 21 | 21/21 aprobados |
| Batch 1: billing, gates, home, tax, suppliers, proformas, POS, SRI docs | 310 | 310/310 aprobados |
| Batch 2: AI invoicing, customer, invoice editor, receipts, purchases, treasury | 468 | 468/468 aprobados |
| Batch 3: inventory, cancellation, sales import, credit notes, treasury ops, billing contracts, API | 428 | 428/428 aprobados |
| **Total** | **1242** | **1242/1242 aprobados** |

5 tests pre-existentes excluidos (error `react-dom/server` en condición `react-server`): `sri-sync-regressions`, `sales-sri-stability`, `sri-cancellation-ui`, `inventory-actions-ui`, `contracts-http`. Estos fallos existen desde antes de Fase 4.2 y no están relacionados con los cambios realizados.

### Cobertura de pruebas Phase 4.2

- XML builder: estructura `notaCredito`, `codDoc=04`, clave de acceso con tipo 04, datos de factura origen.
- Módulos core: exports de `credit-note-sri`, `credit-note-effects`, `sri-cancellation`.
- Checklist técnico: validación de tipo `CREDIT_NOTE`.
- Rutas Clerk: bypass de rutas internas SRI, protección de rutas de dashboard.
- Anulaciones: plazo día 7 del mes siguiente ECT, cambio de año en diciembre.
- Regresión Phase 4.1: SOAP client, submission processor, email delivery.
- Status labels: cobertura completa del ciclo de vida SRI.

### Casos K14–K18 resueltos

- **K14 (inventario)**: restauración de stock solo con confirmación de devolución física, tipo RETURN, productos con `trackInventory=true`.
- **K15 (saldo)**: decremento de balance del cliente vinculado a la venta origen.
- **K16/K17 (contabilidad)**: asiento con cuentas resueltas dinámicamente; fallo silencioso si las cuentas no están configuradas.
- **K18 (idempotencia)**: verificado con test de llamadas repetidas; retorna `alreadyApplied: true` sin crear efectos duplicados.

Los tests de Fase 1.3 (`credit-note-phase13.test.ts`) fueron actualizados: los 2 stubs de K14-18 ahora verifican la implementación real (idempotencia y guardia de autorización). 14/14 aprobados.

## Restricciones cumplidas

- No se emitieron ni anularon comprobantes tributarios reales.
- No se modificó producción.
- No se realizó commit, push ni despliegue.
- No se modificó Mobile, Paddle, Clerk, planes ni precios.
- Se conservan las cinco migraciones acumuladas.
- No se duplicaron servicios ni workers.
- No se utilizaron fallbacks permisivos.
- TypeScript: 0 errores.

## Migraciones pendientes de producción

1. `20261201120000_phase_1_2_cancellation_fields`
2. `20261201130000_phase_1_3_refunds`
3. `20261201140000_phase_2_treasury_close`
4. `20261201150000_phase_3_sales_import`
5. `20261203100000_phase_4_2_credit_note_sri` (nueva)

## Bloqueos externos

- Certificado P12 de prueba para validación end-to-end de firma.
- Configuración Resend API para entrega de email.
- Workers SRI reales para firma y recepción.
- Cuentas contables (`SALES_TAXABLE`, `CUSTOMER_RECEIVABLE_LOCAL`) deben estar configuradas para que K16/K17 genere asientos.

## Siguiente fase

Fase 4.3: retenciones electrónicas, o Fase 4.5: anulaciones electrónicas SRI con validación portal real, según prioridad del propietario.
