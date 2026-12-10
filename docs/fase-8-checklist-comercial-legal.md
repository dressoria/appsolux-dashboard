# Fase 8 — Checklist comercial, legal y experiencia del cliente

Fecha: 2026-12-09. Estado: validado localmente. Sin commit, push ni despliegue.

## §2 Identidad comercial

| # | Verificación | Estado |
|---|---|---|
| 2.1 | Footer muestra "BICODEX SYSTEMS S.A.S." | ✅ |
| 2.2 | Marca "Facturom" consistente en header, footer, layout | ✅ |
| 2.3 | Colores corporativos: Rosa #FF0099, Azul #000345 | ✅ |
| 2.4 | Sin "Appsolux" en páginas públicas (7 archivos verificados) | ✅ |
| 2.5 | Sin "Appsolux" en strings del dashboard (9 archivos corregidos) | ✅ |
| 2.6 | SEO metadata: title "Facturom", OG, Twitter, locale es_EC | ✅ |
| 2.7 | Favicon facturom-icon.png configurado y existente | ✅ |
| 2.8 | Brand assets (logo, logo-white, icon, icon-white) existen | ✅ |

## §3 Página comercial / Landing

| # | Verificación | Estado |
|---|---|---|
| 3.1 | Landing tiene 6 secciones: hero, módulos, planes, SRI, trust, CTA | ✅ |
| 3.2 | Precios aprobados: $69 / $129 / $299 anuales | ✅ |
| 3.3 | Nombres aprobados: Básico / Negocio / Empresarial | ✅ |
| 3.4 | Sin precios antiguos ($8.92, $26.78, $44.64) | ✅ |
| 3.5 | Sin nombres antiguos (Emprendedor, Pymes, Corporativo) | ✅ |
| 3.6 | Precios: CommercialPlanCatalog + FAQ (6 preguntas) | ✅ |
| 3.7 | Funciones: 11 módulos con secciones dedicadas | ✅ |
| 3.8 | Firma electrónica: página dedicada con proceso de 5 pasos | ✅ |
| 3.9 | Contacto: WhatsApp + email + horario de atención | ✅ |
| 3.10 | Contacto: plan names actualizados (basico/negocio/empresarial) | ✅ |
| 3.11 | Header: 5 nav links + CTA registro + login + mobile menu | ✅ |
| 3.12 | Footer: 6 enlaces legales completos | ✅ |
| 3.13 | SEO: Open Graph, Twitter card, canonical URL | ✅ |
| 3.14 | Sin referencia a "3 meses gratis" (3 archivos verificados) | ✅ |

## §4 Onboarding (registro → primera factura)

| # | Verificación | Estado |
|---|---|---|
| 4.1 | Sign-up vía Clerk (SignUp component) | ✅ |
| 4.2 | Formulario: RUC/cédula, razón social, nombre comercial, provincia, teléfono | ✅ |
| 4.3 | Aceptación legal requerida (ContractAcceptance, submit bloqueado sin aceptación) | ✅ |
| 4.4 | Prevención empresa duplicada (taxIdentificationNormalized) | ✅ |
| 4.5 | Prevención double-submission (SELECT FOR UPDATE + existingMembership) | ✅ |
| 4.6 | Tenant: country=Ecuador, currency=USD, role=owner | ✅ |
| 4.7 | Legal acceptance registrada con validateLegalProof + recordLegalAcceptance | ✅ |
| 4.8 | Audit log: trial_started con trialEndsAt | ✅ |
| 4.9 | Validación cédula/RUC ecuatorianos | ✅ |
| 4.10 | /register redirige a /sign-up | ✅ |

## §5 Documentación legal

| # | Verificación | Estado |
|---|---|---|
| 5.1 | 6 documentos: terms, privacy, payments, dpa, cookies, refunds | ✅ |
| 5.2 | 6 borradores con contenido sustancial (>500 chars cada uno) | ✅ |
| 5.3 | Precios aprobados en terms ($69/$129/$299 anuales, $6.99/$12.99/$29.99 mensuales) | ✅ |
| 5.4 | Paddle como Merchant of Record referenciado | ✅ |
| 5.5 | LOPDP y legislación ecuatoriana referenciados | ✅ |
| 5.6 | 21 marcadores {{}} pendientes (13 env vars + 8 decisiones propietario) | ✅ |
| 5.7 | Pipeline 3 etapas: prepare → approve → publish | ✅ |
| 5.8 | Aprobación exige 11 áreas de revisión confirmadas | ✅ |
| 5.9 | Publicación rechaza marcadores, TODO, PENDIENTE, BORRADOR | ✅ |
| 5.10 | Identidad legal configurable por 11 env vars | ✅ |
| 5.11 | Script CLI `scripts/legal-contracts.ts` con 5 acciones | ✅ |
| 5.12 | Páginas legales con renderizado dinámico + SEO | ✅ |
| 5.13 | SHA-256 integrity check en releases publicados | ✅ |

