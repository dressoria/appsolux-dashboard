# FACTUROM WEB — Fase 1.3: cierre de anulaciones

Fecha: 2026-12-01 (America/Guayaquil). Cambios locales, sin commit, push, despliegue ni migración en producción.

Fuente exclusiva: `docs/fase-1.1-informe-unificado.md`, `docs/fase-1.2-informe-cierre.md`. No se consultaron las otras auditorías existentes.

## Resultado y criterio de cierre

**12 hallazgos identificables resueltos, 23 pendientes documentales y 1 trasladado a Fase 4 (F-2).** No quedan pendientes técnicos en los 12 hallazgos internos identificables bajo los supuestos y bloqueos explícitos de cobro conciliado. No se certifica preparación global para producción: falta trazabilidad de 23 hallazgos y la integración tributaria externa.

## Inconsistencia y criterio de conteo

Fase 1.1 declara 36 hallazgos: 4 críticos + 10 importantes + 10 medios + 12 bajos/informativos. Sin embargo, solo individualiza trece: F-1…F-13 (4 críticos + 5 importantes + 4 medios). No identifica los otros 23. Las secciones H y J enumeran propuestas/tareas derivadas, con duplicidades respecto de F; no permiten reconstruir 23 hallazgos distintos.

Fase 1.2 cuenta 19 **ítems implementables**, mezclando hallazgos, propuestas H y deuda técnica. Su tabla suma 14 resueltos + 1 parcial + 4 bloqueados = 19, aunque el texto dice tres bloqueados. Por ello, `36−14−3=19` es una resta entre conjuntos incompatibles: los informes no permiten asignar identidad ni estado individual a esos supuestos 19. Declararlos resueltos sería inventar evidencia.

La matriz siguiente conserva 36 plazas documentales; las plazas sin ID expresan evidencia faltante, nunca nuevos hallazgos. Los totales cuentan esos 23 como pendientes **documentales**, separados de pendientes técnicos. F-2 queda trasladado expresamente a Fase 4, corrigiendo la afirmación de cierre total de Fase 1.2. La matriz no permite certificar el cierre global de los 36 sin recuperar su detalle original; no se repitió la auditoría para inventarlo.

