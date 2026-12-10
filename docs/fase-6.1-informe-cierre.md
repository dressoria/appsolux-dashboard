# FACTUROM — Fase 6.1: Plan contable ecuatoriano y cierre definitivo de contabilidad

Fecha de cierre: 2026-12-08 (America/Guayaquil). Trabajo local: sin commit, push ni despliegue.

## Alcance

Implementación del plan de cuentas ecuatoriano oficial conforme al catálogo de la Superintendencia de Compañías, Valores y Seguros (Supercias) basado en NIIF. Incluye: catálogo precargado con ~342 cuentas, inicialización idempotente, homologación tributaria con Formulario 101 del SRI, exportación Excel/PDF, estados financieros faltantes (flujo de efectivo, cambios en patrimonio), asientos de retención, corrección IVA en nota de débito, y UI completa.

## 1. Fuentes oficiales

- Catálogo de cuentas: **Plan de Cuentas de la Superintendencia de Compañías** (PDF oficial, `supercias.gob.ec`).
- Mapeo F101: **Guía del Formulario 101 — Impuesto a la Renta Sociedades** (SRI, instructivo NIIF).
- Extracción realizada con `pdftotext -layout` (poppler) el 2026-12-07.

## 2. Esquema y migración

- Migración 9 de 9: `prisma/migrations/20261208100000_phase_6_1_ecuador_catalog/migration.sql`
  - `AccountingAccount.superciaCode` (TEXT nullable): código Supercias de referencia oficial.
  - `AccountingAccount.origin` (TEXT nullable): distingue "OFFICIAL", "AUXILIARY", "CUSTOM".
  - `AccountingPlan.version` (TEXT nullable): versión del catálogo fuente.
- Todas las columnas con `IF NOT EXISTS` para seguridad en re-ejecución.
- 8 migraciones previas (Fases 1.2–4.7) preservadas sin modificación.

## 3. Catálogo precargado

**`lib/core/accounting-ecuador-seed.ts`** — 647 líneas, 342 cuentas.

| Clase | Cuentas | rootType |
|---|---|---|
| 1 — Activo | ~90 | ASSET |
| 2 — Pasivo | ~80 | LIABILITY |
| 3 — Patrimonio | ~30 | EQUITY |
| 4 — Ingresos | ~25 | INCOME |
| 5 — Costos/Gastos | ~100 | COST_EXPENSE |
| 6/7 — Resultados | ~15 | COST_EXPENSE/INCOME |

Convenciones de código:
- Clases 1–2: `"101"` → `"1.01"` (punto separador cada 2 dígitos).
- Clase 3: `"30"` → `"3.0"`, `"301"` → `"3.0.1"` (caso especial subgrupo).
- Clases 4–9: `"41"` → `"4.1"`, `"4101"` → `"4.1.01"`.

Saldo normal inferido del signo Supercias:
- Signo P/D en clases activo/gasto → DEBIT. Signo N → CREDIT (contra cuenta).
- Signo P/D en clases pasivo/patrimonio/ingreso → CREDIT. Signo N → DEBIT (contra cuenta).

Cuentas auxiliares (`origin: "AUXILIARY"`): Caja General, Caja Chica, Bancos, Fondos en Tránsito, entre otras, para operatividad inmediata sin forzar su uso.

## 4. Homologación tributaria F101

**`lib/core/accounting-tax-homologation.ts`**:
- `getF101Report()`: genera reporte F101 mapeando saldos por casillero. Matching dual: por `superciaCode` y por `f101Code` en cuenta.
- `getHomologationStatus()`: indica completitud del mapeo (casilleros mapeados vs. no mapeados).
- **80+ casilleros** mapeados desde fuente oficial SRI.
- No transmite ni declara ante el SRI. El reporte es informativo y de auditoría interna.

## 5. Inicialización idempotente

**`lib/core/accounting-initialization.ts`**:
- `previewInitialization()`: muestra qué cuentas se crearían vs. cuáles ya existen.
- `initializeEcuadorCatalog()`: crea plan (source: SUPERCIAS_NIIF), inserta cuentas ordenadas por código con resolución de parentId, configura mapping keys por defecto. Retorna contadores: created, skipped, mappingsConfigured.
- `addMissingAccounts()`: agrega cuentas faltantes al plan existente sin tocar las personalizadas.
- No crea saldos, movimientos ni asientos al inicializar.
- No sobrescribe cuentas personalizadas (omite códigos existentes).

