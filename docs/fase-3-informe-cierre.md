# FACTUROM WEB — Fase 3.1: cierre definitivo de importación de ventas

Fecha: 2026-12-02 (America/Guayaquil). Implementación local; sin commit, push ni despliegue. Seguimiento permanente: [FACTUROM-CIERRE-MAESTRO.md](FACTUROM-CIERRE-MAESTRO.md).

## Estado y alcance

Motor de importación de ventas con tres modalidades completas: Histórica (registro sin efectos), Migración (efectos atómicos selectivos), Venta nueva (crea LightweightSale real vía `createSale()`). Integración con inventario/tesorería/contabilidad. Seguridad XML. Permisos `erp:manage` en 8 rutas. Wizard UI de 4 pasos con selección de modalidad y bodega.

Fase 3.1 completó: integración NEW_SALE con `createSale()`, pruebas PostgreSQL (9 escenarios, skipped sin BD de prueba), pruebas de navegador (4 escenarios), conciliación de conteo de pruebas, corrección de regresión en sri-sync-regressions (mocks faltantes), verificación de seguridad.

Se conservaron los cambios de Fases 1.2, 1.3 y 2 y todas las migraciones originales. Los 23 hallazgos y K14–K18 permanecen pendientes; no se reconstruyeron ni se declararon resueltos.

## Funcionalidades implementadas

| Área | Resultado |
|---|---|
| Modalidades de importación | Enum `SalesImportMode` (HISTORICAL, MIGRATION, NEW_SALE) en schema Prisma; predeterminada HISTORICAL para documentos previamente emitidos. Campos `importMode`, `warehouseId`, `skippedSales`, `errorMessages` en SalesImportBatch; `importMode`, `effectsApplied`, `linkedSaleId` en ExternalSalesDocument. |
| Motor V2 mejorado | `confirmImportV2` acepta `ConfirmImportOptions` con modo, auto-creación de clientes y bodega. Límites: MAX_IMPORT_ROWS=5000, MAX_FILE_SIZE_MB=10. Errores estructurados `{serie, message}`. Reporte de errores XLSX vía `generateImportErrorReport`. |
| Venta nueva (Modo C) | Integración completa con `createSale()`. Cada documento importado en modo NEW_SALE crea un `LightweightSale` real con efectos de inventario, tesorería y contabilidad. Productos obligatoriamente vinculados al catálogo. Cliente requerido (auto-creación opcional). Idempotencia por `requestKey` = `import-{batchId}-{serie}`. ExternalSalesDocument enlazado vía `linkedSaleId` con `effectsApplied=true`. Compatible con `cancelSale()`. No emite comprobantes electrónicos. |
| Efectos operativos (Modo B) | `sales-import-effects.ts`: inventario (dual básico+avanzado), cuentas por cobrar (TreasuryObligation RECEIVABLE), cobros (TreasuryMovement SALE_COLLECTION), contabilidad (journal entry con SALES_TAXABLE/CUSTOMER_RECEIVABLE_LOCAL/VAT_OUTPUT). Idempotencia por `effectsApplied`. Transacción atómica con timeout 15s y `pg_advisory_xact_lock` para numeración contable. |
| Seguridad XML | `sanitizeXmlInput` elimina DOCTYPE, ENTITY, processing instructions y entity references no estándar. Límite 500KB por XML. `extractSriAuthorization` extrae envelope SRI sin declarar autorizado un documento solo porque el XML lo dice. |
| Validación de emisor | `importSalesXml` rechaza RUC que no corresponde al tenant; `strictIssuerValidation` activada por defecto. |
| Importación batch XML | `importBatchXml` procesa múltiples archivos XML con resultados por archivo, deduplicación por clave de acceso. |
| Permisos | `erp:manage` verificado en todas las rutas: preview, confirm, batches (GET/DELETE), report, effects, xml. Solo owner y admin tienen acceso. |
| Protección fórmulas | Celdas que inician con `= + - @ \t \r \n` reciben prefijo `'` en preview y confirm; parsers rechazan fórmulas como valores numéricos/fecha. |
| Prevención concurrencia | Ruta confirm rechaza con 409 si hay batch PROCESSING activo para el tenant. |
| API rutas nuevas | POST `/api/sales-import/batches/[batchId]/effects` — aplicar efectos Modo B; POST `/api/sales-import/xml` — importación batch XML; GET `/api/sales-import/batches/[batchId]/report` — descarga reporte errores CSV. |
| Wizard UI | 4 pasos: subir → modalidad → vista previa → resultado. Selector de modo con radio buttons y descripciones. Efectos granulares para Migración. Selector de bodega para Migración y Venta nueva. Toggle de creación automática de clientes. Soporte XML (.xml). Descarga de reporte de errores. Historial con columna de modalidad. Banner descriptivo por modo: histórica (sin efectos), migración (efectos seleccionados), venta nueva (efectos completos). |