| Plaza | Identidad original | Categoría | Estado verificable/evidencia |
|---|---|---|---|
| 1 | F-1 | Crítico | **Resuelto.** `pos:cancel` en cancelación interna, SRI GET/POST, NC POST/PATCH y devoluciones GET/POST. Pruebas HTTP 401/403, owner/admin admitidos; tenant resuelto en servidor. |
| 2 | F-2 | Crítico | **Trasladado Fase4**, no resuelto: `applyCreditNoteEffects` devuelve409 aun ante AUTHORIZED local; evita salida ficticia y duplicación. Suite14/14 confirma cero mutaciones repetidas. |
| 3 | F-3 | Crítico | **Resuelto.** Reversión POSTED dentro de la misma transacción; bloqueo de período cerrado, serialización de numeración contable y exclusión de prefijos de devolución. `sale-cancellation.test.ts`: K4, período cerrado y numeración concurrente. |
| 4 | F-4 | Crítico | **Resuelto.** Guard también dentro de `cancelSale` bajo lock; bloquea documentos viables salvo REJECTED/CANCELLED. `createDraftSriDocumentFromBasicSale` comparte lock, revalida venta y reutiliza documento concurrente; K2/K25 + `sri-draft-cancellation-race.test.ts` (3). |
| 5 | F-5 | Importante | **Resuelto.** Movimientos originales conservan producto, cantidad y bodega; stock legacy y avanzado usan la misma fuente. K5 y suite `sale-inventory-reversal.test.ts`. |
| 6 | F-6 | Importante | **Resuelto1.3**: cantidades agregadas por producto también dentro de una NC; origen autoritativo, no maxQuantity cliente; sin productId resuelve nombre/código inequívoco; productos ajenos rechazados; importes finitos y consistentes. Tests K11,K12. |
| 7 | F-7 | Importante | **Resuelto1.3**: lock factura + relectura AUTHORIZED dentro tx; advisory lock por tenant para número entre facturas; K13 concurrente y K20 carrera. Mock serializado; lock real exige validación PostgreSQL separada. |
| 8 | F-8 | Importante | **Resuelto.** Actor, motivo y fecha de cancelación; actor en movimientos; datos de devolución con fecha efectiva y de registro, responsable y evidencia. K9 y suite refunds. |
| 9 | F-9 | Importante | **Resuelto.** Helper `reverseSaleInventory` compartido por cancelación interna y confirmación SRI web. Historial original autoritativo, fallback legado explícito y validación tenant. Suite helper 10/10. |
| 10 | F-10 | Medio | **Resuelto.** Inventario de creación/cancelación ya no silencia fallos; helper propaga errores para rollback. Pruebas de fallo inyectado preservan venta, ambos stocks y saldos. |
| 11 | F-11 | Medio | **Resuelto con decisión funcional.** `paymentStatus` conserva evidencia del cobro, no se cambia artificialmente a refunded. GET refunds expone estado separado PENDING/PARTIAL/REFUNDED y saldo real. Pruebas parcial/total y conservación del pago. |
| 12 | F-12 | Medio | **Resuelto con decisión funcional.** Cierres históricos no se recalculan ni reabren; OUT efectivo exige sesión vigente para cash y referencia sesión original. Pruebas de sesión cerrada inmutable/fecha válida y migración con datos previos. |
| 13 | F-13 | Medio | **Resuelto para cobros efectivos conciliados.** Cancelación con cobros crea deuda pendiente sin OUT; nueva API registra devoluciones reales parciales/totales, con límites y asientos. Cobros ambiguos con tarjeta pendiente, cheques o anticipos requieren conciliación explícita; no se finge un cobro efectivo. K3 actualizado y suite refunds. |
| 14 | Sin ID/detalle en informes (1/5) | Importante | Pendiente documental |
| 15 | Sin ID/detalle en informes (2/5) | Importante | Pendiente documental |
| 16 | Sin ID/detalle en informes (3/5) | Importante | Pendiente documental |
| 17 | Sin ID/detalle en informes (4/5) | Importante | Pendiente documental |
| 18 | Sin ID/detalle en informes (5/5) | Importante | Pendiente documental |
| 19 | Sin ID/detalle en informes (1/6) | Medio | Pendiente documental |
| 20 | Sin ID/detalle en informes (2/6) | Medio | Pendiente documental |
| 21 | Sin ID/detalle en informes (3/6) | Medio | Pendiente documental |
| 22 | Sin ID/detalle en informes (4/6) | Medio | Pendiente documental |
| 23 | Sin ID/detalle en informes (5/6) | Medio | Pendiente documental |
| 24 | Sin ID/detalle en informes (6/6) | Medio | Pendiente documental |
| 25 | Sin ID/detalle en informes (1/12) | Bajo/informativo | Pendiente documental |
| 26 | Sin ID/detalle en informes (2/12) | Bajo/informativo | Pendiente documental |
| 27 | Sin ID/detalle en informes (3/12) | Bajo/informativo | Pendiente documental |
| 28 | Sin ID/detalle en informes (4/12) | Bajo/informativo | Pendiente documental |
| 29 | Sin ID/detalle en informes (5/12) | Bajo/informativo | Pendiente documental |
| 30 | Sin ID/detalle en informes (6/12) | Bajo/informativo | Pendiente documental |
| 31 | Sin ID/detalle en informes (7/12) | Bajo/informativo | Pendiente documental |
| 32 | Sin ID/detalle en informes (8/12) | Bajo/informativo | Pendiente documental |
| 33 | Sin ID/detalle en informes (9/12) | Bajo/informativo | Pendiente documental |
| 34 | Sin ID/detalle en informes (10/12) | Bajo/informativo | Pendiente documental |
| 35 | Sin ID/detalle en informes (11/12) | Bajo/informativo | Pendiente documental |
| 36 | Sin ID/detalle en informes (12/12) | Bajo/informativo | Pendiente documental |

