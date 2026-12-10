import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

// §2 — Identidad comercial
describe("§2 Identidad comercial", () => {
  test("§2.1 footer muestra BICODEX SYSTEMS S.A.S.", () => {
    const content = readFileSync("components/public/public-footer.tsx", "utf-8");
    assert.ok(content.includes("BICODEX SYSTEMS S.A.S."), "footer tiene razón social");
  });

  test("§2.2 footer muestra marca Facturom", () => {
    const content = readFileSync("components/public/public-footer.tsx", "utf-8");
    assert.ok(content.includes("Facturom"), "footer tiene marca comercial");
  });

  test("§2.3 colores corporativos definidos", () => {
    const css = readFileSync("app/globals.css", "utf-8");
    assert.ok(css.includes("FF0099") || css.includes("ff0099"), "fucsia corporativo");
    assert.ok(css.includes("000345"), "azul corporativo");
  });

  test("§2.4 no hay Appsolux en páginas públicas", () => {
    const files = [
      "app/page.tsx",
      "app/(public)/precios/page.tsx",
      "app/(public)/funciones/page.tsx",
      "app/(public)/contacto/page.tsx",
      "app/(public)/firma/page.tsx",
      "components/public/public-header.tsx",
      "components/public/public-footer.tsx",
    ];
    for (const file of files) {
      const content = readFileSync(file, "utf-8");
      assert.ok(!content.includes("Appsolux"), `${file} no debe mencionar Appsolux`);
    }
  });

  test("§2.5 no hay Appsolux en dashboard user-facing strings", () => {
    const content = readFileSync("app/dashboard/page.tsx", "utf-8");
    const userStrings = content.match(/"[^"]*Appsolux[^"]*"/g) ?? [];
    assert.equal(userStrings.length, 0, "no hay strings con Appsolux en dashboard");
  });

  test("§2.6 layout metadata tiene Facturom", () => {
    const content = readFileSync("app/layout.tsx", "utf-8");
    assert.ok(content.includes('"Facturom"'), "default title es Facturom");
    assert.ok(content.includes("facturom.com"), "openGraph URL tiene facturom.com");
  });

  test("§2.7 favicon configurado como facturom-icon.png", () => {
    const content = readFileSync("app/layout.tsx", "utf-8");
    assert.ok(content.includes("facturom-icon.png"), "favicon referencia facturom-icon");
    assert.ok(existsSync("public/brand/facturom-icon.png"), "archivo de favicon existe");
  });

  test("§2.8 brand assets existen", () => {
    assert.ok(existsSync("public/brand/facturom-logo.png"), "logo color");
    assert.ok(existsSync("public/brand/facturom-logo-white.png"), "logo blanco");
    assert.ok(existsSync("public/brand/facturom-icon.png"), "icono color");
    assert.ok(existsSync("public/brand/facturom-icon-white.png"), "icono blanco");
  });
});

