# FACTUROM — Plan de despliegue

Fecha: 2026-12-09. Este documento describe la secuencia de despliegue para llevar FACTUROM a producción.

## Pre-requisitos

- [ ] Todas las decisiones de [FACTUROM-PENDIENTES-PROPIETARIO.md](FACTUROM-PENDIENTES-PROPIETARIO.md) resueltas
- [ ] Revisión jurídica de documentos legales completada
- [ ] Backup de producción verificado (con restauración de prueba)
- [ ] Variables de entorno configuradas (ver sección abajo)
- [ ] Certificado P12 SRI de prueba obtenido
- [ ] Productos y precios creados en Paddle Live Dashboard

## Secuencia de despliegue

### Paso 1: Backup y preparación

```
1. Crear snapshot/backup completo de la base de datos de producción
2. Verificar que el backup sea restaurable
3. Documentar el estado actual (versión, migraciones aplicadas)
```

### Paso 2: Variables de entorno

Configurar en el entorno de producción:

```
CRON_SECRET=<secreto-seguro-generado>
PADDLE_API_KEY=<live-api-key>
PADDLE_WEBHOOK_SECRET=<live-webhook-secret>
PADDLE_PRICE_BASIC_MONTHLY=<pri_xxx>
PADDLE_PRICE_BASIC_YEARLY=<pri_xxx>
PADDLE_PRICE_BUSINESS_MONTHLY=<pri_xxx>
PADDLE_PRICE_BUSINESS_YEARLY=<pri_xxx>
PADDLE_PRICE_ENTERPRISE_MONTHLY=<pri_xxx>
PADDLE_PRICE_ENTERPRISE_YEARLY=<pri_xxx>
RESEND_API_KEY=<resend-key>
TRIAL_DURATION_DAYS=<valor-decidido>
```

### Paso 3: Migraciones (en orden estricto)

```bash
# Las 9 migraciones de fase se ejecutan en orden cronológico:
prisma migrate deploy
```

Migraciones de fase (todas aditivas, no destructivas):
1. `phase_1_2_cancellation_fields` — Campos de anulación
2. `phase_1_3_refunds` — Reembolsos
3. `phase_2_treasury_close` — Cierre de tesorería
4. `phase_3_sales_import` — Importación de ventas
5. `phase_4_2_credit_note_sri` — NC electrónica
6. `phase_4_5_additional_documents` — Tipos documentales adicionales
7. `phase_4_6_debit_note_effects` — Efectos ND
8. `phase_4_7_email_delivery` — Entrega de email
9. `phase_6_1_ecuador_catalog` — Catálogo ecuatoriano

### Paso 4: Despliegue de la aplicación

```
1. Build: next build (verificado exitoso en Fase 9)
2. Deploy de la aplicación
3. Verificar que todas las rutas responden
4. Verificar que /api/cron/* requiere CRON_SECRET
```

### Paso 5: Workers SRI

```
1. Desplegar sri-sales-sync-worker
2. Desplegar sri-purchases-sync-worker
3. Configurar credenciales SRI en workers
4. Verificar heartbeat/lease
```

### Paso 6: Paddle Live

```
1. Configurar webhook endpoint en Paddle Dashboard → /api/billing/webhooks/paddle
2. Verificar firma de webhook (unmarshal)
3. Realizar compra de prueba
4. Verificar ciclo completo: checkout → activación → webhook → módulos habilitados
```

### Paso 7: Documentos legales

```
1. Resolver marcadores {{}} con datos reales
2. Ejecutar pipeline: prepareLegalDraft → approveLegalDraft → publishLegalRelease
3. Verificar accesibilidad pública de documentos legales
```

### Paso 8: Validación post-despliegue

- [ ] Login/registro funciona (Clerk)
- [ ] Onboarding completa (tenant + trial)
- [ ] Creación de venta POS funciona
- [ ] SRI: emisión de factura con certificado de prueba
- [ ] Paddle: checkout visible para nuevos usuarios
- [ ] Email: comprobante SRI llega al destinatario
- [ ] Mobile: GET /api/mobile/me retorna datos correctos
- [ ] Cron: jobs SRI se procesan (verificar logs)

## Rollback

En caso de error crítico post-despliegue:

1. Las migraciones son aditivas (agregan columnas/enums) — no requieren rollback de schema
2. Restaurar backup de base de datos si hay corrupción de datos
3. Revertir deploy de la aplicación a la versión anterior
4. Los workers SRI pueden detenerse sin afectar datos existentes

## Restricciones

- NO activar `SRI_PRODUCTION_SUBMISSION_ENABLED` sin certificado P12 validado
- NO activar Paddle Live sin completar el checklist de [fase-7-paddle-live-checklist.md](fase-7-paddle-live-checklist.md)
- NO publicar documentos legales sin revisión jurídica profesional
- NO ejecutar migraciones sin backup previo verificado
