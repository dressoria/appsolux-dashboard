# Fase 8 — Decisiones pendientes del propietario

Fecha: 2026-12-09. Estos ítems bloquean la publicación legal y/o el lanzamiento comercial. Ninguno puede resolverse unilateralmente por el desarrollador.

## 1. Duración del período de prueba

- **Ubicación**: `lib/core/trial-config.ts` → `TRIAL_DURATION_DAYS`
- **Valor actual**: 7 días (centralizado; toda la UI y backend leen de aquí)
- **Acción requerida**: confirmar 7 días o indicar nuevo valor. Un solo cambio propaga a todo el sistema.

## 2. Política de renovación automática

- **Marcador**: `{{CONFIRMAR_POLITICA_RENOVACION_AUTOMATICA}}`
- **Aparece en**: `terms.txt`, `payments.txt`
- **Opciones**: renovación automática con aviso previo (N días) vs. renovación manual vs. híbrido
- **Impacto legal**: LOCE y LOC exigen aviso previo; Paddle como MoR puede imponer su flujo propio

## 3. Proveedor de infraestructura cloud

- **Marcador**: `{{CONFIRMAR_PROVEEDOR_CLOUD}}`
- **Aparece en**: `privacy.txt`, `dpa.txt`
- **Dato requerido**: nombre comercial del proveedor (p. ej. "Oracle Cloud Infrastructure"), país/región del centro de datos

## 4. Región de base de datos

- **Marcador**: `{{CONFIRMAR_REGION_DB}}`
- **Aparece en**: `privacy.txt`
- **Dato requerido**: ubicación geográfica del servidor PostgreSQL (p. ej. "São Paulo, Brasil" o "Ashburn, EE.UU.")

## 5. Medidas de seguridad adicionales

- **Marcador**: `{{CONFIRMAR_MEDIDAS_SEGURIDAD_ADICIONALES}}`
- **Aparece en**: `privacy.txt`, `dpa.txt`
- **Dato requerido**: lista de medidas técnicas y organizativas implementadas (cifrado en reposo, WAF, monitoreo, control de acceso, etc.)

## 6. Período de reflexión para reembolsos

- **Marcador**: `{{CONFIRMAR_PERIODO_REFLEXION_APLICABLE}}`
- **Aparece en**: `refunds.txt`
- **Opciones**: período de reflexión voluntario (N días) vs. sin período (permitido para B2B en Ecuador)
- **Nota**: Paddle como MoR puede tener su propia política de reembolsos que prevalece

## 7. Variables de entorno legales (env vars)

Las siguientes deben configurarse en `.env` antes de ejecutar `scripts/legal-contracts.ts prepare`:

| Variable | Descripción | Ejemplo |
|---|---|---|
| `LEGAL_OPERATOR_NAME` | Razón social | BICODEX SYSTEMS S.A.S. |
| `LEGAL_OPERATOR_RUC` | RUC | 1793242481001 |
| `LEGAL_OPERATOR_DOMICILE` | Domicilio legal | *Pendiente de confirmación* |
| `LEGAL_SUPPORT_EMAIL` | Email soporte | facturomecuador@gmail.com |
| `LEGAL_PRIVACY_EMAIL` | Email privacidad | *Pendiente de confirmación* |
| `LEGAL_NOTICES_EMAIL` | Email notificaciones legales | *Pendiente de confirmación* |
| `LEGAL_EFFECTIVE_DATE` | Fecha de vigencia | *Fecha de publicación* |
| `LEGAL_DPO_APPLICABILITY` | ¿Aplica DPO? | "not_required" o email del DPO |

## 8. Revisión jurídica profesional

Los 6 documentos legales deben ser revisados por un abogado antes de publicación. El sistema `approveLegalDraft()` exige confirmación de 11 áreas de revisión:

1. operator — Identidad del operador
2. subprocessorsAndCountries — Subprocesadores y países
3. retentionSchedule — Plazos de retención
4. securityAndIncidents — Seguridad e incidentes
5. consumerRenewalNotices — Avisos de renovación
6. cancellationAndRefunds — Cancelación y reembolsos
7. taxTreatment — Tratamiento fiscal
8. cookiesBrowserInventory — Inventario de cookies
9. dpoAssessment — Evaluación DPO
10. internationalTransfers — Transferencias internacionales
11. aiAssessment — Evaluación de IA

## 9. Comunicaciones transaccionales

Plantillas de email pendientes de redacción y configuración (Resend API):

- Email de bienvenida post-registro
- Confirmación de activación de suscripción
- Recordatorio de expiración de prueba
- Confirmación de renovación
- Aviso de pago fallido
- Confirmación de cancelación

## 10. Portal de derechos del titular de datos

La política de privacidad menciona derechos ARCO (acceso, rectificación, cancelación, oposición). Actualmente no existe una ruta `/account/data-request` ni formulario dedicado. Decisión requerida: formulario web vs. canal de email manual.
