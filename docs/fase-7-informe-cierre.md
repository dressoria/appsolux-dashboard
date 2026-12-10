# FACTUROM — Fase 7: Cierre integral de suscripciones y Paddle

Fecha de cierre: 2026-12-09 (America/Guayaquil). Trabajo local: sin commit, push ni despliegue.

## Alcance

Auditoría exhaustiva y cierre del sistema de suscripciones comerciales y la integración con Paddle Billing como Merchant of Record. Cubre: verificación de planes comerciales, ciclo de vida completo de suscripciones, seguridad de webhooks, control de acceso por módulo, período de prueba, UI comercial, y documentación para activación Live.

Comerciante: BICODEX SYSTEMS S.A.S., RUC 1793242481001. Paddle como Merchant of Record.

## 1. Planes comerciales verificados

3 planes × 2 ciclos = 6 precios. Sin modificación:

| Plan | Código | Mensual | Anual | CommercialPlan |
|------|--------|---------|-------|----------------|
| Básico | BASIC | $6.99 USD | $69.00 USD | BASIC |
| Negocio | BUSINESS | $12.99 USD | $129.00 USD | PLUS |
| Empresarial | ENTERPRISE | $29.99 USD | $299.00 USD | ENTERPRISE |

- 6 price IDs desde variables de entorno (`PADDLE_PRICE_*`).
- Mapeo verificado en `paddle-price-map.ts`: 3 plans × 2 intervals = 6 combinaciones.
- Catálogo UI en `commercial-plan-catalog.tsx`: toggle mensual/anual, tabla comparativa, ahorro anual calculado.
- Plan gratuito (free tier) con 200 productos, 1 usuario, caja/cobros básicos.
- Límites por plan en `plans.ts`: free(200/1), pro(5000/5), enterprise(100000/100).

## 2. Integración Paddle — 14 ítems del ciclo de vida

| # | Ítem | Estado | Implementación |
|---|------|--------|----------------|
| 1 | Checkout con aceptación legal | ✅ Completo | `createCheckoutIntent()` → `PaddleCheckoutIntent` → Paddle JS overlay |
| 2 | Activación de suscripción | ✅ Completo | `syncPaddleSubscriptionTx()` vía webhook `subscription.activated` |
| 3 | Renovación | ✅ Completo | `transaction.completed` → `confirmTransaction()` |
| 4 | Cancelación | ✅ Completo | `subscription.canceled` → sync con status cancelado |
| 5 | Upgrade / downgrade | ✅ Completo | Portal session → `subscription.updated` → sync plan change |
| 6 | Pausa | ✅ Completo | `subscription.paused` → sync con status pausado |
| 7 | Past due (morosidad) | ✅ Completo | `subscription.past_due` → grace period 3 días |
| 8 | Reembolsos (adjustments) | ✅ Completo | `adjustment.created/updated` → audit trail (agregado Fase 7) |
| 9 | Fallo de pago | ✅ Completo | `transaction.payment_failed` → audit trail (agregado Fase 7) |
| 10 | Portal de gestión | ✅ Completo | `createPaddlePortalWith()` → Paddle portal URL |
| 11 | Expiración manual | ✅ Completo | `reconcileExpiredSubscriptions()` vía cron |
| 12 | Recordatorios de renovación | ✅ Verificado | `renewal-reminders.ts` existente |
| 13 | Historial de contratos | ✅ Completo | UI contratos con SHA-256, aceptación legal |
| 14 | Transferencia bancaria | ✅ Completo | `BankTransferRequest` como alternativa a Paddle |

## 3. Seguridad de webhooks — 9 verificaciones

| # | Verificación | Estado | Implementación |
|---|-------------|--------|----------------|
| 1 | Firma criptográfica | ✅ | `Webhooks().unmarshal()` de `@paddle/paddle-node-sdk` |
| 2 | Idempotencia por event ID | ✅ | `BillingWebhookEvent.externalEventId` unique constraint |
| 3 | Deduplicación | ✅ | `createMany({ skipDuplicates: true })` + replay seguro |
| 4 | Ordenamiento temporal | ✅ | `occurredAt` preservado, procesamiento FIFO |
| 5 | Reintentos con backoff | ✅ | Exponencial: `15s × 2^attempts`, máx 1h, 12 intentos |
| 6 | Advisory locks | ✅ | `SELECT ... FOR UPDATE` en tenant durante sync |
| 7 | Aislamiento multitenant | ✅ | Validación `PADDLE_TENANT_MISMATCH` |
| 8 | Separación sandbox/live | ✅ | `PADDLE_ENVIRONMENT_MISMATCH` check |
| 9 | Audit trail | ✅ | `BillingWebhookAttempt` con resultado por intento |

## 4. Control de acceso por módulo

6 módulos gateados en `capabilities.ts` (MODULE_GATES):

| Módulo | Plan mínimo | Verificado |
|--------|-------------|------------|
| purchases (Compras) | PLUS | ✅ |
| suppliers (Proveedores) | PLUS | ✅ |
| advanced_inventory (Inventario avanzado) | PLUS | ✅ |
| treasury (Tesorería) | PLUS | ✅ |
| accounting (Contabilidad) | ENTERPRISE | ✅ |
| advanced_reports (Reportes avanzados) | PLUS | ✅ |

- Frontend: `ModuleGateLayout` server component + `PlanGate` client component.
- Backend: `gateModuleApiAccess()` en API routes.
- `checkModuleAccess()` evalúa `PLAN_RANK` contra `minimumPlan`.

## 5. Período de prueba

