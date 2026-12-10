# FACTUROM WEB — Fase 2: cierre de cobros, pagos y tesorería

Fecha: 2026-12-01 (America/Guayaquil). Implementación local; sin commit, push ni despliegue. Seguimiento permanente: [FACTUROM-CIERRE-MAESTRO.md](FACTUROM-CIERRE-MAESTRO.md).

## Estado y alcance

Flujos internos manuales implementados y validados: cobros, cartera, caja, bancos, anticipos, devoluciones y sus asientos. No se conecta ni se simula un banco, adquirente, pago externo o autorización SRI. La contabilidad automática sigue el indicador existente `AccountingSettings.autoPostingEnabled`; sin activación, los movimientos de caja/cobro básicos continúan disponibles. Con activación, cuentas incompletas o períodos cerrados rechazan toda la operación.

Se conservaron los cambios de Fases 1.2 y 1.3 y ambas migraciones originales, comprobadas por SHA-256 contra el estado al inicio. Los informes [1.1](fase-1.1-informe-unificado.md), [1.2](fase-1.2-informe-cierre.md) y [1.3](fase-1.3-cierre-definitivo.md) conservan su evidencia histórica. Los 23 hallazgos sin identidad y K14–K18 permanecen pendientes; no se reconstruyeron ni se declararon resueltos.

## Funcionalidades existentes verificadas y correcciones

| Área | Resultado |
|---|---|
| Métodos de venta | Efectivo, transferencia/depósito, tarjeta débito/crédito y pago combinado; importes finitos con centavos, sin recorte de sobrepagos ni método inválido convertido a efectivo. Código tributario SRI separado del método interno; sugerencias débito16/crédito19. |
| Crédito y abonos | Crédito inicial con cobro cero, deuda real del cliente, abonos parciales/liquidación, saldo y paymentStatus derivados del neto; pagos reversados no se vuelven a contar. |
| Efectivo recibido/cambio | Se calcula en servidor y se audita; el cobro corresponde al importe aplicado y el cambio no es una devolución de venta ficticia. |
| Referencias y reintentos | Referencia/lote/comprobante disponibles; claves y fingerprints duraderos para creación de venta, abonos, movimientos y transferencias. Interfaces conservan la clave ante respuesta desconocida/conflicto. |
| Cheques | Registro y transiciones existentes, sin reconocer efectivo antes de CLEARED. Un cheque devuelto marca el pago original reversado y reabre su saldo, sin crear un pago comercial negativo. El POS remite al flujo de cartera para cheques. |
| Tarjetas | Captura pendiente en el canal; débito ya no se acredita ficticiamente en banco. Acreditación manual con referencia/evidencia y fecha, neto y comisión; reintento con otros datos se rechaza. SETTLED original se conserva al devolver. |
| Caja | Apertura por saldo servidor, ingresos/egresos, cierre con sessionId, arqueo con motivo, ajuste físico auditable, esperado/contado/diferencia inmutables, siguiente apertura sobre saldo contado. Sesiones cerradas no admiten movimientos incompatibles. |
| CxC/CxP | Cartera y vencimientos, pagos parciales, cobro/pago a varios documentos, excedente solo como anticipo explícito, estado de cuenta por tercero y empresa, historial de pagos/aplicaciones, devolución efectivamente realizada y reversión sin borrar registros. |
| Anticipos/saldos a favor | Método interno advance distingue aplicación de un nuevo movimiento de dinero. Aplicaciones enlazan el pago comercial y admiten reversión auditable sin otro cobro. Los anticipos anteriores se cuentan mediante sus aplicaciones duraderas, no suponiendo que cualquier crédito positivo es dinero. |
| Bancos | Cuentas por tenant, operaciones manuales pendientes/confirmadas, confirmación con comprobante, comisiones, transferencias entre bancos/caja con moneda compatible y sesión vigente para efectivo. |
| Conciliación | Importación/matching/cierre existentes verificados; corrección de vínculo solo en conciliación abierta. Un cobro/pago distribuido conserva su grupo para conciliar una sola línea bancaria por el importe total, sin inventar movimientos externos adicionales. |
| Devoluciones de venta | Se reutiliza deuda y devolución parcial/total de Fase1.3; ahora disponible desde detalle de venta, con pago original, importe, método, fecha, responsable autenticado, referencia y evidencia. La cuenta contable debe coincidir con los fondos configurados. |
| Contabilidad | Venta interna y cobro separados, caja/banco, comisiones, transferencias sin doble asiento, aplicación/reversión de anticipos, compensaciones y períodos. La devolución en otra cuenta usa los fondos efectivamente utilizados. Mayor, balances y vista previa de cierre incluyen original REVERSED y compensación, evitando duplicar la reversión por excluir el original. |
| Seguridad y plan | API de tesorería exige lectura/gestión efectiva en servidor; operaciones de ventas requieren pos:sell. Tenant autenticado, saldos y fechas de servidor, locks y transacciones. Se conserva el acceso básico existente a caja y cobros; no se cambiaron planes ni ciclos. |
| Frontend | POS/factura/abonos con reintentos seguros; formularios existentes de caja/bancos, estado de cuenta y distribución múltiple, reversas de aplicaciones/cobros y devolución de venta, confirmaciones, carga y errores. Se aplicaron pautas React; sin rediseño general. |