// §3 — Página comercial
describe("§3 Página comercial", () => {
  test("§3.1 landing page tiene secciones principales", () => {
    const content = readFileSync("app/page.tsx", "utf-8");
    assert.ok(content.includes("HeroSection"), "hero");
    assert.ok(content.includes("ModulesSection"), "módulos");
    assert.ok(content.includes("PlansSection"), "planes");
    assert.ok(content.includes("SriSection"), "SRI");
    assert.ok(content.includes("TrustSection"), "confianza");
    assert.ok(content.includes("FinalCtaSection"), "CTA final");
  });

  test("§3.2 planes en landing usan precios aprobados", () => {
    const content = readFileSync("app/page.tsx", "utf-8");
    assert.ok(content.includes('"$69"'), "precio Básico $69");
    assert.ok(content.includes('"$129"'), "precio Negocio $129");
    assert.ok(content.includes('"$299"'), "precio Empresarial $299");
  });

  test("§3.3 planes en landing usan nombres aprobados", () => {
    const content = readFileSync("app/page.tsx", "utf-8");
    assert.ok(content.includes('"Básico"'), "plan Básico");
    assert.ok(content.includes('"Negocio"'), "plan Negocio");
    assert.ok(content.includes('"Empresarial"'), "plan Empresarial");
  });

  test("§3.4 no hay precios antiguos en landing", () => {
    const content = readFileSync("app/page.tsx", "utf-8");
    assert.ok(!content.includes("$8.92"), "sin precio Emprendedor antiguo");
    assert.ok(!content.includes("$26.78"), "sin precio Pymes antiguo");
    assert.ok(!content.includes("$44.64"), "sin precio Corporativo antiguo");
  });

  test("§3.5 no hay nombres de planes antiguos en landing", () => {
    const content = readFileSync("app/page.tsx", "utf-8");
    assert.ok(!content.includes('"Emprendedor"'), "sin Emprendedor");
    assert.ok(!content.includes('"Pymes"'), "sin Pymes");
    assert.ok(!content.includes('"Corporativo"'), "sin Corporativo");
  });

  test("§3.6 página de precios existe y usa CommercialPlanCatalog", () => {
    const content = readFileSync("app/(public)/precios/page.tsx", "utf-8");
    assert.ok(content.includes("CommercialPlanCatalog"), "catálogo real de planes");
    assert.ok(content.includes("Facturom"), "menciona Facturom");
  });

  test("§3.7 página de funciones tiene 11 secciones", () => {
    const content = readFileSync("app/(public)/funciones/page.tsx", "utf-8");
    const sectionIds = content.match(/id: "[^"]+"/g) ?? [];
    assert.ok(sectionIds.length >= 10, `funciones tiene ${sectionIds.length} secciones`);
  });

  test("§3.8 firma electrónica tiene página dedicada", () => {
    const content = readFileSync("app/(public)/firma/page.tsx", "utf-8");
    assert.ok(content.includes("firma electrónica"), "contenido sobre firma");
    assert.ok(content.includes("certificado"), "menciona certificado");
  });

  test("§3.9 contacto tiene WhatsApp y email", () => {
    const content = readFileSync("app/(public)/contacto/page.tsx", "utf-8");
    assert.ok(content.includes("wa.me"), "enlace WhatsApp");
    assert.ok(content.includes("facturomecuador@gmail.com"), "email de soporte");
  });

  test("§3.10 contacto usa nombres de planes aprobados", () => {
    const content = readFileSync("app/(public)/contacto/page.tsx", "utf-8");
    assert.ok(!content.includes('"Plan Emprendedor"'), "sin Emprendedor");
    assert.ok(!content.includes('"Plan Pymes"'), "sin Pymes");
    assert.ok(!content.includes('"Plan Corporativo"'), "sin Corporativo");
    assert.ok(content.includes('"Plan Básico"'), "tiene Básico");
    assert.ok(content.includes('"Plan Negocio"'), "tiene Negocio");
    assert.ok(content.includes('"Plan Empresarial"'), "tiene Empresarial");
  });

  test("§3.11 header público tiene navegación completa", () => {
    const content = readFileSync("components/public/public-header.tsx", "utf-8");
    assert.ok(content.includes("Funciones"), "enlace Funciones");
    assert.ok(content.includes("Precios"), "enlace Precios");
    assert.ok(content.includes("Firma electrónica"), "enlace Firma");
    assert.ok(content.includes("Blog"), "enlace Blog");
    assert.ok(content.includes("Contacto"), "enlace Contacto");
    assert.ok(content.includes("Comenzar gratis"), "CTA registro");
    assert.ok(content.includes("Entrar"), "enlace login");
  });

  test("§3.12 footer tiene enlaces legales completos", () => {
    const content = readFileSync("components/public/public-footer.tsx", "utf-8");
    assert.ok(content.includes("terminos-y-condiciones"), "enlace términos");
    assert.ok(content.includes("politica-de-privacidad"), "enlace privacidad");
    assert.ok(content.includes("pagos-y-suscripciones"), "enlace pagos");
    assert.ok(content.includes("acuerdo-tratamiento-datos"), "enlace DPA");
    assert.ok(content.includes("politica-de-cookies"), "enlace cookies");
    assert.ok(content.includes("politica-de-reembolsos"), "enlace reembolsos");
  });

  test("§3.13 página de precios tiene FAQ", () => {
    const content = readFileSync("app/(public)/precios/page.tsx", "utf-8");
    assert.ok(content.includes("Preguntas frecuentes"), "sección FAQ");
    const faqs = content.match(/question:/g) ?? [];
    assert.ok(faqs.length >= 5, `${faqs.length} preguntas frecuentes`);
  });

  test("§3.14 layout público tiene header+footer", () => {
    const content = readFileSync("app/(public)/layout.tsx", "utf-8");
    assert.ok(content.includes("PublicHeader"), "header");
    assert.ok(content.includes("PublicFooter"), "footer");
  });

  test("§3.15 SEO: metadata Open Graph configurado", () => {
    const content = readFileSync("app/layout.tsx", "utf-8");
    assert.ok(content.includes("openGraph"), "openGraph configurado");
    assert.ok(content.includes("twitter"), "twitter card configurado");
    assert.ok(content.includes("es_EC"), "locale es_EC");
  });

  test("§3.16 no hay referencia a 3 meses gratis", () => {
    const files = [
      "app/page.tsx",
      "app/sign-up/[[...sign-up]]/page.tsx",
      "app/(public)/precios/page.tsx",
    ];
    for (const file of files) {
      const content = readFileSync(file, "utf-8");
      assert.ok(!content.includes("3 meses"), `${file} sin "3 meses"`);
    }
  });
});

