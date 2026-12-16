# Facturom — Despliegue consolidado Fases 11-14

Fecha: 16 de diciembre de 2026, America/Guayaquil. Instrucciones preparadas, NO EJECUTADAS contra producción.

Base desplegada conocida: `a27e131` (Fase 10). Este documento consolida las instrucciones de despliegue para todas las fases pendientes (11, 12, 13, 14) en una secuencia unificada.

## Estado de validación local

| Verificación | Resultado |
|---|---|
| Tests de regresión | 1,715 pass, 0 fail, 46 skipped (35 suites) |
| TypeScript | 0 errores (tsc --noEmit limpio) |
| ESLint | Limpio en archivos modificados |
| Build de producción | Exitoso en sesión anterior (12:40 16-dic); build local requiere un solo proceso sin competencia — usar `--webpack` y `NODE_OPTIONS='--max-old-space-size=3072'` |

## Pre-requisitos (decisiones del propietario)

Antes de ejecutar el despliegue, deben resolverse:

1. [ ] Decisiones pendientes de [FACTUROM-PENDIENTES-PROPIETARIO.md](FACTUROM-PENDIENTES-PROPIETARIO.md)
2. [ ] Revisión jurídica de documentos legales
3. [ ] Certificado P12 SRI de prueba/producción obtenido
4. [ ] Productos y precios creados en Paddle Live Dashboard (6 price IDs)
5. [ ] Variables de entorno de producción actualizadas
6. [ ] `TRIAL_DURATION_DAYS` definido (recomendado: 7)

## Migraciones pendientes desde a27e131

Todas son aditivas (agregan columnas, enums, tablas). Ninguna elimina ni reescribe datos existentes. Orden estricto:

| # | Migración | Fase | Contenido |
|---|---|---|---|
| 1 | `20261201120000_phase_1_2_cancellation_fields` | 1.2 | Campos de anulación |
| 2 | `20261201130000_phase_1_3_refunds` | 1.3 | Reembolsos |
| 3 | `20261201140000_phase_2_treasury_close` | 2 | Cierre de tesorería |
| 4 | `20261201150000_phase_3_sales_import` | 3 | Enum SalesImportMode + campos |
| 5 | `20261203100000_phase_4_2_credit_note_sri` | 4.2 | NC electrónica |
| 6 | `20261207100000_phase_4_5_additional_documents` | 4.5 | Tipos documentales adicionales |
| 7 | `20261207110000_phase_4_6_debit_note_effects` | 4.6 | Efectos ND |
| 8 | `20261207120000_phase_4_7_email_delivery` | 4.7 | Email delivery fields |
| 9 | `20261208100000_phase_6_1_ecuador_catalog` | 6.1 | superciaCode + origin + version |
| 10 | `20261213000100_commercial_catalog` | 10 | Catálogo comercial |
| 11 | `20261214000100_legal_approval_record` | Legal | approvalRecord en LegalRelease |
| 12 | `20261216000100_phase12_support` | 12 | Soporte administrativo |

## Variables de entorno

### Ya existentes (conservar)

```
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<clave-publicable-actual>
CLERK_SECRET_KEY=<clave-secreta-actual>
DATABASE_URL=<url-postgresql-actual>
NEXT_PUBLIC_APP_URL=<url-publica-actual>
APPSOLUX_AUTH_PROVIDER=clerk
```

### Nuevas o actualizadas

```
CRON_SECRET=<secreto-criptográficamente-seguro>
PADDLE_API_KEY=<live-api-key-de-paddle>
PADDLE_WEBHOOK_SECRET=<live-webhook-secret>
PADDLE_PRICE_BASIC_MONTHLY=<pri_xxx>
PADDLE_PRICE_BASIC_YEARLY=<pri_xxx>
PADDLE_PRICE_BUSINESS_MONTHLY=<pri_xxx>
PADDLE_PRICE_BUSINESS_YEARLY=<pri_xxx>
PADDLE_PRICE_ENTERPRISE_MONTHLY=<pri_xxx>
PADDLE_PRICE_ENTERPRISE_YEARLY=<pri_xxx>
RESEND_API_KEY=<resend-api-key>
TRIAL_DURATION_DAYS=7
APPSOLUX_INTERNAL_ADMIN_EMAILS=<correos-admin-separados-por-coma>
```

No introducir secretos en build args. No imprimir secretos en logs.

## Secuencia de despliegue

### 1. Backup y etiquetado de imagen

```sh
# Backup de PostgreSQL
pg_dump "$DATABASE_URL" -Fc -f facturom-backup-$(date +%Y%m%d).dump

# Etiquetar imagen actual para rollback
FACTUROM_PREVIOUS_IMAGE=$(docker inspect --format '{{.Image}}' app-bionvers-dashboard)
docker image tag "$FACTUROM_PREVIOUS_IMAGE" facturom-dashboard:before-phase14-20261216
```

### 2. Build de la imagen

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml config --quiet
docker compose --env-file .env.production -f docker-compose.prod.yml build app-bionvers-dashboard
```

El Dockerfile usa Node 20 Alpine, generación Prisma, salida standalone, `NODE_OPTIONS=--max-old-space-size=3072 npm run build -- --webpack`. `unzipper` se externaliza.

### 3. Migraciones

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml run \
  --rm --no-deps app-bionvers-dashboard \
  npx prisma migrate deploy
```

Verificar que las 12 migraciones se apliquen en orden. `prisma migrate deploy` es idempotente: solo aplica las pendientes.

### 4. Despliegue de la aplicación

```sh
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --no-deps app-bionvers-dashboard
docker compose --env-file .env.production -f docker-compose.prod.yml ps
docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail=100 app-bionvers-dashboard
```