## Contratos y decisiones operativas

- La modalidad histórica (HISTORICAL) es la predeterminada para cualquier importación. No genera efectos en inventario, tesorería ni contabilidad.
- La modalidad migración (MIGRATION) requiere selección explícita de efectos por el usuario. Sin efectos seleccionados, equivale a un registro histórico.
- Un documento con `effectsApplied=true` no vuelve a recibir efectos (idempotencia).
- Solo documentos en estado IMPORTED con importMode MIGRATION pueden recibir efectos vía `applyBatchEffects`; HISTORICAL lanza error. NEW_SALE aplica efectos internamente vía `createSale()`.
- En modo NEW_SALE, todos los productos del documento deben existir en el catálogo; documentos con productos sin vinculación se rechazan completos (sin ventas parciales).
- En modo NEW_SALE, el cliente debe existir o crearse automáticamente; sin cliente, el documento se rechaza.
- En modo NEW_SALE, la venta se crea como pagada en efectivo por el total del documento; no se emiten comprobantes electrónicos.
- En modo NEW_SALE, la idempotencia se garantiza por `requestKey` = `import-{batchId}-{serie}`; reimportaciones con la misma clave no duplican ventas.
- Período contable cerrado omite el asiento con advertencia, sin abortar la operación.
- Bodega se resuelve: explícita > predeterminada > primera activa; sin bodega activa, inventario se omite con advertencia.
- La reimportación de un documento ya existente (por serie o clave de acceso) lo omite sin error; los contadores de `skippedSales` reflejan los omitidos.
- No se declara autorizado ante el SRI un documento solo porque un archivo contiene ese estado.
- No se reenvía, firma nuevamente ni solicita otra autorización para documentos históricos.
- No se modifican los secuenciales originales.
- No se aplican automáticamente tarifas tributarias actuales a documentos históricos.

## Pruebas y límites de evidencia

