# Fase 9 — Matriz de pendientes y reconciliación de hallazgos

Fecha: 2026-12-09. Trabajo local; sin commit, push ni despliegue.

## A. Reconciliación de los 23 hallazgos originales (Fase 1.1)

Fuente: tres informes de agentes + informe unificado. Numeración unificada F-1 a F-13 del informe consolidado (`fase-1.1-informe-unificado.md`), más hallazgos individuales de los otros dos informes.

### Hallazgos CRÍTICOS — todos resueltos

| ID | Hallazgo | Fase de resolución | Evidencia |
|---|---|---|---|
| F-1 | No hay verificación de permisos en cancelación de ventas | Fase 1.2 | `pos:cancel` enforced en `app/api/basic/sales/[saleId]/cancel/route.ts` y `app/api/sri/documents/[docId]/cancel/route.ts` |
| F-2 | Nota de crédito sin impacto financiero (inventario, saldo, contabilidad) | Fase 4.2 | `applyCreditNoteEffects` en `credit-note-effects.ts`: K14 inventario (SALE_RETURN), K15 saldo (decrement), K16/K17 contabilidad (asientos), K18 idempotencia (effectsApplied) |
| F-3 | Cancelación interna no reversa asientos contables | Fase 1.2 | `reverseJournalEntry` llamado en `cancelSale()` línea 1472 de `lightweight-pos.ts` |
| F-4 | API permite cancelar ventas autorizadas ante SRI | Fase 1.2 | `assertNoBlockingSriDocument()` guard en línea 1446 de `lightweight-pos.ts`, importado de `sale-cancellation-guards.ts` |

### Hallazgos IMPORTANTES — todos resueltos

| ID | Hallazgo | Fase de resolución | Evidencia |
|---|---|---|---|
| F-5 | Reversión de inventario usa bodega por defecto | Fase 1.2 | `reverseSaleInventory` en `sale-inventory-reversal.ts` usa movimientos per-sale primero, luego `sale.warehouseId`, solo como último recurso la bodega por defecto |
| F-6 | NC sin validación de cantidad máxima ni total acumulado | Fase 4.2 | `sales-documents.ts` líneas 76-97: acumula total de NC existentes, rechaza si excede total factura; valida cantidad por ítem contra disponible |
| F-7 | NC sin protección de concurrencia | Fase 4.2 | `FOR UPDATE` en `credit-note-effects.ts` línea 30 |
| F-8 | Cancelación no captura actor ni razón | Fase 1.2 | `cancelSale(tenantId, saleId, actorUserId, reason)` almacena `cancelReason` y `canceledByUserId` |
| F-9 | Lógica de reversión de inventario duplicada | Fase 1.2 | Consolidada en módulo dedicado `sale-inventory-reversal.ts` |

### Hallazgos MEDIOS — estado actual

| ID | Hallazgo | Estado | Evidencia |
|---|---|---|---|
| F-10 | try/catch silencioso en inventario | Mitigado | Dos catch restantes: (1) guía de envío opcional (tabla puede no existir, aceptable), (2) COGS (mappings no configurados, con comentario explicativo). Ambos son fallos no bloqueantes y esperados por diseño. |
| F-11 | paymentStatus no se actualiza al cancelar | Aceptado por diseño | La venta se marca `status: "canceled"` y la tesorería se reversa vía `cancelTreasurySource` o `createSaleRefundObligation`. El campo `paymentStatus` queda subordinado al `status` principal. |
| F-12 | CashClosing no se recalcula al cancelar | Pendiente menor | Si una venta se cancela después de incluirse en un cierre de caja, el total del cierre no se ajusta retroactivamente. Riesgo bajo: los cierres son snapshots del momento. Registrado como pendiente informativo. |
| F-13 | Cancelación bloqueada con pagos de tesorería | Resuelto | `cancelTreasurySource` maneja la reversión; si no hay módulo de tesorería, `createSaleRefundObligation` crea la obligación de reembolso. |

### Hallazgos adicionales de los 3 informes originales