### 5. Validación post-despliegue

| Verificación | Criterio |
|---|---|
| Health check | La aplicación responde en la URL pública |
| Login Clerk | Sesión de usuario real funciona |
| Asistente SRI | Wizard de 3 pasos visible para empresas configuradas |
| Catálogo/galería | Productos, fotografías y reservas accesibles |
| API v1 | Endpoints de catálogo responden con API key |
| Billing | Página de planes muestra precios correctos |
| Contabilidad | Plan de cuentas Supercias cargable para planes Enterprise |
| Tesorería | Caja y movimientos accesibles para planes Negocio+ |
| Mobile | `GET /api/mobile/me` retorna datos correctos |
| Cron | `/api/cron/*` requiere `CRON_SECRET` (verificar con request sin header) |

### 6. Workers SRI (cuando el certificado esté disponible)

```sh
# Desplegar workers de sincronización
# Configurar credenciales SRI en workers
# Verificar heartbeat/lease
```

### 7. Paddle Live (cuando los productos estén creados)

1. Configurar webhook endpoint en Paddle Dashboard → `/api/billing/webhooks/paddle`
2. Verificar firma de webhook (unmarshal)
3. Realizar compra de prueba con tarjeta de sandbox
4. Verificar ciclo: checkout → activación → webhook → módulos habilitados

### 8. Documentos legales (cuando la revisión jurídica esté completa)

1. Resolver marcadores `{{}}` con datos reales
2. Ejecutar pipeline: `prepareLegalDraft` → `approveLegalDraft` → `publishLegalRelease`
3. Verificar accesibilidad pública

## Rollback

La imagen anterior puede operar con las tablas nuevas sin usarlas (todas las migraciones son aditivas):

```sh
# Verificar que la imagen anterior está disponible
docker images | grep before-phase14

# Volver a la imagen anterior (Compose override con pull_policy: never)
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --no-deps --no-build app-bionvers-dashboard

# Si la imagen se reemplaza, usar la etiquetada
docker service update --image facturom-dashboard:before-phase14-20261216 app-bionvers-dashboard
```

No ejecutar `migrate reset`. No eliminar tablas de auditoría. No revertir datos comerciales. Restaurar backup solo con incidente de datos confirmado.

## Excepciones SYSTEM en TenantFeatureOverride

Existen ~60 registros en PostgreSQL con `source = 'SYSTEM'` en la tabla `TenantFeatureOverride`. Estas filas otorgan acceso a features fuera del plan comercial asignado y NO deben eliminarse indiscriminadamente.

**Procedimiento de auditoría (pre-despliegue):**

```sql
-- 1. Inventario de excepciones SYSTEM
SELECT tfo."tenantId", t."companyName", tfo."featureKey", tfo."enabled", tfo."notes"
FROM "TenantFeatureOverride" tfo
JOIN "Tenant" t ON t.id = tfo."tenantId"
WHERE tfo."source" = 'SYSTEM'
ORDER BY tfo."tenantId", tfo."featureKey";

-- 2. Cruzar con plan actual del tenant
SELECT tfo."tenantId", t."companyName", t."planKey",
       tfo."featureKey", tfo."enabled", tfo."notes"
FROM "TenantFeatureOverride" tfo
JOIN "Tenant" t ON t.id = tfo."tenantId"
WHERE tfo."source" = 'SYSTEM'
ORDER BY t."planKey", tfo."featureKey";
```

**Criterios de clasificación:**

| Categoría | Acción |
|---|---|
| Feature ahora incluida en el plan del tenant | Puede eliminarse (redundante) |
| Feature necesaria por acuerdo comercial | Conservar con `source = 'ADMIN'` y nota explicativa |
| Feature de infraestructura (ERPNext, workers) | Conservar hasta migración completa |
| Feature temporal o de prueba | Evaluar caso por caso |

**NO eliminar sin antes:**
1. Consultar el inventario completo
2. Cruzar con `defaultPlanDefinitions` en `lib/core/plans.ts`
3. Verificar que el tenant no dependa operacionalmente de la feature
4. Documentar cada eliminación en AuditLog

## Restricciones absolutas

- NO activar `SRI_PRODUCTION_SUBMISSION_ENABLED` sin certificado P12 validado
- NO activar Paddle Live sin checklist de [fase-7-paddle-live-checklist.md](fase-7-paddle-live-checklist.md)
- NO publicar documentos legales sin revisión jurídica profesional
- NO ejecutar migraciones sin backup previo verificado
- NO cambiar precios ($6.99/$69, $12.99/$129, $29.99/$299) sin autorización
- NO eliminar suscripciones existentes ni datos históricos
- NO modificar Clerk, Chatwoot, n8n, Evolution API, Sofía ni Ely
- NO modificar Facturom Mobile (Android/iOS)
- NO inventar credenciales, RUC, domicilio ni datos legales

## Documentos de referencia

- [Cierre Fases 11-12](FACTUROM-FASES-11-12-CIERRE.md)
- [Cierre Fase 13 Contabilidad](FACTUROM-FASE13-CONTABILIDAD-CIERRE.md)
- [Cierre Fase 14 Planes Comerciales](FACTUROM-FASE14-PLANES-COMERCIALES.md)
- [Registro maestro](FACTUROM-CIERRE-MAESTRO.md)
- [Plan de despliegue original](FACTUROM-PLAN-DESPLIEGUE.md)
- [Checklist Paddle Live](fase-7-paddle-live-checklist.md)
- [Pendientes del propietario](FACTUROM-PENDIENTES-PROPIETARIO.md)