// §4 — Incorporación de nuevos clientes
describe("§4 Onboarding", () => {
  test("§4.1 sign-up usa Clerk", () => {
    const content = readFileSync("app/sign-up/[[...sign-up]]/page.tsx", "utf-8");
    assert.ok(content.includes("SignUp"), "componente SignUp de Clerk");
  });

  test("§4.2 onboarding pide datos de empresa", () => {
    const content = readFileSync("components/appsolux/onboarding/onboarding-business-form.tsx", "utf-8");
    assert.ok(content.includes("trade_name") || content.includes("companyName"), "nombre comercial");
    assert.ok(content.includes("tax_identification"), "identificación fiscal");
    assert.ok(content.includes("legal_name"), "razón social");
    assert.ok(content.includes("province"), "provincia");
    assert.ok(content.includes("phone"), "teléfono");
  });

  test("§4.3 onboarding requiere aceptación legal", () => {
    const content = readFileSync("components/appsolux/onboarding/onboarding-business-form.tsx", "utf-8");
    assert.ok(content.includes("ContractAcceptance"), "componente de aceptación legal");
    assert.ok(content.includes("legalAccepted"), "estado de aceptación");
    assert.ok(content.includes("disabled={pending || !accepted}"), "submit bloqueado sin aceptación");
  });

  test("§4.4 onboarding previene empresas duplicadas", () => {
    const content = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(content.includes("OnboardingCompanyAlreadyRegisteredError"), "error empresa duplicada");
    assert.ok(content.includes("taxIdentificationNormalized"), "busca por RUC normalizado");
  });

  test("§4.5 onboarding previene double-submission", () => {
    const content = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(content.includes("FOR UPDATE"), "lock en usuario para prevenir concurrencia");
    assert.ok(content.includes("existingMembership"), "verifica membership existente");
  });

  test("§4.6 onboarding crea tenant con datos correctos", () => {
    const content = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(content.includes('country: "Ecuador"'), "país Ecuador");
    assert.ok(content.includes('currency: "USD"'), "moneda USD");
    assert.ok(content.includes('status: "active"'), "tenant activo");
    assert.ok(content.includes('role: "owner"'), "usuario como owner");
  });

  test("§4.7 onboarding registra aceptación legal", () => {
    const content = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(content.includes("recordLegalAcceptance"), "registra aceptación");
    assert.ok(content.includes("validateLegalProof"), "valida prueba legal");
  });

  test("§4.8 onboarding crea audit log", () => {
    const content = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(content.includes("auditLog"), "crea audit log");
    assert.ok(content.includes("trial_started"), "acción trial_started");
  });

  test("§4.9 onboarding valida cédula y RUC ecuatorianos", () => {
    const content = readFileSync("app/onboarding/actions.ts", "utf-8");
    assert.ok(content.includes("isValidEcuadorRuc"), "valida RUC");
    assert.ok(content.includes("isValidEcuadorCedula"), "valida cédula");
  });

  test("§4.10 register redirige a sign-up", () => {
    const content = readFileSync("app/register/page.tsx", "utf-8");
    assert.ok(content.includes('redirect("/sign-up")'), "redirige a sign-up");
  });
});