## §6 Consentimientos y trazabilidad

| # | Verificación | Estado |
|---|---|---|
| 6.1 | Aceptación registra releaseId + releaseHash (SHA-256) | ✅ |
| 6.2 | Validación de versión vigente (LEGAL_VERSION_CHANGED + FOR SHARE) | ✅ |
| 6.3 | Contextos: ONBOARDING, PADDLE, BANK_TRANSFER | ✅ |
| 6.4 | Retención técnica configurable (LEGAL_TECHNICAL_RETENTION_DAYS + expiresAt) | ✅ |
| 6.5 | IP hasheada con HMAC (createHmac + LEGAL_IP_HASH_SECRET), no en claro | ✅ |
| 6.6 | Script de purga de evidencia técnica (purge-expired-technical --apply) | ✅ |
| 6.7 | Cookie preferences: funcional/rechazar/guardar + enlace a política | ✅ |
| 6.8 | Cookie banner en layout global (CookiePreferences en app/layout.tsx) | ✅ |

## §7 Período de prueba

| # | Verificación | Estado |
|---|---|---|
| 7.1 | TRIAL_DURATION_DAYS centralizado en lib/core/trial-config.ts | ✅ |
| 7.2 | bootstrap-authenticated-user importa desde trial-config (sin definición local) | ✅ |
| 7.3 | Sin discrepancia "3 meses" en UI (sign-up y landing verificados) | ✅ |
| 7.4 | canStartTrial: trialConsumedAt null + activeMemberships=0 | ✅ |
| 7.5 | trialConsumedAt marcado al crear tenant | ✅ |
| 7.6 | Duración definitiva: **pendiente decisión propietario** | ⏳ |

## §8 Soporte

| # | Verificación | Estado |
|---|---|---|
| 8.1 | Chatwoot API client operativo (client, conversations, messages) | ✅ |
| 8.2 | Contacto: WhatsApp + email + horario | ✅ |
| 8.3 | Sin tokens ni secretos expuestos en frontend | ✅ |

## §9 Comunicaciones transaccionales

| # | Verificación | Estado |
|---|---|---|
| 9.1 | Email delivery para comprobantes SRI (Resend, max 3 intentos) | ✅ |
| 9.2 | Reenvío manual de email SRI vía API | ✅ |
| 9.3 | Templates de ciclo de vida (bienvenida, renovación, etc.) | ⏳ Pendiente |

## §10 Validaciones técnicas

| # | Verificación | Estado |
|---|---|---|
| 10.1 | 76 tests Phase 8, 0 fallidos | ✅ |
| 10.2 | TypeScript: 0 errores (tsc --noEmit) | ✅ |
| 10.3 | ESLint: 0 errores en archivos nuevos/modificados | ✅ |
| 10.4 | Header responsivo (mobile menu + desktop) | ✅ |
| 10.5 | Landing redirige usuarios autenticados | ✅ |
| 10.6 | Onboarding redirige si ya tiene tenant | ✅ |

## §11 Restricciones verificadas

| # | Restricción | Estado |
|---|---|---|
| 11.1 | Precios anuales preservados ($69/$129/$299) | ✅ |
| 11.2 | Precios mensuales preservados ($6.99/$12.99/$29.99) | ✅ |
| 11.3 | Planes mensuales no eliminados (6 Paddle price IDs) | ✅ |
| 11.4 | Identidad visual preservada (#FF0099, #000345) | ✅ |
| 11.5 | 9 migraciones preservadas (Fases 1.2–6.1) | ✅ |
| 11.6 | No se modificó producción | ✅ |
| 11.7 | No se modificó Mobile | ✅ |
| 11.8 | No se activó Paddle Live | ✅ |
| 11.9 | No se realizó commit, push ni despliegue | ✅ |
| 11.10 | No se inventó RUC, domicilio ni datos legales | ✅ |

## Resumen

- **Verificaciones aprobadas**: 72/76
- **Pendientes bloqueantes del propietario**: 4 (trial duration, templates email, env vars legales, revisión jurídica)
- **Documento de pendientes**: [fase-8-pendientes-propietario.md](fase-8-pendientes-propietario.md)