## Implementación NC y evidencia

Cambios y evidencia:

- `lib/core/sales-documents.ts`: DRAFT siempre; validación origen bajo lock, límites cantidades acumuladas (NCs vigentes + duplicados del nuevo request), totales no negativos/finitos y consistentes; producto autoritativo, snapshots de factura; lock tenant para número secuencial.
- `lib/core/credit-note-effects.ts`: guardas actor,tenant,AUTHORIZED; bloqueo409 explícito de finalización hasta Fase4. Cero mutaciones financieras, contables o inventario; ya no simula reembolso total al autorizar.
- `app/api/facturacion/credit-notes/route.ts`: POST requiere `pos:cancel`.
- `app/api/facturacion/credit-notes/[noteId]/route.ts`: PATCH requiere `pos:cancel`, actualización condicional tenant+status DRAFT/REJECTED, bloqueo PENDING_SRI/AUTHORIZED/CANCELLED; elimina carrera de autorización con cancelación local.
- `lib/core/credit-note-phase13.test.ts`: 14 tests aprobados con `node --experimental-test-module-mocks --conditions=react-server --import tsx --test lib/core/credit-note-phase13.test.ts`. Concurrencia de servicio mediante mock serializado, no prueba de lock real.

K11,K12,K13,K19,K20 están cubiertos. K14–18 continúan trasladados: la prueba de bloqueo protege ausencia de efectos ficticios, **no equivale a aprobar los casos originales de aplicación tributaria**.

## Pendiente exacto Fase4

1. Crear vínculo confiable `SalesCreditNote.sriDocumentId` → `SriDocument` CREDIT_NOTE; generar XML ya disponible, firma/envío y lifecycle jobs mediante workers existentes. No se modificaron workers.
2. Propagar autorización únicamente desde evidencia autenticada del SRI: tenant, documento, nota, estado, job, firma/credenciales del callback. Una bandera AUTHORIZED local no basta.
3. Finalizador transaccional con locks nota/factura/venta y marcador duradero de efectos por tenant+NC, independiente de tener tesorería. No usar existencia de un movimiento de caja como único marcador: notas sin caja también afectan inventario/saldos.
4. Contabilizar el crédito real contra componentes de factura/asiento (base, impuestos, descuentos/costos según corresponda), con periodo vigente y referencias originales. Rechazar datos sin mapeo suficiente; no revertir toda venta por una NC parcial.
5. Reducir CxC solo por importe pendiente acreditado, ajustar customer.balance por esa porción y generar obligación de devolución por la parte efectivamente cobrada. No restar total de NC de customer.balance de una venta pagada.
6. Conectar obligación a registro de reembolso efectivamente realizado (importe/método/referencia/fecha/responsable/evidencia), límite acumulado y antidualidad con devoluciones internas. No crear OUT por mera autorización.
7. Restaurar inventario exclusivamente RETURN y cantidades autorizadas, bodegas originales, sin capturar y silenciar errores; un único commit de efectos. DISCOUNT/BONUS/ADJUSTMENT no restituye stock.
8. Revisar NC autorizadas existentes que pudieran haber recibido efectos vía función1.2, antes de habilitar finalizador. No recalcular ni borrar historia automáticamente.
9. Ejecutar originales K14–18 end-to-end con callback real, reintentos, NC parciales concurrentes y anulación de venta excluyente. Mantener guardas actuales hasta validar todo.

## Operación de devoluciones y contabilidad

La cancelación conserva `LightweightPayment`, el movimiento de cobro y la tarjeta SETTLED. Crea `SaleRefundObligation` por lo efectivamente cobrado y anula la CxC pendiente conservando su importe histórico pagado. No se crea OUT al cancelar ni al confirmar la anulación SRI. `paymentStatus` es histórico; el estado de devolución se consulta por separado.

