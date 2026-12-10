# FACTUROM — Fase 4.6: Integración y cierre definitivo del SRI

Fecha: 2026-12-07 (America/Guayaquil). Estado: completada localmente. Sin commit, push ni despliegue.

## Objetivo

Verificar y completar la integración end-to-end de los 6 tipos de comprobantes electrónicos SRI, cerrando todas las brechas de conectividad entre flow modules, API routes, XML preview, RIDE, email y efectos financieros.

## Brechas identificadas y resueltas

### API Routes (4 nuevas + 2 entity-level)
- `app/api/sri/documents/from-debit-note/route.ts` — emisión SRI desde nota de débito
- `app/api/sri/documents/from-settlement/route.ts` — emisión SRI desde liquidación de compra
- `app/api/sri/documents/from-withholding/route.ts` — emisión SRI desde retención
- `app/api/sri/documents/from-remission-guide/route.ts` — emisión SRI desde guía de remisión
- `app/api/facturacion/debit-notes/[noteId]/emit-sri/route.ts` — ruta entity-level para nota de débito
- `app/api/facturacion/debit-notes/[noteId]/apply-effects/route.ts` — aplicación de efectos financieros

### XML Preview (1 reescritura mayor)
- `app/api/sri/documents/[documentId]/xml-preview/route.ts` — ahora despacha por `documentType` para los 6 tipos, incluyendo carga de withholding lines y derivación de `fiscalPeriod` desde fecha de emisión.

### RIDE genérico (2 archivos nuevos)
- `lib/core/sri-authorized-xml-parser-generic.ts` — parser genérico de XML autorizado SRI para los 6 codDoc (01, 03, 04, 05, 06, 07). Extrae emisor, contraparte, totales y datos de autorización por tipo.
- `lib/core/sri-ride-generator-generic.ts` — generador RIDE PDF genérico para tipos no-factura. Usa pdf-lib (misma librería que factura).

### RIDE download (1 reescritura)
- `app/api/sri/documents/[documentId]/download-ride/route.ts` — despacho por tipo: factura usa parser+generador detallado, resto usa parser+generador genérico. Nombres de archivo por tipo (ride-factura, ride-nc, ride-nd, ride-liq, ride-ret, ride-guia).

### Email delivery (1 modificación)
- `lib/core/sri-email-delivery.ts` — tipo de documento leído desde SriDocument, asuntos y nombres de adjunto por tipo, generación RIDE genérica para no-facturas.

### Efectos financieros nota de débito (1 archivo nuevo + 1 migración)
- `lib/core/debit-note-effects.ts` — patrón FOR UPDATE → idempotencia → efectos: incremento de saldo cliente (opuesto a NC), asiento contable SALE_DEBIT_NOTE. Sin movimientos de inventario (restricción explícita).
- `prisma/migrations/20261207110000_phase_4_6_debit_note_effects/migration.sql` — agrega effectsApplied/effectsAppliedAt/effectsAppliedByUserId a SalesDebitNote, agrega SALE_DEBIT_NOTE a AccountingSourceType.

## Verificaciones de integridad

| Verificación | Resultado |
|---|---|
| TypeScript `tsc --noEmit` | 0 errores |
| Tests Phase 4.6 (57 tests, 13 suites) | 57/57 aprobados |
| Regresión Phase 4.5 (56 tests) | 56/56 aprobados |
| Regresión Phase 4.1 | Aprobados |
| Regresión Phase 4.2 | Aprobados |
| Regresión Phase 4.3 | Aprobados |
| Regresión Phase 4.4 | Aprobados |

## Motor compartido — sin duplicación

Los 6 tipos de comprobante reutilizan:
- `createSriSigningJobForDocument` — creación de trabajo de firma
- `createSriSubmissionJobForDocument` — creación de trabajo de envío SRI
- `sri-submission-processor.ts` — procesador de envío SOAP (type-agnostic)
- `sri-signing-processor.ts` — procesador de firma XAdES-BES
- `SriDocumentSequence` con FOR UPDATE — numeración secuencial
- `generateAccessKey` — generación de clave de acceso

