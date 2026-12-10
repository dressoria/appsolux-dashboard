# Fase 4.3 — Cierre definitivo de sincronización de ventas SRI — Informe de cierre

Fecha: 2026-12-06 (America/Guayaquil). Trabajo local: sin commit, push ni despliegue.

## Resumen ejecutivo

Fase 4.3 cierra la sincronización de ventas desde el portal SRI. Se verificó la implementación completa del worker externo (`sri-sales-sync-worker`), la integración con el motor de importación V2 de Fase 3, la deduplicación en 5 capas, la seguridad HMAC, el aislamiento multitenant, la compatibilidad con notas de crédito/débito de Fase 4.2, y la infraestructura de UI/scheduler. Se corrigió un bug crítico de autenticación (ruta clerk-independent faltante) y se crearon 112 tests de cierre en dos suites (57 auditoría + 55 funcionalidad nueva). Adicionalmente, se verificaron 38 tests react-dom/server previamente excluidos: todos pasan al ejecutarse sin `--conditions=react-server`.

## Hallazgo crítico corregido

**Bug: ruta `/api/internal/sales/` no registrada como clerk-independent.**

El endpoint `/api/internal/sales/sri-sync/import-xml` (callback HMAC del worker) NO estaba cubierto por `isClerkIndependentRoute()`, que solo reconocía el prefijo `/api/internal/sri/`. En producción, Clerk middleware bloquearía las solicitudes del worker antes de que la validación HMAC pudiera ejecutarse.

**Corrección:** Se agregó `|| pathname.startsWith("/api/internal/sales/")` a `lib/security/clerk-independent-routes.ts`.

## Componentes verificados

### 1. Worker externo (`sri-sales-sync-worker`)

20+ archivos fuente (~3000 líneas) auditados:

- **Autenticación SRI**: Keycloak + login directo legacy, detección de CAPTCHA y bloqueo de cuenta.
- **Consulta de documentos**: JSF/PrimeFaces AJAX por tipo de documento, descarga TXT, parsing TSV.
- **Descarga XML**: SOAP vía `fetchAuthorizedXml`, validación de contenido XML.
- **Iteración diaria**: `generateDailyDates()` con checkpoint por día completado.
- **Recuperación de sesión**: `withSessionRecovery()` con límite de un reintento de autenticación.
- **Heartbeat/Lease**: intervalo 30s, `assertLease()` antes de cada mutación, flag `leaseLost`.
- **Reintentos**: errores transitorios (NETWORK_ERROR, SRI_UNAVAILABLE, etc.) se reintentan; errores permanentes (INVALID_CREDENTIALS, SRI_HUMAN_VERIFICATION_REQUIRED) no.
- **Journal de documentos**: `SalesSriSyncDocument` con upsert idempotente, baseline de intentos previos.
- **Cifrado**: AES-256-GCM para credenciales SRI (`SRI_PURCHASE_CREDENTIAL_MASTER_KEY`).
- **HTTP seguro**: CookieJar con restricción de dominio (solo `sri.gob.ec`), redacción de endpoints en logs.
- **Sin Playwright/Chromium**: HTTP nativo con `node:http`/`node:https`.

### 2. Integración dashboard ↔ worker

- **HMAC**: contrato idéntico en ambos lados (`timestamp\njobId\ntenantId\nbodyHash`, SHA-256). Comparación constant-time. Ventana de 5 minutos.
- **Import callback**: `/api/internal/sales/sri-sync/import-xml` valida HMAC → verifica job RUNNING → cross-check tenantId → resuelve RUC del tenant → invoca `importSalesXml()`.
- **Modo HISTORICAL**: predeterminado, sin efectos operacionales (inventario, tesorería, contabilidad).

### 3. Deduplicación (5 capas)

1. `ExternalSalesDocument` por `accessKey` (unique constraint `@@unique([tenantId, accessKey])`)
2. `ExternalSalesDocument` por `documentNumber` + `documentType`
3. `SriDocument` por `accessKey` (documentos nativos Facturom)
4. `LightweightSale` por `externalReference` (ventas creadas por importación previa)
5. Worker: validación RUC emisor vs tenant antes de enviar XML

### 4. Fase 4.2 (notas de crédito y anulaciones)

- XML parser maneja `codDoc=04` (CREDIT_NOTE) y `codDoc=05` (DEBIT_NOTE), con lectura de `infoNotaCredito`/`infoNotaDebito`.
- Worker TXT parser normaliza códigos de tipo de documento (03→NOTA_DE_CREDITO, 04→NOTA_DE_DEBITO, 06→RETENCION).

### 5. Scheduler y auto-sync

- Cron endpoint autenticado con `CRON_SECRET`, registrado como clerk-independent.
- Scheduler verifica acceso a feature por tenant.
- Frecuencias DAILY/WEEKLY/MONTHLY consistentes entre dashboard y worker.

