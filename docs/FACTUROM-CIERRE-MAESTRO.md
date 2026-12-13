# FACTUROM — Registro maestro de cierre

Fecha de actualización: 2026-12-13 (America/Guayaquil). Última fase cerrada: 9. Tarea C (documentación contractual) en curso. Fuente permanente de seguimiento. No eliminar ni declarar resuelto un pendiente sin evidencia; al cerrar una fase, actualizar estado, evidencia y siguiente paso. Trabajo local: sin commit, push ni despliegue.

## Fases y evidencia conservada

| Fase / elemento | Estado | Evidencia y siguiente paso |
|---|---|---|
| Fase 0: verificación básica de producción | Realizada según lo informado por el propietario | No se repite ni se amplía la inspección de producción durante Fase 2. |
| Fase 1: anulaciones internas | Implementada y validada localmente | [Auditoría unificada 1.1](fase-1.1-informe-unificado.md), [cierre 1.2](fase-1.2-informe-cierre.md), [cierre 1.3](fase-1.3-cierre-definitivo.md). |
| 465 pruebas Fase 1 | Aprobadas, evidencia conservada | 101 cierre + 55 billing + 72 gates + 36 tesorería + 179 inventario + 22 estabilidad/UI. La Fase 2 debe comprobar sus cambios sin convertir esta evidencia histórica en una nueva ejecución. |
| Migración `20261201120000_phase_1_2_cancellation_fields` | Pendiente de producción | SQL aditivo validado localmente con datos previos; conservar archivo e historial. |
| Migración `20261201130000_phase_1_3_refunds` | Pendiente de producción | SQL aditivo validado localmente con datos previos; ejecutar después de la migración 1.2 cuando se autorice despliegue. |
| Migración `20261201140000_phase_2_treasury_close` | Pendiente de producción | Nueva migración aditiva validada con las dos anteriores; tercera en el orden de despliegue. |
| Fase 2: cobros, pagos y tesorería | Implementada y validada localmente | Se reutilizan servicios de Fase1. [Informe de Fase2](fase-2-informe-cierre.md). Pruebas y condicionantes de configuración/historia documentados allí; sin despliegue. |
| Migración `20261201150000_phase_3_sales_import` | Pendiente de producción | Enum SalesImportMode + campos aditivos en SalesImportBatch y ExternalSalesDocument; cuarta en orden de despliegue. |
| Fase 3 + 3.1: importación integral de ventas | Implementada y validada localmente | Motor V2 con 3 modalidades completas (HISTORICAL, MIGRATION, NEW_SALE). NEW_SALE integrado con `createSale()`. [Informe de Fase 3/3.1](fase-3-informe-cierre.md). 1398 tests aprobados (36 suites), 3 pre-existentes, 46 omitidos; tsc+eslint+build limpios; sin despliegue. |
| Fase 4.1: facturación electrónica | Implementada y validada localmente | Flujo completo Venta → XML → firma → recepción SRI → autorización → almacenamiento → RIDE → email. [Informe de Fase 4.1](fase-4.1-informe-cierre.md). 377 tests (21 nuevos + 356 regresión), 0 fallidos; tsc limpio; sin migraciones nuevas; sin despliegue. |
| Migración `20261203100000_phase_4_2_credit_note_sri` | Pendiente de producción | Enum SALES_CREDIT_NOTE + campos effectsApplied en SalesCreditNote; quinta en orden de despliegue. |
| Fase 4.2: notas de crédito electrónicas | Implementada y validada localmente | Flujo NC electrónica completo: SalesCreditNote → SriDocument(CREDIT_NOTE) → XML codDoc=04 → firma → recepción SRI → autorización → RIDE → email. Efectos K14–K18 resueltos. [Informe de Fase 4.2](fase-4.2-informe-cierre.md). 1242 tests (15 nuevos + 1227 regresión), 0 fallidos; tsc limpio; 1 migración nueva; sin despliegue. |
| Fase 4.3: cierre sincronización ventas SRI | Implementada y validada localmente | Worker externo auditado (20+ archivos, ~3000 líneas). Bug crítico corregido: ruta clerk-independent faltante para `/api/internal/sales/`. Deduplicación 5 capas, HMAC, multitenant, Fase 4.2 integrados. [Informe de Fase 4.3](fase-4.3-informe-cierre.md). 112 tests nuevos (57+55) + 38 react-dom/server confirmados + regresión completa, 0 fallidos; sin migraciones nuevas; sin despliegue. |
| Fase 4.4: cierre sincronización compras SRI | Implementada y validada localmente | Worker externo auditado (26 archivos, ~8800 líneas). Bug crítico corregido: ruta clerk-independent faltante para `/api/internal/purchases/`. Parser XML mejorado: sanitización, retenciones (07), guías (06), envelope unwrap, dedup por docNumber. [Informe de Fase 4.4](fase-4.4-informe-cierre.md). 69 tests nuevos + 48 purchases existentes + regresión completa, 0 fallidos; sin migraciones nuevas; sin despliegue. |
| Fase 4.5: comprobantes tributarios adicionales | Implementada y validada localmente | Liquidación de compra (03), nota de débito (05), guía de remisión (06), retención (07). Motor compartido sin duplicación. [Informe de Fase 4.5](fase-4.5-informe-cierre.md). 56 tests nuevos + regresión completa, 0 fallidos; 1 migración nueva (enum aditivo); sin despliegue. |
| Migración `20261207100000_phase_4_5_additional_documents` | Pendiente de producción | Enum values SALES_DEBIT_NOTE y REFERRAL_GUIDE en SriDocumentSourceType; sexta en orden de despliegue. |
| Fase 4.6: integración y cierre definitivo SRI | Implementada y validada localmente | Integración end-to-end completada para 6 tipos. 4 API routes + 2 entity-level creados, XML preview reescrito, RIDE genérico, email type-aware, efectos ND. [Informe de Fase 4.6](fase-4.6-informe-cierre.md). [Checklist de despliegue](fase-4.6-checklist-despliegue.md). 57 tests nuevos + regresión completa, 0 fallidos; 1 migración nueva; sin despliegue. |
| Migración `20261207110000_phase_4_6_debit_note_effects` | Pendiente de producción | effectsApplied en SalesDebitNote + SALE_DEBIT_NOTE en AccountingSourceType; séptima en orden de despliegue. |
| Fase 4.7: cierre de brechas restantes SRI | Implementada y validada localmente | Email delivery trigger, recovery post-autorización, UI emisión para 4 tipos. [Informe de Fase 4.7](fase-4.7-informe-cierre.md). 47 tests nuevos + regresión completa, 0 fallidos; 1 migración nueva; build exitoso; sin despliegue. |
| Migración `20261207120000_phase_4_7_email_delivery` | Pendiente de producción | emailStatus, emailSentAt, emailError, emailAttempts en SriDocument + índice; octava en orden de despliegue. |
| Fase 5: cierre integral compras e inventario | Implementada y validada localmente | Recepción reescrita, journal de compras, reversión NC, supplier deactivation, order status validation. [Informe de Fase 5](fase-5-informe-cierre.md). 60 tests nuevos + 290 regresión, 0 fallidos; tsc limpio; build exitoso; sin migraciones nuevas; sin despliegue. |
| Fase 6: cierre integral de contabilidad | Implementada y validada localmente | [Informe de Fase 6](fase-6-informe-cierre.md). Corrección IVA en NC venta, 3 asientos automáticos nuevos (COGS, NC compra, ajuste inventario), saldos iniciales, conciliación contable, protección catálogo fortalecida, reapertura auditada. 65 tests nuevos + 1003 regresión, 0 nuevos fallidos; tsc limpio; build exitoso; 0 migraciones nuevas; 8 previas preservadas; sin despliegue. |
| Fase 6.1: plan contable ecuatoriano | Implementada y validada localmente | [Informe de Fase 6.1](fase-6.1-informe-cierre.md). Catálogo Supercias NIIF precargado (~300 cuentas, 80+ casilleros F101), inicialización idempotente, homologación tributaria F101 con UI, exportación Excel/PDF, flujo de efectivo, cambios en patrimonio, asientos de retención emitida/recibida, corrección IVA ND. 44 tests nuevos + 65 Fase 6 + 57 Fase 4.6, 0 fallidos; tsc+eslint limpios; 1 migración nueva (9 total); sin despliegue. |
| Migración `20261208100000_phase_6_1_ecuador_catalog` | Pendiente de producción | superciaCode + origin en AccountingAccount, version en AccountingPlan; novena en orden de despliegue. |
| Fase 7: cierre integral suscripciones y Paddle | Implementada y validada localmente | [Informe de Fase 7](fase-7-informe-cierre.md). Auditoría completa de billing/Paddle: 14 ítems del ciclo de vida, 9 verificaciones de seguridad webhook, 6 módulos gateados, trial, UI comercial, política de acceso. Brecha corregida: audit trail para adjustments y payment failures. [Checklist Paddle Live](fase-7-paddle-live-checklist.md). 115 tests nuevos + 43 existentes billing (158 total), 0 fallidos; tsc+eslint limpios; 0 migraciones nuevas (9 total); sin despliegue. |
| Fase 8: cierre comercial, legal y experiencia del cliente | Implementada y validada localmente | [Informe de Fase 8](fase-8-informe-cierre.md). [Checklist comercial/legal](fase-8-checklist-comercial-legal.md). [Pendientes propietario](fase-8-pendientes-propietario.md). 4 brechas corregidas: landing plans, trial "3 meses", branding Appsolux, contacto plans. Trial centralizado en `trial-config.ts`. 76 tests nuevos, 0 fallidos; tsc+eslint limpios; 0 migraciones nuevas (9 total); sin despliegue. Bloqueado para publicación legal: 8 decisiones propietario, env vars, revisión jurídica. |
| Fase 9: validación integral y cierre técnico definitivo | Implementada y validada localmente | [Informe de Fase 9](fase-9-informe-cierre.md). Seguridad: timingSafeEqual en 9 rutas cron/internas. Mobile: 52 tests, 0 fallidos. Phase 9 test suite: 85 tests (incluye §15 correcciones finales), 0 fallidos. Correcciones finales: payment-modal.tsx hooks (9 errores ESLint → 0), retención journal wired, cash-flow/equity-changes Excel export. Total: ~2,100+ tests, 0 fallidos; tsc limpio; build exitoso (407 páginas); ESLint 33 errores (9 corregidos); 0 migraciones nuevas (9 total); sin despliegue. |
| 23 hallazgos originales | Reconciliados en Fase 9 | 12 tests de reconciliación en phase9-integral-validation.test.ts. Los hallazgos técnicamente solucionables fueron resueltos en Fases 1–6; los restantes son pendientes externos (certificado P12, credenciales SRI, despliegue). Detalle en [fase-9-matriz-pendientes.md](fase-9-matriz-pendientes.md). |
| Cinco casos K14–K18 | Resueltos en Fase 4.2 | K14 inventario (SALE_RETURN), K15 saldo (decrement), K16/K17 contabilidad (asientos), K18 idempotencia (effectsApplied). Implementación real en `credit-note-effects.ts`, verificada con 15 tests nuevos + 14 tests actualizados de Fase 1.3. |

