# Fase 4.5 — Cierre de comprobantes tributarios adicionales — Informe de cierre

Fecha: 2026-12-07 (America/Guayaquil). Trabajo local: sin commit, push ni despliegue.

## Resumen ejecutivo

Fase 4.5 completa los cuatro comprobantes tributarios restantes del SRI ecuatoriano: liquidación de compra (codDoc 03), nota de débito (codDoc 05), guía de remisión (codDoc 06) y comprobante de retención (codDoc 07). Cada tipo reutiliza el motor de emisión electrónica de Fases 4.1/4.2 sin duplicar firmadores, workers, clientes SOAP ni procesadores de envío. Se verificaron las versiones XML vigentes contra la documentación oficial del SRI. Se actualizó el checklist técnico para validar los cuatro tipos con reglas diferenciadas. Se crearon 56 tests de cierre y se ejecutó regresión completa. Se requirió una migración nueva para dos enum values faltantes.

## Documentación SRI consultada

Se consultó https://www.sri.gob.ec/facturacion-electronica para verificar versiones XML vigentes. Se confirmó:

| codDoc | Tipo | Versión XML | Raíz XML |
|---|---|---|---|
| 01 | Factura | 1.1.0 | `<factura>` |
| 03 | Liquidación de compra | 1.1.0 | `<liquidacionCompra>` |
| 04 | Nota de crédito | 1.1.0 | `<notaCredito>` |
| 05 | Nota de débito | 1.0.0 | `<notaDebito>` |
| 06 | Guía de remisión | 1.1.0 | `<guiaRemision>` |
| 07 | Comprobante de retención | 1.0.0 / 2.0.0 | `<comprobanteRetencion>` |

Los builders existentes ya usaban las versiones correctas. No se requirieron cambios.

## Componentes implementados

### 1. Liquidación de compra (codDoc 03)

- **XML builder existente**: `purchase-settlement-xml.ts` — versión 1.1.0, raíz `<liquidacionCompra>`.
- **Flow module nuevo**: `settlement-sri.ts` — `createDraftSriDocumentFromSettlement()` + `startSriFlowFromSettlement()`.
- Crea `SriDocument` con sourceType `PURCHASE_SETTLEMENT`, documentType `PURCHASE_SETTLEMENT`.
- Líneas creadas como `SriDocumentLine` (productos/servicios del proveedor).
- `customerName` almacena nombre del proveedor (persona retenida).
- Deduplicación por sourceType + sourceId. Concurrencia controlada en transacción.

### 2. Nota de débito (codDoc 05)

- **XML builder existente**: `sri-debit-note-xml.ts` — versión 1.0.0, raíz `<notaDebito>`.
- **Flow module nuevo**: `debit-note-sri.ts` — `createDraftSriDocumentFromDebitNote()` + `startSriFlowFromDebitNote()`.
- Crea `SriDocument` con sourceType `SALES_DEBIT_NOTE`, documentType `DEBIT_NOTE`.
- Carga `SalesDebitNote` con razones (`SalesDebitNoteReason`).
- Verifica que la factura origen esté en estado AUTHORIZED antes de emitir.
- Lock `FOR UPDATE` en `SalesDebitNote` para concurrencia.

### 3. Guía de remisión (codDoc 06)

- **XML builder nuevo**: `sri-remission-guide-xml.ts` — versión 1.1.0, raíz `<guiaRemision>`.
  - Soporta múltiples destinatarios con ítems por destinatario.
  - Referencias a documentos de sustento, documentos aduaneros, rutas, códigos de establecimiento destino.
  - Generación de clave de acceso vía `buildSriAccessKey` con documentType `REFERRAL_GUIDE`.
- **Flow module nuevo**: `remission-guide-sri.ts` — `createDraftSriDocumentFromRemissionGuide()` + `startSriFlowFromRemissionGuide()`.
- Crea `SriDocument` con sourceType `REFERRAL_GUIDE`, documentType `REFERRAL_GUIDE`.
- `grandTotal` = 0 (documentos de transporte no tienen total monetario).
- `customerName` almacena nombre del transportista.

### 4. Comprobante de retención (codDoc 07)

- **XML builders existentes**: `purchase-withholding-xml.ts` (v1.0.0, estructura plana `<impuestos>`) y `purchase-withholding-v2-xml.ts` (v2.0.0, estructura `<docsSustento>`).
- **Flow module nuevo**: `withholding-sri.ts` — `createDraftSriDocumentFromWithholding()` + `startSriFlowFromWithholding()`.
- Crea `SriDocument` con sourceType `PURCHASE_WITHHOLDING`, documentType `WITHHOLDING`.
- Crea `SriWithholdingLine` (líneas de retención) en lugar de `SriDocumentLine` regulares.
- Tipos de retención: IVA (código 2) e Impuesto a la Renta (código 1), con códigos/porcentajes/bases del catálogo SRI.

### 5. Checklist técnico actualizado

`sri-technical-checklist.ts` ampliado para soportar los 6 tipos de documento:

- **Labels de contraparte diferenciados**: "proveedor" (retención/liquidación), "transportista/destinatario" (guía), "cliente" (ventas).
- **Documentos de compra**: identificación de contraparte requerida (FAIL, no WARN).
- **Guía de remisión**: omite validación de total y líneas (pasa con grandTotal=0 y sin líneas).
- **Retención**: usa `withholdingLineCount` en lugar de líneas regulares para validar completitud.
- **Labels de secuencia** adaptados por tipo de documento.
- `loadSriDocumentReadinessContext` incluye `withholdingLines: true` en query Prisma.

### 6. Migración

