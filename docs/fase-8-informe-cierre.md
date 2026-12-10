# Fase 8 — Informe de cierre: Cierre comercial, legal y experiencia del cliente

Fecha: 2026-12-09. Trabajo local; sin commit, push ni despliegue.

## Alcance

Auditoría y corrección de la identidad comercial, página pública, onboarding, documentación legal, consentimientos, período de prueba, soporte, comunicaciones transaccionales y validaciones técnicas de Facturom Web.

## Brechas corregidas

### 1. Landing page — planes incorrectos
La landing mostraba 4 planes obsoletos (Gratis/$0, Emprendedor/$8.92, Pymes/$26.78, Corporativo/$44.64). Reemplazados por los 3 planes aprobados: Básico/$69, Negocio/$129, Empresarial/$299. Grid ajustado de `xl:grid-cols-4` a `xl:grid-cols-3`.

**Archivo**: `app/page.tsx`

### 2. Discrepancia "3 meses" vs "7 días"
La landing y sign-up decían "3 meses gratis"; el código usaba `TRIAL_DURATION_DAYS = 7`. Se eliminó toda mención a "3 meses", se centralizó la duración en `lib/core/trial-config.ts`, y se documentó como pendiente de decisión del propietario.

**Archivos**: `app/page.tsx`, `app/sign-up/[[...sign-up]]/page.tsx`, `lib/core/trial-config.ts` (nuevo), `lib/onboarding/bootstrap-authenticated-user.ts`

### 3. Branding Appsolux en dashboard
Múltiples páginas del dashboard mostraban "Appsolux" en strings visibles al usuario. Reemplazados por "Facturom" en 9 archivos. Identificadores internos (funciones, imports) no modificados por diseño.

**Archivos**: `app/dashboard/page.tsx` + 8 páginas adicionales del dashboard

### 4. Contacto — nombres de planes obsoletos
La página de contacto usaba Emprendedor/Pymes/Corporativo en el `intentMap`. Actualizado a basico/negocio/empresarial con labels "Plan Básico"/"Plan Negocio"/"Plan Empresarial".

**Archivo**: `app/(public)/contacto/page.tsx`

## Infraestructura existente verificada (sin cambios necesarios)

| Componente | Estado |
|---|---|
| Header público (5 nav + CTA + mobile) | Completo |
| Footer (Facturom + BICODEX + 6 enlaces legales) | Completo |
| Página de precios (CommercialPlanCatalog + 6 FAQ) | Completo |
| Página de funciones (11 módulos) | Completo |
| Página de firma electrónica (5 pasos) | Completo |
| Página de contacto (WhatsApp + email) | Completo (corregido) |
| SEO metadata (OG, Twitter, canonical, es_EC) | Completo |
| Cookie consent (CookiePreferences en layout) | Completo |
| Onboarding (Clerk → form → legal → tenant → trial) | Completo |
| Legal pipeline (draft → approve → publish + SHA-256) | Completo |
| 6 documentos legales con contenido sustancial | Completo |
| Aceptación legal con IP hash + retención + purga | Completo |
| Chatwoot integración (client + conversations + messages) | Completo |
| Email SRI con Resend (delivery + reenvío + tracking) | Completo |
| canStartTrial + trialConsumedAt + billing access | Completo |

## Documentación legal: estado de marcadores

21 marcadores `{{...}}` identificados en los 6 borradores:

- **13 auto-resolvables** vía `scripts/legal-contracts.ts prepare` al configurar env vars: `LEGAL_OPERATOR_DOMICILE` (3×), `LEGAL_NOTICES_EMAIL` (1×), `LEGAL_PRIVACY_EMAIL` (3×), `LEGAL_EFFECTIVE_DATE` (6×)
- **8 decisiones del propietario**: `CONFIRMAR_POLITICA_RENOVACION_AUTOMATICA` (2×), `CONFIRMAR_PROVEEDOR_CLOUD` (2×), `CONFIRMAR_REGION_DB` (1×), `CONFIRMAR_MEDIDAS_SEGURIDAD_ADICIONALES` (2×), `CONFIRMAR_PERIODO_REFLEXION_APLICABLE` (1×)

## Pruebas

| Suite | Tests | Fallidos |
|---|---|---|
| Phase 8 commercial-legal | 76 | 0 |

Cobertura: identidad comercial (8), página comercial (16), onboarding (10), documentación legal (14), consentimientos (8), período de prueba (5), soporte (3), comunicaciones (2), validaciones técnicas (5), restricciones (5).

## Validaciones de calidad

- TypeScript (`tsc --noEmit`): 0 errores
- ESLint (archivos nuevos/modificados): 0 errores

## Archivos creados

| Archivo | Propósito |
|---|---|
| `lib/core/trial-config.ts` | Configuración centralizada del período de prueba |
| `lib/core/phase8-commercial-legal.test.ts` | Suite de 76 tests Phase 8 |
| `docs/fase-8-informe-cierre.md` | Este informe |
| `docs/fase-8-checklist-comercial-legal.md` | Checklist de verificación |
| `docs/fase-8-pendientes-propietario.md` | Decisiones pendientes del propietario |

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `app/page.tsx` | Planes: 4 obsoletos → 3 aprobados |
| `app/sign-up/[[...sign-up]]/page.tsx` | "3 meses" eliminado |
| `app/(public)/contacto/page.tsx` | Plan names actualizados |
| `app/dashboard/page.tsx` | 5× Appsolux→Facturom |
| `lib/onboarding/bootstrap-authenticated-user.ts` | Import centralizado trial-config |
| 8 páginas dashboard adicionales | Appsolux→Facturom en strings |

## Pendientes bloqueantes para lanzamiento

1. **Duración del trial**: propietario debe confirmar 7 días u otro valor
2. **8 decisiones legales**: renovación automática, proveedor cloud, región DB, medidas de seguridad, período de reflexión
3. **Env vars legales**: domicilio, emails de privacidad/notificaciones, fecha vigencia
4. **Revisión jurídica profesional**: 11 áreas, 6 documentos
5. **Templates de email transaccional**: bienvenida, renovación, expiración, cancelación
6. **Portal de derechos del titular**: formulario o canal para derechos ARCO

## Restricciones cumplidas

No se modificó producción, Mobile, Paddle, Clerk, precios ni planes. No se activaron cobros reales. No se hizo commit, push ni despliegue. No se inventaron RUC, domicilio, correos legales ni políticas. No se declaró conformidad legal definitiva. No se seleccionó unilateralmente la duración del trial. 9 migraciones preservadas sin cambios.
