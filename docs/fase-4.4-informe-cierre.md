# Fase 4.4 — Cierre definitivo de sincronización de compras SRI — Informe de cierre

Fecha: 2026-12-06 (America/Guayaquil). Trabajo local: sin commit, push ni despliegue.

## Resumen ejecutivo

Fase 4.4 cierra la sincronización de compras desde el portal SRI. Se auditó el worker externo completo (`sri-purchases-sync-worker`, 26 archivos, ~8800 líneas), se verificó la integración dashboard↔worker (HMAC, import route, deduplicación), se corrigió un bug crítico de autenticación (ruta clerk-independent faltante para `/api/internal/purchases/`), se mejoró el parser XML con sanitización de seguridad, soporte para retenciones (codDoc 07), guías de remisión (codDoc 06), unwrapping de envelopes de autorización SRI, referencias de documentos modificados en NC/ND, y deduplicación por número de documento. Se crearon 69 tests de cierre. No se requirieron migraciones nuevas.

## Hallazgo crítico corregido

**Bug: ruta `/api/internal/purchases/` no registrada como clerk-independent.**

El endpoint `/api/internal/purchases/sri-sync/import-xml` (callback HMAC del worker) NO estaba cubierto por `isClerkIndependentRoute()`. En producción, Clerk middleware bloquearía las solicitudes del worker antes de que la validación HMAC pudiera ejecutarse.

**Corrección:** Se agregó `|| pathname.startsWith("/api/internal/purchases/")` a `lib/security/clerk-independent-routes.ts`.

Nota: Este es el mismo patrón de bug descubierto y corregido en Fase 4.3 para ventas (`/api/internal/sales/`).

## Componentes verificados

### 1. Worker externo (`sri-purchases-sync-worker`)

26 archivos fuente (~8800 líneas) auditados:

- **Autenticación SRI**: Keycloak + login directo legacy, detección de CAPTCHA y bloqueo de cuenta.
- **Consulta de documentos recibidos**: JSF/PrimeFaces AJAX, descarga TXT, parsing TSV con cabeceras dinámicas.
- **Descarga XML**: SOAP vía `downloadXmlBySoap`, validación de contenido XML.
- **Iteración diaria**: `generateDailyDates()` con checkpoint por día completado y `resumeDateFrom()`.
- **Recuperación de sesión**: `loginRetried` con límite de un reintento de autenticación.
- **Reintentos**: NETWORK_ERROR, SRI_UNAVAILABLE, SRI_DOWNLOAD_FAILED, SRI_SESSION_EXPIRED retryable; INVALID_CREDENTIALS, SRI_HUMAN_VERIFICATION_REQUIRED, SRI_ACCOUNT_LOCKED non-retryable.
- **Runs**: `PurchaseSriSyncRun` por intento con métricas detalladas.
- **Scheduler**: `createScheduledJobs()` para auto-sync basado en `PurchaseSriSyncConfig.nextSyncAt`.
- **Anulaciones**: `handleCancellation` + `submitCancellationViaHttp` para solicitudes de anulación ante SRI.
- **Cifrado**: AES-256-GCM para credenciales SRI (`SRI_PURCHASE_CREDENTIAL_MASTER_KEY`).
- **HTTP seguro**: CookieJar con restricción de dominio `sri.gob.ec`.
- **Sin Playwright/Chromium**: HTTP nativo con `node:http`/`node:https`.

### 2. Integración dashboard ↔ worker

- **HMAC**: contrato idéntico en ambos lados (`timestamp\njobId\ntenantId\nbodyHash`, SHA-256). Comparación constant-time. Ventana de 5 minutos.
- **Import callback**: `/api/internal/purchases/sri-sync/import-xml` valida HMAC → verifica job RUNNING → cross-check tenantId → resuelve RUC del tenant → invoca `importPurchaseXml()`.
- **Origen SRI_SYNC**: documentos importados por el worker se distinguen de importaciones manuales.

