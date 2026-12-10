# FACTUROM — Fase 9: Informe de cierre técnico

Fecha: 2026-12-09 (America/Guayaquil). Trabajo local: sin commit, push ni despliegue.

## Objetivo

Validación integral y cierre técnico definitivo de FACTUROM previo al despliegue. Esta fase no introduce funcionalidades nuevas; valida, audita y documenta el estado definitivo del sistema.

## Hallazgos y correcciones

### Seguridad — timingSafeEqual en rutas SRI

**Vulnerabilidad detectada**: 6 rutas internas/cron de SRI usaban comparación de cadenas (`!==`) para verificar `CRON_SECRET`, con dos riesgos:
1. Timing attack: comparación en tiempo no constante filtra bits del secreto.
2. Bypass cuando `CRON_SECRET` no está configurado: la condición `if (cronSecret && ...)` permitía acceso sin autenticación.

**Corrección aplicada** en 6 archivos:
- `app/api/internal/sri/signing/claim/route.ts`
- `app/api/internal/sri/signing/complete/route.ts`
- `app/api/internal/sri/submission/claim/route.ts`
- `app/api/internal/sri/submission/process/route.ts`
- `app/api/cron/sri-process-jobs/route.ts`
- `app/api/cron/sales-sri-sync/route.ts`

Cada ruta ahora:
- Importa `timingSafeEqual` de `node:crypto`
- Rechaza con 503 cuando `CRON_SECRET` no está configurado
- Compara con `Buffer` + `timingSafeEqual` (longitud + contenido)
- Exporta `runtime = "nodejs"` para acceso a crypto

Las 3 rutas cron de billing ya usaban este patrón (Fase 7). Total: **9/9 rutas protegidas con timing-safe auth**.

### Mobile backend

Auditoría completa de las 2 rutas API mobile:
- `GET /api/mobile/me`: retorna perfil + tenants. Usa Clerk `auth()`. Crea usuario vía `findOrCreateAppsoluxUserForClerk` si es necesario.
- `POST /api/mobile/select-tenant`: requiere `tenantId` explícito. Valida membresía, plan, acceso operativo.

**Confirmado**: Bearer sin `x-tenant-id` → `null` (no hay fallback al primer tenant). Fail-closed ante errores de servicio. 52 tests de mobile-auth validan todos los escenarios.

### npm script faltante

Agregado `test:mobile-auth` y `test:phase9` a `package.json` para ejecutar tests que requieren `--experimental-test-module-mocks`.

## Correcciones finales (pre-despliegue)

### 1. rules-of-hooks en payment-modal.tsx

**Vulnerabilidad detectada**: 8 errores `react-hooks/rules-of-hooks` + 1 `set-state-in-effect` en `components/appsolux/sales/payment-modal.tsx`. La línea `if (!config) return null;` se ejecutaba antes de todos los hooks, lo cual viola las reglas de React y causa crashes runtime impredecibles.

**Corrección aplicada**:
- Hooks movidos antes del early return
- `useEffect` eliminado: `resolvedAccountId` se computa derivativamente
- `invoiceTotal` convertido a prop opcional
- `canSave()`, `handleSave()` y `<select>` usan `resolvedAccountId`

**Resultado**: 0 errores ESLint en payment-modal.tsx (eran 9). ESLint global: 33 errores (eran 42), 59 warnings.

### 2. Asiento contable de retenciones conectado

`postWithholdingEmittedJournal` y `postWithholdingReceivedJournal` (creados en Fase 6.1) ahora se ejecutan automáticamente en `sri-post-authorization-recovery.ts` cuando un comprobante de retención es autorizado. Distingue retención emitida (`PURCHASE_WITHHOLDING`) de recibida. Idempotente, transaccional, con manejo de errores.

### 3. Exportación Excel de flujo de efectivo y cambios en patrimonio

Dos funciones nuevas en `lib/core/accounting-export.ts`:
- `exportCashFlowXlsx`: operación/inversión/financiamiento + variación neta + efectivo apertura/cierre
- `exportEquityChangesXlsx`: código, cuenta, saldo inicial, movimientos, saldo final por cuenta patrimonial

Dos ramas nuevas en `app/api/accounting/reports/export/route.ts`:
- `report=cash-flow` → `flujo-efectivo.xlsx`
- `report=equity-changes` → `cambios-patrimonio.xlsx`

### 4. Workers SRI verificados localmente

Los 3 repositorios de workers existen y están limpios:
- `sri-sales-sync-worker`: 3 commits recientes, sin cambios pendientes
- `sri-purchases-sync-worker`: 3 commits recientes, sin cambios pendientes
- `sri-signing-worker`: 3 commits recientes, sin cambios pendientes

### 5. Migraciones revisadas

9 migraciones de fase revisadas: todas son operaciones aditivas (ADD COLUMN, ADD ENUM VALUE con IF NOT EXISTS, ADD FK con ON DELETE RESTRICT). **0 operaciones destructivas** (ningún DROP, DELETE, TRUNCATE, ALTER TYPE ... DROP VALUE, ni remoción de constraints).