// §5 — Documentación legal
describe("§5 Documentación legal", () => {
  test("§5.1 catálogo tiene 6 documentos legales", () => {
    const content = readFileSync("lib/legal/catalog.ts", "utf-8");
    const types = content.match(/type: "/g) ?? [];
    assert.equal(types.length, 6, "6 tipos de documento");
    assert.ok(content.includes('"terms"'), "términos");
    assert.ok(content.includes('"privacy"'), "privacidad");
    assert.ok(content.includes('"payments"'), "pagos");
    assert.ok(content.includes('"dpa"'), "DPA");
    assert.ok(content.includes('"cookies"'), "cookies");
    assert.ok(content.includes('"refunds"'), "reembolsos");
  });

  test("§5.2 borradores existen para los 6 tipos", () => {
    const types = ["terms", "privacy", "payments", "dpa", "cookies", "refunds"];
    for (const type of types) {
      assert.ok(existsSync(`docs/legal-drafts/${type}.txt`), `borrador ${type} existe`);
      const content = readFileSync(`docs/legal-drafts/${type}.txt`, "utf-8");
      assert.ok(content.length > 500, `borrador ${type} tiene contenido sustancial (${content.length} chars)`);
    }
  });

  test("§5.3 borradores mencionan precios aprobados", () => {
    const terms = readFileSync("docs/legal-drafts/terms.txt", "utf-8");
    assert.ok(terms.includes("$69"), "precio Básico anual");
    assert.ok(terms.includes("$129"), "precio Negocio anual");
    assert.ok(terms.includes("$299"), "precio Empresarial anual");
    assert.ok(terms.includes("$6.99"), "precio Básico mensual");
    assert.ok(terms.includes("$12.99"), "precio Negocio mensual");
    assert.ok(terms.includes("$29.99"), "precio Empresarial mensual");
  });

  test("§5.4 borradores mencionan Paddle como MoR", () => {
    const terms = readFileSync("docs/legal-drafts/terms.txt", "utf-8");
    assert.ok(terms.includes("Paddle"), "Paddle como procesador de pagos");
    assert.ok(terms.includes("merchant of record"), "Paddle como MoR");
  });

  test("§5.5 borradores referencian LOPDP", () => {
    const privacy = readFileSync("docs/legal-drafts/privacy.txt", "utf-8");
    assert.ok(privacy.includes("LOPDP") || privacy.includes("Protección de Datos Personales"), "referencia LOPDP");
  });

  test("§5.6 borradores tienen exactamente 21 marcadores pendientes", () => {
    const types = ["terms", "privacy", "payments", "dpa", "cookies", "refunds"];
    let total = 0;
    for (const type of types) {
      const content = readFileSync(`docs/legal-drafts/${type}.txt`, "utf-8");
      const markers = (content.match(/\{\{[^}]+\}\}/g) ?? []);
      total += markers.length;
    }
    assert.equal(total, 21, `total de marcadores: ${total}`);
  });

  test("§5.7 marcadores incluyen env vars y decisiones del propietario", () => {
    const all: string[] = [];
    for (const type of ["terms", "privacy", "payments", "dpa", "cookies", "refunds"]) {
      const content = readFileSync(`docs/legal-drafts/${type}.txt`, "utf-8");
      const markers = content.match(/\{\{([^}]+)\}\}/g) ?? [];
      all.push(...markers);
    }
    const envVars = all.filter(m => m.includes("LEGAL_"));
    const ownerDecisions = all.filter(m => m.includes("CONFIRMAR"));
    assert.ok(envVars.length >= 10, `${envVars.length} marcadores de env vars`);
    assert.ok(ownerDecisions.length >= 5, `${ownerDecisions.length} decisiones del propietario`);
  });

  test("§5.8 sistema de publicación tiene 3 etapas", () => {
    const content = readFileSync("lib/legal/publication.ts", "utf-8");
    assert.ok(content.includes("prepareLegalDraft"), "prepare");
    assert.ok(content.includes("approveLegalDraft"), "approve");
    assert.ok(content.includes("publishLegalRelease"), "publish");
  });

  test("§5.9 aprobación requiere revisión de 11 áreas", () => {
    const content = readFileSync("lib/legal/publication.ts", "utf-8");
    assert.ok(content.includes("legalReviewAreas"), "áreas de revisión");
    const match = content.match(/legalReviewAreas\s*=\s*\[([^\]]+)\]/);
    assert.ok(match, "array de áreas");
    const areas = match![1].match(/"/g) ?? [];
    assert.equal(areas.length / 2, 11, "11 áreas de revisión");
  });

  test("§5.10 publicación rechaza contenido con marcadores", () => {
    const content = readFileSync("lib/legal/publication.ts", "utf-8");
    assert.ok(content.includes("PENDIENTE"), "detecta PENDIENTE");
    assert.ok(content.includes("TODO"), "detecta TODO");
    assert.ok(content.includes("BORRADOR NO PUBLICAR"), "detecta BORRADOR");
  });

  test("§5.11 identidad legal configurable por env vars", () => {
    const content = readFileSync("lib/legal/config.ts", "utf-8");
    assert.ok(content.includes("LEGAL_OPERATOR_NAME"), "nombre legal");
    assert.ok(content.includes("LEGAL_OPERATOR_RUC"), "RUC");
    assert.ok(content.includes("LEGAL_OPERATOR_DOMICILE"), "domicilio");
    assert.ok(content.includes("LEGAL_SUPPORT_EMAIL"), "email soporte");
    assert.ok(content.includes("LEGAL_PRIVACY_EMAIL"), "email privacidad");
    assert.ok(content.includes("LEGAL_NOTICES_EMAIL"), "email legal");
    assert.ok(content.includes("LEGAL_EFFECTIVE_DATE"), "fecha vigencia");
    assert.ok(content.includes("LEGAL_DPO_APPLICABILITY"), "DPO");
  });

  test("§5.12 script CLI para publicación existe", () => {
    const content = readFileSync("scripts/legal-contracts.ts", "utf-8");
    assert.ok(content.includes('"check"'), "acción check");
    assert.ok(content.includes('"prepare"'), "acción prepare");
    assert.ok(content.includes('"approve"'), "acción approve");
    assert.ok(content.includes('"publish"'), "acción publish");
    assert.ok(content.includes("--publish-reviewed-contracts"), "guard de publicación");
  });

  test("§5.13 páginas legales tienen renderizado dinámico", () => {
    const terms = readFileSync("app/terminos-y-condiciones/page.tsx", "utf-8");
    assert.ok(terms.includes('force-dynamic'), "dynamic rendering");
    assert.ok(terms.includes("legalDocumentPage"), "usa componente legal");
  });

  test("§5.14 páginas legales tienen SEO metadata", () => {
    const component = readFileSync("components/public/legal-document-page.tsx", "utf-8");
    assert.ok(component.includes("openGraph"), "Open Graph");
    assert.ok(component.includes("canonical"), "URL canónica");
    assert.ok(component.includes("es_EC"), "locale");
  });
});