### 3. Mejoras al parser XML de compras

- **Sanitización de seguridad**: eliminación de DOCTYPE, ENTITY, PI, entity references no estándar. Límite 500KB.
- **Unwrapping de envelope**: extrae `comprobante` del wrapper `autorizacion`, preserva `numeroAutorizacion`, `estado` y `fechaAutorizacion`.
- **Retenciones (codDoc 07)**: parseo de `infoCompRetencion` e `impuestos/impuesto` con campos `codigo`, `codigoRetencion`, `baseImponible`, `porcentajeRetener`, `valorRetenido`. Total calculado como suma de valores retenidos.
- **Guías de remisión (codDoc 06)**: mapeado a tipo OTHER, parseo de `infoGuiaRemision`.
- **Referencias de documentos modificados**: para NC (04) y ND (05), extrae `codDocModificado` y `numDocModificado`.
- **Campo `codDoc`**: expuesto en `ParsedPurchaseXml` para clasificación downstream.
- **Notas en observaciones**: genera nota automática "Modifica factura XXX-XXX-XXXXXXXXX" para NC/ND.

### 4. Deduplicación mejorada (3 capas)

1. `PurchaseDocument` por `accessKey` (unique constraint)
2. `PurchaseDocument` por `documentNumber + documentType + supplierIdentification` (nuevo en Fase 4.4)
3. Worker: validación RUC receptor vs tenant antes de enviar XML

### 5. Tipos de comprobantes procesados

| codDoc | Tipo | Enum | Notas |
|---|---|---|---|
| 01 | Factura de compra | INVOICE | Documento principal |
| 03 | Liquidación de compra | PURCHASE_SETTLEMENT | Emitida por el comprador |
| 04 | Nota de crédito | CREDIT_NOTE | Con referencia a documento modificado |
| 05 | Nota de débito | DEBIT_NOTE | Con referencia a documento modificado |
| 06 | Guía de remisión | OTHER | Almacenada sin efectos |
| 07 | Retención recibida | OTHER | Con detalle de impuestos retenidos |

### 6. Estados operativos

| Estado | Descripción | Efectos |
|---|---|---|
| A. Comprobante recibido | Descargado del SRI, registrado como PurchaseDocument + PurchaseInboxItem | Sin inventario, sin tesorería, sin contabilidad |
| B. Compra histórica | Registrada para consulta, sin operación | Sin efectos financieros |
| C. Compra operativa | Confirmada por el usuario vía `confirmPurchaseReceipt` o registro manual | Inventario, cuentas por pagar, contabilidad |

`importPurchaseXml()` siempre opera en Estado A: crea el documento y el inbox item, sin generar movimientos de inventario, tesorería, pagos ni asientos contables.

### 7. Clasificación automática

- `RuleBasedPurchaseClassifier`: clasificación por reglas configurables por tenant (campo, operador, valor → categoría).
- `classifyPurchaseDocument`: aplica reglas y actualiza `accountingCategoryId` y `deductibilityStatus`.
- Deducibilidad predeterminada: `UNREVIEWED`.

### 8. UI existente verificada

25+ archivos de componentes React cubriendo:
- Descarga automática (`automatic-download`)
- Bandeja de entrada (`inbox`)
- Documentos de compra (`documents`)
- Retenciones (`withholdings`)
- Liquidaciones (`settlements`)
- Proveedores (`suppliers`)
- Nueva compra (`new`)
- Recepción de mercadería (`received`)
- Importación TXT (`txt-import`)
- Vista consolidada (`consolidated`)

## Archivos modificados y creados

