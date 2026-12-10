# FACTUROM — Checklist de producción

Fecha de creación: 2026-12-09. Última actualización: 2026-12-09. Uso: verificar antes de cada despliegue a producción.

## 1. Pre-requisitos

| # | Verificación | Estado | Responsable |
|---|---|---|---|
| 1.1 | Backup de base de datos realizado y verificado | ⏳ | Propietario/DevOps |
| 1.2 | Restauración de prueba del backup exitosa | ⏳ | Propietario/DevOps |
| 1.3 | Dominio `app.facturom.com` DNS configurado | ⏳ | Propietario |
| 1.4 | Certificado TLS válido para el dominio | ⏳ | Propietario/DevOps |
| 1.5 | Variables de entorno de producción configuradas | ⏳ | Propietario |
| 1.6 | Secretos rotados (CRON_SECRET, HMAC keys) | ⏳ | Propietario |

## 2. Base de datos

| # | Verificación | Estado |
|---|---|---|
| 2.1 | 9 migraciones ejecutadas en orden | ⏳ |
| 2.2 | Migración 1: `phase_1_2_cancellation_fields` — campos de cancelación | ⏳ |
| 2.3 | Migración 2: `phase_1_3_refunds` — reembolsos | ⏳ |
| 2.4 | Migración 3: `phase_2_treasury_close` — cierre de tesorería | ⏳ |
| 2.5 | Migración 4: `phase_3_sales_import` — importación de ventas | ⏳ |
| 2.6 | Migración 5: `phase_4_2_credit_note_sri` — NC electrónica | ⏳ |
| 2.7 | Migración 6: `phase_4_5_additional_documents` — tipos adicionales | ⏳ |
| 2.8 | Migración 7: `phase_4_6_debit_note_effects` — efectos ND | ⏳ |
| 2.9 | Migración 8: `phase_4_7_email_delivery` — email delivery | ⏳ |
| 2.10 | Migración 9: `phase_6_1_ecuador_catalog` — catálogo ecuatoriano | ⏳ |
| 2.11 | Verificación post-migración: todas las tablas accesibles | ⏳ |
| 2.12 | Datos existentes preservados (spot-check) | ⏳ |

## 3. Aplicación

| # | Verificación | Estado |
|---|---|---|
| 3.1 | Build Next.js exitoso en entorno de producción | ⏳ |
| 3.2 | TypeScript sin errores | ✅ (verificado localmente) |
| 3.3 | Aplicación inicia correctamente | ⏳ |
| 3.4 | Health check endpoint responde | ⏳ |
| 3.5 | Landing page carga (3 planes, precios correctos) | ⏳ |
| 3.6 | Dashboard carga tras login | ⏳ |

## 4. Autenticación y seguridad

| # | Verificación | Estado |
|---|---|---|
| 4.1 | Clerk configurado para dominio de producción | ⏳ |
| 4.2 | Sign-up / Sign-in funcional | ⏳ |
| 4.3 | Rutas clerk-independent registradas | ✅ (verificado en Fases 4.3-4.4) |
| 4.4 | CRON_SECRET configurado y no expuesto | ⏳ |
| 4.5 | Webhook Paddle endpoint configurado | ⏳ |
| 4.6 | Webhook Paddle firma criptográfica activa | ⏳ |
| 4.7 | Rutas internas protegidas por HMAC | ✅ (verificado) |

## 5. SRI — Facturación electrónica

| # | Verificación | Estado |
|---|---|---|
| 5.1 | Certificado P12 de firma electrónica cargado | ⏳ |
| 5.2 | Credenciales SRI configuradas | ⏳ |
| 5.3 | `SRI_PRODUCTION_SUBMISSION_ENABLED` configurado | ⏳ |
| 5.4 | Worker de ventas desplegado y conectado | ⏳ |
| 5.5 | Worker de compras desplegado y conectado | ⏳ |
| 5.6 | Factura de prueba emitida y autorizada | ⏳ |
| 5.7 | NC de prueba emitida y autorizada | ⏳ |
| 5.8 | ND de prueba emitida y autorizada | ⏳ |
| 5.9 | Retención de prueba emitida y autorizada | ⏳ |
| 5.10 | Liquidación de prueba emitida y autorizada | ⏳ |
| 5.11 | Guía de remisión de prueba emitida y autorizada | ⏳ |
| 5.12 | RIDE (PDF) generado correctamente | ⏳ |
| 5.13 | Email de comprobante enviado correctamente | ⏳ |

## 6. Paddle Billing

| # | Verificación | Estado |
|---|---|---|
| 6.1 | Productos y precios creados en Paddle Live | ⏳ |
| 6.2 | 6 env vars de Paddle price IDs configurados | ⏳ |
| 6.3 | PADDLE_API_KEY (Live) configurado | ⏳ |
| 6.4 | PADDLE_WEBHOOK_SECRET (Live) configurado | ⏳ |
| 6.5 | NEXT_PUBLIC_PADDLE_ENV=production | ⏳ |
| 6.6 | Webhook registrado en Paddle Dashboard | ⏳ |
| 6.7 | Compra de prueba completada | ⏳ |
| 6.8 | Suscripción activada correctamente | ⏳ |
| 6.9 | Portal de cliente accesible | ⏳ |
| 6.10 | Cancelación de prueba procesada | ⏳ |

## 7. Documentación legal

| # | Verificación | Estado |
|---|---|---|
| 7.1 | Env vars legales configuradas (8 variables) | ⏳ |
| 7.2 | `scripts/legal-contracts.ts prepare` ejecutado | ⏳ |
| 7.3 | 8 decisiones del propietario resueltas | ⏳ |
| 7.4 | Revisión jurídica de 11 áreas completada | ⏳ |
| 7.5 | `approveLegalDraft` ejecutado para 6 documentos | ⏳ |
| 7.6 | `publishLegalRelease` ejecutado para 6 documentos | ⏳ |
| 7.7 | Páginas legales accesibles públicamente | ⏳ |

## 8. Funcionalidad operativa

| # | Verificación | Estado |
|---|---|---|
| 8.1 | Crear empresa nueva (onboarding completo) | ⏳ |
| 8.2 | Crear producto | ⏳ |
| 8.3 | Crear cliente | ⏳ |
| 8.4 | Crear venta POS | ⏳ |
| 8.5 | Cancelar venta | ⏳ |
| 8.6 | Emitir factura electrónica | ⏳ |
| 8.7 | Emitir nota de crédito | ⏳ |
| 8.8 | Registrar compra | ⏳ |
| 8.9 | Crear asiento contable | ⏳ |
| 8.10 | Generar balance de comprobación | ⏳ |

## 9. Mobile

| # | Verificación | Estado |
|---|---|---|
| 9.1 | `/api/mobile/me` responde correctamente | ⏳ |
| 9.2 | `/api/mobile/select-tenant` valida membership | ⏳ |

## 10. Monitoreo post-despliegue

| # | Verificación | Estado |
|---|---|---|
| 10.1 | Logs de aplicación fluyen correctamente | ⏳ |
| 10.2 | Alertas configuradas (errores, latencia) | ⏳ |
| 10.3 | Cron de billing ejecuta en schedule | ⏳ |
| 10.4 | Cron SRI process-jobs ejecuta en schedule | ⏳ |
| 10.5 | Dashboard Grafana operativo (si aplica) | ⏳ |

## Resumen

- **Total verificaciones**: 72
- **Verificadas localmente**: 5
- **Pendientes de producción**: 67
- **Bloqueantes**: Items 1.1-1.6, 2.1-2.12, 5.1-5.13, 6.1-6.10, 7.1-7.7