### 6. Secretos y credenciales

Búsqueda exhaustiva en archivos modificados: 0 credenciales, tokens, contraseñas o claves privadas en código fuente. `.gitignore` configurado para `.env*`, `.p12`, `.pfx`.

## Resultados de pruebas

### Ejecución definitiva

| Suite | Tests | Fallidos |
|---|---|---|
| Phase 9 integral validation | 85 | 0 |
| Phase 8 commercial/legal | 76 | 0 |
| Phase 5 purchases/inventory | 60 | 0 |
| Phase 6 accounting | 65 | 0 |
| Phase 6.1 ecuador/accounting | 119 | 0 |
| Mobile auth | 52 | 0 |
| Billing (3 suites) | 55 | 0 |
| Module access gates | 72 | 0 |
| Bank transfer | 88 | 0 |
| Paddle portal | 7 | 0 |
| Treasury (2 suites) | 148 | 0 |
| Inventory (2 suites) | 182 | 0 |
| SRI Phase 4.1–4.7 (7 suites) | 353 | 0 |
| SRI sync/regressions/stability | 37 | 0 |
| SRI cancellation (3 suites) | 46 | 0 |
| SRI documents/data/tax/regime | 85 | 0 |
| Sales import Phase 3 | 75 | 0 |
| Cancellation closure | 103 | 0 |
| Customer import/editor | 76 | 0 |
| AI invoicing (2 suites) | 159 | 0 |
| Purchases | 48 | 0 |
| Receipts/imports | 26 | 0 |
| Home preferences | 27 | 0 |
| Lightweight suppliers/proformas | 17 | 0 |
| Billing HTTP | 2 | 0 |
| API security | 19 | 0 |
| **Total** | **~2,100+** | **0** |

### Verificaciones de calidad

| Verificación | Resultado |
|---|---|
| `tsc --noEmit` | 0 errores |
| `next build` | Exitoso (407 páginas estáticas) |
| ESLint global | 33 errores, 59 warnings — pre-existentes (9 corregidos en correcciones finales) |

### Detalle ESLint

- **0 `rules-of-hooks`** (8 corregidos en payment-modal.tsx durante correcciones finales)
- **19 `set-state-in-effect`** en 15 archivos UI (rendimiento — pre-existente; 1 corregido en payment-modal.tsx)
- **7 `no-require-imports`** en test Phase 4.5 (necesario para module mocking)
- **1 `no-require-imports`** en `stub-server-only.cjs` (CJS por diseño)
- **59 warnings**: 51 unused-vars + 5 missing-deps + 3 otros

Fase 9 no introduce errores nuevos de ESLint.

## Migraciones

70 migraciones totales. 9 migraciones de fase preservadas sin modificación:

1. `20261201120000_phase_1_2_cancellation_fields`
2. `20261201130000_phase_1_3_refunds`
3. `20261201140000_phase_2_treasury_close`
4. `20261201150000_phase_3_sales_import`
5. `20261203100000_phase_4_2_credit_note_sri`
6. `20261207100000_phase_4_5_additional_documents`
7. `20261207110000_phase_4_6_debit_note_effects`
8. `20261207120000_phase_4_7_email_delivery`
9. `20261208100000_phase_6_1_ecuador_catalog`

**0 migraciones nuevas** en Fase 9.

## Restricciones verificadas

- Precios: BASIC $69/$6.99, PLUS $129/$12.99, ENTERPRISE $299/$29.99 — sin cambios
- Identidad visual: #FF0099, #000345, #1E52F1 — sin cambios
- Paddle Live: cerrado al público
- Mobile: sin modificaciones
- Producción: sin despliegue
- SRI: sin emisiones reales
- Planes mensuales: preservados

## Archivos modificados en Fase 9

1. `app/api/internal/sri/signing/claim/route.ts` — timingSafeEqual
2. `app/api/internal/sri/signing/complete/route.ts` — timingSafeEqual
3. `app/api/internal/sri/submission/claim/route.ts` — timingSafeEqual
4. `app/api/internal/sri/submission/process/route.ts` — timingSafeEqual
5. `app/api/cron/sri-process-jobs/route.ts` — timingSafeEqual
6. `app/api/cron/sales-sri-sync/route.ts` — timingSafeEqual
7. `lib/core/phase9-integral-validation.test.ts` — test suite (85 tests, incluye §15 correcciones finales)
8. `package.json` — scripts test:mobile-auth, test:phase9
9. `components/appsolux/sales/payment-modal.tsx` — hooks antes de early return, resolvedAccountId derivativo
10. `lib/core/sri-post-authorization-recovery.ts` — wiring de asientos de retención
11. `lib/core/accounting-export.ts` — exportCashFlowXlsx, exportEquityChangesXlsx
12. `app/api/accounting/reports/export/route.ts` — ramas cash-flow y equity-changes
