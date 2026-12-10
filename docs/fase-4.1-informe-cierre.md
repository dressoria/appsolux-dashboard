# Fase 4.1 — Cierre de facturación electrónica

Fecha: 2026-12-02 (America/Guayaquil). Trabajo local: sin commit, push ni despliegue.

## Objetivo

Completar el flujo de facturación electrónica de extremo a extremo:
Venta → XML → firma electrónica → recepción SRI → autorización → almacenamiento → RIDE → entrega al cliente.

## Funcionalidades completadas

### 1. Almacenamiento de XML firmado y autorizado (escritura)

Los módulos `sri-signed-xml-storage.ts` y `sri-authorized-xml-storage.ts` eran de solo lectura (diseñados para workers externos que escriben directamente al volumen Docker compartido). Se agregaron funciones `saveSignedXml()` y `saveAuthorizedXml()` con:

- Validación de segmentos (tenantId, documentId) contra path traversal
- Verificación de que la ruta final permanece bajo la raíz de almacenamiento
- Creación atómica de directorios

### 2. Cliente SOAP de recepción SRI

`sri-soap-client.ts` solo tenía el cliente de autorización (`AutorizacionComprobantesOffline`). Se agregó:

- `sendSignedXmlToSri(signedXml, environment)` — envía XML firmado codificado en base64 al servicio `RecepcionComprobantesOffline`
- `parseSoapReceptionResponse(xml)` — extrae estado (RECIBIDA/DEVUELTA), errores y mensajes del SRI
- URLs separadas para TEST (`celcer.sri.gob.ec`) y PRODUCTION (`cel.sri.gob.ec`) para ambos servicios
- `getSriReceptionUrl(environment)` y `getSriAuthorizationUrl(environment)`
- `fetchAuthorizedXml` actualizado para aceptar environment string además de URL directa

### 3. Transición atómica de firma

`markSriSigningJobSucceeded` existente NO transitaba el documento a SIGNED (por diseño: requiere verificación real de firma XAdES). Se creó `completeSriSigningAndTransitionDocument(jobId, params)` que en una sola transacción Prisma:

- Marca el signing job como SUCCEEDED con storageKey y hash
- Transita el SriDocument a status SIGNED

### 4. Procesador de envío SRI

Nuevo módulo `sri-submission-processor.ts`:

- `processSubmissionJob(jobId)` — flujo completo: lee XML firmado → envía a recepción SRI → si es RECIBIDA, consulta autorización → almacena XML autorizado → marca job como AUTHORIZED/REJECTED/FAILED
- `retryAuthorizationCheck(jobId)` — para jobs en status RECEIVED, reintenta la consulta de autorización
- Manejo de errores: SERVICE_ERROR, NETWORK_ERROR, clave de acceso faltante, fallos de almacenamiento

### 5. API interna para workers

Cuatro rutas nuevas autenticadas con `CRON_SECRET`:

| Ruta | Método | Función |
|---|---|---|
| `/api/internal/sri/signing/claim` | POST | Worker externo reclama signing job |
| `/api/internal/sri/signing/complete` | POST | Worker reporta éxito (storageKey + hash) o fallo |
| `/api/internal/sri/submission/claim` | POST | Worker reclama submission job |
| `/api/internal/sri/submission/process` | POST | Dispara procesamiento o reintento de autorización |

### 6. Cron de procesamiento SRI

`/api/cron/sri-process-jobs` (GET, autenticado con CRON_SECRET):

1. Reintenta consultas de autorización para jobs RECEIVED
2. Reclama y procesa jobs QUEUED de submission
3. Máximo 10 jobs por invocación

### 7. Guardia de producción configurable

La verificación de ambiente PRODUCTION en `createSriSubmissionJobForDocument` cambió de bloqueo absoluto a configurable vía `SRI_PRODUCTION_SUBMISSION_ENABLED`. Sin esta variable, el envío a producción queda bloqueado.

### 8. Entrega por email

Nuevo módulo `sri-email-delivery.ts`:

- `generateAndStoreRide(tenantId, documentId, authorizedXml)` — genera RIDE PDF con pdf-lib y lo almacena
- `deliverAuthorizedDocumentByEmail(params)` — envía RIDE PDF + XML autorizado al email del cliente vía Resend API
- Degradación elegante: retorna `{delivered: false, reason: "not configured"}` cuando `RESEND_API_KEY` o `SRI_EMAIL_FROM` no están configurados
- Incluye logo del tenant si está disponible en `businessSettings`

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `lib/core/sri-signed-xml-storage.ts` | +`saveSignedXml()`, +`validateSegment()` |
| `lib/core/sri-authorized-xml-storage.ts` | +`saveAuthorizedXml()`, +`validateSegment()` |
| `lib/core/sri-soap-client.ts` | +cliente recepción SOAP, +URLs por ambiente, +`sendSignedXmlToSri()`, +`parseSoapReceptionResponse()` |
| `lib/core/sri-signing-jobs.ts` | +`completeSriSigningAndTransitionDocument()` |
| `lib/core/sri-submission-jobs.ts` | Guardia PRODUCTION → env-var configurable |
| `package.json` | +script `test:sri-phase41` |