- `canStartTrial()` en `billing-access-policy.ts`: verifica `trialConsumedAt` null y sin `activeMemberships`.
- Trial de 14 días (configurable vía `TRIAL_DURATION_DAYS`).
- Trial no se activa automáticamente — requiere acción explícita del usuario.
- Al expirar, tenant pierde acceso a módulos gateados sin perder datos.
- Conversión: checkout normal durante o después del trial.

## 6. Política de acceso billing

`evaluateBillingAccess()` en `billing-access-policy.ts`:

| Estado | Acceso | Detalle |
|--------|--------|---------|
| `active` | ✅ Completo | Suscripción vigente |
| `trialing` | ✅ Completo | Período de prueba activo |
| `past_due` | ⚠️ 3 días | Grace period de 3 días calendario |
| `suspended` | ❌ Ninguno | Pago fallido, sin grace |
| `canceled` | ❌ Ninguno | Suscripción cancelada |
| Sin suscripción | Plan free | Acceso a funcionalidad básica |

## 7. UI comercial

| Componente | Función | Estado |
|------------|---------|--------|
| `commercial-plan-catalog.tsx` | Catálogo 3 planes, toggle mensual/anual, tabla comparativa | ✅ |
| `paddle-checkout-review.tsx` | Aceptación legal + advertencia sandbox | ✅ |
| `paddle-checkout-client.tsx` | Overlay Paddle JS, eventos checkout | ✅ |
| `billing-activation-status.tsx` | Polling 8s para activación post-checkout | ✅ |
| `plan-gate.tsx` | Prompt de upgrade con nombre de módulo | ✅ |
| `module-gate-layout.tsx` | Server component wrapper para gating | ✅ |
| `app/billing/page.tsx` | Página principal: trial, plan actual, catálogo | ✅ |
| `app/billing/contracts/page.tsx` | Historial de contratos con hashes SHA-256 | ✅ |

## 8. Brecha identificada y corregida

**Eventos de auditoría faltantes**: Los eventos `adjustment.created`, `adjustment.updated` y `transaction.payment_failed` de Paddle no tenían procesamiento. Se agregó soporte de audit trail en `paddle-inbox.ts`:

- Nuevo set `auditOnly` con los 3 tipos de evento.
- Extracción de payload mínimo: `id`, `subscriptionId`, `action`, `reason`, `status`.
- Outcome `audit_logged` en el procesador del inbox.
- Sin efectos sobre suscripciones — solo registro auditable.

## 9. Documentación Paddle Live

Creado `docs/fase-7-paddle-live-checklist.md` con 9 secciones:

1. Cuenta Paddle (5 requisitos)
2. Productos y precios (3 productos × 2 ciclos)
3. Variables de entorno (9 variables)
4. Webhook (URL, eventos, verificación)
5. Dominio y SSL (3 requisitos)
6. Validación pre-activación (10 verificaciones)
7. Orden de activación (7 pasos)
8. Monitoreo post-activación (6 señales)
9. Restricciones vigentes (7 reglas)

## 10. Validaciones

### Tests Phase 7
- **115/115 aprobados, 0 fallidos**.
- Suite: `lib/core/billing/phase7-subscription-closure.test.ts`.
- 15 secciones: §2 planes comerciales, §3 catálogo de precios, §4 checkout, §5 módulos, §6 trial, §7 política de acceso, §8 webhook, §9 inbox, §10 cron, §11 UI, §12 contratos, §13 Paddle config, §14 transferencia bancaria, §15 restricciones.

### Tests existentes billing
- `paddle-billing.test.ts`: 34/34 aprobados.
- `billing-access-policy.test.ts`: 9/9 aprobados.

### Total billing
- **158 tests de billing, 0 fallidos**.

### Calidad de código
- TypeScript: 0 errores (`npx tsc --noEmit`).
- ESLint: 0 errores en archivos Phase 7.

## 11. Archivos

**1 archivo modificado:**
- `lib/core/billing/paddle-inbox.ts` — soporte audit trail para adjustments y payment failures.

**2 archivos creados:**
- `lib/core/billing/phase7-subscription-closure.test.ts` — 115 tests.
- `docs/fase-7-paddle-live-checklist.md` — documentación Paddle Live.

## 12. Migraciones

- 0 migraciones nuevas.
- 9 migraciones previas (Fases 1.2–6.1) preservadas sin modificación.
- 9 migraciones pendientes de producción; sin cambios respecto a Fase 6.1.

## 13. Restricciones cumplidas

- ✅ No se modificó producción.
- ✅ No se modificó Mobile.
- ✅ No se cambiaron los precios ($6.99/$12.99/$29.99 mensual, $69/$129/$299 anual).
- ✅ No se eliminaron planes mensuales.
- ✅ No se activaron cobros reales.
- ✅ No se realizó commit, push ni despliegue.
- ✅ No se inició Fase 8.
- ✅ No se eliminaron pendientes históricos sin evidencia.
- ✅ Checkout LIVE permanece cerrado al público.
- ✅ No se debilitó CRON_SECRET.
- ✅ Identidad visual preservada (Rosa #FF0099, Azul oscuro #000345, Primary #1E52F1).
- ✅ No se inventaron IDs Paddle ni se crearon productos duplicados.
- ✅ No se imprimieron secretos en logs.

## 14. Pendientes técnicos

- Validación end-to-end con credenciales Paddle Sandbox (checkout completo → webhook → activación → portal → cancelación).
- Activación Paddle Live según checklist `docs/fase-7-paddle-live-checklist.md`.
- Verificación de webhook test event desde Paddle Dashboard.
- Compra de prueba real con tarjeta tras activación Live.
- Despliegue de 9 migraciones pendiente de autorización.
