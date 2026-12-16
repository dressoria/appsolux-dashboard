# Facturom — Cierre de Fase 14: Planes comerciales y control de acceso

Fecha: 16 de diciembre de 2026, America/Guayaquil. Rama `master`; base `a27e131`. Trabajo local sin commit, push ni despliegue.

La Fase 14 consolida la distribución aprobada de planes comerciales, el sistema de módulos gateados, los límites por plan, la tesorería compartida y la preparación del catálogo de billing.

## Distribución aprobada de planes

| Plan | PlanKey | CommercialPlan | Precio mensual | Precio anual | Usuarios | Bodegas | Ptos. emisión |
|---|---|---|---|---|---|---|---|
| Trial | trial | PLUS | Gratis (7 días) | — | 5 | 3 | 3 |
| Básico | free | BASIC | $6.99 | $69 | 1 | 1 | 1 |
| Negocio | pro | PLUS | $12.99 | $129 | 5 | 3 | 3 |
| Empresarial | enterprise | ENTERPRISE | $29.99 | $299 | 20 | 20 | 20 |

Todos los planes incluyen productos, clientes, comprobantes, pedidos abiertos y créditos activos ilimitados (`UNLIMITED_PLAN_LIMIT = Number.MAX_SAFE_INTEGER`).

Las suscripciones empresariales históricas con límites superiores (100/50/50) se conservan mediante `readLimits(subscription.plan.limits, defaults, preserveLegacyCapacity: planKey === "enterprise")`.

## Archivos clave y verificaciones

| Archivo | Verificación |
|---|---|
| `lib/core/plans.ts` | `defaultPlanDefinitions` con límites correctos; `UNLIMITED_PLAN_LIMIT`; `readLimits` con `preserveLegacyCapacity`; `getOperationalPlanLimits` sin reducción |
| `lib/core/commercial-plans.ts` | Feature maps BASIC/PLUS/ADVANCED/ENTERPRISE; `mapLegacyPlanKeyToCommercialPlan` |
| `lib/core/tenant-features.ts` | Pipeline: commercial features + infrastructure + overrides + operational safety |
| `lib/core/capabilities.ts` | Module gates: purchases/suppliers (PLUS), accounting/advanced_treasury/api_integrations (ENTERPRISE), treasury (PLUS) |
| `lib/core/plan-limits.ts` | `checkPlanLimit` con `isUnlimitedPlanLimit`; `planLimitErrorResponse` |
| `lib/core/billing/commercial-plans.ts` | Catálogo con precios correctos ($6.99/$69, $12.99/$129, $29.99/$299), features, comparación |
| `app/billing/page.tsx` | Trial mostrado como "Negocio", catálogo correcto, `CommercialPlanCatalog` |
| `config/treasury-access.ts` | Clasificación por tier: basic (caja/movimientos/summary/sources/allocate), business (cartera/anticipos), enterprise (tarjetas/reportes avanzados) |
| `config/sidebar.ts` | `buildSidebarNavigation(tenantMode, commercialPlan)` filtra secciones por plan |

## Correcciones realizadas en esta auditoría

### 1. Treasury shared operations (config/treasury-access.ts)

**Problema**: Las rutas `summary`, `sources`, `sources/allocate` y `movements/reverse` caían al tier enterprise por defecto, bloqueando operaciones legítimas para planes básico y negocio.

**Corrección**: Movidas al tier basic. El summary muestra saldo de caja para cualquier usuario con tesorería; sources/allocate vincula pagos a tesorería; movements/reverse permite reversar movimientos manuales de caja.

La seguridad server-side (tenant isolation, validación de tipo de cuenta, advisory locks) permanece intacta.

### 2. Sidebar navigation signature (tests)

**Problema**: 5 tests usaban la firma antigua `buildSidebarNavigation({canUseAdvancedErp: true, ...})` que fue cambiada a `buildSidebarNavigation(tenantMode, commercialPlan)` en Fase 14.