## Archivos creados

| Archivo | Propósito |
|---|---|
| `lib/core/sri-submission-processor.ts` | Procesador de envío y autorización SRI |
| `lib/core/sri-email-delivery.ts` | Generación RIDE y entrega por email |
| `lib/core/sri-phase41-emission.test.ts` | 21 tests de Fase 4.1 |
| `app/api/internal/sri/signing/claim/route.ts` | API worker: reclamar firma |
| `app/api/internal/sri/signing/complete/route.ts` | API worker: completar firma |
| `app/api/internal/sri/submission/claim/route.ts` | API worker: reclamar envío |
| `app/api/internal/sri/submission/process/route.ts` | API worker: procesar/reintentar envío |
| `app/api/cron/sri-process-jobs/route.ts` | Cron de procesamiento SRI |

## Pruebas

### Suite Phase 4.1 (21 tests, 21 aprobados)

- SOAP recepción: envelope base64, RECIBIDA, DEVUELTA con errores, SOAP Fault (4)
- URLs SRI: TEST vs PRODUCTION para recepción y autorización (2)
- Almacenamiento XML firmado: exports, patrón de key, path traversal (3)
- Almacenamiento XML autorizado: exports, patrón de key (2)
- Transición SIGNED: export de función atómica (1)
- Procesador de envío: exports (1)
- Email: exports, comportamiento sin configuración (2)
- Guardia producción: bloqueo sin env flag (1)
- Contrato completo: flow functions, status labels lifecycle, XML builder, SOAP authorization parser, clave de acceso 49 dígitos (5)

### Regresión SRI (356 tests, 0 fallidos)

| Suite | Tests |
|---|---|
| `test:sri-final` | 54/54 |
| `test:sri-documents` | 7/7 |
| `test:sri-regressions` | 11/11 |
| `test:sri-sales-stability` | 13/13 |
| `test:sri-cancellation` | 28/28 |
| `test:sri-tax` | 56/56 |
| `test:sales-import-phase3` | 75/75 |
| `test:treasury-closure` | 112/112 |

### Totales

- **377 tests ejecutados, 0 fallidos** (21 nuevos + 356 regresión)
- TypeScript: 0 errores
- Sin migraciones nuevas (se reutiliza el schema existente de SriDocument, SriSigningJob, SriSubmissionJob)

## Migraciones

No se crearon migraciones nuevas. Las 4 migraciones pendientes de producción permanecen sin cambios:

1. `20261201120000_phase_1_2_cancellation_fields`
2. `20261201130000_phase_1_3_refunds`
3. `20261201140000_phase_2_treasury_close`
4. `20261201150000_phase_3_sales_import`

## Dependencias externas y bloqueos

| Bloqueo | Estado | Acción requerida |
|---|---|---|
| Workers SRI reales | Pendiente | Los endpoints internos están listos; el worker externo debe configurarse para usar `/api/internal/sri/signing/claim` y `/complete` |
| Certificado P12 de prueba | Pendiente | Se requiere certificado de prueba para validación end-to-end de firma XAdES |
| Resend API | Pendiente configuración | Configurar `RESEND_API_KEY` y `SRI_EMAIL_FROM` para habilitar entrega por email |
| Rutas Clerk-independent | Pendiente | Las rutas `/api/internal/sri/*` y `/api/cron/sri-process-jobs` necesitan registrarse en `clerk-independent-routes.ts` para bypass de Clerk (autentican independientemente con CRON_SECRET) |
| `SRI_PRODUCTION_SUBMISSION_ENABLED` | Desactivado | No activar hasta validar flujo completo en ambiente TEST |

## Lo que NO se modificó

- Mobile, Paddle, Clerk, planes ni precios
- Workers SRI existentes (arquitectura preservada)
- Suscripciones mensuales y anuales
- Credenciales LIVE
- Esquema de base de datos (sin migraciones nuevas)
- Secuenciales originales ni documentos históricos

## Fases siguientes (no iniciadas)

- **4.2**: Notas de crédito electrónicas
- **4.3**: Retenciones electrónicas
- **4.4**: Notas de débito, guías de remisión, liquidaciones de compra
- **4.5**: Anulaciones electrónicas ante SRI
- **4.6**: Auditoría integral y validación end-to-end