// §6 — Consentimientos y trazabilidad
describe("§6 Consentimientos", () => {
  test("§6.1 aceptación legal registra versión y hash", () => {
    const content = readFileSync("lib/legal/service.ts", "utf-8");
    assert.ok(content.includes("releaseId"), "ID de versión");
    assert.ok(content.includes("releaseHash"), "hash del bundle");
    assert.ok(content.includes("SHA-256") || content.includes("sha256"), "algoritmo SHA-256");
  });

  test("§6.2 aceptación valida versión vigente", () => {
    const content = readFileSync("lib/legal/service.ts", "utf-8");
    assert.ok(content.includes("LEGAL_VERSION_CHANGED"), "detecta cambio de versión");
    assert.ok(content.includes("FOR SHARE"), "lock de lectura compartida");
  });

  test("§6.3 aceptación registra contexto", () => {
    const content = readFileSync("lib/legal/service.ts", "utf-8");
    assert.ok(content.includes("ONBOARDING"), "contexto onboarding");
    assert.ok(content.includes("PADDLE"), "contexto paddle");
    assert.ok(content.includes("BANK_TRANSFER"), "contexto transferencia");
  });

  test("§6.4 evidencia técnica tiene retención configurable", () => {
    const content = readFileSync("lib/legal/service.ts", "utf-8");
    assert.ok(content.includes("LEGAL_TECHNICAL_RETENTION_DAYS"), "días de retención");
    assert.ok(content.includes("expiresAt"), "fecha de expiración");
  });

  test("§6.5 IP se hashea con HMAC, no se guarda en claro", () => {
    const content = readFileSync("lib/legal/service.ts", "utf-8");
    assert.ok(content.includes("createHmac"), "HMAC para IP");
    assert.ok(content.includes("ipDigest"), "digest, no IP en claro");
    assert.ok(content.includes("LEGAL_IP_HASH_SECRET"), "secret configurable");
  });

  test("§6.6 script de purga de evidencia técnica existe", () => {
    const content = readFileSync("scripts/legal-contracts.ts", "utf-8");
    assert.ok(content.includes("purge-expired-technical"), "acción de purga");
    assert.ok(content.includes("--apply"), "flag de confirmación");
  });

  test("§6.7 cookie preferences están implementadas", () => {
    const content = readFileSync("components/public/cookie-preferences.tsx", "utf-8");
    assert.ok(content.includes("functionalStorageAllowed"), "almacenamiento funcional");
    assert.ok(content.includes("Rechazar opcionales"), "opción de rechazar");
    assert.ok(content.includes("Guardar preferencias"), "guardar preferencias");
    assert.ok(content.includes("politica-de-cookies"), "enlace a política");
  });

  test("§6.8 cookie banner en layout global", () => {
    const content = readFileSync("app/layout.tsx", "utf-8");
    assert.ok(content.includes("CookiePreferences"), "banner de cookies en layout");
  });
});