Nueva API, sin rediseño de interfaces: `GET/POST /api/basic/sales/[saleId]/refunds`, con sesión y permiso `pos:cancel`. GET devuelve obligación, devoluciones, saldo y PENDING/PARTIAL/REFUNDED. POST exige `amount` decimal de dos posiciones como cadena, `method` (cash/transfer/card), `salePaymentId`, `accountId`, `ledgerAccountId`, `reference`, `paidAt`, `evidence` y `requestKey`. Responsable y tenant proceden de la sesión. `expenseAccountId` es obligatorio cuando la venta carece de asiento original contabilizado. La evidencia es una referencia textual al comprobante efectivamente realizado; no hay llamada al adquirente ni procesamiento de pagos externos.

Se valida importe acumulado por pago y por venta, fecha no futura ni anterior al cobro, cuenta de salida activa del tenant, tipo cash/bank según método, cuentas contables válidas, saldo suficiente, período no cerrado y captura SETTLED vinculada a cada cobro con tarjeta. Una misma clave y contenido devuelve el registro previo; la misma clave con datos distintos o referencia efectiva duplicada devuelve conflicto. Locks de venta, aislamiento Serializable/reintentos y claves únicas protegen concurrencia. Las referencias preservan venta, pago, movimiento y sesión originales, además del nuevo movimiento y asiento.

Para cash se exige sesión abierta y fecha dentro de ella; no se cambia ni reabre la sesión original. Para banco se respetan períodos bancarios conciliados. La fecha efectiva y la fecha de registro son distintas y auditables. Una corrección contable no crea un movimiento de dinero.

Si existe asiento SALE contabilizado, se revierte y se reconoce pasivo por la devolución pendiente contra la CxC efectivamente debitada, o contra el único activo original validado (caja/banco), sin inventar una CxC. Las contrapartidas múltiples ambiguas bloquean la operación. La salida efectiva debita ese pasivo y acredita fondos. Si no existe asiento original, se conserva deuda operativa y no se inventa Dr CxC: la devolución efectiva exige cuenta de gasto explícita y contabiliza gasto/fondos. Configuraciones contables insuficientes o ambiguas bloquean de forma atómica para conciliación. No se contabilizan ajustes de impuestos mediante esta API.

## Alcance de la evidencia de pruebas

Las 380 pruebas de Fase 1.2 eran **380 ejecutadas, 374 aprobadas y 6 fallidas**: 55 billing +72 gates +27 SRI +36 treasury +179 inventario +11 cancelación. Los 11 tests de cancelación eran comprobaciones de permisos, firma, tipos y schema; no demostraban K1–20 ni HTTP. Billing/gates no acreditan los 25 casos funcionales K. SRI validaba su propio servicio/callback y aislamiento, pero no sustituía pruebas directas de cancelación interna ni NC.

La Fase 1.3 añade pruebas de comportamiento, mantiene las heredadas y corrige fixtures incompletos de sesión/límites. Los contratos estáticos de inventario se ajustaron al motor CURRENT_COST existente y a la extracción del helper; no se implementó ni se afirmó FIFO/promedio ponderado. Las pruebas nuevas de inventario sí ejecutan restauración y rollback. Las pruebas de servicios usan adapter transaccional en memoria y handlers reales con sesión simulada; no equivalen a una prueba de navegador ni al callback tributario externo real.