**Corrección**: Tests actualizados a la nueva firma con plan explícito (ENTERPRISE para contabilidad/tesorería, PLUS para compras).

### 3. Module access gates tests (module-access-gates.test.ts)

**Problema**: 3 tests referenciaban constantes obsoletas (`BASIC_TREASURY_PATHS`, `isBasicTreasuryPath`) y límites antiguos (products:200, enterprise:100/50/50).

**Corrección**: Reescritos para verificar `treasuryApiAccess()` de `config/treasury-access.ts` y los límites actuales (unlimited products, 1/1/1, 5/3/3, 20/20/20).

### 4. Invoice editor UI test mock (invoice-editor-ui.test.ts)

**Problema**: Fase 14.3 añadió `gateModuleApiAccess(tenant.id, "accounting")` a la ruta de journal, pero los tests no lo mockeaban, causando 500 en 5 tests.

**Corrección**: Mock de `lib/core/capabilities.ts` con `gateModuleApiAccess: async () => null`. No se mockea `lib/auth/permissions.ts` (rompería los tests de seller).

### 5. ESLint require() errors (module-access-gates.test.ts)

**Problema**: 2 usos de `require()` en tests nuevos violaban `@typescript-eslint/no-require-imports`.

**Corrección**: Cambiados a `await import()` con tests async.

## Verificación del rounding fix

El fix de redondeo fue verificado como ya implementado en `lib/core/inventory-product-input.ts:100`:

```
Math.round(centsWithTax + Number.EPSILON * Math.max(1, Math.abs(centsWithTax))) / 100
```

Test: `productPriceCalculation(12.50, 0, 15).withTax.toFixed(2) === "14.38"` — 64/64 tests pass.

## Cobertura de pruebas

| Suite | Tests | Resultado |
|---|---|---|
| `module-access-gates.test.ts` | 72 | 72 pass, 0 fail |
| `billing-access-policy.test.ts` | 55 | 55 pass, 0 fail |
| `invoice-editor-ui.test.ts` | 13 | 13 pass, 0 fail |
| `treasury.test.ts` (treasury-closure) | 112 | 112 pass, 0 fail |
| `accounting-core.test.ts` | 70 | 70 pass, 0 fail (sidebar fixed) |
| Phase 14 commercial policy | 9 | 9 pass, 0 fail |
| Product hotfix (rounding) | 64 | 64 pass, 0 fail |

## Regresión completa

35 suites, 1,644 tests pass, 0 fail, 46 skipped. TypeScript 0 errors. ESLint clean en archivos modificados.

## Identidad comercial confirmada

- **Empresa**: BICODEX SYSTEMS S.A.S., RUC 1793242481001
- **Contacto**: facturomecuador@gmail.com
- **MoR**: Paddle (sandbox; checkout LIVE cerrado al público)
- **Colores**: fucsia #FF0099, azul #000345, primary #1E52F1
- **Trial**: 7 días de plan Negocio (5 usuarios, 3 bodegas, 3 puntos emisión)

## Restricciones vigentes

- Checkout LIVE cerrado al público hasta aprobar todas las pruebas
- No se inventaron IDs Paddle ni productos duplicados
- No se activaron pagos reales ni trials automáticos
- No se modificaron credenciales LIVE, Clerk, Facturom Mobile ni contratos publicados
- Los precios ($6.99/$69, $12.99/$129, $29.99/$299) no fueron modificados
- La identidad visual (fucsia/azul/sidebar) no fue modificada

## Pendientes para iteraciones posteriores

1. **Verificación de las 60 excepciones SYSTEM**: Revisar cada uso de SYSTEM como flag especial para confirmar que no bypass a module gates.
2. **URL/API access enforcement**: Verificar que rutas directas y API endpoints respetan el plan del tenant, no solo sidebar.
3. **Trial flow end-to-end**: Confirmar que crear un trial genera una suscripción Negocio con 7 días, en sandbox Paddle.
4. **Phase 14.4 block A script**: Verificar si el script de consolidación de Fase 14.4 fue ejecutado o si requiere implementación manual.