## Contratos y decisiones operativas

- POST `/api/treasury/obligations/batch`: tipo, tercero, cuenta, método cash/transfer, importe, referencia, requestKey y allocations. Excedente requiere `excessAsAdvance: true`. Para distribuir **una sola captura con tarjeta**, registrar un anticipo por el importe total y aplicarlo a los documentos; no crear una captura y comisión fija por cada factura.
- GET `/api/treasury/statements/customers/:id` o `/suppliers/:id`: saldo, vencido, crédito disponible, documentos, cobros y aplicaciones paginados.
- POST `/api/treasury/obligations/payments/:id/reverse`: registra devolución ya realizada por el importe completo del cobro/pago seleccionado, con cuenta/método/fecha/referencia/evidencia/motivo. Una venta anulada usa exclusivamente su flujo de devolución de Fase1.3.
- POST `/api/treasury/advances/applications/:id/reverse`: restaura deuda y anticipo sin movimiento de dinero.
- POST `/api/treasury/banks/movements/:id/confirm`: confirma una operación pendiente con fecha, referencia y comprobante; pendiente no modifica saldo/asientos.
- POST `/api/treasury/banks/reconciliations/unmatch`: corrección con motivo solo mientras no esté cerrada.
- Cierre de caja requiere el `sessionId` concreto y motivo si existe diferencia. Un reintento antiguo nunca cierra una sesión nueva.

Los pagos/saldos iniciales importados son historia declarada, no entradas bancarias nuevas. La apertura contable general y la validación completa de compras/inventario siguen en sus fases del registro maestro. Si hay aplicaciones antiguas sin vínculo al pago que se pretende reversar, la reversión exige conciliación explícita: no se adivina qué registro histórico modificar. El cálculo de cobros comerciales usa aplicaciones históricas verificables sin reescribirlas.

## Pruebas y límites de evidencia

| Comprobación | Resultado |
|---|---|
| `test:treasury-closure` | 112/112: cobros18, caja16, operaciones18, tesorería36, devoluciones24 |
| `test:cancellation-closure` | 103/103, conserva protecciones de Fase1 |
| Billing / gates / inventario | 55/55 +72/72 +179/179, sin modificar sus planes o proveedores |
| Estabilidad SRI/UI/POS/editor | 42/42 |
| Contabilidad core / checkout-proformas | 70/70 +7/7 |
| **Total de tests distintos** | **616 aprobados, 0 fallidos, 0 omitidos**; se descuentan24 tests de devolución compartidos por ambos scripts de cierre |
| PostgreSQL aislado | PASS: tres migraciones, historia preservada, diff schema vacío, constraints, dos conexiones concurrentes; 13 escenarios de servicios/handler HTTP real con PostgreSQL |
| Navegador | PASS:4 flujos con React real y HTTP aislado: cartera/reintentos, cierre, confirmación bancaria y devolución de venta |
| TypeScript / ESLint dirigido | Aprobados:0 errores TypeScript;40 archivos TS/TSX/scripts sin errores ni avisos de ESLint |
| Build | Aprobado, Next16.3.1;21 avisos de tracing de filesystem en módulos de almacenamiento existentes |

Pruebas PostgreSQL mediante `npm run test:treasury-postgres`: clúster temporal loopback, URLs sustituidas explícitamente, guard de base local, datos sintéticos antes de migrar, parada en finally. Incluye venta combinada/crédito/abonos, anticipos, proveedor/batch/excedente/devolución, conciliación agrupada, movimiento pendiente/comisión/transferencia, cobros simultáneos sin sobrepago, devolución de venta reutilizada, asientos equilibrados, mayor tras reversión, rollback, cierre y HTTP con tenant falsificado ignorado. No ejecuta operaciones financieras externas.

El navegador usa fixtures de HTTP; el servicio y el handler HTTP con datos reales se validaron por separado en el clúster aislado. La sesión externa de Clerk no se prueba end-to-end en producción. El validador parte del schema HEAD anterior a las migraciones pendientes; no certifica toda la cadena histórica de despliegue ni el estado remoto de producción. La ejecución local reutiliza PostgreSQL16 y Playwright/Chrome ya disponibles; no se añadieron dependencias al proyecto.

## Migraciones

Orden para un futuro despliegue autorizado:

1. `20261201120000_phase_1_2_cancellation_fields` — conservada sin cambios.
2. `20261201130000_phase_1_3_refunds` — conservada sin cambios.
3. `20261201140000_phase_2_treasury_close` — nueva, aditiva: método advance; cuentas de contrapartida de tesorería; BANK_FEE; campos opcionales de reversión, vínculos de aplicaciones y cuenta contable de fondos con FK por tenant. Sin eliminación ni recálculo de historia.

No se ejecutó ninguna en producción. ALTER TABLE e índices requieren planificación de bloqueos al consolidar despliegue. No hay variables de producción nuevas; los parámetros opcionales de los verificadores son solo locales (`PHASE13_POSTGRES_BIN`, `FACTUROM_PLAYWRIGHT_MODULE`, `FACTUROM_CHROME_PATH`). El guard `FACTUROM_ISOLATED_TREASURY_TEST` lo suministra el proceso padre al clúster efímero.

## Dependencias y pendientes concretos

- Mantener pendientes Fase4 SRI, cinco casos K14–K18, verificación de workers reales y los23 hallazgos sin trazabilidad. No modificados workers ni Mobile.
- Configurar cuentas de fondos y contrapartidas antes de activar contabilidad automática; saldos iniciales y documentos fuente necesitan su apertura/contabilización real. No se habilita automáticamente la contabilidad de una empresa ni se inventan cuentas.
- Conciliar aplicaciones históricas sin vínculo antes de reversarlas; el schema aditivo no asigna vínculos por conjetura. Cuentas/períodos incompatibles bloquean la operación de forma atómica.
- Validación operativa del servidor, legales, backups, Paddle Live, cron y despliegue consolidado permanecen en el maestro. No se alteraron Paddle, suscripciones, precios o períodos mensuales/anuales.

Se iniciaron agentes por área con propiedad exclusiva. Caja entregó sus cambios y pruebas; los otros agentes alcanzaron un límite de uso. El coordinador integró lo escrito y completó directamente bancos, contabilidad, seguridad, frontend y validaciones. No se certifican tareas por haberlas delegado: la evidencia es la ejecución registrada arriba.

## Archivos de Fase2

Comparación contra el estado local guardado al comenzar, no contra HEAD (que también contiene Fase1). Total: 45 archivos, incluido este informe. Los informes originales de agentes se conservaron sin modificación.

- `app/api/basic/sales/[saleId]/payments/route.ts`
- `app/api/basic/sales/route.ts`
- `app/api/billing/pos/sale/route.ts`
- `app/facturacion/ai/ai-invoicing-client.tsx`
- `components/appsolux/basic/pos-client.tsx`
- `components/appsolux/basic/sale-detail-actions.tsx`
- `components/appsolux/basic/sale-refund-panel.tsx`
- `components/appsolux/basic/sales-list.tsx`
- `components/appsolux/sales/invoice-editor.tsx`
- `components/appsolux/treasury/portfolio-operations.tsx`
- `components/appsolux/treasury/reconciliation-client.tsx`
- `components/appsolux/treasury/treasury-client.tsx`
- `components/appsolux/treasury/ui.tsx`
- `docs/FACTUROM-CIERRE-MAESTRO.md`
- `docs/fase-2-informe-cierre.md`
- `lib/client/financial-request.ts`
- `lib/core/accounting-closing.ts`
- `lib/core/accounting-parameters.ts`
- `lib/core/accounting-reports.ts`
- `lib/core/fase-2-payments.test.ts`
- `lib/core/lightweight-pos.ts`
- `lib/core/pos-checkout.ts`
- `lib/core/sale-payment-validation.ts`
- `lib/core/sri-cancellation.ts`
- `lib/core/treasury/accounting.ts`
- `lib/core/treasury/accounts.ts`
- `lib/core/treasury/api.ts`
- `lib/core/treasury/cards.ts`
- `lib/core/treasury/checks.ts`
- `lib/core/treasury/fase-2-cash.test.ts`
- `lib/core/treasury/fase-2-operations.test.ts`
- `lib/core/treasury/integration.ts`
- `lib/core/treasury/obligations.ts`
- `lib/core/treasury/reads.ts`
- `lib/core/treasury/reconciliation.ts`
- `lib/core/treasury/sale-refunds.test.ts`
- `lib/core/treasury/sale-refunds.ts`
- `lib/core/treasury/test-store.ts`
- `lib/core/treasury/treasury.test.ts`
- `package.json`
- `prisma/migrations/20261201140000_phase_2_treasury_close/migration.sql`
- `prisma/schema.prisma`
- `scripts/validation/phase13-migrations.mjs`
- `scripts/validation/phase2-treasury-browser.cjs`
- `scripts/validation/phase2-treasury-postgres.ts`