| K | Caso original | Resultado 1.3 y evidencia |
|---|---|---|
|1|Cancelar interna stock/status|APROBADO, sale-cancellation.test.ts K1/K5/K9|
|2|Factura AUTHORIZED bloquea|APROBADO, K2 llama cancelSale directamente|
|3|Cobros treasury rechaza409|ACTUALIZADO por decisión funcional: cancelación permite deuda pendiente sin OUT; `lib/core/treasury/sale-refunds.test.ts`, deuda sin salida ficticia|
|4|Revierte POSTED|APROBADO, K4 valida asiento/2 líneas/una transacción|
|5|Almacén específico|APROBADO, K1/K5/K9 valida almacén original|
|6|Ya cancelada|APROBADO, K6/K7|
|7|Otro tenant|APROBADO, K6/K7|
|8|Sin permiso|APROBADO, K8/K24 HTTP seller/viewer; SRI GET/POST seller/viewer/support403|
|9|Actor/motivo/fecha|APROBADO, K1/K5/K9|
|10|Dos cancelaciones|APROBADO, K10 servicio en adapter serializado, una devolución stock|
|11|NC excede cantidad|APROBADO, credit-note-phase13 K11 (2 casos)|
|12|NC total acumulado|APROBADO, credit-note-phase13 K12|
|13|NC concurrentes|APROBADO, credit-note-phase13 K13, adapter serializado|
|14|NC autorizada inventario|TRASLADADO Fase4; prueba de guarda garantiza ausencia de efectos ficticios|
|15|NC autorizada tesorería|TRASLADADO Fase4; idem, no salida automática|
|16|NC autorizada contabilidad|TRASLADADO Fase4; idem|
|17|NC autorizada saldo|TRASLADADO Fase4; idem|
|18|NC DISCOUNT sin stock con finanzas|TRASLADADO Fase4; idem|
|19|NC factura otro tenant|APROBADO, credit-note-phase13 K19|
|20|NC factura no autorizada|APROBADO, credit-note-phase13 K20 relectura tras lock|
|21|4 fallos stability|APROBADO, suite13/13; fixture tenantSubscription completo|
|22|2 fallos treasury|APROBADO, suite36/36; fixture tenantSubscription completo|
|23|HTTP sin auth|APROBADO, K23 devuelve401|
|24|HTTP sin permiso|APROBADO, K8/K24 devuelve403|
|25|HTTP SRI AUTHORIZED|APROBADO, K25 devuelve409 sin mutación|

**Casos originales: 20 verificados (K3 actualizado por decisión funcional), 5 trasladados a Fase 4 (K14–18).** El rechazo preventivo de efectos NC no se cuenta como aprobación de esos cinco casos.

## Migraciones y validación aislada

- `20261201120000_phase_1_2_cancellation_fields`: existente de Fase 1.2, no duplicada ni reescrita. Campos opcionales de auditoría y enums originales.
- `20261201130000_phase_1_3_refunds`: nueva y aditiva. Modelos `SaleRefundObligation`/`SaleRefund`, referencias a pago/venta/movimiento/sesión, enums `SALE_REFUND` financiero y de fuente, unicidad de clave/referencia/movimiento/asiento, FKs compuestas con tenant/venta/pago y CHECK de importes positivos y deuda no sobredevuelta. No borra ni modifica filas históricas.

`npm run test:cancellation-migrations` ejecutado contra PostgreSQL 16.16 local efímero. El script `scripts/validation/phase13-migrations.mjs` crea clúster y puerto propios sobre loopback; reemplaza las URLs de los procesos hijos y nunca reutiliza la URL configurada de la aplicación. Se instalaron binarios PostgreSQL por Homebrew, sin activar un servicio permanente. El clúster se detiene en `finally`.

Secuencia: schema HEAD anterior a 1.2/1.3 mediante `prisma db push` en base vacía, inserción de venta/pago/cobro/tarjeta SETTLED/sesión CLOSED, aplicación de ambos SQL, comparación de filas y `prisma migrate diff` contra schema final. Resultado: preservación histórica y diff vacío. Verifica también enums, locks advisory, importes inválidos, claves duplicadas, FKs entre tenants/ventas/pagos y dos conexiones PostgreSQL concurrentes: 80+80 sobre 115 permite un solo incremento de 80. Los datos de devolución posteriores son fixtures sintéticos de validación, no movimientos de negocio.

