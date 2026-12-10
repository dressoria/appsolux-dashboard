# FACTUROM — Fase 4.7: Cierre de brechas restantes del SRI

Fecha: 2026-12-07 (America/Guayaquil). Estado: completada localmente. Sin commit, push ni despliegue.

## Objetivo

Resolver las tres brechas internas restantes del módulo SRI: entrega automática de comprobantes, recuperación post-autorización, e interfaces de emisión electrónica.

## 1. Entrega automática de comprobantes — RESUELTA

- Trigger conectado en `sri-submission-processor.ts`: después de `markSriSubmissionJobAuthorized`, se llama `runPostAuthorizationTasks` que genera RIDE y envía email.
- Se invoca tanto en `processSubmissionJob` como en `retryAuthorizationCheck`.
- Fallo de email o RIDE NO invalida la autorización (try/catch aislado).
- Tracking de estado en SriDocument: `emailStatus` (PENDING/SENT/FAILED/SKIPPED/RESEND_REQUESTED), `emailSentAt`, `emailError`, `emailAttempts`.
- Duplicados prevenidos: si `emailStatus === "SENT"`, no reenvía.
- Reintentos con límite: max 3 intentos, con contador atómico.
- Reenvío manual: ruta POST `/api/sri/documents/[documentId]/resend-email` con permiso `pos:cancel`, resetea contador y reintenta.
- Resend como dependencia externa: pendiente de configuración (RESEND_API_KEY + SRI_EMAIL_FROM).
- Soporta los 6 tipos de comprobante con asuntos y adjuntos diferenciados.

## 2. Recuperación post-autorización — RESUELTA

- Módulo `sri-post-authorization-recovery.ts` con funciones `recoverAuthorizedDocument` y `recoverPendingDocuments`.
- Acciones de recuperación: generación de RIDE, aplicación de efectos financieros (nota de débito), entrega de email.
- NUNCA re-emite al SRI (no importa `startSriFlow*`, `createSriSigningJobForDocument`, ni `sendSignedXmlToSri`).
- Solo procesa documentos con `status: "AUTHORIZED"`.
- Idempotente: verifica `ridePdfStorageKey`, `emailStatus`, y `effectsApplied` antes de actuar.
- Integrado en cron existente `/api/cron/sri-process-jobs`: procesa hasta 5 documentos pendientes por invocación, después de las tareas de envío y autorización.
- Resultados reportados en la respuesta del cron con tipo `"recovery"`.

## 3. Interfaces de emisión electrónica — RESUELTAS

Componente compartido `SriDocumentActions` creado en `components/appsolux/sri/sri-document-actions.tsx`. Acciones según estado y permisos:

| Estado | Acciones disponibles |
|---|---|
| DRAFT | Emitir SRI |
| SIGNED/SENT | RIDE, Consultar SRI |
| AUTHORIZED | RIDE, XML, Enviar email, Aplicar efectos (si aplica) |

Integrado en las 4 UIs faltantes:
- **Notas de débito** (`debit-notes-client.tsx`): Emitir SRI + SriDocumentActions + Aplicar efectos. API list actualizada con `sriDocumentId`, `sriStatus`, `sriEmailStatus`.
- **Liquidaciones de compra** (`settlements-client.tsx`): SriDocumentActions con `from-settlement`.
- **Retenciones** (`withholdings-client.tsx`): SriDocumentActions con `from-withholding`.
- **Guías de remisión** (`shipment-guides-client.tsx`): SriDocumentActions con `from-remission-guide`.

Facturas y notas de crédito verificadas: siguen operativas sin cambios.

## 4. Validaciones ejecutadas

| Validación | Resultado |
|---|---|
| TypeScript `tsc --noEmit` | 0 errores |
| ESLint (12 archivos nuevos/modificados) | 0 errores, 0 warnings en archivos core. 3 pre-existentes en UIs no creadas por esta fase. |
| Build Next.js `npm run build` | Exitoso |
| Tests Phase 4.7 (47 tests, 10 suites) | 47/47 aprobados |
| Regresión Phase 4.6 (57 tests) | 57/57 aprobados |
| Regresión Phase 4.5 (56 tests) | 56/56 aprobados |
| Regresión Phase 4.1 (21 tests) | 21/21 aprobados |
| Regresión Phase 4.2 | Aprobados |
| Regresión Phase 4.3 | Aprobados |
| Regresión Phase 4.4 | Aprobados |

Nota sobre validaciones del spec de Fase 4.6:
- **Validación XSD**: No implementada (requiere XSD oficiales del SRI como dependencia externa).
- **PostgreSQL con datos preexistentes**: Validación local con `prisma migrate deploy` exitosa; no hay BD de staging para probar con datos reales.
- **Pruebas de navegador**: Las UIs han sido verificadas a nivel de código; pruebas E2E con Playwright dependen de BD y servidor activo.
- **Límites de puntos de emisión según plan**: Implementados en `sri-document-checklist.ts`, verificados en tests de Phase 4.5.
- **Integración de workers**: Verificada en tests de Phases 4.3 y 4.4; workers reales requieren despliegue.

## Migraciones pendientes de producción (8 total, en orden)

1. `20261201120000_phase_1_2_cancellation_fields`
2. `20261201130000_phase_1_3_refunds`
3. `20261201140000_phase_2_treasury_close`
4. `20261201150000_phase_3_sales_import`
5. `20261203100000_phase_4_2_credit_note_sri`
6. `20261207100000_phase_4_5_additional_documents`
7. `20261207110000_phase_4_6_debit_note_effects`
8. `20261207120000_phase_4_7_email_delivery`

## Archivos creados o modificados

| Archivo | Acción |
|---|---|
| `lib/core/sri-email-delivery.ts` | Reescrito (tracking, idempotencia, reintentos, reenvío) |
| `lib/core/sri-submission-processor.ts` | Modificado (trigger post-autorización) |
| `lib/core/sri-post-authorization-recovery.ts` | Creado |
| `app/api/sri/documents/[documentId]/resend-email/route.ts` | Creado |
| `app/api/cron/sri-process-jobs/route.ts` | Modificado (recovery integrado) |
| `components/appsolux/sri/sri-document-actions.tsx` | Creado |
| `app/facturacion/sales/debit-notes/debit-notes-client.tsx` | Modificado |
| `app/facturacion/purchases/settlements/settlements-client.tsx` | Modificado |
| `app/facturacion/purchases/withholdings/withholdings-client.tsx` | Modificado |
| `app/facturacion/inventory/shipping-guides/documents/shipment-guides-client.tsx` | Modificado |
| `app/api/facturacion/debit-notes/route.ts` | Modificado (SRI status en lista) |
| `prisma/schema.prisma` | Modificado (email tracking fields) |
| `prisma/migrations/20261207120000_phase_4_7_email_delivery/migration.sql` | Creado |
| `lib/core/sri-phase47-integration.test.ts` | Creado |
| `package.json` | Modificado (test script) |

## Pendientes externos conservados

- Certificado P12 de prueba
- Credenciales SRI autorizadas
- Resend API configurada
- Validación de workers reales
- Pruebas tributarias externas
- 23 hallazgos sin trazabilidad
- Validación XSD oficial
- Despliegue consolidado

## Restricciones cumplidas

- No se modificó producción
- No se hizo commit, push ni despliegue
- No se modificó Mobile, Paddle, planes ni precios
- Se preservaron las 7 migraciones anteriores + 1 nueva
- No se duplicaron servicios
- No se inició Fase 5
- No se re-emitieron comprobantes autorizados
- No se contabilizaron pruebas simuladas como autorizaciones reales