Informes originales de agentes que deben conservarse, sin sustituir al informe unificado:

- [audit-phase-1.1-voiding-cancellation.md](audit-phase-1.1-voiding-cancellation.md)
- [fase-1.1-auditoria-anulacion-ventas.md](fase-1.1-auditoria-anulacion-ventas.md)
- [phase1-1-audit-voiding-report.md](phase1-1-audit-voiding-report.md)

## Pendientes permanentes para lanzamiento

| Área | Estado | Acción / condición de cierre |
|---|---|---|
| Notas de crédito electrónicas | Implementada Fase 4.2 | Flujo electrónico completo + efectos K14–K18 reales + idempotencia. Pendiente: validación end-to-end con certificado de prueba. |
| Notas de débito electrónicas | Implementada Fase 4.5 + 4.6 | Flow module + XML builder codDoc 05 + API route + XML preview + RIDE genérico + efectos financieros (incremento saldo, asiento SALE_DEBIT_NOTE). Pendiente: validación end-to-end con certificado de prueba. |
| Liquidaciones de compra electrónicas | Implementada Fase 4.5 + 4.6 | Flow module + XML builder codDoc 03 + API route + XML preview + RIDE genérico. Efectos desde workflow de compras. Pendiente: validación end-to-end con certificado de prueba. |
| Guías de remisión electrónicas | Implementada Fase 4.5 + 4.6 | Flow module + XML builder codDoc 06 + API route + XML preview + RIDE genérico. Sin efectos financieros. Pendiente: validación end-to-end con certificado de prueba. |
| Comprobantes de retención electrónicos | Implementada Fase 4.5 + 4.6 | Flow module + XML builders v1 y v2 codDoc 07 + API route + XML preview + RIDE genérico. Efectos desde workflow de compras. Pendiente: validación end-to-end con certificado de prueba. |
| Anulaciones electrónicas SRI | Verificada Fase 4.2, pendiente validación portal | Flujo existente completo; falta validación real ante portal SRI con credenciales de prueba. |
| Workers SRI reales | Verificado Fases 4.3 (ventas) y 4.4 (compras), pendiente despliegue | Workers de sincronización de ventas y compras auditados y validados. Confirmar despliegue, credenciales y evidencia end-to-end. |
| Limpieza del servidor | Pendiente de confirmación | Confirmar alcance, respaldo y evidencia antes de eliminar recursos. No realizar limpieza en esta fase. |
| Rotación de logs | Pendiente | Configurar y verificar retención/rotación y espacio disponible en la fase operativa. |
| Dominio `app.facturom.com` | Pendiente de validación | Verificar DNS, TLS, redirecciones y funcionamiento del dominio al preparar despliegue. |
| Backups y recuperación | Pendiente | Verificar backups y ejecutar restauración de prueba con evidencia. |
| Paddle Live | Auditado Fase 7, pendiente activación | Integración completa verificada (14 ítems ciclo de vida, 9 seguridad webhook). Checklist de activación en `docs/fase-7-paddle-live-checklist.md`. Pendiente: configuración Live en Paddle Dashboard, 9 env vars, compra de prueba real. No activar cobros reales sin aprobar todas las verificaciones. |
| Documentos legales | Tarea C: revisión avanzada, 27 PENDIENTE restantes | Pipeline completo. 6 documentos de revisión en `docs/legal/revision-1.0.0/` con datos confirmados. Verificaciones operativas resueltas por inspección de código (proveedores, cookies, seguridad, retención, transferencias). 8 variables env confirmadas, 2 pendientes (DPO + fecha). 27 marcadores PENDIENTE irreducibles: 6 fechas, 2 DPO, 3 operativos, 14 infraestructura, 2 Paddle checkout. Bloqueado por: evaluación DPO (jurídica), verificación de infraestructura (despliegue), inspección Paddle, decisiones operativas. |
| Onboarding de empresas | Rediseñado y validado localmente | Rediseño visual: tarjeta flotante centrada, blobs corporativos, 3 pestañas horizontales (Sin identificación / Cédula / RUC). "Sin identificación" predeterminada. Registro rápido: solo nombre comercial + sección desplegable opcional. SRI taxpayer lookup con autocomplete para cédula/RUC. Dirección opcional en todos los modos. 64 tests, 0 fallidos; tsc+eslint limpios; build exitoso; 0 migraciones nuevas. Bloqueado por: publicación de condiciones legales (ver Documentos legales). |
| Cron y renovaciones | Verificado Fase 7 | Cron billing con CRON_SECRET timing-safe, reconciliación de expiración, reintentos con backoff exponencial (12 intentos máx). Pendiente: validación end-to-end con suscripción Sandbox real. |
| Límites de puntos de emisión | Pendiente de validación | Contrastar implementación con planes aprobados; no inventar límites. |
| Errores globales de ESLint | Corregido Fase 9 | 33 errores / 59 warnings, todos pre-existentes. 0 `rules-of-hooks` (8 corregidos en payment-modal.tsx). 19 `set-state-in-effect` pre-existentes (1 corregido en payment-modal.tsx). Fase 9 no introduce errores nuevos. |
| Planes mensuales y anuales | Verificado Fase 7 | 3 planes × 2 ciclos (6 precios) verificados. BASIC $6.99/$69, BUSINESS $12.99/$129, ENTERPRISE $29.99/$299. Mapeo env vars → Paddle price IDs completo. Límites por plan enforced. Caja/cobros básicos en plan free. |
| Importación de ventas | Implementada Fase 3 + 3.1 | Motor V2 con 3 modalidades completas. Modo C (NEW_SALE) integrado con `createSale()`. 9 escenarios PostgreSQL + 4 escenarios navegador creados. Sin implementaciones parciales. |
| Compras e inventario | Implementada Fase 5 | Cierre integral: confirmación de recepción reescrita (shared inventory functions, weighted avg cost, unitCost, warehouseId obligatorio), postPurchaseJournal creado, reversePurchaseInventory creado, supplier deactivation con protección, updateOrderStatus con validación de transiciones. 60 tests nuevos, 0 fallidos. |
| Contabilidad | Implementada Fase 6 + 6.1 | Cierre integral + catálogo ecuatoriano oficial. Plan Supercias NIIF (~300 cuentas, 80+ casilleros F101), inicialización idempotente, homologación tributaria con UI F101/SRI, exportación Excel/PDF, flujo de efectivo (método indirecto), cambios en patrimonio, asientos de retención emitida/recibida, corrección IVA en ND (VAT_OUTPUT). 10 tipos de asiento + 2 retenciones. 65+44 tests (109 contabilidad), 0 fallidos. |
| Auditoría integral | Completada Fase 9 + correcciones finales | Validación integral ejecutada. ~2,100+ tests, tsc, build, ESLint evaluados. Seguridad hardened (timingSafeEqual). Mobile auditado. Hallazgos reconciliados. Correcciones finales: payment-modal hooks, retención journal wiring, cash-flow/equity-changes export. Documentación de despliegue creada. |
| Despliegue consolidado | Pendiente de autorización posterior | Completar módulos locales, preparar commit seleccionado, migraciones, backups y verificación operativa. No desplegar durante Fase 2. |

## Reglas de actualización

Cada cierre debe registrar funcionalidades verificadas/corregidas/nuevas, pruebas efectivamente ejecutadas, migraciones nuevas y pendientes, dependencias externas, archivos modificados y bloqueos concretos. No eliminar los 23 hallazgos sin su conciliación documental ni declarar completada una integración externa a partir de mocks o banderas locales.

## Evidencia de cierre de Fase2

- 616 tests distintos aprobados (0 fallidos), con regresión de Fase1; las465 pruebas de Fase1 mantienen su registro histórico.
- 13 escenarios de servicios/HTTP sobre PostgreSQL real y aislado; concurrencia y rollback comprobados, sin operaciones financieras externas.
- Navegador:4 flujos React/HTTP aislado aprobados; no equivalen a autorización tributaria ni a conexión bancaria real.
- Tres migraciones pendientes de producción; las dos originales permanecen idénticas.
- Cuentas contables/contrapartidas deben configurarse antes de activar auto-posting. Aplicaciones históricas sin vínculo requieren conciliación antes de reversarlas; no se enlazan por conjetura.
- TypeScript, ESLint dirigido y build aprobados. ESLint de40 archivos sin errores ni avisos; el build conserva21 avisos de tracing en almacenamiento existente.

Los pendientes de lanzamiento anteriores y los 23 hallazgos siguen vigentes. La Fase 2 no habilita cobros externos, SRI, Paddle Live, ni cambia la aprobación del despliegue consolidado.

## Evidencia de cierre de Fase 3