### 6. UI

- `SyncProgressCard` y `SalesSyncProgressCard` con barra de progreso branded (#1E52F1).
- `useSyncJobs` con polling cada 5 segundos (setTimeout).
- Historial de sincronización con funcionalidad de resume.
- Pestaña de sincronización automática en página de importación de ventas.

### 7. Aislamiento multitenant

- Worker `claimJob`: `NOT EXISTS` subquery para prevenir ejecución concurrente por tenant.
- Import route: cross-check `job.tenantId !== tenantId` del header.
- Worker: `extractIssuerRuc(xml) !== tenantRuc` antes de importar.
- Dashboard: `pg_advisory_xact_lock` con scope `sales-sri:{tenantId}`.

### 8. Endpoint de resultados por documento

- **`app/api/sales-import/sync-jobs/[jobId]/documents/route.ts`** (nuevo): consulta paginada de `SalesSriSyncDocument` por trabajo, con filtro por outcome (IMPORTED/DUPLICATE/REJECTED/ERROR/PENDING) y enriquecimiento desde `ExternalSalesDocument` (tipo, número, cliente, total).

### 9. Vinculación de notas de crédito con factura origen

- **`lib/core/sales-xml-import.ts`** (modificado): extracción de `codDocModificado` y `numDocModificado` desde XML de notas de crédito (codDoc=04) y notas de débito (codDoc=05). Se almacena referencia en `rawPayload.modifiedDocumentNumber` y en `observation` ("Modifica factura XXX-XXX-XXXXXXXXX").
- `ParsedSalesXml` ampliado con campos `modifiedDocumentType` y `modifiedDocumentNumber`.

### 10. Visor de documentos por trabajo

- **`app/facturacion/sales/imports/sync-history/sync-job-documents.tsx`** (nuevo): componente de detalle de documentos por trabajo con filtro por resultado, tabla con tipo/número/cliente/total/fecha, botón "Ver XML" con modal, y paginación.
- **`sync-history-client.tsx`** (modificado): botón "Ver documentos" en cada fila de trabajo, panel expandible con `SyncJobDocuments`.

## Archivos modificados y creados

| Archivo | Acción |
|---|---|
| `lib/security/clerk-independent-routes.ts` | Modificado (agregado prefijo `/api/internal/sales/`) |
| `lib/core/sales-xml-import.ts` | Modificado (campos modifiedDocumentType/Number, observation para NC/ND) |
| `app/api/sales-import/sync-jobs/[jobId]/documents/route.ts` | Creado (endpoint resultados por documento) |
| `app/facturacion/sales/imports/sync-history/sync-job-documents.tsx` | Creado (visor de documentos por trabajo) |
| `app/facturacion/sales/imports/sync-history/sync-history-client.tsx` | Modificado (botón Ver documentos, panel expandible) |
| `lib/core/sri-phase43-sync-closure.test.ts` | Creado (57 tests — auditoría de cierre) |
| `lib/core/sales-sri-sync-phase43.test.ts` | Creado (55 tests — funcionalidad nueva) |
| `lib/core/sales-sri-sync-worker.test.ts` | Modificado (test C02 actualizado para createMany) |
| `lib/core/sri-phase42-credit-notes.test.ts` | Modificado (corrección enum inexistente) |
| `package.json` | Modificado (script `test:sri-phase43` incluye ambas suites) |

## Pruebas ejecutadas

### Suite Phase 4.3 — auditoría de cierre (sri-phase43-sync-closure.test.ts)

| Grupo | Tests | Resultado |
|---|---|---|
| A. Worker repository | 12 | 12/12 aprobados |
| B. Dashboard sync adapter | 6 | 6/6 aprobados |
| C. HMAC authentication | 4 | 4/4 aprobados |
| D. Import XML route | 4 | 4/4 aprobados |
| E. Deduplication | 6 | 6/6 aprobados |
| F. Phase 4.2 integration | 5 | 5/5 aprobados |
| G. Scheduler | 4 | 4/4 aprobados |
| H. UI components | 4 | 4/4 aprobados |
| I. Schema contracts | 4 | 4/4 aprobados |
| J. Multitenant isolation | 4 | 4/4 aprobados |
| K. Restrictions compliance | 4 | 4/4 aprobados |
| **Subtotal** | **57** | **57/57 aprobados** |

### Suite Phase 4.3 — funcionalidad nueva (sales-sri-sync-phase43.test.ts)

| Grupo | Tests | Resultado |
|---|---|---|
| XML parser (factura, NC, ND, wrapper, sanitización) | 6 | 6/6 aprobados |
| Deduplicación (4 capas, unique constraints) | 4 | 4/4 aprobados |
| Vinculación NC/ND con factura origen | 3 | 3/3 aprobados |
| HMAC (contrato, ventana, validación) | 5 | 5/5 aprobados |
| Ciclo de vida de trabajos (lock, resume, stale) | 6 | 6/6 aprobados |
| Auto-sync (frecuencia, feature gate, filtro) | 3 | 3/3 aprobados |
| Worker contracts (HMAC, outcomes, día a día, session, cifrado, heartbeat) | 7 | 7/7 aprobados |
| API de resultados (sesión, paginación, filtro, enriquecimiento) | 3 | 3/3 aprobados |
| Presentación/UI (componente, filtro, visor XML) | 4 | 4/4 aprobados |
| Schema (modelos completos) | 5 | 5/5 aprobados |
| Seguridad (clerk-independent, feature gate, cifrado, multitenant) | 5 | 5/5 aprobados |
| Modo HISTORICAL | 3 | 3/3 aprobados |
| Pre-existing fix (Phase 4.2 enum) | 1 | 1/1 aprobado |
| **Subtotal** | **55** | **55/55 aprobados** |

| **Total Phase 4.3 (ambas suites)** | **112** | **112/112 aprobados** |

### Regresión

| Suite | Resultado |
|---|---|
| Phase 4.2 (notas de crédito) | Aprobado |
| Phase 4.1 (facturación electrónica) | Aprobado |
| Billing, gates, home, tax | Aprobado |
| Treasury, inventory, cancellation | Aprobado |
| Sales import, SRI cancellation, proformas, suppliers | Aprobado |
| AI invoicing, customer, invoice editor, receipts | Aprobado |
| Purchases, SRI documents, SRI final | Aprobado |
| sri-sync-regressions (individual) | Aprobado |
| sales-sri-stability (individual) | Aprobado |
| sri-cancellation-ui (individual) | Aprobado |
| inventory-actions-ui (individual) | Aprobado |
| billing-http (individual) | Aprobado (4 omitidos: sin servidor local) |

### 5 suites react-dom/server previamente excluidas (38 tests)

| Suite | Tests | Script existente |
|---|---|---|
| sri-sync-regressions | 11 | `test:sri-regressions` |
| sales-sri-stability | 13 | `test:sri-sales-stability` |
| sri-cancellation-ui | 9 | `test:sri-cancellation-ui` |
| inventory-actions-ui | 3 | `test:inventory-ui` |
| billing-http (contracts) | 2 | `test:billing-http` |
| **Total** | **38** | **38/38 aprobados** |

Estas suites fallan únicamente cuando se combinan con `--conditions=react-server` (incompatibilidad preexistente con `renderToStaticMarkup` de react-dom/server). Todos los scripts en `package.json` ya están configurados correctamente sin dicha flag. Resolución: documentadas como operativas; el conflicto es una limitación conocida del test runner, no un defecto funcional.

TypeScript: 0 errores en archivos Phase 4.3. 1 error preexistente en Phase 4.2 (`SriDocumentSourceTypeScalarFieldEnum`).

## Worker: 140+ tests propios

El repositorio `sri-sales-sync-worker` mantiene su propia suite de 140+ tests cubriendo: login, session, cookies, redirect/domain, navigation, XML validation, credential decrypt, HMAC, issuer RUC, import results, job status, HTTP session, security, operational modes, utilities, observability, Keycloak, password, JSF, TXT parsing, SOAP, HTML entities, config, sync checkpoint, backoff, next sync, incremental date, historical sync, delays, daily dates, resume, worker integration.

## Restricciones cumplidas

- No se emitieron ni anularon comprobantes tributarios reales.
- No se modificó producción.
- No se realizó commit, push ni despliegue.
- No se modificó Mobile, Paddle, Clerk, planes ni precios.
- Se conservan las cinco migraciones acumuladas (sin nuevas).
- No se duplicaron servicios ni workers.
- No se utilizaron credenciales reales.
- No se inició Fase 4.4 (compras).

## Migraciones pendientes de producción

1. `20261201120000_phase_1_2_cancellation_fields`
2. `20261201130000_phase_1_3_refunds`
3. `20261201140000_phase_2_treasury_close`
4. `20261201150000_phase_3_sales_import`
5. `20261203100000_phase_4_2_credit_note_sri`

Sin migraciones nuevas en Fase 4.3.

## Bloqueos externos

- Workers SRI reales desplegados y conectados al dashboard.
- Credenciales SRI de prueba para validación end-to-end.
- Certificado P12 de prueba para firma electrónica.
- Configuración Resend API para email.
- Cuentas contables configuradas para efectos financieros.

## Siguiente fase

Fase 4.4: compras e inventario, o Fase 4.5: anulaciones electrónicas SRI con validación portal real, según prioridad del propietario.