## Seguridad y aislamiento multitenant

- Todos los flow modules validan `requireTenantOperationalAccess`
- Workers internos autenticados con CRON_SECRET
- Callbacks HMAC SHA-256 con ventana de 5 minutos
- Rutas clerk-independent registradas para `/api/internal/sri/`, `/api/internal/sales/`, `/api/internal/purchases/`
- Guardia de producción `SRI_PRODUCTION_SUBMISSION_ENABLED` activa
- Sin credenciales reales en archivos nuevos

## Efectos financieros por tipo

| Tipo | Efecto |
|---|---|
| Factura (01) | Generación automática al emitir (ventas) |
| Liquidación (03) | Efectos desde workflow de compras, no desde SRI |
| Nota de crédito (04) | Decremento saldo, inventario SALE_RETURN, asiento SALES_CREDIT_NOTE |
| Nota de débito (05) | Incremento saldo, asiento SALE_DEBIT_NOTE, sin inventario |
| Guía de remisión (06) | Sin efectos financieros (grandTotal=0) |
| Retención (07) | Efectos desde workflow de compras, no desde SRI |

## Brechas conocidas documentadas (no implementar)

1. **Email delivery trigger**: `deliverAuthorizedDocumentByEmail` está completa y type-aware pero no tiene trigger automático (no se llama desde submission processor ni desde ninguna ruta). Requiere decisión de UX: ¿automático post-autorización o manual?
2. **Recovery post-autorización**: No existe mecanismo de recuperación para documentos que se quedan en estado intermedio tras fallo de red.
3. **UI de emisión para tipos no-factura**: Las rutas API existen pero no hay botones de emisión en la UI para liquidaciones, retenciones y guías.

## Migraciones pendientes de producción (7 total, en orden)

1. `20261201120000_phase_1_2_cancellation_fields`
2. `20261201130000_phase_1_3_refunds`
3. `20261201140000_phase_2_treasury_close`
4. `20261201150000_phase_3_sales_import`
5. `20261203100000_phase_4_2_credit_note_sri`
6. `20261207100000_phase_4_5_additional_documents`
7. `20261207110000_phase_4_6_debit_note_effects`

## Archivos creados o modificados

| Archivo | Acción |
|---|---|
| `app/api/sri/documents/from-debit-note/route.ts` | Creado |
| `app/api/sri/documents/from-settlement/route.ts` | Creado |
| `app/api/sri/documents/from-withholding/route.ts` | Creado |
| `app/api/sri/documents/from-remission-guide/route.ts` | Creado |
| `app/api/facturacion/debit-notes/[noteId]/emit-sri/route.ts` | Creado |
| `app/api/facturacion/debit-notes/[noteId]/apply-effects/route.ts` | Creado |
| `lib/core/sri-authorized-xml-parser-generic.ts` | Creado |
| `lib/core/sri-ride-generator-generic.ts` | Creado |
| `lib/core/debit-note-effects.ts` | Creado |
| `lib/core/sri-phase46-integration.test.ts` | Creado |
| `prisma/migrations/20261207110000_phase_4_6_debit_note_effects/migration.sql` | Creado |
| `app/api/sri/documents/[documentId]/xml-preview/route.ts` | Reescrito |
| `app/api/sri/documents/[documentId]/download-ride/route.ts` | Reescrito |
| `lib/core/sri-email-delivery.ts` | Modificado |
| `prisma/schema.prisma` | Modificado |
| `package.json` | Modificado |

## Restricciones cumplidas

- No se modificó producción
- No se hizo commit, push ni despliegue
- No se modificó Mobile, Paddle, planes ni precios
- Se mantienen suscripciones mensuales y anuales
- Se preservaron las 6 migraciones anteriores
- No se duplicaron servicios, firmadores ni workers
- No se inició Fase 5
- No se emitieron comprobantes tributarios reales
- No se contabilizaron pruebas simuladas como autorizaciones reales