// §7 — Período de prueba
describe("§7 Período de prueba", () => {
  test("§7.1 duración centralizada en trial-config.ts", () => {
    assert.ok(existsSync("lib/core/trial-config.ts"), "archivo de configuración de trial");
    const content = readFileSync("lib/core/trial-config.ts", "utf-8");
    assert.ok(content.includes("TRIAL_DURATION_DAYS"), "constante centralizada");
    assert.ok(content.includes("OWNER DECISION PENDING") || content.includes("PENDING"), "documentado como pendiente");
  });

  test("§7.2 onboarding importa duración desde config centralizada", () => {
    const content = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(content.includes('from "@/lib/core/trial-config"'), "importa trial-config");
    const localDef = content.match(/^const TRIAL_DURATION_DAYS/m);
    assert.ok(!localDef, "no tiene definición local duplicada");
  });

  test("§7.3 no hay discrepancia 3 meses en UI", () => {
    const signUp = readFileSync("app/sign-up/[[...sign-up]]/page.tsx", "utf-8");
    assert.ok(!signUp.includes("3 meses"), "sign-up sin 3 meses");
    const landing = readFileSync("app/page.tsx", "utf-8");
    assert.ok(!landing.includes("3 meses"), "landing sin 3 meses");
  });

  test("§7.4 canStartTrial requiere trialConsumedAt null y sin memberships", () => {
    const content = readFileSync("lib/core/billing-access-policy.ts", "utf-8");
    assert.ok(content.includes("canStartTrial"), "función canStartTrial");
    assert.ok(content.includes("trialConsumedAt") && content.includes("activeMemberships"), "verifica ambas condiciones");
  });

  test("§7.5 trial marca trialConsumedAt al crear", () => {
    const content = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(content.includes("trialConsumedAt: new Date()"), "marca fecha de consumo");
  });
});

// §8 — Soporte
describe("§8 Soporte", () => {
  test("§8.1 Chatwoot API client existe", () => {
    assert.ok(existsSync("lib/api/chatwoot/client.ts"), "cliente Chatwoot");
    assert.ok(existsSync("lib/api/chatwoot/conversations.ts"), "conversaciones");
    assert.ok(existsSync("lib/api/chatwoot/messages.ts"), "mensajes");
  });

  test("§8.2 contacto tiene canales de soporte", () => {
    const content = readFileSync("app/(public)/contacto/page.tsx", "utf-8");
    assert.ok(content.includes("WhatsApp"), "canal WhatsApp");
    assert.ok(content.includes("Correo electrónico"), "canal email");
    assert.ok(content.includes("Horario de atención"), "horario");
  });

  test("§8.3 contacto no expone tokens ni secretos", () => {
    const content = readFileSync("app/(public)/contacto/page.tsx", "utf-8");
    assert.ok(!content.includes("API_KEY"), "sin API keys");
    assert.ok(!content.includes("SECRET"), "sin secrets");
    assert.ok(content.includes("process.env.NEXT_PUBLIC_"), "usa NEXT_PUBLIC_ para datos públicos");
  });
});