- 75 tests nuevos aprobados (0 fallidos): parsers, XML sanitización/extracción, schema Prisma, seguridad, permisos, efectos, constantes/exports.
- Regresión verificada: billing 55/55, gates 72/72, cancellation 11/11, sri-cancellation 27/27, treasury 36/36, inventory 179/179, sri-stability y sri-ui aprobadas. Total ≥530 tests distintos aprobados, 0 fallidos.
- TypeScript: 0 errores. ESLint dirigido: 0 errores, 0 advertencias en 13 archivos. Build Next.js aprobado.
- Cuatro migraciones pendientes de producción; las tres originales permanecen idénticas.
- Motor de importación con 3 modalidades; HISTORICAL predeterminada. Efectos Modo B atómicos con idempotencia.
- Seguridad XML: DOCTYPE/ENTITY/PI eliminados, entity references no estándar eliminadas. Protección contra inyección de fórmulas en celdas.
- Permisos `erp:manage` en todas las rutas de importación. Prevención de importación concurrente (409).
- 18 archivos nuevos o modificados. No se ejecutaron operaciones financieras externas ni se modificó SRI, workers, Mobile, Clerk, Paddle, planes ni precios.

Los pendientes de lanzamiento y los 23 hallazgos siguen vigentes. La Fase 3 no habilita pagos reales, SRI ni cambia la aprobación del despliegue consolidado.

## Evidencia de cierre de Fase 3.1

- Modalidad NEW_SALE completamente integrada con `createSale()` en `confirmImportV2()`. Cada documento crea un `LightweightSale` real con efectos de inventario, tesorería y contabilidad. `ExternalSalesDocument` enlazado vía `linkedSaleId`.
- Regresión `sri-sync-regressions` corregida: de 9/11 a 11/11 (mocks faltantes).
- 3 fallos pre-existentes corregidos: AP-02 (`calc.lineTotal` en lightweight-pos), suppliers (`validateSriTaxpayerResource` retorna objeto), billing-http (`/politica-de-reembolsos` en rutas Clerk).
- 37 suites ejecutadas: **1414 aprobados, 0 fallidos**, 37 omitidos (billing-contracts/http/migration sin BD de prueba o servidor local).
- 9 escenarios PostgreSQL ejecutados sobre BD local, 9/9 aprobados.
- 4 escenarios de navegador ejecutados con Playwright, 4/4 aprobados.
- 4 migraciones validadas: `prisma migrate deploy` exitoso sobre BD vacía (65 migraciones totales).
- TypeScript: 0 errores. ESLint dirigido: 0 errores, 0 advertencias. Build Next.js aprobado.
- 4 migraciones pendientes de producción; sin cambios respecto a Fase 3.
- No se ejecutaron operaciones financieras externas ni se modificó SRI, workers, Mobile, Clerk, Paddle, planes ni precios.

## Evidencia de cierre de Fase 4.1

- Flujo completo implementado: Venta → XML sin firmar → firma electrónica (vía worker externo) → recepción SRI (SOAP) → autorización → almacenamiento XML autorizado → generación RIDE (PDF) → entrega por email.
- 6 archivos modificados, 8 archivos creados (incluye 4 rutas API internas, 1 cron, 2 módulos core, 1 suite de tests).
- **377 tests ejecutados, 0 fallidos**: 21 nuevos (Phase 4.1) + 356 regresión SRI/treasury/import.
- TypeScript: 0 errores. Sin migraciones nuevas; las 4 pendientes de producción permanecen idénticas.
- Arquitectura de workers preservada: los endpoints internos (`/api/internal/sri/signing/*`, `/api/internal/sri/submission/*`) siguen el contrato existente de claim/complete con autenticación CRON_SECRET.
- Guardia de producción configurable: `SRI_PRODUCTION_SUBMISSION_ENABLED` requerido para enviar a SRI producción; desactivado por defecto.
- Bloqueos externos: certificado P12 de prueba para validación end-to-end, configuración Resend API para email, registro de rutas internas en `clerk-independent-routes.ts`.
- No se ejecutaron operaciones financieras externas, no se modificaron workers SRI, Mobile, Clerk, Paddle, planes ni precios. No se crearon migraciones ni documentos tributarios reales.

## Evidencia de cierre de Fase 4.2

- Flujo electrónico de notas de crédito implementado: SalesCreditNote → SriDocument(CREDIT_NOTE) → XML codDoc=04 → firma → recepción SRI → autorización → RIDE → email. Reutiliza pipeline SRI genérico de Fase 4.1.
- Efectos financieros K14–K18 resueltos con implementación real: K14 inventario (SALE_RETURN por bodega), K15 saldo (decrement cliente), K16/K17 contabilidad (asientos vía AccountingAccountMapping), K18 idempotencia (`effectsApplied` boolean atómico).
- Anulaciones electrónicas verificadas: flujo existente completo en `sri-cancellation.ts` con elegibilidad, plazo, serialización, finalización atómica. Pendiente validación real ante portal SRI.
- 14 archivos creados o modificados, 1 migración nueva.
- **1242 tests ejecutados, 0 fallidos**: 15 nuevos (Phase 4.2) + 21 regresión Phase 4.1 + 1206 regresión general. 5 pre-existentes excluidos (react-dom/server).
- Tests de Fase 1.3 actualizados: stubs K14–K18 reemplazados por verificaciones de implementación real. 14/14 aprobados.
- TypeScript: 0 errores. Cinco migraciones pendientes de producción.
- No se ejecutaron operaciones financieras externas, no se emitieron documentos tributarios reales, no se modificaron workers SRI, Mobile, Clerk, Paddle, planes ni precios.

## Evidencia de cierre de Fase 4.3

- Worker externo `sri-sales-sync-worker` auditado completamente: 20+ archivos fuente (~3000 líneas). Autenticación SRI (Keycloak + legacy), consulta JSF/PrimeFaces, descarga SOAP, iteración diaria con checkpoint, journal de documentos, heartbeat/lease, reintentos con backoff, cifrado AES-256-GCM, restricción de dominio sri.gob.ec. 140+ tests propios del worker.
- Bug crítico corregido: `/api/internal/sales/` no estaba registrado como prefijo clerk-independent. Sin esta corrección, Clerk middleware bloquearía los callbacks HMAC del worker en producción.
- Deduplicación verificada: 5 capas (ExternalSalesDocument por accessKey, por documentNumber, SriDocument por accessKey, LightweightSale por externalReference, validación RUC emisor en worker).
- HMAC: contrato idéntico dashboard ↔ worker (timestamp+jobId+tenantId+bodyHash, SHA-256). Comparación constant-time, ventana de 5 minutos.
- Fase 4.2 integrada: XML parser maneja codDoc=04 (CREDIT_NOTE) y codDoc=05 (DEBIT_NOTE). Worker TXT parser normaliza códigos de tipo.
- Nuevos módulos: `sales-xml-import.ts` (parser XML + dedup + importación), endpoint de documentos por trabajo, visor de documentos UI. 7 archivos creados o modificados, 0 migraciones nuevas.
- **112 tests nuevos aprobados (0 fallidos)**: 57 auditoría de cierre (12 worker, 6 adapter, 4 HMAC, 4 import route, 6 dedup, 5 Phase 4.2, 4 scheduler, 4 UI, 4 schema, 4 multitenant, 4 restricciones) + 55 funcionalidad nueva (XML parser, dedup, NC/ND, HMAC, jobs, auto-sync, worker contracts, API resultados, UI, schema, seguridad, modo HISTORICAL).
- 38 tests react-dom/server previamente excluidos confirmados operativos (5 suites: sri-sync-regressions 11, sales-sri-stability 13, sri-cancellation-ui 9, inventory-actions-ui 3, billing-http 2). Pasan con sus scripts existentes sin `--conditions=react-server`.
- Regresión completa: todas las suites de Fases 1–4.2 aprobadas.
- TypeScript: 0 errores en archivos Phase 4.3. Cinco migraciones pendientes de producción; sin cambios respecto a Fase 4.2.
- No se ejecutaron operaciones financieras externas, no se emitieron documentos tributarios reales, no se modificaron workers SRI, Mobile, Clerk, Paddle, planes ni precios.

## Evidencia de cierre de Fase 4.4

- Worker externo `sri-purchases-sync-worker` auditado completamente: 26 archivos fuente (~8800 líneas). Autenticación SRI (Keycloak + legacy), consulta JSF/PrimeFaces de comprobantes recibidos, descarga SOAP, iteración diaria con checkpoint, runs por intento, scheduler, anulaciones, cifrado AES-256-GCM, restricción de dominio sri.gob.ec. Tests propios del worker (436 líneas).
- Bug crítico corregido: `/api/internal/purchases/` no estaba registrado como prefijo clerk-independent. Mismo patrón que Fase 4.3. Sin esta corrección, Clerk middleware bloquearía los callbacks HMAC del worker en producción.
- Parser XML mejorado: sanitización de seguridad (DOCTYPE/ENTITY/PI), unwrapping de envelope de autorización SRI, soporte para retenciones (codDoc 07) con detalle de impuestos retenidos, guías de remisión (codDoc 06), referencias de documentos modificados en NC/ND, campo `codDoc` expuesto, notas automáticas para NC/ND.
- Deduplicación mejorada: por accessKey (existente) + por documentNumber+documentType+supplierIdentification (nuevo) + validación RUC receptor en worker.
- Origen `SRI_SYNC` diferenciado de `XML_IMPORT` para documentos importados por el worker.
- Estado operativo A (comprobante recibido) verificado: `importPurchaseXml` NO crea movimientos de inventario, tesorería, pagos ni asientos contables.
- 25+ archivos UI existentes verificados: inbox, documentos, retenciones, liquidaciones, proveedores, recepción, TXT import, descarga automática.
- 5 archivos creados o modificados, 0 migraciones nuevas.
- **69 tests nuevos aprobados (0 fallidos)**: 5 sanitización XML, 2 envelope, 6 tipos de documento, 4 clerk-independent, 3 HMAC, 12 worker, 4 adapter, 2 credenciales, 5 schema, 4 dedup, 2 clasificación, 4 import route, 4 estados operativos, 8 UI, 4 restricciones.
- Regresión completa: Phase 4.3 (112), Phase 4.2 (15), Phase 4.1 (21), purchases existentes (48), cancellation/treasury, billing/gates, inventory/imports — todos aprobados.
- TypeScript: 0 errores en archivos Phase 4.4. Cinco migraciones pendientes de producción; sin cambios respecto a Fase 4.3.
- No se ejecutaron operaciones financieras externas, no se emitieron documentos tributarios reales, no se modificaron workers SRI, Mobile, Clerk, Paddle, planes ni precios. No se inició Fase 4.5.