`20261207100000_phase_4_5_additional_documents/migration.sql`:
- Agrega `SALES_DEBIT_NOTE` y `REFERRAL_GUIDE` al enum `SriDocumentSourceType`.
- Los otros tipos (`PURCHASE_WITHHOLDING`, `PURCHASE_SETTLEMENT`) ya existían.
- Sintaxis `ADD VALUE IF NOT EXISTS` para idempotencia.

## Archivos creados y modificados

| Archivo | Acción |
|---|---|
| `lib/core/settlement-sri.ts` | Creado (flow module liquidación de compra) |
| `lib/core/debit-note-sri.ts` | Creado (flow module nota de débito) |
| `lib/core/remission-guide-sri.ts` | Creado (flow module guía de remisión) |
| `lib/core/withholding-sri.ts` | Creado (flow module retención) |
| `lib/core/sri-remission-guide-xml.ts` | Creado (XML builder guía de remisión) |
| `lib/core/sri-phase45-additional-docs.test.ts` | Creado (56 tests) |
| `lib/core/sri-technical-checklist.ts` | Modificado (soporte 6 tipos, labels, withholdingLines) |
| `prisma/schema.prisma` | Modificado (enum values SALES_DEBIT_NOTE, REFERRAL_GUIDE) |
| `prisma/migrations/20261207100000_phase_4_5_additional_documents/migration.sql` | Creado |
| `package.json` | Modificado (script `test:sri-phase45`) |

## Pruebas ejecutadas

### Suite Phase 4.5 (nueva)

| Grupo | Tests | Resultado |
|---|---|---|
| A. Withholding v1 XML | 3 | 3/3 aprobados |
| B. Withholding v2 XML | 2 | 2/2 aprobados |
| C. Settlement XML | 3 | 3/3 aprobados |
| D. Debit Note XML | 3 | 3/3 aprobados |
| E. Remission Guide XML | 5 | 5/5 aprobados |
| F. Access Key | 3 | 3/3 aprobados |
| G. Technical Checklist | 7 | 7/7 aprobados |
| H. Source Types | 3 | 3/3 aprobados |
| I. Document Types | 1 | 1/1 aprobado |
| J. Flow Module Exports | 4 | 4/4 aprobados |
| K. Shared Engine | 5 | 5/5 aprobados |
| L. XML Versions | 4 | 4/4 aprobados |
| M. Migration | 4 | 4/4 aprobados |
| N. Restrictions | 4 | 4/4 aprobados |
| O. Prisma Models | 3 | 3/3 aprobados |
| P. XML Escaping | 2 | 2/2 aprobados |
| **Total Phase 4.5** | **56** | **56/56 aprobados** |

### Regresión

| Suite | Tests | Resultado |
|---|---|---|
| Phase 4.4 (compras SRI) | 69 | 69/69 aprobados |
| Phase 4.3 (ventas SRI) | 112 | 112/112 aprobados |
| Phase 4.2 (notas de crédito) | 15 | 15/15 aprobados |
| Phase 4.1 (facturación electrónica) | 21 | 21/21 aprobados |
| Purchases module (existente) | 48 | 48/48 aprobados |

TypeScript: 0 errores en archivos Phase 4.5.

## Motor compartido — sin duplicación

Los 4 flow modules reutilizan sin duplicar:

- `createSriSigningJobForDocument` — creación de trabajos de firma
- `createSriSubmissionJobForDocument` — creación de trabajos de envío SOAP
- `getSriDocumentTechnicalChecklist` — checklist técnico previo
- `reserveSriDocumentNumberingForTesting` — reserva de secuencial
- `requireResolvedSriTaxRegime` — perfil tributario del tenant
- `requireTenantOperationalAccess` — verificación de acceso operacional
- `buildSriAccessKey` — generación de clave de acceso (49 dígitos)
- Procesador de envío SOAP (`sri-submission-processor.ts`)
- Worker de firma externo (endpoints `/api/internal/sri/signing/*`)

No se crearon firmadores, workers, clientes SOAP ni motores de emisión nuevos.

## Restricciones cumplidas

- No se emitieron ni anularon comprobantes tributarios reales.
- No se modificó producción.
- No se realizó commit, push ni despliegue.
- No se modificó Mobile, Paddle, Clerk, planes ni precios.
- Se preservan las cinco migraciones existentes; una migración nueva añadida (enum values aditivos).
- No se duplicaron firmadores, workers, clientes SOAP ni motores de emisión.
- No se utilizaron credenciales reales.
- No se aplicaron porcentajes tributarios inventados ni tasas desactualizadas.
- No se generaron descuentos de inventario automáticamente mediante notas de débito.
- No se duplicaron movimientos de stock por guías de remisión.
- No se permitió que una liquidación sustituya indebidamente una factura de proveedor.
- No se confundieron autorizaciones simuladas con autorizaciones reales del SRI.
- No se declaró completo un comprobante solo por tener su parser, modelo Prisma o interfaz.
- No se inició Fase 4.6.

## Migraciones pendientes de producción

1. `20261201120000_phase_1_2_cancellation_fields`
2. `20261201130000_phase_1_3_refunds`
3. `20261201140000_phase_2_treasury_close`
4. `20261201150000_phase_3_sales_import`
5. `20261203100000_phase_4_2_credit_note_sri`
6. `20261207100000_phase_4_5_additional_documents` (nueva)

## Bloqueos externos

- Certificado P12 de prueba para firma electrónica de los 4 nuevos tipos.
- Credenciales SRI de prueba para validación end-to-end.
- Configuración Resend API para entrega de RIDE por email.
- Workers SRI reales desplegados y conectados al dashboard.
- Cuentas contables configuradas para efectos financieros de liquidaciones y retenciones.
- Validación real de anulaciones SRI desde portal con credenciales de prueba.

## Siguiente fase

Fase 4.6: auditoría integral y validación E2E, según prioridad del propietario.