Límite de evidencia: comprueba ambas migraciones sobre el schema previo con datos preexistentes, no toda la cadena histórica de migraciones; la concurrencia PostgreSQL comprueba SQL/locks/constraints, no el circuito HTTP completo contra PostgreSQL. Los servicios y handlers se prueban con adapter transaccional. **Cero migraciones y cero conexiones de este validador en producción.** No hay backfill automático de deudas de ventas históricamente canceladas: deberán conciliarse antes de registrar una devolución que todavía no tenga obligación.

## Traslados y bloqueos explícitos

| Elemento | Destino / requisito | Estado |
|---|---|---|
| F-2, H.2.4 y K14–18 | Fase 4 SRI: integración/autorización/finalizador detallados arriba | Trasladado; guardas activas, ningún efecto tributario ficticio |
| Worker real de anulación y bandera de verificación pendiente | Infraestructura / Fase 4 SRI | No certificado; no se modificaron workers |
| Plazo normativo SRI | Validación independiente del asesor tributario | Conservado; no se afirma nueva validación legal |
| Anticipos aplicados, cheques y tarjetas sin captura SETTLED conciliada | Conciliación específica de tesorería antes de habilitar devolución | Bloqueo seguro; no se asume dinero cobrado |
| Asientos originales ambiguos / cuentas faltantes / períodos cerrados | Configuración y conciliación contable explícita | Operación completa rechazada, sin efectos parciales |
| 23 hallazgos sin identidad en los informes autorizados | Recuperar inventario original de hallazgos | Pendiente documental; no se inventan IDs ni soluciones |

Los traslados de esta tabla son dependencias/tareas, **no hallazgos adicionales a sumar a los 36**. F-2 se cuenta una sola vez como hallazgo trasladado. Las decisiones de caja y SETTLED antes pendientes de producto están aplicadas; el procesamiento ante el adquirente no se automatiza: se registra evidencia de devoluciones ya realizadas.

## Coordinación y restricciones

Tres agentes con propiedad exclusiva por archivos: agente 1 conciliación/NC/helper; agente 2 tesorería/devoluciones/schema/migración; agente 3 pruebas heredadas/seguridad/validador DB. `lightweight-pos.ts` se transfirió de agente 2 a agente 1 después de liberarlo. El coordinador integró guard, carrera de emisión, secuencia/períodos contables, scripts y reporte; los tests liberados se actualizaron después, sin escrituras simultáneas.

Se conservaron los cambios locales de Fase 1.2 y `AGENTS.md` existentes al inicio. No se consultaron otras auditorías. No se modificaron Mobile, workers externos, Paddle, planes, precios ni autenticación. No se rediseñaron interfaces, no se borró historia y no hubo commit, push, despliegue ni migración productiva.

## Resultado de las comprobaciones finales

| Comprobación | Resultado |
|---|---|
| `npm run test:cancellation-closure` | **101/101** (cancelación/HTTP/contabilidad 24; NC 14; helper inventario 10; carrera emisión 3; SRI 28; devoluciones 22) |
| `npm run test:billing` | **55/55**, sin modificar billing |
| `npm run test:module-gates` | **72/72**, sin modificar planes/precios |
| `npm run test:treasury` | **36/36** |
| `npm run test:inventory` | **179/179** |
| Estabilidad ventas SRI + UI cancelación | **22/22** (13 +9), mismo runner de scripts existentes |
| **Total sin duplicar suites** | **465 aprobadas, 0 fallidas, 0 omitidas** |
| `npx tsc --noEmit --pretty false` | **0 errores**, código y tests finales |
| ESLint dirigido | **0 errores**, 30 archivos TS/TSX/MJS con cambios locales; 2 avisos en código previo (`generateNextNumber` sin uso y `_unused`) |
| `npm run build` | **Aprobado**, Next 16.3.1; 21 avisos de tracing por acceso dinámico a filesystem en módulos de almacenamiento no modificados |
| `npm run test:cancellation-migrations` | **PASS**, PostgreSQL 16.16, schema final sin diferencias, datos previos preservados |
| `git diff --check` | **Aprobado** |

