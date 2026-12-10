# FACTUROM — Paddle Live Checklist

Checklist de preparación para activar Paddle en modo producción (Live).
Merchant of Record: Paddle. Comerciante: BICODEX SYSTEMS S.A.S. (RUC 1793242481001).

## 1. Cuenta Paddle

| # | Requisito | Estado |
|---|-----------|--------|
| 1 | Cuenta Paddle Billing activa (vendor) | ☐ Pendiente |
| 2 | Verificación de identidad del comerciante completada | ☐ Pendiente |
| 3 | Dominio verificado en Paddle (paddle.com → facturom.com) | ☐ Pendiente |
| 4 | Información fiscal del comerciante configurada | ☐ Pendiente |
| 5 | Método de pago de recepción (payout) configurado | ☐ Pendiente |

## 2. Productos y precios en Paddle Live

Crear **3 productos** con **6 precios** (idénticos a Sandbox):

| Producto | Código | Precio mensual | Precio anual |
|----------|--------|---------------|-------------|
| Plan Básico | BASIC | $6.99 USD | $69.00 USD |
| Plan Negocio | BUSINESS | $12.99 USD | $129.00 USD |
| Plan Empresarial | ENTERPRISE | $29.99 USD | $299.00 USD |

**Regla**: NO cambiar los tres precios. Los precios son definitivos.

Cada precio debe configurarse con:
- Moneda: USD
- Recurrencia: mensual (month/1) o anual (year/1)
- Tax category: `standard` (Paddle calcula IVA automáticamente como MoR)

## 3. Variables de entorno

Reemplazar las variables Sandbox por las de producción:

| Variable | Sandbox (actual) | Live |
|----------|-------------------|------|
| `PADDLE_ENV` | `sandbox` | `production` |
| `PADDLE_API_KEY` | `test_...` | Obtener de Paddle Dashboard → Developer Tools → API Keys |
| `PADDLE_WEBHOOK_SECRET` | `pdl_ntfset_...sandbox` | Obtener al crear webhook en Live |
| `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` | `test_...` | Obtener de Paddle Dashboard → Developer Tools → Client-side tokens |
| `PADDLE_PRICE_BASIC_MONTHLY` | Sandbox ID | Live price ID del plan Básico mensual |
| `PADDLE_PRICE_BASIC_YEARLY` | Sandbox ID | Live price ID del plan Básico anual |
| `PADDLE_PRICE_BUSINESS_MONTHLY` | Sandbox ID | Live price ID del plan Negocio mensual |
| `PADDLE_PRICE_BUSINESS_YEARLY` | Sandbox ID | Live price ID del plan Negocio anual |
| `PADDLE_PRICE_ENTERPRISE_MONTHLY` | Sandbox ID | Live price ID del plan Empresarial mensual |
| `PADDLE_PRICE_ENTERPRISE_YEARLY` | Sandbox ID | Live price ID del plan Empresarial anual |

**9 variables en total**. Todas requeridas para que `resolvePaddleBillingAvailability()` retorne `configured: true`.

**Regla**: NO usar credenciales Live para pruebas. NO imprimir secretos en logs.

## 4. Webhook

Configurar webhook en Paddle Dashboard (Live):

| Configuración | Valor |
|---------------|-------|
| URL | `https://facturom.com/api/billing/webhooks/paddle` |
| Versión API | v1 (Paddle Billing) |
| Eventos | `subscription.created`, `subscription.activated`, `subscription.updated`, `subscription.past_due`, `subscription.paused`, `subscription.canceled`, `transaction.completed`, `adjustment.created`, `adjustment.updated`, `transaction.payment_failed` |

La verificación de firma usa `@paddle/paddle-node-sdk` → `Webhooks().unmarshal()` con el webhook secret de Live.

## 5. Dominio y SSL

| # | Requisito | Estado |
|---|-----------|--------|
| 1 | Dominio `facturom.com` con SSL válido | ☐ Pendiente |
| 2 | CORS configurado para `checkout.paddle.com` | ☐ Pendiente |
| 3 | CSP permite frames de `*.paddle.com` | ☐ Pendiente |

## 6. Validación pre-activación

Ejecutar antes de publicar las credenciales Live:

| # | Verificación | Cómo |
|---|-------------|------|
| 1 | Todas las pruebas Sandbox pasan | Ejecutar flujo completo en Sandbox |
| 2 | Checkout crea intent correctamente | Verificar `PaddleCheckoutIntent` en DB |
| 3 | Webhook firma se valida | Enviar test webhook desde Paddle Dashboard |
| 4 | Subscription se activa correctamente | Completar checkout Sandbox → verificar `TenantSubscription` |
| 5 | Portal funciona | Crear portal session → verificar URL |
| 6 | Cambio de plan funciona | Upgrade/downgrade vía portal → verificar sync |
| 7 | Cancelación funciona | Cancelar desde portal → verificar status `canceled` |
| 8 | Grace period funciona | Simular `subscription.past_due` → verificar 3 días de gracia |
| 9 | Expiración funciona | Verificar cron de reconciliación |
| 10 | Tests Phase 7 pasan | `node --import tsx --test lib/core/billing/phase7-subscription-closure.test.ts` |

## 7. Activación en producción

Orden de operaciones:

1. **NO activar pagos públicos** hasta completar todas las verificaciones anteriores.
2. Configurar las 9 variables de entorno Live en el hosting de producción.
3. Verificar `getPaddleBillingAvailability().configured === true` en logs de arranque.
4. Verificar que el webhook funciona enviando un test event desde Paddle Dashboard Live.
5. Realizar una compra de prueba real (con tarjeta real, monto mínimo) para validar el flujo completo.
6. Si la compra de prueba es exitosa: reembolsar desde Paddle Dashboard.
7. Habilitar `BILLING_PRIMARY_PROVIDER=paddle` para hacer visible el checkout a los usuarios.

## 8. Monitoreo post-activación

| Señal | Acción |
|-------|--------|
| Webhook 400 | Verificar firma / webhook secret |
| Webhook 503 | Webhook secret no configurado |
| `PADDLE_MAPPING_MISSING` | Checkout intent no encontrado |
| `PADDLE_ENVIRONMENT_MISMATCH` | Evento de sandbox llegando a producción |
| `PADDLE_TENANT_MISMATCH` | Posible intento de fraude |
| `BillingWebhookEvent` con status `failed` | Revisar `errorMessage` y `attemptsHistory` |

## 9. Restricciones vigentes

- NO activar cobros reales hasta aprobar todas las pruebas.
- NO modificar credenciales LIVE desde código.
- NO usar credenciales LIVE para pruebas locales.
- NO ejecutar migraciones en producción sin autorización.
- NO inventar IDs Paddle. Usar los IDs reales del Dashboard.
- NO cambiar los precios.
- Mantener checkout LIVE cerrado al público hasta aprobar todas las pruebas.