| Archivo | Acción |
|---|---|
| `lib/security/clerk-independent-routes.ts` | Modificado (agregado prefijo `/api/internal/purchases/`) |
| `lib/core/purchase-xml-import.ts` | Modificado (sanitización, envelope unwrap, retenciones, guías, NC/ND refs, dedup por número, origen SRI_SYNC) |
| `app/api/internal/purchases/sri-sync/import-xml/route.ts` | Modificado (pasa origen SRI_SYNC) |
| `lib/core/purchases-sri-sync-phase44.test.ts` | Creado (69 tests) |
| `package.json` | Modificado (script `test:sri-phase44`) |

## Pruebas ejecutadas

### Suite Phase 4.4 (nueva)

| Grupo | Tests | Resultado |
|---|---|---|
| A. XML sanitization | 5 | 5/5 aprobados |
| B. Authorization wrapper | 2 | 2/2 aprobados |
| C. Document type parsing | 6 | 6/6 aprobados |
| D. Clerk-independent routes | 4 | 4/4 aprobados |
| E. HMAC contract | 3 | 3/3 aprobados |
| F. Worker architecture | 12 | 12/12 aprobados |
| G. Dashboard sync adapter | 4 | 4/4 aprobados |
| H. Credential security | 2 | 2/2 aprobados |
| I. Schema contracts | 5 | 5/5 aprobados |
| J. Deduplication | 4 | 4/4 aprobados |
| K. Classification | 2 | 2/2 aprobados |
| L. Import route | 4 | 4/4 aprobados |
| M. Operational states | 4 | 4/4 aprobados |
| N. UI components | 8 | 8/8 aprobados |
| O. Restrictions compliance | 4 | 4/4 aprobados |
| **Total Phase 4.4** | **69** | **69/69 aprobados** |

### Regresión

| Suite | Tests | Resultado |
|---|---|---|
| Phase 4.3 (ventas SRI) | 112 | 112/112 aprobados |
| Phase 4.2 (notas de crédito) | 15 | 15/15 aprobados |
| Phase 4.1 (facturación electrónica) | 21 | 21/21 aprobados |
| Purchases module (existente) | 48 | 48/48 aprobados |
| Cancellation/treasury | n/a | Aprobado |
| Billing/gates/home/tax | n/a | Aprobado |
| Inventory/sales import | n/a | Aprobado |
| Treasury (Fase 2) | n/a | Aprobado |
| AI/customer/SRI docs | n/a | Aprobado |

TypeScript: 0 errores en archivos Phase 4.4.

### Worker: tests propios

El repositorio `sri-purchases-sync-worker` mantiene su propia suite de tests (436 líneas) cubriendo: worker integration, checkpoint regressions, received response regressions, SRI cancellation, job claiming, retry logic.

## Restricciones cumplidas

- No se emitieron ni anularon comprobantes tributarios reales.
- No se modificó producción.
- No se realizó commit, push ni despliegue.
- No se modificó Mobile, Paddle, Clerk, planes ni precios.
- Se conservan las cinco migraciones acumuladas (sin nuevas).
- No se duplicaron servicios ni workers.
- No se utilizaron credenciales reales.
- No se inició Fase 4.5.
- No se generó inventario, tesorería ni contabilidad por descargar documentos.

## Migraciones pendientes de producción

1. `20261201120000_phase_1_2_cancellation_fields`
2. `20261201130000_phase_1_3_refunds`
3. `20261201140000_phase_2_treasury_close`
4. `20261201150000_phase_3_sales_import`
5. `20261203100000_phase_4_2_credit_note_sri`

Sin migraciones nuevas en Fase 4.4.

## Bloqueos externos

- Workers SRI reales desplegados y conectados al dashboard.
- Credenciales SRI de prueba para validación end-to-end.
- Certificado P12 de prueba para firma electrónica.
- Configuración Resend API para email.
- Cuentas contables configuradas para efectos financieros.
- Validación real de anulaciones SRI desde portal con credenciales de prueba.

## Siguiente fase

Fase 4.5: anulaciones electrónicas SRI con validación portal real, o auditoría integral (Fase 4.6), según prioridad del propietario.
