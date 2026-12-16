# Facturom — Cierre de Fase 13: Auditoría integral de contabilidad

Fecha: 16 de diciembre de 2026, America/Guayaquil. Rama `master`; base `a27e131`. Trabajo local sin commit, push ni despliegue.

La Fase 13 comprende la auditoría completa del motor contable implementado en Fases 6 y 6.1, verificando que los componentes existentes cumplan con la integridad contable, fiscal ecuatoriana y de seguridad multitenant requeridos para producción.

## Componentes auditados

| Módulo | Archivo | Resultado |
|---|---|---|
| Motor de asientos | `lib/core/accounting-journal.ts` | Validación de balance, Decimal (no float), 2 decimales máx., negativo rechazado, D+C simultáneos rechazados, advisory lock para numeración, cuentas validadas por tenant/plan/active/allowsPosting/isGroup |
| Contabilización | `accounting-journal.ts:174-206` | Solo DRAFT→POSTED, período cerrado bloqueado, usuario registrado |
| Reversión | `accounting-journal.ts:208-298` | SELECT FOR UPDATE, solo POSTED, crea asiento inverso con REVERSAL+reversalOfId, período de reversión validado |
| Apertura | `accounting-journal.ts:367-496` | Idempotente (1 por año), solo cuentas A/L/E, período validado, centros de costo validados |
| Períodos | `lib/core/accounting-periods.ts` | OPEN→CLOSED→LOCKED, bloqueo irreversible, reapertura con auditoría, validación año/mes |
| Cierre de ejercicio | `lib/core/accounting-closing.ts` | Preview R/G→asiento CLOSING→cuenta de resultado→cierre período, borradores bloquean, idempotente |
| Libro mayor | `lib/core/accounting-reports.ts:22-109` | Saldo anterior + movimientos período, normalBalance respetado |
| Balance de comprobación | `accounting-reports.ts:130-213` | Saldos anteriores + movimientos período, net debit/credit |
| Estado de resultados | `accounting-reports.ts:224-287` | Excluye CLOSING y reversiones de CLOSING, ingreso-gasto=utilidad neta |
| Balance general | `accounting-reports.ts:317-401` | A/L/E + resultado pendiente de cierre como línea virtual de patrimonio |
| Flujo de efectivo | `accounting-reports.ts:432-528` | Método indirecto: utilidad neta + ajustes. Cuentas 1.01.01/10101/superciaCode 10101 como efectivo. Activos no corrientes (1.02) a inversión. Pasivos LP (2.02) y patrimonio a financiamiento. Conciliación verificada (error si diferencia ≠ 0) |
| Cambios en patrimonio | `accounting-reports.ts:539-619` | Saldo apertura + movimientos + resultado pendiente de cierre |
| Plan contable | `lib/core/accounting-plan.ts`, `accounting-accounts.ts` | CRUD con validación tenant/plan, cuentas grupo y detalle, niveles jerárquicos |
| Semilla Ecuador | `accounting-ecuador-seed.ts` | ~300 cuentas NIIF Supercias, 80+ casilleros F101, inicialización idempotente |
| Homologación F101 | `lib/core/accounting-tax-homologation.ts` | Matching superciaCode + f101Code, estado de mapeo, reporte por casillero |
| Importación/exportación | `accounting-import.ts`, `accounting-export.ts` | Tres modos, referencia por código, actualiza descripción, conserva estructura |
| Parámetros | `accounting-parameters.ts` | Account mappings (CLOSING_PROFIT_LOSS, etc.), concurrency-safe |
| Centros de costo | `accounting-cost-centers.ts` | CRUD con tenant isolation, referencia en líneas de asiento |
| Conciliación bancaria | `accounting-reconciliation.ts` | Previsualización/confirmación, tenant-isolated |
| Report dates | `accounting-report-dates.ts` | Helper para rangos de fecha Ecuador |

## Integridad contable verificada

1. **Balance obligatorio**: `validateLines()` rechaza si `totalDebit ≠ totalCredit` (Decimal exacto, no float).
2. **Precisión**: Máximo 2 decimales, máximo `999,999,999,999.99`, sin negativos, sin D+C simultáneos.
3. **Numeración serial**: `pg_advisory_xact_lock` por tenant garantiza secuencia sin gaps bajo concurrencia.
4. **Período cerrado**: La creación manual, contabilización y reversión verifican períodos. El cierre de ejercicio verifica borradores pendientes.
5. **Cierre idempotente**: Un segundo cierre del mismo año retorna el asiento existente sin duplicar.
6. **Reversión atómica**: `SELECT FOR UPDATE` sobre el asiento original + asiento inverso + estado REVERSED en una transacción.
7. **Resultado pendiente**: El balance general incluye una línea virtual de resultado no cerrado en patrimonio, sin crear asientos ficticios.
8. **Conciliación de flujo**: El flujo de efectivo lanza error si la variación calculada difiere de la variación real de cuentas de efectivo.