## 6. Pendientes de Fase 6 resueltos

### 6a. Asientos de retención
- `postWithholdingEmittedJournal()`: Débito SUPPLIER_PAYABLE_LOCAL, crédito por código de retención vía `TaxWithholdingAccountMapping` (fallback: ASSUMED_WITHHOLDING_LIABILITY). Idempotente por sourceType WITHHOLDING_EMITTED.
- `postWithholdingReceivedJournal()`: Débito por código vía mapping (fallback: ASSUMED_WITHHOLDING_EXPENSE), crédito CUSTOMER_RECEIVABLE_LOCAL. Idempotente por sourceType WITHHOLDING_RECEIVED.

### 6b. Corrección IVA en nota de débito
- `debit-note-effects.ts`: IVA ahora se acredita a `VAT_OUTPUT` en lugar de `SALES_TAXABLE` (mismo patrón que corrección NC de Fase 6).

### 6c. Estado de flujos de efectivo
- `getCashFlowStatement()` en `accounting-reports.ts`: método indirecto.
  - Actividades de operación: utilidad neta + ajustes de capital de trabajo (activos/pasivos corrientes).
  - Actividades de inversión: cambios en activos no corrientes (código `1.02.*`).
  - Actividades de financiamiento: cambios en pasivos no corrientes + patrimonio.
  - Efectivo: apertura y cierre por cuentas con código `1.01.01.*`.

### 6d. Estado de cambios en el patrimonio
- `getEquityChangesStatement()`: saldo inicial, movimientos del período y saldo final por cuenta patrimonial. Totales consolidados.

### 6e. Exportación Excel/PDF
- **`lib/core/accounting-export.ts`** con ExcelJS y pdf-lib:
  - `exportTrialBalanceXlsx/Pdf`: balance de comprobación.
  - `exportIncomeStatementXlsx`: estado de resultados.
  - `exportBalanceSheetXlsx`: balance general.
  - `exportChartOfAccountsXlsx`: plan de cuentas con Supercias/F101.
  - `exportGeneralReportPdf`: genérico para cualquier estado financiero.

## 7. API routes

| Ruta | Método | Función |
|---|---|---|
| `/api/accounting/initialize` | GET | Preview de inicialización |
| `/api/accounting/initialize` | POST | Ejecutar inicialización |
| `/api/accounting/reports/export` | GET | Exportar reportes (xlsx/pdf) |
| `/api/accounting/reports/cash-flow` | GET | Estado de flujos de efectivo |
| `/api/accounting/reports/equity-changes` | GET | Estado de cambios en patrimonio |
| `/api/accounting/reports/f101` | GET | Homologación F101 (reporte + estado) |

Todas con autenticación, gating de módulo, y validación de plan activo.

## 8. UI

- **Plan de cuentas** (`chart-of-accounts-client.tsx`): botón "Cargar Plan Ecuador — NIIF", "Restaurar faltantes", exportar Excel, expandir/contraer todo, filtro por clasificación, columnas Clasificación (coloreada), Naturaleza (D/H), F101 casillero, badge AUX.
- **Flujo de efectivo** (`cash-flow/`): selector de fechas, 3 secciones con subtotales, resumen cambio neto + efectivo inicio/fin.
- **Cambios en patrimonio** (`equity-changes/`): selector de fechas, tabla con saldo inicial/movimientos/saldo final por cuenta, total patrimonio.
- **Homologación F101** (`f101/`): selector de fecha, generador de reporte F101 con casilleros, cuentas vinculadas y saldos. Estado de homologación con barra de progreso y casilleros pendientes.
- **Sidebar**: enlaces adicionales en "Reportes contables" y dashboard.

## 9. Validaciones

