# FACTUROM — Pendientes del propietario para lanzamiento

Fecha: 2026-12-09. Este documento consolida todas las decisiones y acciones que requieren al propietario antes del despliegue a producción.

## Decisiones bloqueantes

| # | Área | Decisión requerida | Impacto |
|---|---|---|---|
| 1 | Trial | Duración definitiva del período de prueba (`TRIAL_DURATION_DAYS`) | Afecta onboarding y trial-config.ts |
| 2 | Legal | Razón social completa para documentos legales | Términos, privacidad, reembolsos |
| 3 | Legal | Domicilio fiscal para documentos legales | Términos y condiciones |
| 4 | Legal | Correo electrónico legal/notificaciones | 6 documentos legales |
| 5 | Legal | Nombre del representante legal | Términos y condiciones |
| 6 | Legal | Jurisdicción aplicable (cantón/provincia) | Cláusulas de resolución de disputas |
| 7 | Legal | Política de retención de datos (plazo) | Política de privacidad |
| 8 | Legal | Garantía/SLA específico | Términos de servicio |
| 9 | Legal | Revisión jurídica profesional de 6 documentos | Publicación legal bloqueada sin esto |

## Configuración de entorno (env vars)

| Variable | Propósito | Estado |
|---|---|---|
| `CRON_SECRET` | Autenticación de rutas cron/internas | Requerida (timing-safe) |
| `PADDLE_API_KEY` (Live) | Cobros reales Paddle | Pendiente de configuración |
| `PADDLE_WEBHOOK_SECRET` (Live) | Verificación de webhooks Live | Pendiente |
| `PADDLE_PRICE_BASIC_MONTHLY` | Price ID Live Paddle | Pendiente |
| `PADDLE_PRICE_BASIC_YEARLY` | Price ID Live Paddle | Pendiente |
| `PADDLE_PRICE_BUSINESS_MONTHLY` | Price ID Live Paddle | Pendiente |
| `PADDLE_PRICE_BUSINESS_YEARLY` | Price ID Live Paddle | Pendiente |
| `PADDLE_PRICE_ENTERPRISE_MONTHLY` | Price ID Live Paddle | Pendiente |
| `PADDLE_PRICE_ENTERPRISE_YEARLY` | Price ID Live Paddle | Pendiente |
| `RESEND_API_KEY` | Email transaccional (SRI, notificaciones) | Pendiente |
| `SRI_PRODUCTION_SUBMISSION_ENABLED` | Habilitar emisión SRI real | No activar sin certificado P12 |

## Acciones de infraestructura

| # | Acción | Estado |
|---|---|---|
| 1 | Configurar productos/precios en Paddle Dashboard (Live) | Pendiente |
| 2 | Configurar webhook endpoint en Paddle Dashboard (Live) | Pendiente |
| 3 | Verificar dominio `app.facturom.com` (DNS, TLS, redirecciones) | Pendiente |
| 4 | Configurar backups automáticos de PostgreSQL | Pendiente |
| 5 | Ejecutar restauración de prueba desde backup | Pendiente |
| 6 | Configurar rotación de logs | Pendiente |
| 7 | Obtener certificado P12 de prueba SRI | Pendiente |
| 8 | Desplegar workers SRI (signing + submission) | Pendiente |
| 9 | Ejecutar 9 migraciones de fase en producción | Pendiente de autorización |
| 10 | Compra de prueba real en Paddle (Sandbox → Live) | Pendiente |

## Validaciones end-to-end pendientes

| Tipo documental | Implementación | Validación real |
|---|---|---|
| Factura (01) | Completa | Pendiente con certificado P12 |
| Liquidación (03) | Completa | Pendiente |
| Nota de crédito (04) | Completa | Pendiente |
| Nota de débito (05) | Completa | Pendiente |
| Guía de remisión (06) | Completa | Pendiente |
| Retención (07) | Completa | Pendiente |
| Anulación SRI | Completa | Pendiente ante portal SRI |

## ESLint — Deuda técnica pre-existente

- 8 errores `rules-of-hooks` en `payment-modal.tsx` — riesgo de crash runtime. Recomendación: corregir antes de producción.
- 20 errores `set-state-in-effect` en 16 componentes UI — impacto en rendimiento.
- Estos errores son pre-existentes (no introducidos en Fases 1–9).

## Referencia

- Detalle legal completo: [fase-8-pendientes-propietario.md](fase-8-pendientes-propietario.md)
- Checklist Paddle Live: [fase-7-paddle-live-checklist.md](fase-7-paddle-live-checklist.md)
- Checklist de producción: [FACTUROM-CHECKLIST-PRODUCCION.md](FACTUROM-CHECKLIST-PRODUCCION.md)
- Plan de despliegue: [FACTUROM-PLAN-DESPLIEGUE.md](FACTUROM-PLAN-DESPLIEGUE.md)