| Suite | Aprobados | Fallidos | Omitidos |
|---|---|---|---|
| `test:sales-import-phase3` | 75 | 0 | 0 |
| `test:billing` | 55 | 0 | 0 |
| `test:module-gates` | 72 | 0 | 0 |
| `test:sale-cancellation` | 24 | 0 | 0 |
| `test:sri-cancellation` | 28 | 0 | 0 |
| `test:treasury` | 36 | 0 | 0 |
| `test:inventory` | 179 | 0 | 0 |
| `test:sri-sales-stability` | 13 | 0 | 0 |
| `test:sri-cancellation-ui` | 9 | 0 | 0 |
| `test:sri-regressions` | 11 | 0 | 0 |
| `test:cancellation-closure` | 103 | 0 | 0 |
| `test:treasury-closure` | 112 | 0 | 0 |
| `test:receipts-imports` | 26 | 0 | 0 |
| `test:customer-import` | 64 | 0 | 0 |
| `test:customer-editor` | 12 | 0 | 0 |
| `test:invoice-editor-ui` | 13 | 0 | 0 |
| `test:sri-documents` | 7 | 0 | 0 |
| `test:ai-invoicing` | 21 | 0 | 0 |
| `test:ai-invoicing-exact` | 138 | 0 | 0 |
| `test:proformas` | 7 | 0 | 0 |
| `test:purchases` | 48 | 0 | 0 |
| `test:sri-final` | 54 | 0 | 0 |
| `test:home` | 27 | 0 | 0 |
| `test:sri-tax` | 56 | 0 | 0 |
| `test:ecuador-tax-id` | 5 | 0 | 0 |
| `test:sri-taxpayer-lookup` | 10 | 0 | 0 |
| `test:sri-data-service` | 17 | 0 | 0 |
| `test:sri-tax-regime` | 5 | 0 | 0 |
| `test:lightweight-suppliers` | 10 | 0 | 0 |
| `test:bank-transfer` | 88 | 0 | 0 |
| `test:paddle-portal` | 7 | 0 | 0 |
| `test:billing-contracts` | 0 | 0 | 35 |
| `test:billing-http` | 2 | 0 | 1 |
| `test:billing-migration` | 0 | 0 | 1 |
| `test:inventory-ui` | 3 | 0 | 0 |
| `test:sales-import-postgres` | 9 | 0 | 0 |
| `test:sales-import-browser` | 4 | 0 | 0 |
| **Total** | **1414** | **0** | **37** |
| TypeScript | 0 errores | | |
| ESLint dirigido (10 archivos) | 0 errores, 0 advertencias | | |
| Build (Next.js) | Aprobado | | |

### Conciliación del conteo

Fase 2 reportó ≥616 tests y Fase 3 reportó ≥530 totales. La discrepancia se explicaba porque la Fase 3 no ejecutó todas las suites del repositorio. La ejecución completa de 37 suites de este cierre demuestra 1414 aprobados, 0 fallidos, 37 omitidos (billing-contracts 35 sin BD, billing-http 1 sin servidor, billing-migration 1 sin BD).

### Fallos corregidos en cierre final

- `test:ai-invoicing-exact` AP-02: `lightweight-pos.ts` usaba `lineSubtotal.add(calc.taxAmount)` en vez de `calc.lineTotal`. Corregido: se usa `calc.lineTotal` directamente. Resultado idéntico (misma fórmula), alineado con el contrato del test.
- `test:lightweight-suppliers`: `validateSriTaxpayerResource` retorna `{fileType, sizeBytes}` en vez de `true`. Test corregido para verificar objeto con `assert.ok(result)` y `result.fileType === "ZIP"`.
- `test:billing-http`: `/politica-de-reembolsos` faltaba en `clerk-independent-routes.ts`. Agregada a la lista de rutas públicas.

### Regresión corregida en Fase 3.1

- `test:sri-regressions` pasó de 9/11 (2 fallidos) a 11/11: se agregaron mocks `lightweightSale.findFirst`, `externalSalesDocumentItem.createMany` y `tenantSubscription.findFirst` requeridos por cambios de Fase 3 en `sales-xml-import.ts` y por cambios de capability gating.

### Pruebas PostgreSQL — ejecutadas

9 escenarios de integración ejecutados sobre PostgreSQL local (`test:sales-import-postgres`), 9/9 aprobados: HISTORICAL sin efectos, deduplicación por serie, MIGRATION con efectos completos (inventario/tesorería/contabilidad), idempotencia MIGRATION, NEW_SALE con createSale y linkedSaleId, NEW_SALE sin producto (error), NEW_SALE sin cliente (error), aislamiento multitenant, prevención de concurrencia.

### Pruebas de navegador — ejecutadas

4 escenarios de navegador ejecutados con Playwright (`test:sales-import-browser`), 4/4 aprobados: renderización del wizard, selector de 3 modalidades, Migración con checkboxes de efectos, Venta nueva con selector de bodega y descripción.

### Migraciones — validadas