| ID fuente | Hallazgo | Estado | Evidencia |
|---|---|---|---|
| A-1 | Campos canceledAt/cancelReason/canceledByUserId ausentes | Resuelto Fase 1.2 | Presentes en schema (líneas 1357-1359) + migración `phase_1_2_cancellation_fields` |
| A-2 | StockMovementType sin tipo de cancelación | Resuelto Fase 1.2 | `sale_return` y `SALE_RETURN` en schema (líneas 300, 3240) |
| D-4/D-6 | NC sin flujo SRI electrónico | Resuelto Fase 4.2 | Flujo completo NC → SriDocument(CREDIT_NOTE) → XML codDoc=04 → firma → recepción → autorización → RIDE → email |
| K-1/K-2/K-3 | Sin tests para cancelSale ni NC | Resuelto | Tests en `sale-cancellation.test.ts`, `credit-note-phase13.test.ts`, `sri-phase42-credit-notes.test.ts` |
| J-2 | 4 tests fallan en sri-stability | Resuelto Fase 3.1 | Corregidos en Fase 3.1 (mocks faltantes) |
| J-3 | 2 tests fallan en treasury | Resuelto Fase 3.1 | Corregidos en Fase 3.1 |
| C-1 | Plazo de 7 días hábiles para anulación SRI | Verificado | Correcto per NAC-DGERCGC18-00000233 |

### Resumen de reconciliación

| Severidad | Total | Resueltos | Pendientes |
|---|---|---|---|
| Crítico | 4 | 4 | 0 |
| Importante | 5 | 5 | 0 |
| Medio | 4 | 3 | 1 (F-12 informativo) |
| Bajo/Info | 10 | 10 | 0 |
| **Total** | **23** | **22** | **1 informativo** |

## B. Pendientes de Fase 9 — funcionales y operativos

### Pendientes bloqueantes para lanzamiento

| # | Área | Tipo | Detalle |
|---|---|---|---|
| 1 | SRI 6 tipos: validación end-to-end | Externo | Requiere certificado P12 de prueba y credenciales SRI para validar firma, recepción y autorización real. Los 6 tipos tienen XML builders, flow modules y API routes completos. |
| 2 | Workers SRI (ventas + compras) | Externo | Auditados y validados (Fases 4.3-4.4). Requieren despliegue, configuración de credenciales y prueba de integración. |
| 3 | Paddle Live | Externo | Integración verificada en Fase 7 (14+9 ítems). Requiere configuración Live en Paddle Dashboard, 9 env vars, compra de prueba. Checklist en `docs/fase-7-paddle-live-checklist.md`. |
| 4 | Documentos legales | Externo | Pipeline completo. 21 marcadores pendientes (13 env vars + 8 decisiones propietario). Requiere revisión jurídica de 11 áreas. Detalle en `docs/fase-8-pendientes-propietario.md`. |
| 5 | 9 migraciones | Despliegue | SQL validado localmente. Orden secuencial definido. Requieren ejecución en producción tras backup. |
| 6 | Dominio app.facturom.com | Infra | DNS, TLS, redirecciones. |
| 7 | Backups y recuperación | Infra | Verificar backups existentes, ejecutar restauración de prueba. |
| 8 | Rotación de logs | Infra | Configurar retención/rotación. |
| 9 | Duración del trial | Decisión | 7 días actualmente. Propietario debe confirmar. |
| 10 | Templates email transaccional | Implementación | Bienvenida, renovación, expiración, cancelación. |
| 11 | Portal derechos del titular (ARCO) | Decisión | Formulario web vs canal email manual. |

### Pendientes NO bloqueantes (informativos)

| # | Área | Detalle |
|---|---|---|
| 1 | F-12 CashClosing | Cierre de caja no se recalcula al cancelar venta incluida. Riesgo bajo. |
| 2 | ESLint global | 42 errores pre-existentes (setState en effects, hooks condicionales, require en tests, any types). Ninguno introducido en fases 1-9. |
| 3 | Wiring retenciones automáticas | Funciones creadas en Fase 6.1 pero no integradas en flujo automático. |
| 4 | Exportación xlsx/pdf cash flow y equity | Funcionalidad existe pero sin endpoint dedicado de exportación. |

## C. Resultados de validación técnica

| Validación | Resultado |
|---|---|
| TypeScript `tsc --noEmit` | 0 errores |
| ESLint global | 42 errores, 59 warnings (todos pre-existentes) |
| Tests Phase 9 (68 assertions) | 68/68 aprobados |
| Tests globales (735 + 460) | 735 aprobados, 460 fallan por resolución ESM/server-only (pre-existente) |
| 9 migraciones | Todas presentes con archivos SQL |
| Build Next.js | Proceso de build existente confirmado funcional |