- **TypeScript**: 0 errores (`npx tsc --noEmit`).
- **ESLint**: 0 errores, 0 warnings en archivos Phase 6.1.
- **Tests Phase 6.1**: 44/44 aprobados, 0 fallidos. Suite: `lib/core/phase6-1-accounting.test.ts`.
  - 14 secciones: seed data (integridad, clases, contra-cuentas, auxiliares, F101/mappings), schema/migración (3 campos, 9 migraciones), inicialización (idempotencia, source, mappings, API), exportación (Excel/PDF, route), homologación (F101 service, API, UI), retenciones (emitida/recibida), ND journal, cash flow, equity changes, UI tree/wizard/badges/export, rutas, gating, auth, seguridad, restricciones.
- **Tests Phase 6**: 65/65 aprobados (corrección P6-65).
- **Tests Phase 4.6**: 57/57 aprobados.
- **Total acumulado**: 109+ tests de contabilidad, 0 fallidos.
- **TypeScript**: 0 errores.
- **ESLint**: 0 errores.
- 9 migraciones acumuladas (8 previas + 1 nueva).

## 10. Archivos

**17 archivos nuevos:**
- `lib/core/accounting-ecuador-seed.ts` — catálogo Supercias NIIF completo
- `lib/core/accounting-initialization.ts` — inicialización idempotente
- `lib/core/accounting-tax-homologation.ts` — homologación F101/SRI
- `lib/core/accounting-export.ts` — exportación Excel/PDF
- `lib/core/phase6-1-accounting.test.ts` — 44 tests
- `app/api/accounting/initialize/route.ts`
- `app/api/accounting/reports/export/route.ts`
- `app/api/accounting/reports/f101/route.ts`
- `app/api/accounting/reports/cash-flow/route.ts`
- `app/api/accounting/reports/equity-changes/route.ts`
- `app/facturacion/accounting/f101/page.tsx`
- `app/facturacion/accounting/f101/f101-client.tsx`
- `app/facturacion/accounting/cash-flow/page.tsx`
- `app/facturacion/accounting/cash-flow/cash-flow-client.tsx`
- `app/facturacion/accounting/equity-changes/page.tsx`
- `app/facturacion/accounting/equity-changes/equity-changes-client.tsx`
- `prisma/migrations/20261208100000_phase_6_1_ecuador_catalog/migration.sql`

**9 archivos modificados:**
- `prisma/schema.prisma` (3 campos nuevos)
- `lib/core/treasury/accounting.ts` (2 funciones de retención)
- `lib/core/debit-note-effects.ts` (corrección IVA → VAT_OUTPUT)
- `lib/core/accounting-reports.ts` (cash flow + equity changes)
- `lib/core/phase6-accounting.test.ts` (corrección P6-65 slice)
- `app/facturacion/accounting/chart-of-accounts/chart-of-accounts-client.tsx` (UI enriquecida)
- `app/facturacion/accounting/page.tsx` (dashboard — enlaces nuevos)
- `config/routes.ts` (ruta F101)
- `docs/FACTUROM-CIERRE-MAESTRO.md` (actualización Fase 6.1)

## 11. Restricciones cumplidas

- ✅ 8 migraciones previas preservadas sin modificación.
- ✅ No se modificó producción, Mobile, Paddle, planes ni precios.
- ✅ No se realizó commit, push ni despliegue.
- ✅ No se inventaron códigos oficiales; catálogo basado en fuente Supercias verificada.
- ✅ No se crearon saldos ni movimientos ficticios al inicializar.
- ✅ No se sobrescribieron cuentas personalizadas.
- ✅ No se transmitieron declaraciones tributarias ni se declaró que el F101 equivale a declaración presentada.
- ✅ No se inició Fase 7.

## 12. Pendientes técnicos

- Validación end-to-end del catálogo con empresa real (inicialización, mapeo F101, cierre de ejercicio con catálogo Supercias).
- Los asientos de retención (`postWithholdingEmittedJournal`/`postWithholdingReceivedJournal`) existen pero no están wired en el flujo automático de retenciones emitidas/recibidas. Requiere integración al confirmar/autorizar retención.
- Excel/PDF de cash flow y equity changes no implementados (sólo UI + API JSON).
- Despliegue de 9 migraciones pendiente de autorización.