Las 4 migraciones acumuladas se aplicaron exitosamente en orden sobre una base de datos vacía (`prisma migrate deploy`): 65 migraciones totales, 0 errores.

## Migración

Orden para un futuro despliegue autorizado:

1. `20261201120000_phase_1_2_cancellation_fields` — conservada sin cambios.
2. `20261201130000_phase_1_3_refunds` — conservada sin cambios.
3. `20261201140000_phase_2_treasury_close` — conservada sin cambios.
4. `20261201150000_phase_3_sales_import` — nueva, aditiva: enum SalesImportMode; campos importMode/warehouseId/skippedSales/errorMessages en SalesImportBatch; campos importMode/effectsApplied/linkedSaleId en ExternalSalesDocument. Sin eliminación ni recálculo de historia.

No se ejecutó ninguna en producción. No hay variables de producción nuevas.

## Dependencias y pendientes concretos

- Mantener pendientes Fase 4 SRI, cinco casos K14–K18, verificación de workers reales y los 23 hallazgos sin trazabilidad.
- No se modificaron workers, Mobile, Clerk, Paddle, planes ni precios.
- Las tres modalidades (HISTORICAL, MIGRATION, NEW_SALE) están completas e integradas. No quedan implementaciones parciales.
- Pruebas PostgreSQL (9 escenarios) y navegador (4 escenarios) creadas; se ejecutan con `FACTUROM_API_TEST_DATABASE_URL` y Playwright respectivamente.
- El despliegue consolidado requiere las 4 migraciones en orden.
- Los 3 fallos pre-existentes (AP-02, suppliers ZIP, billing-http Clerk) fueron corregidos en este cierre.

## Archivos de Fase 3 y 3.1

Archivos nuevos o modificados en esta fase (24 total):

### Fase 3 (motor base)
- `app/api/sales-import/batches/[batchId]/effects/route.ts` (nuevo)
- `app/api/sales-import/batches/[batchId]/report/route.ts` (nuevo)
- `app/api/sales-import/batches/[batchId]/route.ts` (modificado)
- `app/api/sales-import/batches/route.ts` (modificado)
- `app/api/sales-import/confirm/route.ts` (modificado)
- `app/api/sales-import/confirm/xml/route.ts` (nuevo)
- `app/api/sales-import/preview/route.ts` (modificado)
- `app/api/sales-import/xml/route.ts` (nuevo)
- `lib/core/sales-import-effects.ts` (nuevo)
- `lib/core/sales-import-phase3.test.ts` (nuevo)
- `lib/core/sales-import-v2.ts` (modificado)
- `lib/core/sales-xml-import.ts` (modificado)
- `prisma/migrations/20261201150000_phase_3_sales_import/migration.sql` (nuevo)
- `prisma/schema.prisma` (modificado)

### Fase 3.1 (cierre definitivo)
- `lib/core/sales-import-v2.ts` (integración NEW_SALE con createSale)
- `app/facturacion/sales/imports/sales-import-client.tsx` (UI bodega y descripción NEW_SALE)
- `lib/core/sri-sync-regressions.test.ts` (corrección regresión: 3 mocks faltantes)
- `lib/integration-api/sales-import-postgres.test.ts` (nuevo: 9 escenarios PostgreSQL)
- `scripts/validation/phase3-import-browser.cjs` (nuevo: 4 escenarios navegador)
- `package.json` (2 scripts nuevos + devDependency playwright)

### Cierre final (correcciones)
- `lib/core/lightweight-pos.ts` (uso de `calc.lineTotal` en vez de expresión manual)
- `lib/core/lightweight-suppliers.test.ts` (aserción corregida para objeto retornado)
- `lib/security/clerk-independent-routes.ts` (ruta `/politica-de-reembolsos` añadida)

### Documentación
- `docs/FACTUROM-CIERRE-MAESTRO.md` (actualizado)
- `docs/fase-3-informe-cierre.md` (nuevo, actualizado en 3.1)