La última ejecución integrada tiene 101 tests de cierre (incluye las últimas cuatro pruebas de devolución); resultados intermedios de agentes de 87/97 no son el conteo final. Tampoco se suman dos veces suites incluidas dentro de closure. Los 5 casos K tributarios trasladados no se presentan como omitidos por el runner: todavía no son pruebas de implementación tributaria, y siguen explícitamente abiertos en la matriz K.

Los logs de esta sesión están en `/tmp/facturom-phase13-{closure,regression,treasury,inventory,billing,gates,tsc,eslint,build,migrations}.log`; son evidencia temporal local, no artefactos versionados. Los comandos reproducibles permanecen en `package.json` y el validador de migraciones.

## Archivos de esta Fase 1.3

**30 archivos creados o modificados durante esta fase**, distinguidos de los cambios de Fase 1.2 que ya estaban presentes. No se hicieron commits, por lo que `git diff HEAD` también incluye cambios anteriores.

| Grupo | Archivos |
|---|---|
| Rutas (4) | `app/api/basic/sales/[saleId]/cancel/route.ts`; `app/api/basic/sales/[saleId]/refunds/route.ts` (nuevo); `app/api/facturacion/credit-notes/route.ts`; `app/api/facturacion/credit-notes/[noteId]/route.ts` |
| Servicios (10) | `lib/core/accounting-journal.ts`; `lib/core/credit-note-effects.ts`; `lib/core/lightweight-pos.ts`; `lib/core/sale-cancellation-guards.ts`; `lib/core/sale-inventory-reversal.ts` (nuevo); `lib/core/sales-documents.ts`; `lib/core/sri-cancellation.ts` (servicio web); `lib/core/sri.ts`; `lib/core/treasury/integration.ts`; `lib/core/treasury/sale-refunds.ts` (nuevo) |
| Pruebas/adapter (11) | `lib/core/credit-note-phase13.test.ts` (nuevo); `lib/core/inventory-core.test.ts`; `lib/core/inventory-products-hotfix.test.ts`; `lib/core/sale-cancellation.test.ts`; `lib/core/sale-inventory-reversal.test.ts` (nuevo); `lib/core/sales-sri-stability.test.ts`; `lib/core/sri-cancellation.test.ts`; `lib/core/sri-draft-cancellation-race.test.ts` (nuevo); `lib/core/treasury/sale-refunds.test.ts` (nuevo); `lib/core/treasury/test-store.ts`; `lib/core/treasury/treasury.test.ts` |
| Persistencia (2) | `prisma/schema.prisma`; `prisma/migrations/20261201130000_phase_1_3_refunds/migration.sql` (nuevo) |
| Ejecución (2) | `package.json`; `scripts/validation/phase13-migrations.mjs` (nuevo) |
| Entrega (1) | `docs/fase-1.3-cierre-definitivo.md` (nuevo) |

Cambios anteriores conservados, no nuevos de esta fase: permiso en `types/user.ts`/`lib/auth/permissions.ts`, permiso SRI route, modal existente de cancelación, `AGENTS.md`, informes anteriores y migración 1.2. Los archivos NC/guards/tests que ya eran untracked al comenzar se ampliaron, sin duplicar sus implementaciones.

## Preparación para producción

**Cierre técnico interno validado bajo las guardas indicadas; preparación global para producción no certificada.** Faltan recuperar los 23 hallazgos sin detalle y completar la Fase 4 para el flujo tributario externo. Antes de activar esta versión en un entorno operativo también deben aplicarse las migraciones por el procedimiento de despliegue del proyecto, validar cuentas contables/tesorería vigentes y conciliar los casos históricos sin obligación registrada. Esa activación no se realizó en esta tarea.

No se declara solucionada la integración externa, ni convertida en devolución una simple cancelación. El dinero solo sale cuando se registra una devolución efectivamente realizada con evidencia.