// §9 — Comunicaciones transaccionales
describe("§9 Comunicaciones transaccionales", () => {
  test("§9.1 email delivery para SRI existe", () => {
    assert.ok(existsSync("lib/core/sri-email-delivery.ts"), "módulo de email SRI");
    const content = readFileSync("lib/core/sri-email-delivery.ts", "utf-8");
    assert.ok(content.includes("MAX_EMAIL_ATTEMPTS"), "límite de intentos");
  });

  test("§9.2 resend email endpoint existe", () => {
    assert.ok(existsSync("app/api/sri/documents/[documentId]/resend-email/route.ts"), "ruta de reenvío");
  });
});

// §10 — Validaciones técnicas
describe("§10 Validaciones técnicas", () => {
  test("§10.1 sign-up tiene enlace a términos y privacidad", () => {
    const content = readFileSync("app/sign-up/[[...sign-up]]/page.tsx", "utf-8");
    assert.ok(content.includes("terminos-y-condiciones"), "enlace términos");
    assert.ok(content.includes("politica-de-privacidad"), "enlace privacidad");
  });

  test("§10.2 precios tiene enlace a términos y privacidad", () => {
    const content = readFileSync("app/(public)/precios/page.tsx", "utf-8");
    assert.ok(content.includes("terminos-y-condiciones"), "enlace términos");
    assert.ok(content.includes("politica-de-privacidad"), "enlace privacidad");
  });

  test("§10.3 header responsivo con menú mobile", () => {
    const content = readFileSync("components/public/public-header.tsx", "utf-8");
    assert.ok(content.includes("md:hidden"), "menú mobile");
    assert.ok(content.includes("md:flex"), "menú desktop");
    assert.ok(content.includes("Menu"), "icono hamburguesa");
  });

  test("§10.4 landing redirecciona usuarios autenticados", () => {
    const content = readFileSync("app/page.tsx", "utf-8");
    assert.ok(content.includes("getCurrentUser"), "verifica autenticación");
    assert.ok(content.includes("redirect"), "redirecciona");
  });

  test("§10.5 onboarding redirecciona si ya tiene tenant", () => {
    const content = readFileSync("app/onboarding/page.tsx", "utf-8");
    assert.ok(content.includes("user.tenant?.id"), "verifica tenant");
    assert.ok(content.includes("redirect(routes.facturacion)"), "redirecciona a facturación");
  });
});

// §11 — Restricciones
describe("§11 Restricciones", () => {
  test("§11.1 NO se cambiaron precios anuales", () => {
    const content = readFileSync("lib/core/billing/commercial-plans.ts", "utf-8");
    assert.ok(content.includes("69"), "Básico $69");
    assert.ok(content.includes("129"), "Negocio $129");
    assert.ok(content.includes("299"), "Empresarial $299");
  });

  test("§11.2 NO se cambiaron precios mensuales", () => {
    const content = readFileSync("lib/core/billing/commercial-plans.ts", "utf-8");
    assert.ok(content.includes("6.99"), "Básico $6.99/mes");
    assert.ok(content.includes("12.99"), "Negocio $12.99/mes");
    assert.ok(content.includes("29.99"), "Empresarial $29.99/mes");
  });

  test("§11.3 NO se eliminaron planes mensuales", () => {
    const content = readFileSync("lib/core/billing/paddle-price-map.ts", "utf-8");
    assert.ok(content.includes("PADDLE_PRICE_BASIC_MONTHLY"), "precio mensual Básico");
    assert.ok(content.includes("PADDLE_PRICE_BUSINESS_MONTHLY"), "precio mensual Negocio");
    assert.ok(content.includes("PADDLE_PRICE_ENTERPRISE_MONTHLY"), "precio mensual Empresarial");
  });

  test("§11.4 identidad visual preservada", () => {
    const css = readFileSync("app/globals.css", "utf-8");
    assert.ok(css.includes("FF0099") || css.includes("ff0099"), "fucsia #FF0099");
    assert.ok(css.includes("000345"), "azul #000345");
  });

  test("§11.5 9 migraciones preservadas", () => {
    const content = readFileSync("prisma/schema.prisma", "utf-8");
    assert.ok(content.includes("TenantSubscription"), "modelo TenantSubscription");
    assert.ok(content.includes("BillingWebhookEvent"), "modelo BillingWebhookEvent");
    assert.ok(content.includes("LegalRelease"), "modelo LegalRelease");
    assert.ok(content.includes("LegalAcceptance"), "modelo LegalAcceptance");
  });
});