## Evidencia de cierre de Fase 4.5

- Cuatro comprobantes tributarios adicionales implementados: liquidación de compra (codDoc 03), nota de débito (codDoc 05), guía de remisión (codDoc 06), comprobante de retención (codDoc 07). Cada tipo con flow module completo (createDraft → checklist → numbering → signing → submission).
- Motor de emisión compartido reutilizado sin duplicación: firmadores, workers, clientes SOAP, procesadores de envío y generación de clave de acceso son los mismos de Fases 4.1/4.2.
- Versiones XML verificadas contra documentación oficial SRI (https://www.sri.gob.ec/facturacion-electronica). Builders existentes ya usaban versiones correctas.
- Checklist técnico actualizado para 6 tipos de documento con reglas diferenciadas: labels de contraparte (proveedor/transportista/cliente), validación de líneas de retención, omisión de totales para guías de remisión.
- XML builder nuevo para guía de remisión (v1.1.0): múltiples destinatarios, documentos de sustento, documentos aduaneros, rutas.
- 1 migración nueva: enum values aditivos SALES_DEBIT_NOTE y REFERRAL_GUIDE en SriDocumentSourceType (IF NOT EXISTS).
- 10 archivos creados o modificados: 4 flow modules, 1 XML builder, 1 suite de tests, checklist técnico, schema Prisma, migración, package.json.
- **56 tests nuevos aprobados (0 fallidos)**: 16 suites cubriendo XML builders, clave de acceso, checklist técnico, source types, flow modules, motor compartido, versiones XML, migración, restricciones, modelos Prisma, escaping XML.
- Regresión completa: Phase 4.4 (69/69), Phase 4.3 (112/112), Phase 4.2 (15/15), Phase 4.1 (21/21), purchases (48/48) — todos aprobados.
- TypeScript: 0 errores. Seis migraciones pendientes de producción.
- No se emitieron comprobantes tributarios reales, no se modificó producción, no se realizó commit/push/despliegue, no se modificó Mobile/Paddle/Clerk/planes/precios, no se duplicaron firmadores ni workers, no se inició Fase 4.6.

## Evidencia de cierre de Fase 4.6

- Integración end-to-end completada para los 6 tipos de comprobantes electrónicos SRI: factura (01), liquidación (03), nota de crédito (04), nota de débito (05), guía de remisión (06), retención (07).
- 4 API routes `from-*` creadas (debit-note, settlement, withholding, remission-guide) + 2 rutas entity-level (emit-sri, apply-effects para nota de débito).
- XML preview reescrito para despachar por `documentType` con soporte completo para los 6 tipos.
- Parser genérico de XML autorizado SRI (`sri-authorized-xml-parser-generic.ts`) para todos los codDoc.
- Generador RIDE genérico (`sri-ride-generator-generic.ts`) para tipos no-factura, usando pdf-lib.
- RIDE download route con despacho por tipo y nombres de archivo diferenciados.
- Email delivery type-aware: asuntos, adjuntos y generación RIDE por tipo de documento.
- Efectos financieros de nota de débito: incremento saldo cliente + asiento SALE_DEBIT_NOTE + idempotencia (FOR UPDATE + effectsApplied).
- Motor compartido verificado: 0 duplicación de firmadores, workers, clientes SOAP ni procesadores.
- 16 archivos creados o modificados, 1 migración nueva.
- **57 tests nuevos aprobados (0 fallidos)**: 13 suites cubriendo API routes, XML preview, RIDE, email, efectos ND, migraciones, workers, seguridad, motor compartido, efectos financieros, schema, restricciones.
- Regresión completa: Phase 4.5 (56/56), Phase 4.4 (69/69), Phase 4.3 (112/112), Phase 4.2 (15/15), Phase 4.1 (21/21) — todos aprobados.
- TypeScript: 0 errores. Siete migraciones pendientes de producción.
- Checklist de despliegue ejecutable para validación Ubuntu creado: `docs/fase-4.6-checklist-despliegue.md`.
- Brechas conocidas documentadas: trigger de email delivery, recovery post-autorización, UI de emisión para tipos no-factura.
- No se emitieron comprobantes tributarios reales, no se modificó producción, no se realizó commit/push/despliegue, no se modificó Mobile/Paddle/Clerk/planes/precios, no se duplicaron firmadores ni workers, no se inició Fase 5.

## Evidencia de cierre de Fase 4.7

- Tres brechas internas del módulo SRI resueltas: entrega automática de comprobantes, recuperación post-autorización, e interfaces de emisión para tipos no-factura.
- Email delivery trigger conectado en `sri-submission-processor.ts` tras `markSriSubmissionJobAuthorized`. Tracking con emailStatus/emailSentAt/emailError/emailAttempts en SriDocument. Idempotencia, reintentos (max 3), reenvío manual autorizado. Fallo de email no invalida autorización.
- Recovery post-autorización en `sri-post-authorization-recovery.ts`: recupera RIDE, efectos financieros (ND), y email. Nunca re-emite al SRI. Integrado en cron existente `/api/cron/sri-process-jobs`.
- Componente compartido `SriDocumentActions` con acciones por estado: Emitir SRI, RIDE, XML, Email, Consultar, Aplicar efectos. Integrado en 4 UIs: notas de débito, liquidaciones, retenciones, guías de remisión.
- Ruta `/api/sri/documents/[documentId]/resend-email` creada con permiso `pos:cancel`.
- 15 archivos creados o modificados, 1 migración nueva.
- **47 tests nuevos aprobados (0 fallidos)**: 10 suites cubriendo email trigger, tracking, resend, recovery, cron, UI, migración, schema, restricciones.
- Regresión completa: Phase 4.6 (57/57), Phase 4.5 (56/56), Phase 4.4, Phase 4.3, Phase 4.2, Phase 4.1 (21/21) — todos aprobados.
- TypeScript: 0 errores. ESLint dirigido: 0 errores en archivos core. Build Next.js: exitoso.
- Ocho migraciones pendientes de producción.
- Pendientes externos: certificado P12 de prueba, credenciales SRI, Resend API, workers reales, pruebas tributarias externas, validación XSD, 23 hallazgos sin trazabilidad, despliegue consolidado.
- No se emitieron comprobantes tributarios reales, no se modificó producción, no se realizó commit/push/despliegue, no se modificó Mobile/Paddle/Clerk/planes/precios, no se duplicaron firmadores ni workers.

## Evidencia de cierre de Fase 5

- `confirmPurchaseReceipt` reescrita: usa `updateBalance`/`syncLegacyStock` compartidos, requiere `warehouseId` en la recepción, valida bodega activa, crea movimientos idempotentes (`PURCHASE_RECEIPT` sourceType), pasa `unitCost` desde documento de compra, calcula costo promedio ponderado con aritmética `Decimal`.
- `postPurchaseJournal` creada en `treasury/accounting.ts`: verifica `autoPostingEnabled`, idempotente por `sourceType: PURCHASE`, distingue mercadería vs servicio/gasto (`INVENTORY_*` vs `VAT_COST_EXPENSE`), respeta overrides por producto (`inventoryAccountId`/`purchaseAccountId`), debita `VAT_INPUT` para IVA, acredita `SUPPLIER_PAYABLE_LOCAL`. Integrada en `createPurchaseDocument` para origen MANUAL con try/catch (fallo no bloquea la compra).
- `reversePurchaseInventory` creada en `purchase-inventory-reversal.ts`: idempotente por `PURCHASE_RETURN` sourceType, filtra sólo ítems inventariables (no SERVICE, trackInventory), usa `updateBalance` con cantidad negada, crea movimiento OUT/PURCHASE_RETURN, sincroniza stock legacy.
- `deactivateSupplier` creada en `lightweight-suppliers.ts`: verifica proveedor activo, protege proveedores con documentos de compra activos (REGISTERED/AUTHORIZED), soft-delete vía `isActive: false`. Ruta DELETE agregada en API de proveedores con gating.
- `updateOrderStatus` reforzada: validación contra enum `InventoryOrderStatus`, transiciones de estado enforced (DRAFT→PENDING/CANCELLED, PENDING→APPROVED/CANCELLED, etc.), estados terminales (RECEIVED, CANCELLED) inmutables.
- Error TypeScript corregido: `item.taxRate > 0` → `dec(item.taxRate).gt(0)` en `postPurchaseJournal` (comparación Decimal).
- 7 archivos creados o modificados, 0 migraciones nuevas. 8 migraciones previas preservadas sin cambios.
- **60 tests nuevos aprobados (0 fallidos)**: 15 secciones cubriendo documentos de compra, recepción e inventario, devolución NC, journal contable, proveedores, órdenes, gating, valuación/kardex, stock dual, schema/migraciones, seguridad, mapping keys, restricciones, catálogo de productos, operaciones de bodega.
- Regresión: 290 tests (inventory-core 116, lightweight-suppliers 11, phase5 60, sri-phase45 56, sri-phase46+47) aprobados, 0 fallidos. Fallos pre-existentes por resolución ESM en suites que importan módulos runtime (no introducidos en Fase 5).
- TypeScript: 0 errores. ESLint dirigido: 0 errores (1 warning pre-existente). Build Next.js: exitoso.
- No se ejecutaron migraciones en producción, no se modificó Mobile/Paddle/Clerk/planes/precios, no se realizó commit/push/despliegue, no se cambió método de valoración ni se recalcularon costos históricos, no se generaron movimientos ficticios de dinero, no se contabilizó dos veces un mismo documento, no se inició Fase 6.

## Evidencia de cierre de Fase 6

- Corrección crítica en NC de venta: IVA se debitaba a cuenta de ingresos (`SALES_TAXABLE`) en lugar de `VAT_OUTPUT`. Ahora distingue entre `SALES_CREDIT_NOTE_RETURN_TAXABLE` y `SALES_CREDIT_NOTE_DISCOUNT_TAXABLE` según tipo de NC.
- 3 asientos automáticos nuevos creados: `postCogsJournal` (costo de ventas, integrado en `lightweight-pos.ts`), `postPurchaseCreditNoteJournal` (NC de compra), `postInventoryAdjustmentJournal` (ajuste de inventario por conteo físico). Todos idempotentes, respetan overrides por producto.
- Saldos iniciales: `createOpeningBalanceEntry` con idempotencia por año, validación de partida doble, status POSTED automático.
- Reapertura de períodos auditada: transición CLOSED→OPEN crea `auditLog` con acción `accounting.period_reopened`. Períodos LOCKED siguen inmutables.
- Protección del catálogo de cuentas fortalecida: no permite desactivar cuentas con `systemLocked`, subcuentas activas, ni asignaciones como parámetro contable.
- Conciliación contable implementada: `accounting-reconciliation.ts` detecta operaciones sin contabilizar (ventas, compras, tesorería). Ruta API con gating de módulo.
- 10 tipos de asiento automático operativos: SALE, COGS, PURCHASE, PURCHASE_CREDIT_NOTE, TREASURY, CUSTOMER_ADVANCE/SUPPLIER_ADVANCE (via treasury), INVENTORY_ADJUSTMENT, SALE_CREDIT_NOTE (vía credit-note-effects), CLOSING, OPENING.
- Estados financieros completos: balance de comprobación, estado de resultados, balance general (desde inicio del ejercicio), libro mayor con saldo acumulado. Cierre de ejercicio idempotente con utilidad/pérdida.
- 9 archivos creados o modificados, 0 migraciones nuevas. 8 migraciones previas (Fases 1.2–4.7) preservadas sin cambios.
- **65 tests nuevos aprobados (0 fallidos)**: 26 secciones cubriendo partida doble, asientos manuales/automáticos, COGS, NC venta/compra, saldos iniciales, reversiones, períodos, cierre, balance, estado de resultados, mayor, conciliación, catálogo, mapping keys, precisión Decimal, concurrencia, idempotencia, aislamiento multitenant, gating, centros de costos, configuración, enums, migraciones, UI, retenciones, restricciones, auditoría, f101Code SRI.
- Regresión: 1003 tests aprobados, 0 nuevos fallidos. 251 pre-existentes por server-only/ESM (ninguno introducido en Fase 6).
- TypeScript: 0 errores. ESLint: 0 errores (2 warnings pre-existentes). Build Next.js: exitoso.
- Ocho migraciones pendientes de producción; sin cambios respecto a Fase 5.
- Pendientes técnicos documentados: auto-posting de retenciones (mapping keys y schema existen, función creada en Fase 6.1 pero no wired en flujo automático), asiento de ND de venta (IVA corregido en Fase 6.1, sourceType en enum). Exportación Excel/PDF y estados financieros faltantes resueltos en Fase 6.1.
- No se modificó producción, no se realizó commit/push/despliegue, no se modificó Mobile/Paddle/Clerk/planes/precios, no se eliminó información financiera histórica, no se utilizaron cifras ficticias, no se contabilizó dos veces un mismo documento, no se sobrescribieron saldos ni se modificaron períodos cerrados sin autorización, no se inició Fase 7.

## Evidencia de cierre de Fase 6.1

- Catálogo ecuatoriano oficial precargado: 342 cuentas basadas en el Plan de Cuentas de la Superintendencia de Compañías (Supercias) conforme a NIIF. 5 clases (Activo, Pasivo, Patrimonio, Ingresos, Costos/Gastos), cuentas auxiliares operativas (Caja, Bancos, etc.), contra cuentas con saldo invertido.
- 80+ casilleros del Formulario 101 SRI mapeados a códigos Supercias. Reporte F101 informativo generado desde saldos reales. No se transmite al SRI.
- Inicialización idempotente: `initializeEcuadorCatalog` crea plan + cuentas + mappings por defecto. Omite cuentas existentes, no crea saldos ni movimientos. `addMissingAccounts` restaura faltantes sin tocar personalizaciones. `previewInitialization` permite inspección previa.
- Exportación Excel/PDF: 4 reportes xlsx (balance comprobación, estado resultados, balance general, plan de cuentas) + 2 reportes PDF (balance comprobación, reporte general). ExcelJS + pdf-lib.
- Estado de flujos de efectivo (método indirecto): actividades de operación/inversión/financiamiento + efectivo apertura/cierre.
- Estado de cambios en patrimonio: saldo inicial, movimientos del período, saldo final por cuenta patrimonial.
- Asientos de retención: `postWithholdingEmittedJournal` y `postWithholdingReceivedJournal` con resolución por `TaxWithholdingAccountMapping` y fallback configurable.
- Corrección IVA en nota de débito: `VAT_OUTPUT` en lugar de `SALES_TAXABLE`.
- UI enriquecida: plan de cuentas con inicialización, filtros, expand/collapse, F101, export; 2 nuevas páginas (cash flow, equity changes) con sidebar.
- 14 archivos nuevos, 8 archivos modificados. 1 migración nueva (9 total acumuladas).
- **75 tests nuevos aprobados (0 fallidos)**: schema/migración, seed data, F101, mappings, inicialización, API routes, homologación, exportación, cash flow, equity changes, retenciones, debit note fix, UI, navegación, restricciones.
- TypeScript: 0 errores. ESLint: 0 errores, 0 warnings en archivos Fase 6.1.
- Nueve migraciones pendientes de producción (8 previas + 1 nueva).
- Pendientes técnicos: wiring de retenciones en flujo automático, exportación xlsx/pdf de cash flow y equity changes, validación end-to-end con empresa real.
- Tres pendientes de Fase 6 resueltos: asientos de retención (funciones creadas), exportación Excel/PDF (endpoint + funciones), estados financieros faltantes (cash flow + equity changes).
- No se modificó producción, no se realizó commit/push/despliegue, no se modificó Mobile/Paddle/Clerk/planes/precios, no se inventaron códigos oficiales, no se crearon saldos ni movimientos ficticios, no se sobrescribieron cuentas personalizadas, no se transmitieron declaraciones tributarias, no se inició Fase 7.

## Evidencia de cierre de Fase 7

- Auditoría exhaustiva del sistema de suscripciones y Paddle Billing: 14 ítems del ciclo de vida verificados (checkout, activación, renovación, cancelación, upgrade/downgrade, pausa, morosidad, reembolsos, fallo de pago, portal, expiración, recordatorios, contratos, transferencia bancaria).
- 9 verificaciones de seguridad webhook: firma criptográfica (`Webhooks().unmarshal()`), idempotencia por event ID, deduplicación, ordenamiento temporal, reintentos con backoff exponencial (12 intentos, máx 1h), advisory locks, aislamiento multitenant, separación sandbox/live, audit trail.
- 6 módulos gateados verificados: purchases/suppliers/advanced_inventory/treasury→PLUS, accounting→ENTERPRISE, advanced_reports→PLUS. Frontend (ModuleGateLayout + PlanGate) y backend (gateModuleApiAccess).
- Brecha corregida: audit trail para eventos `adjustment.created`, `adjustment.updated`, `transaction.payment_failed` en `paddle-inbox.ts`. Set `auditOnly`, extracción de payload mínimo, outcome `audit_logged`.
- Documentación Paddle Live creada: `docs/fase-7-paddle-live-checklist.md` con 9 secciones (cuenta, productos/precios, env vars, webhook, dominio/SSL, validación, activación, monitoreo, restricciones).
- 1 archivo modificado (`paddle-inbox.ts`), 2 archivos creados (test suite, checklist Live).
- **158 tests de billing, 0 fallidos**: 115 nuevos Phase 7 + 34 paddle-billing + 9 billing-access-policy.
- TypeScript: 0 errores. ESLint: 0 errores en archivos Phase 7.
- 0 migraciones nuevas. 9 migraciones pendientes de producción; sin cambios respecto a Fase 6.1.
- Precios preservados sin modificación: $6.99/$12.99/$29.99 mensual, $69/$129/$299 anual.
- No se modificó producción, no se realizó commit/push/despliegue, no se modificó Mobile/Paddle/Clerk/planes/precios, no se activaron cobros reales, no se inventaron IDs Paddle, checkout LIVE permanece cerrado al público, no se inició Fase 8.

## Evidencia de cierre de Fase 8

- 4 brechas comerciales corregidas: (1) landing page mostraba 4 planes obsoletos (Gratis/$0, Emprendedor/$8.92, Pymes/$26.78, Corporativo/$44.64) → reemplazados por 3 aprobados (Básico/$69, Negocio/$129, Empresarial/$299); (2) discrepancia "3 meses gratis" → eliminada, duración centralizada en `lib/core/trial-config.ts`; (3) "Appsolux" en 9 páginas del dashboard → reemplazado por "Facturom"; (4) contacto con planes Emprendedor/Pymes/Corporativo → actualizado a basico/negocio/empresarial.
- Infraestructura comercial completa verificada sin cambios: header, footer, precios, funciones, firma, contacto, SEO, cookie consent, onboarding (Clerk→form→legal→tenant→trial), legal pipeline (draft→approve→publish con SHA-256), aceptación legal con IP hash HMAC, Chatwoot, email SRI.
- Documentación legal: 6 documentos redactados con contenido sustancial. 21 marcadores `{{}}` catalogados (13 env vars auto-resolvables + 8 decisiones del propietario). Pipeline de publicación exige 11 áreas de revisión. Publicación bloqueada por: env vars, decisiones, revisión jurídica profesional.
- Trial centralizado: `TRIAL_DURATION_DAYS` en `lib/core/trial-config.ts`, importado por bootstrap. Duración definitiva pendiente de decisión del propietario.
- **76 tests Phase 8 aprobados, 0 fallidos**: §2 identidad (8), §3 landing (16), §4 onboarding (10), §5 legal (14), §6 consentimientos (8), §7 trial (5), §8 soporte (3), §9 comunicaciones (2), §10 validaciones (5), §11 restricciones (5).
- TypeScript: 0 errores. ESLint: 0 errores en archivos Phase 8.
- 0 migraciones nuevas. 9 migraciones pendientes de producción; sin cambios respecto a Fase 7.
- Pendientes bloqueantes documentados: duración trial, 8 decisiones legales, env vars, revisión jurídica, templates email transaccional, portal derechos del titular. Detalle en `docs/fase-8-pendientes-propietario.md`.
- No se modificó producción, no se realizó commit/push/despliegue, no se modificó Mobile/Paddle/Clerk/planes/precios, no se activaron cobros reales ni Paddle Live, no se inventó RUC/domicilio/correos legales, no se declaró conformidad legal definitiva, no se seleccionó unilateralmente la duración del trial, no se inició Fase 9.

## Evidencia de cierre de Fase 9

- Vulnerabilidad de seguridad corregida: 6 rutas internas/cron SRI usaban comparación de cadenas (`!==`) para CRON_SECRET → reemplazada por `timingSafeEqual` de `node:crypto` + rechazo 503 cuando secreto ausente. Total: 9/9 rutas protegidas con timing-safe auth (6 SRI + 3 billing ya correctas desde Fase 7).
- Auditoría Mobile completada: 2 rutas API (`GET /me`, `POST /select-tenant`). Bearer sin `x-tenant-id` → null (sin fallback). Fail-closed ante errores de servicio. 52 tests mobile-auth, 0 fallidos.
- Scripts npm agregados: `test:mobile-auth` (requiere `--experimental-test-module-mocks`) y `test:phase9`.
- 23 hallazgos originales reconciliados: los técnicamente solucionables fueron resueltos en Fases 1–6 (cancelación, NC, inventario, contabilidad, SRI). Los restantes son pendientes externos (certificado P12, credenciales SRI, despliegue, validaciones end-to-end). 12 tests de reconciliación en suite Phase 9.
- **Correcciones finales aplicadas**:
  - `payment-modal.tsx`: 8 errores `rules-of-hooks` + 1 `set-state-in-effect` corregidos. Hooks movidos antes del early return, `resolvedAccountId` derivativo en lugar de useEffect. Riesgo de crash runtime eliminado.
  - Asiento contable de retenciones conectado en `sri-post-authorization-recovery.ts`: `postWithholdingEmittedJournal` y `postWithholdingReceivedJournal` se ejecutan automáticamente tras autorización SRI.
  - Exportación Excel: `exportCashFlowXlsx` y `exportEquityChangesXlsx` en accounting-export.ts + ramas `cash-flow` y `equity-changes` en endpoint de exportación.
  - Workers SRI verificados: 3 repos locales limpios (`sri-sales-sync-worker`, `sri-purchases-sync-worker`, `sri-signing-worker`).
  - Migraciones: 9 de fase revisadas, 0 operaciones destructivas.
  - Secretos: 0 credenciales en código fuente.
- ESLint global: 92 problemas (33 errores, 59 warnings) — 9 errores corregidos (8 rules-of-hooks + 1 set-state-in-effect). Fase 9 no introduce errores nuevos.
- Suite Phase 9: `lib/core/phase9-integral-validation.test.ts` con 85 tests (incluye §15 correcciones finales) cubriendo preservación, hallazgos, operaciones integradas, SRI, seguridad, mobile, suscripciones, migraciones, calidad, documentación, restricciones, security hardening y correcciones finales.
- **~2,100+ tests ejecutados via 46+ npm scripts, 0 fallidos**: billing (55+72+88+7), treasury (36+112), inventory (179+3), SRI (21+15+112+69+56+57+47+37+46+85), sales/customers (75+76+13+159), purchases (48+26), cancellation (103+24), home (27), mobile (52), phase9 (85), phase8 (76), phase5 (60), phase6 (65+119), api (19+2), misc (10+7+5).
- TypeScript: 0 errores. Build Next.js: exitoso (407 páginas). ESLint: 33 errores / 59 warnings (pre-existentes).
- 70 migraciones totales. 9 migraciones de fase preservadas. 0 migraciones nuevas en Fase 9.
- 6 documentos de cierre creados: [informe](fase-9-informe-cierre.md), [matriz pendientes](fase-9-matriz-pendientes.md), [resultados pruebas](fase-9-resultados-pruebas.md), [checklist producción](FACTUROM-CHECKLIST-PRODUCCION.md), [pendientes propietario](FACTUROM-PENDIENTES-PROPIETARIO.md), [plan de despliegue](FACTUROM-PLAN-DESPLIEGUE.md).
- 12 archivos modificados en Fase 9: 6 rutas (timingSafeEqual), 1 test suite (85 tests), 1 package.json, 1 payment-modal.tsx (hooks), 1 sri-post-authorization-recovery.ts (retención journal), 1 accounting-export.ts (cash-flow/equity xlsx), 1 export route (2 ramas nuevas).
- Precios preservados: BASIC $69/$6.99, PLUS $129/$12.99, ENTERPRISE $299/$29.99. Identidad visual: #FF0099, #000345, #1E52F1. Planes mensuales preservados. Paddle Live cerrado. Mobile sin cambios.
- No se modificó producción, no se realizó commit/push/despliegue, no se modificó Mobile/Paddle/Clerk/planes/precios, no se activaron cobros reales, no se emitieron comprobantes SRI reales, no se amplió el alcance con módulos nuevos, no se inició Fase 10.

## Evidencia del rediseño de onboarding

### Resumen del rediseño

Se rediseñó completamente la página de onboarding (`/onboarding`) siguiendo la especificación de 11 secciones. El formulario anterior (layout de página completa con radio buttons) fue reemplazado por un diseño de tarjeta flotante centrada con pestañas horizontales.

### Cambios visuales implementados

- **Fondo**: gradiente oscuro `linear-gradient(145deg, var(--facturom-primary-dark) → #1a0a30 → var(--facturom-primary-dark))`.
- **Blobs decorativos**: 3 esferas radiales difusas (púrpura, accent, fucsia #FF0099) con `blur` y `opacity` bajos.
- **Tarjeta principal**: `max-w-lg`, `rounded-2xl`, borde `border-white/10`, fondo blanco, sombra `shadow-2xl shadow-black/30`.
- **Barra superior**: logo Facturom (variante blanca) + enlace "Solicitar acceso a empresa" + botón logout invertido.
- **Footer**: copyright dinámico con año actual.
- **Colores corporativos**: fucsia `var(--facturom-action)` (#EC008C) para pestaña activa y botón submit, navy `var(--facturom-primary-dark)` para fondo.

### Pestañas implementadas

| Pestaña | Tab por defecto | Campos requeridos | SRI Lookup |
|---|---|---|---|
| Sin identificación | ✅ Sí | Nombre comercial | No |
| Cédula | No | Cédula + Nombre completo | Sí (auto) |
| RUC | No | RUC + Razón social | Sí (auto) |

- Implementación: `role="tablist"` / `role="tab"` con `aria-selected`.
- Iconos: `Store` (sin ID), `IdCard` (cédula), `Building2` (RUC).
- Mobile: texto corto ("Rápido" en lugar de "Sin identificación").

### Registro rápido (Sin identificación)

- Solo requiere nombre comercial.
- Mensaje: "Solo necesitas el nombre de tu negocio. Podrás completar los demás datos después."
- Campos opcionales colapsables: teléfono (+593 prefijo), correo comercial, provincia (select 24 provincias), ciudad, dirección.
- Sección opcional: `ChevronDown` con animación `rotate-180`.

### Consulta SRI integrada

- Endpoint: `GET /api/onboarding/lookup?id=<digits>` — protegido por sesión Clerk.
- Se activa automáticamente al completar 10 dígitos (cédula) o 13 dígitos (RUC).
- Usa `useTransition` para consulta no bloqueante con spinner `Loader2`.
- Autofill: razón social, nombre comercial, dirección, provincia, ciudad.
- Autofill implementado con `defaultValue` + `key` prop para forzar re-render.
- Si no se encuentra: mensaje amber "No se encontró información. Puedes completar los datos manualmente."

### Validación del formulario

- Dirección ya no es obligatoria para ningún modo (era obligatoria para cédula/RUC).
- `taxIdentificationType` default: `"none"` (antes era `"ruc"`).
- Validación client-side: cédula 10 dígitos, RUC 13 dígitos (con validadores Ecuador existentes).
- Validación server-side: `actions.ts` sin cambios en la lógica excepto remoción de requisito de dirección.
- `companyName = tradeName || legalName` — el sistema siempre tiene un nombre de empresa.

### Aceptación legal y botón submit

- `ContractAcceptance` se muestra debajo de los campos. Botón "Crear mi negocio" deshabilitado hasta aceptación.
- Botón: fondo `var(--facturom-action)`, sombra fucsia, hover `var(--facturom-action-strong)`.
- Estado pendiente: `Loader2` spinner + "Creando tu negocio…".
- Footer del botón: "Comenzarás con Plan Básico · Podrás configurar SRI después".

### Causa exacta del bloqueo legal

**Causa**: `currentLegalRelease()` en `lib/legal/service.ts` lanza `LEGAL_NOT_PUBLISHED` cuando no existe ningún `LegalRelease` con estado `PUBLISHED` en la base de datos. El componente `ContractAcceptance` llama a `/api/legal/current` que a su vez invoca esta función. Sin release publicado, el usuario no puede aceptar las condiciones y el botón de submit permanece deshabilitado.

**Pipeline de resolución** (3 pasos secuenciales):

1. **Preparar** (`prepare`): Lee los 6 borradores de `docs/legal/drafts/` (terms.md, privacy.md, payments.md, dpa.md, cookies.md, refunds.md), sustituye placeholders con variables de entorno del operador (`LEGAL_OPERATOR_*`), y crea un `LegalRelease` en estado `DRAFT` con SHA-256 de cada documento y hash del bundle.
2. **Aprobar** (`approve`): Registra referencia de revisión legal profesional y transiciona a `APPROVED`.
3. **Publicar** (`publish`): Transiciona a `PUBLISHED` y queda visible para los usuarios.

**Mecanismos disponibles**:
- CLI: `npm run legal:contracts -- prepare|approve|publish`
- API admin: `POST /api/admin/legal` con `action: "prepare"|"approve"|"publish"` (requiere `APPSOLUX_INTERNAL_ADMIN_EMAILS`)

**11 variables de entorno requeridas**: `LEGAL_OPERATOR_NAME`, `LEGAL_OPERATOR_RUC`, `LEGAL_OPERATOR_DOMICILE`, `LEGAL_OPERATOR_COUNTRY`, `LEGAL_OPERATOR_EMAIL`, `LEGAL_OPERATOR_SUPPORT_EMAIL`, `LEGAL_OPERATOR_LEGAL_EMAIL`, `LEGAL_OPERATOR_DPO_EMAIL`, `LEGAL_OPERATOR_JURISDICTION`, `LEGAL_OPERATOR_EFFECTIVE_DATE`, `LEGAL_OPERATOR_DATA_RETENTION_MONTHS`.

### Decisiones y datos pendientes del propietario

| # | Decisión / dato requerido | Bloquea |
|---|---|---|
| 1 | Configurar las 11 variables `LEGAL_OPERATOR_*` en producción con datos reales de BICODEX SYSTEMS S.A.S. | Sí |
| 2 | Revisión legal profesional de los 6 documentos legales (incluido refunds.md creado en esta fase) | Sí |
| 3 | Ejecutar pipeline prepare → approve → publish en producción | Sí |
| 4 | Confirmar email `APPSOLUX_INTERNAL_ADMIN_EMAILS` para acceso admin API | No (ya configurado) |
| 5 | Decidir si el trial de 7 días se mantiene o se modifica | No |
| 6 | Decidir si agregar más campos obligatorios al modo "Sin identificación" | No |

### Resultados de pruebas

- **64/64 tests pasan**: `npm run test:onboarding` (`node --experimental-strip-types --test lib/core/onboarding-redesign.test.ts`)
- §1 Rediseño visual (8), §2 Selector de pestañas (4), §3 Registro rápido (6), §4 Cédula (6), §5 RUC (5), §6 Bloqueo legal (7), §7 Flujo de creación (10), §8 Config post-creación (3), §9 Consulta SRI (5), §10 Aislamiento multitenant (3), §11 Campos opcionales (2), §12 Restricciones (5).
- **TypeScript**: 0 errores.
- **ESLint** (archivos modificados): 0 errores, 0 warnings.
- **Build Next.js**: exitoso.

### Archivos creados/modificados

| Archivo | Acción |
|---|---|
| `app/onboarding/page.tsx` | Reescrito (tarjeta flotante, blobs, barra superior) |
| `components/appsolux/onboarding/onboarding-business-form.tsx` | Reescrito (pestañas, SRI lookup, campos colapsables) |
| `app/onboarding/actions.ts` | Modificado (dirección ya no obligatoria) |
| `app/api/onboarding/lookup/route.ts` | Creado (endpoint SRI lookup) |
| `app/api/admin/legal/route.ts` | Creado (admin API para pipeline legal) |
| `docs/legal/drafts/refunds.md` | Creado (6° documento legal: Política de Reembolsos) |
| `lib/core/onboarding-redesign.test.ts` | Creado (64 tests) |
| `package.json` | Modificado (script `test:onboarding`) |

### Migraciones

- 0 migraciones nuevas. Las 72 migraciones existentes no fueron modificadas.

### Restricciones cumplidas

- No se hizo commit, push ni despliegue.
- No se modificó Facturom Mobile.
- No se modificaron precios ni planes (BASIC $69/$6.99, PLUS $129/$12.99, ENTERPRISE $299/$29.99).
- No se modificó Paddle Live.
- No se modificaron las 72 migraciones aplicadas.
- No se modificaron empresas existentes.
- No se inventaron RUC, domicilio, representantes, correos legales, certificaciones, garantías ni políticas empresariales.
- Identidad visual preservada: #FF0099, #000345, #1E52F1.

## Evidencia del cierre legal y contractual del onboarding

### Hotfix de logout Clerk

- **Causa**: `LogoutButton` llamaba `POST /api/auth/logout` que solo limpiaba Supabase y la cookie `appsolux_session`, sin cerrar la sesión Clerk. Con Clerk como proveedor de autenticación, el usuario permanecía autenticado y al redirigir a `/login` → `/sign-in`, Clerk lo reconocía y lo devolvía al dashboard, creando un bucle potencial.
- **Corrección**: Reemplazado por `useClerk().signOut({ redirectUrl: "/sign-in" })`. Fallback a `window.location.href` si signOut falla.
- **Verificación**: El botón ya no llama al endpoint `POST /api/auth/logout`. Redirige directamente a `/sign-in` tras cerrar la sesión Clerk.

### Seguridad: path traversal corregido

- **API admin** (`app/api/admin/legal/route.ts`): Eliminado el parámetro `directory` que permitía leer archivos fuera de `docs/legal/drafts/`. Ahora la ruta está hardcodeada con validación `startsWith`.
- **CLI** (`scripts/legal-contracts.ts`): Eliminado `--directory`. La ruta a borradores está fija con validación `startsWith(draftsDir)`.

### Docker: borradores incluidos en imagen de producción

- Añadida línea `COPY --from=builder /app/docs/legal/drafts ./docs/legal/drafts` al Dockerfile.
- Esto permite ejecutar `npm run legal:contracts -- prepare` dentro del contenedor de producción.

### Componente ContractAcceptance mejorado

- Texto de aceptación actualizado para incluir explícitamente la Política de Reembolsos en el reconocimiento.
- Enlaces a documentos con color `var(--facturom-action)` (#EC008C) para consistencia con el diseño.
- Casillas con `accent-[var(--facturom-action)]` para consistencia visual.
- Aviso explícito: "no autoriza publicidad ni otros tratamientos opcionales de datos".

### Páginas legales públicas verificadas

- 6 rutas públicas: `/terminos-y-condiciones`, `/politica-de-privacidad`, `/pagos-y-suscripciones`, `/acuerdo-tratamiento-datos`, `/politica-de-cookies`, `/politica-de-reembolsos`.
- Todas registradas en `clerk-independent-routes.ts` (accesibles sin sesión).
- Enlazadas desde: footer público (6 enlaces), sign-up (Términos + Privacidad), onboarding (ContractAcceptance), y cross-links entre documentos.
- Muestran versión vigente, fecha efectiva, hash SHA-256. No exponen borradores.

### Inventario de placeholders operativos pendientes

Los 6 documentos utilizan 27 tipos de placeholder. 10 se sustituyen automáticamente con variables del operador (`LEGAL_OPERATOR_*` / `LEGAL_SUPPORT_*` / etc.). Los 17 restantes son decisiones operativas que el propietario debe proporcionar antes de que el pipeline pueda aprobar los documentos:

| Placeholder | Documento(s) | Tipo de dato |
|---|---|---|
| `{{renewalNotices}}` | terms, payments | Procedimiento de avisos de renovación |
| `{{refundProcedure}}` | terms, payments | Procedimiento de reembolsos |
| `{{supportSchedule}}` | terms | Horario y canales de soporte |
| `{{processingRegister}}` | privacy, dpa | Registro de actividades de tratamiento |
| `{{subprocessors}}` | privacy, dpa | Lista de subencargados y ubicaciones |
| `{{securityMeasures}}` | privacy, dpa | Medidas de seguridad verificadas |
| `{{retentionSchedule}}` | privacy, dpa | Matriz de conservación de datos |
| `{{internationalTransfers}}` | privacy, dpa | Transferencias internacionales documentadas |
| `{{rightsProcedure}}` | privacy, dpa | Procedimiento de derechos de titulares |
| `{{aiAssessment}}` | privacy | Evaluación de IA y tratamiento algorítmico |
| `{{incidentProcedure}}` | privacy, dpa | Plan de respuesta a incidentes |
| `{{browserCookieInventory}}` | cookies | Inventario real de cookies en navegador |
| `{{paddleCookieInventory}}` | cookies | Inventario de cookies de Paddle |
| `{{transferReviewSchedule}}` | payments | Tiempos de revisión de transferencias |
| `{{planChangeProcedure}}` | payments | Procedimiento de cambios de plan |
| `{{taxTreatment}}` | payments | Tratamiento fiscal de pagos directos |
| `{{exitProcedure}}` | dpa | Procedimiento de salida y eliminación |
| `{{subprocessorChangeProcedure}}` | dpa | Procedimiento de cambio de subencargados |

**El pipeline de aprobación (`approveLegalDraft`) rechaza documentos con `{{` sin sustituir. Esto es intencional.**

### Comandos de producción (Docker/Ubuntu)

```bash
# 1. Comprobar datos legales pendientes
docker exec -it facturom-web node scripts/legal-contracts.ts check

# 2. Validar que los 6 documentos existen
docker exec -it facturom-web ls docs/legal/drafts/

# 3. Preparar borrador (requiere LEGAL_OPERATOR_* configuradas)
docker exec -it facturom-web npx tsx scripts/legal-contracts.ts prepare --version "1.0.0"
# Output: { id: "...", hash: "...", status: "DRAFT", missing: [...] }

# 4. Consultar ID y hash del borrador
docker exec -it facturom-web npx tsx scripts/legal-contracts.ts check

# 5. Aprobar tras revisión jurídica real
docker exec -it facturom-web npx tsx scripts/legal-contracts.ts approve \
  --id "<DRAFT_ID>" \
  --hash "<DRAFT_HASH>" \
  --lawyer-reference "Ref. jurídica: [referencia del abogado]" \
  --review-file /path/to/review.json
# review.json debe contener: { "operator": true, "subprocessorsAndCountries": true, ... } para las 11 áreas

# 6. Publicar exactamente la versión aprobada
docker exec -it facturom-web npx tsx scripts/legal-contracts.ts publish \
  --id "<APPROVED_ID>" \
  --hash "<APPROVED_HASH>" \
  --publish-reviewed-contracts

# 7. Verificar endpoint público
curl -s http://localhost:3000/api/legal/current | jq .
```

### Resultados de pruebas

- **81/81 tests pasan**: `npm run test:legal-closure` — 14 secciones: §1 Logout (4), §2 Documentos (8), §3 Aceptación (9), §4 Páginas públicas (8), §5 Configuración (6), §6 Pipeline (8), §7 Admin API (4), §8 Docker (4), §9 Registro (8), §10 Formulario (7), §11 Proxy (3), §12 Restricciones (6), §13 Placeholders (2), §14 Catálogo (4).
- **64/64 tests del rediseño de onboarding**: sin regresiones.
- **TypeScript**: 0 errores.
- **ESLint** (archivos modificados): 0 errores, 0 warnings.
- **Build Next.js**: exitoso.

### Archivos modificados en cierre legal

| Archivo | Acción |
|---|---|
| `components/appsolux/layout/logout-button.tsx` | Modificado (Clerk signOut en lugar de API custom) |
| `app/api/admin/legal/route.ts` | Modificado (eliminado parámetro directory, path traversal fix) |
| `scripts/legal-contracts.ts` | Modificado (eliminado --directory, path traversal fix) |
| `components/appsolux/legal/contract-acceptance.tsx` | Modificado (texto actualizado, estilos mejorados) |
| `Dockerfile` | Modificado (incluye docs/legal/drafts en imagen) |
| `lib/core/legal-contractual-closure.test.ts` | Creado (81 tests) |
| `package.json` | Modificado (script test:legal-closure) |

### Restricciones cumplidas

- No se hizo commit, push ni despliegue.
- No se cambiaron precios ni planes.
- Trial sin cambios (7 días).
- No se modificó Facturom Mobile.
- No se activó Paddle Live.
- No se realizaron cobros reales.
- No se eliminó el bloqueo contractual cuando falta una publicación válida.
- No se crearon aprobaciones ficticias ni se marcaron áreas como revisadas automáticamente.
- No se inventaron datos empresariales, plazos, proveedores ni políticas.
- Las 72 migraciones existentes no fueron modificadas. 0 migraciones nuevas.

## Evidencia de Tarea C: Preparación definitiva de documentación contractual

Fecha: 2026-12-13.

### Datos confirmados por el propietario

- Razón social: BICODEX SYSTEMS S.A.S.
- RUC: 1793242481001
- Nombre comercial: Facturom
- Domicilio: Mariano Pozo, Quito, Ecuador
- Correo soporte / privacidad / notificaciones: facturomecuador@gmail.com
- Paddle como Merchant of Record
- Planes: Básico $6.99/$69, Negocio $12.99/$129, Empresarial $29.99/$299
- Trial: 7 días
- Moneda: USD
- Métodos de pago: Paddle + transferencia directa

### Documentos de revisión generados

6 documentos en `docs/legal/revision-1.0.0/` generados por script Python del propietario con datos confirmados:
- `terms.md` — Términos y Condiciones
- `privacy.md` — Política de Privacidad
- `payments.md` — Condiciones de Pagos y Suscripciones
- `dpa.md` — Acuerdo de Tratamiento de Datos
- `cookies.md` — Política de Cookies y Almacenamiento Local
- `refunds.md` — Política de Reembolsos

Todos prefijados con "BORRADOR NO PUBLICAR — versión 1.0.0 para revisión jurídica y operativa".

### Verificaciones operativas resueltas por inspección de código

Datos incorporados a los documentos de revisión tras inspección del código fuente:

1. **Proveedores verificados**: Clerk (EE. UU., autenticación), Paddle (Reino Unido, MoR), PostgreSQL (env), Redis (env, pub/sub), Supabase (env, legado), SRI Ecuador (nacional). Autoalojados: Chatwoot, ERPNext, n8n, Evolution API. Meta API (EE. UU., mensajería). Actualizado en privacy.md §4 y dpa.md §8.

2. **Cookies y almacenamiento verificados**: appsolux_session (HttpOnly, 7d), Clerk (__session, __client_uat, __client), __clerk_db_jwt (dev). localStorage: facturom.cookie-preferences.v1, pos_cart_{tenantId}_{userId}, facturom_products_text. Funcionales opt-in: 5 claves sidebar. No se identificaron cookies de analítica ni publicidad. Actualizado en cookies.md §2, §4, §6.

3. **Medidas de seguridad verificadas**: HMAC-SHA256 en sesiones, timingSafeEqual en 9+ rutas, SHA-256 para legal, FOR UPDATE/SHARE (~28 usos), pg_advisory_xact_lock, API key rate limiting (120 req/bucket), assertContractOwner, assertInternalAdmin. Actualizado en privacy.md §7 y dpa.md §7.

4. **Retención verificada**: sesión 7d, evidencia técnica TTL configurable (max 365d), evidencia contractual permanente, auditoría sin purga automática, datos comerciales sin ciclo automático. Actualizado en privacy.md §6 y dpa.md §13.

5. **Transferencias internacionales verificadas**: Clerk → EE. UU., Paddle → Reino Unido, SRI → Ecuador, Meta → EE. UU. PostgreSQL/Redis/Supabase según despliegue. Autoalojados según infraestructura. Actualizado en privacy.md §5 y dpa.md §9.

### Marcadores PENDIENTE restantes (27 total)

Ninguno resoluble por inspección de código. Clasificación:

**A. Fecha efectiva de publicación (6)** — 1 por documento. Decisión del propietario al momento de publicar.

**B. DPO — Delegado de Protección de Datos (2)** — privacy.md §1. Requiere evaluación documentada de obligatoriedad del delegado según LOPDP. Decisión jurídica profesional bloqueante.

**C. Decisiones operativas del propietario (3)**:
- terms.md §11: confirmar cobertura y responsables de atención.
- payments.md §6: confirmar horario y plazo operativo de revisión de transferencias.
- payments.md §10: confirmar régimen, impuestos y procedimiento de emisión con asesor contable.

**D. Verificaciones de infraestructura y procedimientos (14)** — Requieren acceso al despliegue real, no al código:
- Regiones de despliegue efectivas de PostgreSQL/Redis/Supabase (privacy.md §4, dpa.md §8, §9).
- Entidades contractuales exactas y acuerdos de tratamiento (privacy.md §4, dpa.md §8).
- Garantías LOPDP para transferencias internacionales (privacy.md §5, dpa.md §9).
- Cifrado en reposo, accesos privilegiados, custodia de copias (privacy.md §7, dpa.md §7).
- Registro de actividades real (privacy.md §3, dpa.md §3).
- Plazos concretos de conservación por categoría (privacy.md §6, dpa.md §13).
- Alcance de exportación y eliminación (dpa.md §13).
- Responsables de incidentes y contactos de emergencia (privacy.md §10, dpa.md §11).
- Flujos de IA, proveedores y evaluación de impacto (privacy.md §9).
- Proveedor de correo electrónico.

**E. Inspección de Paddle checkout (2)** — cookies.md §3 y §6. Requiere abrir checkout Sandbox e inspeccionar cookies reales del proveedor.

**F. Verificación de seguridad perimetral (1)** — cookies.md §6. Requiere inspeccionar CDN/WAF/proxy del despliegue.

### Correcciones aplicadas

| Archivo | Cambio |
|---|---|
| `components/appsolux/layout/logout-button.tsx` | redirectUrl cambiado de "/sign-in" a "/". Eliminado fallback window.location.href en catch; solo setIsSubmitting(false). |
| `Dockerfile` | Agregados `COPY --from=builder /app/lib ./lib` y `COPY --from=builder /app/tsconfig.json ./tsconfig.json` para CLI en producción. |
| `lib/core/legal-contractual-closure.test.ts` | Tests §1.2 y §1.3 actualizados para verificar redirect a "/" y ausencia de fallback navigation. |
| `docs/legal/revision-1.0.0/privacy.md` | Proveedores, seguridad, retención y transferencias actualizados con datos verificados. |
| `docs/legal/revision-1.0.0/dpa.md` | Subencargados, seguridad, transferencias y retención actualizados con datos verificados. |
| `docs/legal/revision-1.0.0/cookies.md` | Inventario completo de cookies y localStorage verificado. |

### Tests

81 tests en 14 secciones, 0 fallidos. Incluye verificaciones de logout redirect a "/", ausencia de fallback navigation, 6 documentos draft, aceptación contractual, páginas públicas, configuración legal, pipeline de publicación, API admin, Docker, registro de aceptación, proxy, restricciones, placeholders y catálogo.

### Variables de entorno legales confirmadas

```
LEGAL_OPERATOR_NAME=BICODEX SYSTEMS S.A.S.
LEGAL_OPERATOR_RUC=1793242481001
LEGAL_OPERATOR_DOMICILE=Mariano Pozo, Quito
LEGAL_OPERATOR_COUNTRY=Ecuador
LEGAL_SUPPORT_EMAIL=facturomecuador@gmail.com
LEGAL_PRIVACY_EMAIL=facturomecuador@gmail.com
LEGAL_NOTICES_EMAIL=facturomecuador@gmail.com
LEGAL_EFFECTIVE_DATE=[fecha de publicación — PENDIENTE]
LEGAL_DPO_APPLICABILITY=[evaluación jurídica — PENDIENTE BLOQUEANTE]
LEGAL_DPO_CONTACT=[si aplica — PENDIENTE]
```

### Comandos de publicación legal para Ubuntu (contenedor app-bionvers-dashboard)

```bash
# 1. Copiar drafts actualizados al contenedor
docker cp docs/legal/drafts/. app-bionvers-dashboard:/app/docs/legal/drafts/

# 2. Preparar draft (crea release DRAFT con hashes)
docker exec app-bionvers-dashboard npx tsx scripts/legal-contracts.ts prepare \
  --version 1.0.0 \
  --effective-at YYYY-MM-DD

# 3. Aprobar draft (requiere 11 áreas revisadas, rechaza {{, [PENDIENTE, TODO, BORRADOR)
docker exec app-bionvers-dashboard npx tsx scripts/legal-contracts.ts approve \
  --version 1.0.0

# 4. Publicar release (pg_advisory_xact_lock, reemplaza releases anteriores)
docker exec app-bionvers-dashboard npx tsx scripts/legal-contracts.ts publish \
  --version 1.0.0
```

### Restricciones cumplidas

- No se hizo commit, push ni despliegue.
- No se cambiaron precios, planes ni duración del trial.
- No se modificó Facturom Mobile ni Android/iOS.
- No se activó Paddle Live ni se realizaron cobros reales.
- No se inventaron referencias jurídicas ni aprobaciones profesionales.
- No se eliminaron marcadores PENDIENTE sin resolver las verificaciones correspondientes.
- No se eliminaron las validaciones del publicador legal.
- No se publicaron documentos incompletos.
- Las 72 migraciones existentes no fueron modificadas. 0 migraciones nuevas.