## Seguridad multitenant

- Todas las operaciones filtran por `tenantId` en cada query.
- Las cuentas se validan contra `plan.tenantId` además de `account.tenantId`.
- Los advisory locks usan `hashtext(tenantId)` como primera clave.
- Los asientos automáticos (ventas, compras, NC, ND, retenciones, COGS, ajustes) heredan el tenantId de la operación origen.

## Cobertura de pruebas

| Suite | Tests | Resultado |
|---|---|---|
| `accounting-core.test.ts` | 70 | 70 pass, 0 fail |
| `phase6-accounting.test.ts` | 65 | 65 pass, 0 fail |
| `phase6-1-accounting.test.ts` | 44 | 44 pass, 0 fail |
| Total accounting | **179** | **179 pass, 0 fail** |

Adicionalmente, 75 tests en `phase6-1-ecuador-catalog.test.ts` verifican el catálogo Supercias/F101.

## Acceso por plan comercial

| Función | Plan mínimo | Gate |
|---|---|---|
| Contabilidad (journal, reportes, cierre) | ENTERPRISE | `gateModuleApiAccess("accounting")` |
| Tesorería básica (caja, movimientos) | PLUS | `gateModuleApiAccess("treasury")` |
| Tesorería avanzada (cartera, anticipos, tarjetas) | ENTERPRISE | `gateModuleApiAccess("advanced_treasury")` |
| Compras y proveedores | PLUS | `gateModuleApiAccess("purchases")` |

Los submenús de sidebar se filtran con `buildSidebarNavigation(tenantMode, commercialPlan)`.

## Hallazgos de auditoría y estado

| Hallazgo | Severidad | Estado |
|---|---|---|
| Regex de validación con doble escape en POST /api/accounting/journal: `\\d` en lugar de `\d` rechazaba toda entrada válida | **Crítico** | **Corregido** — Se normalizaron las expresiones regulares de fecha y montos en la ruta POST |
| Asientos en borrador: no hay edición de borrador desde interfaz | Funcional pendiente | Motor soporta DRAFT→POSTED; la UI de edición no forma parte del scope de producción mínimo |
| Reversión desde interfaz: el motor la soporta, la UI no la expone | Funcional pendiente | La API la soporta; puede exponerse en iteración posterior |
| Paginación real: `getJournalEntries` implementa skip/take | Implementado | Parámetros page/pageSize con total y totalPages. pageSize limitado a [1,100] en la API |
| Restricción de sourceType MANUAL en contabilización: postJournalEntry no restringe | Bajo riesgo | Los asientos automáticos se crean ya como POSTED; no pasan por postJournalEntry |
| Fecha validada en motor: ensurePeriodOpen verifica dentro del motor | Implementado | `ensurePeriodOpen` verifica en creación; `postJournalEntry` verifica período en contabilización |
| Locks coordinados entre posting y cierre: advisory lock compartido | Implementado | `pg_advisory_xact_lock(hashtext(tenantId), hashtext('accounting-journal-number'))` en ambos |
| Clasificación de flujo de efectivo | Implementado | Operativo/inversión/financiamiento basado en código contable Supercias |
| F101: homologación por superciaCode y f101Code | Implementado | Matching dual, estado de cobertura, 80+ casilleros predefinidos |

## Pendientes para iteraciones posteriores

1. **UI de edición de borradores**: El motor soporta asientos en DRAFT; la interfaz para editarlos antes de contabilizar puede implementarse sin cambios al motor.
2. **Botón de reversión en interfaz**: La API `reverseJournalEntry` está completa; requiere un botón en la vista de detalle del asiento.
3. **Conciliación bancaria avanzada**: El módulo base existe; la matching automática de movimientos bancarios contra asientos puede expandirse.
4. **Reportes comparativos**: Balance de comprobación y estados financieros comparados con período anterior.

## Conclusión

El motor contable de Facturom cubre el ciclo contable completo: plan de cuentas ecuatoriano (Supercias NIIF), asientos manuales y automáticos con balance obligatorio, contabilización, reversión, cierre de ejercicio, reapertura auditada, reportes financieros (balance de comprobación, estado de resultados, balance general, flujo de efectivo, cambios en patrimonio), homologación tributaria F101 y exportación. La integridad se garantiza con Decimal de Prisma, advisory locks, validaciones de período y tenant isolation en cada operación. 179 tests de motor + 75 de catálogo aprobados sin fallos.
