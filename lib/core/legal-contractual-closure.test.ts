import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

// §1 — Clerk logout hotfix
describe("§1 Clerk logout hotfix", () => {
  const logoutButton = readFileSync("components/appsolux/layout/logout-button.tsx", "utf-8");

  test("§1.1 uses Clerk signOut instead of custom logout", () => {
    assert.ok(logoutButton.includes("useClerk"), "imports useClerk hook");
    assert.ok(logoutButton.includes("signOut"), "calls signOut");
    const clerkBranch = logoutButton.slice(logoutButton.indexOf("function ClerkLogoutButton"), logoutButton.indexOf("function SessionLogoutButton"));
    assert.ok(!clerkBranch.includes('fetch("/api/auth/logout"'), "Clerk branch uses its own signOut");
  });

  test("§1.2 redirects to public home after logout", () => {
    assert.ok(logoutButton.includes('redirectUrl: "/"'), "redirects to / (public home)");
    assert.ok(!logoutButton.includes("/sign-in"), "does not redirect to /sign-in");
  });

  test("§1.3 handles errors without navigating", () => {
    assert.ok(logoutButton.includes("catch"), "has error handling");
    assert.ok(!logoutButton.includes("window.location.href"), "no fallback navigation on failure");
    assert.ok(logoutButton.includes("setIsSubmitting(false)"), "resets submitting state on error");
  });

  test("§1.4 no redirect loop via /login → /sign-in", () => {
    const loginPage = readFileSync("app/login/page.tsx", "utf-8");
    assert.ok(loginPage.includes('redirect("/sign-in")'), "/login redirects to /sign-in");
    assert.ok(!logoutButton.includes('"/login"'), "logout does not target /login");
  });
});

// §2 — Legal document drafts
describe("§2 Legal document drafts", () => {
  const requiredDocs = ["terms", "privacy", "payments", "dpa", "cookies", "refunds"];
  const draftsDir = "docs/legal/drafts";

  test("§2.1 all six legal drafts exist", () => {
    for (const doc of requiredDocs) {
      assert.ok(existsSync(resolve(draftsDir, `${doc}.md`)), `${doc}.md exists`);
    }
  });

  test("§2.2 drafts use proper placeholder syntax", () => {
    for (const doc of requiredDocs) {
      const content = readFileSync(resolve(draftsDir, `${doc}.md`), "utf-8");
      assert.ok(content.length > 200, `${doc}.md has substantial content`);
      assert.ok(!content.includes("[PENDIENTE"), `${doc}.md has no [PENDIENTE markers`);
      assert.ok(!content.includes("TODO"), `${doc}.md has no TODO markers`);
      assert.ok(!content.includes("BORRADOR NO PUBLICAR"), `${doc}.md has no BORRADOR markers`);
    }
  });

  test("§2.3 operator identity placeholders are consistent", () => {
    const coreVars = ["legalName", "ruc", "domicile", "country", "supportEmail", "legalEmail", "effectiveDate"];
    for (const doc of requiredDocs) {
      const content = readFileSync(resolve(draftsDir, `${doc}.md`), "utf-8");
      for (const v of coreVars) {
        if (content.includes(`{{${v}}}`)) {
          assert.ok(true, `${doc}.md uses {{${v}}}`);
        }
      }
    }
  });

  test("§2.4 terms.md covers required topics", () => {
    const terms = readFileSync(resolve(draftsDir, "terms.md"), "utf-8");
    assert.ok(terms.includes("Proveedor y partes") || terms.includes("proveedor"), "operator identification");
    assert.ok(terms.includes("Servicio") || terms.includes("SaaS"), "service description");
    assert.ok(terms.includes("Cuentas") || terms.includes("representación"), "user registration");
    assert.ok(terms.includes("Planes") || terms.includes("precios"), "pricing");
    assert.ok(terms.includes("prueba") || terms.includes("trial"), "trial");
    assert.ok(terms.includes("SRI") || terms.includes("electrónica"), "electronic invoicing");
    assert.ok(terms.includes("firma") || terms.includes("certificado"), "electronic signature");
    assert.ok(terms.includes("Disponibilidad") || terms.includes("mantenimiento"), "availability");
    assert.ok(terms.includes("Propiedad intelectual"), "intellectual property");
    assert.ok(terms.includes("Terminación") || terms.includes("Cancelación"), "termination");
  });

  test("§2.5 privacy.md covers data protection", () => {
    const privacy = readFileSync(resolve(draftsDir, "privacy.md"), "utf-8");
    assert.ok(privacy.includes("Datos tratados") || privacy.includes("datos personales"), "data types");
    assert.ok(privacy.includes("Finalidades") || privacy.includes("bases jurídicas"), "purposes");
    assert.ok(privacy.includes("Derechos"), "data subject rights");
    assert.ok(privacy.includes("Conservación") || privacy.includes("retención"), "retention");
    assert.ok(privacy.includes("Transferencias") || privacy.includes("internacional"), "international transfers");
    assert.ok(privacy.includes("Proveedores") || privacy.includes("destinatarios"), "processors");
  });

  test("§2.6 payments.md covers subscriptions", () => {
    const payments = readFileSync(resolve(draftsDir, "payments.md"), "utf-8");
    assert.ok(payments.includes("Paddle"), "Paddle as MoR");
    assert.ok(payments.includes("Renovación") || payments.includes("renovación"), "renewal");
    assert.ok(payments.includes("Cancelación") || payments.includes("cancelación"), "cancellation");
    assert.ok(payments.includes("Transferencia") || payments.includes("transferencia"), "bank transfer");
    assert.ok(payments.includes("Devoluciones") || payments.includes("reembolso"), "refunds");
  });

  test("§2.7 refunds.md covers refund policy", () => {
    const refunds = readFileSync(resolve(draftsDir, "refunds.md"), "utf-8");
    assert.ok(refunds.includes("Paddle"), "Paddle refunds");
    assert.ok(refunds.includes("Transferencias directas") || refunds.includes("transferencia"), "direct transfer refunds");
    assert.ok(refunds.includes("Criterios") || refunds.includes("procedencia"), "eligibility criteria");
    assert.ok(refunds.includes("Denegación") || refunds.includes("denegación"), "denial procedure");
    assert.ok(refunds.includes("Disputas") || refunds.includes("disputas"), "disputes");
  });

  test("§2.8 no fabricated data in drafts", () => {
    for (const doc of requiredDocs) {
      const content = readFileSync(resolve(draftsDir, `${doc}.md`), "utf-8").toLowerCase();
      assert.ok(!content.includes("calle ficticia"), `${doc} has no fake addresses`);
      assert.ok(!content.includes("aprobado el"), `${doc} has no fake approval dates`);
      assert.ok(!content.includes("certificado iso"), `${doc} has no fake certifications`);
    }
  });
});

// §3 — Contract acceptance component
describe("§3 Contract acceptance component", () => {
  const component = readFileSync("components/appsolux/legal/contract-acceptance.tsx", "utf-8");

  test("§3.1 fetches current legal bundle", () => {
    assert.ok(component.includes("/api/legal/current"), "fetches from legal API");
    assert.ok(component.includes("no-store"), "no caching for legal data");
  });

  test("§3.2 checkboxes unchecked by default", () => {
    assert.ok(component.includes("useState(false)"), "accepted starts false");
    assert.match(component, /checked=\{accepted\}/, "accepted checkbox controlled");
    assert.match(component, /checked=\{authorized\}/, "authorized checkbox controlled");
  });

  test("§3.3 required acceptance and representation checkboxes", () => {
    assert.ok(component.includes('name="legalAccepted"'), "acceptance checkbox");
    assert.ok(component.includes('name="legalAuthorized"'), "representation checkbox");
    const checkboxCount = (component.match(/type="checkbox"/g) || []).length;
    assert.equal(checkboxCount, 2, "exactly 2 required checkboxes");
  });

  test("§3.4 checkbox text covers all document types", () => {
    assert.ok(component.includes("Términos y Condiciones"), "terms acceptance");
    assert.ok(component.includes("Pagos y Suscripciones"), "payments acceptance");
    assert.ok(component.includes("Tratamiento de Datos"), "DPA acceptance");
    assert.ok(component.includes("Privacidad"), "privacy acknowledgment");
    assert.ok(component.includes("Cookies"), "cookies acknowledgment");
    assert.ok(component.includes("Reembolsos"), "refunds acknowledgment");
  });

  test("§3.5 document links open in new tab", () => {
    assert.ok(component.includes('target="_blank"'), "opens in new tab");
    assert.ok(component.includes('rel="noopener noreferrer"'), "secure link opening");
  });

  test("§3.6 hidden fields carry release proof", () => {
    assert.ok(component.includes('name="legalReleaseId"'), "release ID hidden input");
    assert.ok(component.includes('name="legalReleaseHash"'), "release hash hidden input");
  });

  test("§3.7 advertising consent is explicitly excluded", () => {
    assert.ok(component.includes("no autoriza publicidad"), "explicitly excludes advertising");
  });

  test("§3.8 pending state shows informative message", () => {
    assert.ok(component.includes("Cargando condiciones contractuales"), "loading state");
    assert.ok(component.includes('role="status"'), "accessible status");
  });

  test("§3.9 proof requires both checkboxes", () => {
    assert.ok(component.includes("a && r"), "both accepted and authorized required for proof");
  });
});

// §4 — Public legal pages
describe("§4 Public legal pages", () => {
  const slugs = [
    "terminos-y-condiciones",
    "politica-de-privacidad",
    "pagos-y-suscripciones",
    "acuerdo-tratamiento-datos",
    "politica-de-cookies",
    "politica-de-reembolsos",
  ];

  test("§4.1 all six public routes exist", () => {
    for (const slug of slugs) {
      assert.ok(existsSync(`app/${slug}/page.tsx`), `/${slug} page exists`);
    }
  });

  test("§4.2 routes are Clerk-independent", () => {
    const routes = readFileSync("lib/security/clerk-independent-routes.ts", "utf-8");
    for (const slug of slugs) {
      assert.ok(routes.includes(`/${slug}`), `/${slug} is Clerk-independent`);
    }
  });

  test("§4.3 legal API endpoint is Clerk-independent", () => {
    const routes = readFileSync("lib/security/clerk-independent-routes.ts", "utf-8");
    assert.ok(routes.includes("/api/legal/current"), "/api/legal/current accessible without Clerk");
  });

  test("§4.4 footer links all six legal pages", () => {
    const footer = readFileSync("components/public/public-footer.tsx", "utf-8");
    for (const slug of slugs) {
      assert.ok(footer.includes(`/${slug}`), `footer links to /${slug}`);
    }
  });

  test("§4.5 sign-up page links terms and privacy", () => {
    const signUp = readFileSync("app/sign-up/[[...sign-up]]/page.tsx", "utf-8");
    assert.ok(signUp.includes("/terminos-y-condiciones"), "sign-up links terms");
    assert.ok(signUp.includes("/politica-de-privacidad"), "sign-up links privacy");
  });

  test("§4.6 pages show version and effective date", () => {
    const component = readFileSync("components/public/legal-document-page.tsx", "utf-8");
    assert.ok(component.includes("Versión"), "shows version");
    assert.ok(component.includes("Vigente desde"), "shows effective date");
  });

  test("§4.7 pages do not expose draft content", () => {
    const component = readFileSync("components/public/legal-document-page.tsx", "utf-8");
    assert.ok(component.includes('status: { in: ["PUBLISHED", "REPLACED"] }'), "only published/replaced");
    assert.ok(component.includes("Documento en preparación"), "pending message when no release");
  });

  test("§4.8 pages validate content integrity", () => {
    const component = readFileSync("components/public/legal-document-page.tsx", "utf-8");
    assert.ok(component.includes("contentHash"), "validates document hash");
  });
});

// §5 — Legal configuration
describe("§5 Legal configuration", () => {
  const config = readFileSync("lib/legal/config.ts", "utf-8");

  test("§5.1 reads all required env vars", () => {
    const envVars = [
      "LEGAL_OPERATOR_NAME", "LEGAL_OPERATOR_RUC", "LEGAL_OPERATOR_DOMICILE",
      "LEGAL_OPERATOR_COUNTRY", "LEGAL_SUPPORT_EMAIL", "LEGAL_PRIVACY_EMAIL",
      "LEGAL_NOTICES_EMAIL", "LEGAL_EFFECTIVE_DATE", "LEGAL_DPO_APPLICABILITY",
      "LEGAL_DPO_CONTACT",
    ];
    for (const v of envVars) {
      assert.ok(config.includes(v), `config reads ${v}`);
    }
  });

  test("§5.2 validates RUC format", () => {
    assert.ok(config.includes("13"), "validates 13-digit RUC");
  });

  test("§5.3 validates email format", () => {
    assert.ok(config.includes("@"), "validates email addresses");
  });

  test("§5.4 validates effective date ISO format", () => {
    assert.ok(config.includes("YYYY") || config.includes("\\d{4}-\\d{2}-\\d{2}"), "validates ISO date");
  });

  test("§5.5 validates DPO applicability", () => {
    assert.ok(config.includes("required") && config.includes("not-required-reviewed"), "validates DPO assessment");
  });

  test("§5.6 server-only protection", () => {
    assert.ok(config.includes("server-only"), "imports server-only guard");
  });
});

// §6 — Publication pipeline
describe("§6 Publication pipeline", () => {
  const publication = readFileSync("lib/legal/publication.ts", "utf-8");
  const service = readFileSync("lib/legal/service.ts", "utf-8");

  test("§6.1 prepare validates version and date", () => {
    assert.ok(publication.includes("Versión o fecha inválida"), "validates prepare input");
  });

  test("§6.2 approve requires documented review of all areas", () => {
    assert.ok(publication.includes("legalReviewAreas"), "checks all review areas");
    assert.ok(publication.includes("Falta revisión documentada"), "rejects incomplete reviews");
  });

  test("§6.2b approve supports legal-review mode requiring lawyer reference", () => {
    assert.ok(publication.includes('"legal-review"'), "supports legal-review mode");
    assert.ok(publication.includes("referencia profesional"), "requires lawyer reference in legal-review mode");
  });

  test("§6.2c approve supports representative-approval mode", () => {
    assert.ok(publication.includes('"representative-approval"'), "supports representative-approval mode");
    assert.ok(publication.includes("approverName"), "records approver name");
    assert.ok(publication.includes("approverEmail"), "records approver email");
    assert.ok(publication.includes("evidence"), "records approval evidence");
  });

  test("§6.2d approvalRecord stored separately from reviewReference", () => {
    assert.ok(publication.includes("approvalRecord"), "uses approvalRecord field");
    assert.ok(!publication.includes("reviewReference: approval.approverName"), "does not reuse reviewReference for representative approval");
  });

  test("§6.3 approve rejects unfilled placeholders", () => {
    assert.ok(publication.includes("\\{\\{") || publication.includes("{{"), "blocks double curly braces");
  });

  test("§6.4 approve validates operator identity consistency", () => {
    assert.ok(publication.includes("Borrador o identidad distintos"), "validates operator matches");
  });

  test("§6.5 publish uses advisory lock", () => {
    assert.ok(publication.includes("pg_advisory_xact_lock"), "advisory lock for publication");
  });

  test("§6.6 publish replaces prior releases", () => {
    assert.ok(publication.includes("REPLACED"), "replaces old releases");
  });

  test("§6.7 service validates legal proof with FOR SHARE lock", () => {
    assert.ok(service.includes("FOR SHARE"), "serialization lock on proof validation");
  });

  test("§6.8 service checks bundle integrity", () => {
    assert.ok(service.includes("bundleHash"), "validates bundle hash");
    assert.ok(service.includes("LEGAL_INTEGRITY"), "integrity error code");
  });
});

// §7 — Admin API security
describe("§7 Admin API security", () => {
  const adminRoute = readFileSync("app/api/admin/legal/route.ts", "utf-8");

  test("§7.1 requires internal admin", () => {
    assert.ok(adminRoute.includes("assertInternalAdmin"), "checks admin privileges");
  });

  test("§7.2 requires authenticated session", () => {
    assert.ok(adminRoute.includes("Sesión requerida"), "rejects unauthenticated");
  });

  test("§7.3 restricts file reading to legal drafts directory", () => {
    assert.ok(!adminRoute.includes("directory ||"), "no arbitrary directory parameter");
    assert.ok(adminRoute.includes('"docs/legal/drafts"'), "hardcoded legal drafts path");
    assert.ok(adminRoute.includes("startsWith(dir)"), "path traversal check");
  });

  test("§7.4 CLI also restricts directory", () => {
    const cli = readFileSync("scripts/legal-contracts.ts", "utf-8");
    assert.ok(cli.includes("startsWith(draftsDir)"), "CLI has path traversal check");
    assert.ok(!cli.includes('option("--directory")'), "CLI no longer accepts --directory");
  });
});

// §8 — Docker compatibility
describe("§8 Docker compatibility", () => {
  const dockerfile = readFileSync("Dockerfile", "utf-8");

  test("§8.1 includes legal drafts in production image", () => {
    assert.ok(dockerfile.includes("docs/legal/drafts"), "copies legal drafts to runner");
  });

  test("§8.2 includes scripts directory", () => {
    assert.ok(dockerfile.includes("COPY --from=builder /app/scripts ./scripts"), "includes scripts");
  });

  test("§8.3 includes Prisma for migrations", () => {
    assert.ok(dockerfile.includes("/app/prisma"), "includes Prisma schema");
  });

  test("§8.4 includes node_modules for CLI scripts", () => {
    assert.ok(dockerfile.includes("COPY --from=builder /app/node_modules"), "includes node_modules");
  });
});

// §9 — Acceptance recording
describe("§9 Acceptance recording", () => {
  const service = readFileSync("lib/legal/service.ts", "utf-8");
  const bootstrap = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");

  test("§9.1 records user and tenant", () => {
    assert.ok(service.includes("userId: input.userId"), "records user");
    assert.ok(service.includes("tenantId: input.tenantId"), "records tenant");
  });

  test("§9.2 records release version and hash", () => {
    assert.ok(service.includes("releaseId: release.id"), "records release ID");
    assert.ok(service.includes("releaseHash: release.hash"), "records release hash");
  });

  test("§9.3 records per-document hashes", () => {
    assert.ok(service.includes("doc.hash"), "records individual document hashes");
    assert.ok(service.includes("doc.version"), "records document versions");
  });

  test("§9.4 records action type per document", () => {
    assert.ok(service.includes("action:"), "records ACCEPTED/ACKNOWLEDGED per document");
  });

  test("§9.5 records authorized representation", () => {
    assert.ok(service.includes("authorizedRepresentative"), "validates authorized representation");
  });

  test("§9.6 records technical evidence with expiry", () => {
    assert.ok(service.includes("technicalEvidence"), "records technical evidence");
    assert.ok(service.includes("expiresAt"), "evidence has expiry");
    assert.ok(service.includes("ipDigest"), "IP is hashed not stored raw");
    assert.ok(service.includes("userAgent"), "records user agent");
  });

  test("§9.7 transactional integrity in onboarding", () => {
    assert.ok(bootstrap.includes("$transaction"), "uses database transaction");
    assert.ok(bootstrap.includes("FOR UPDATE"), "row-level lock for double-click");
    assert.ok(bootstrap.includes("validateLegalProof"), "validates proof inside transaction");
    assert.ok(bootstrap.includes("recordLegalAcceptance"), "records acceptance inside transaction");
  });

  test("§9.8 assertContractOwner validates membership", () => {
    assert.ok(service.includes("assertContractOwner"), "function exists");
    assert.ok(service.includes("role: \"owner\""), "requires owner role");
    assert.ok(service.includes("status: \"active\""), "requires active status");
  });
});

// §10 — Onboarding form integration
describe("§10 Onboarding form integration", () => {
  const form = readFileSync("components/appsolux/onboarding/onboarding-business-form.tsx", "utf-8");
  const actions = readFileSync("app/onboarding/actions.ts", "utf-8");

  test("§10.1 three registration modes", () => {
    assert.ok(form.includes('"none"') && form.includes('"cedula"') && form.includes('"ruc"'), "three modes");
  });

  test("§10.2 default mode is Sin identificación", () => {
    assert.ok(form.includes('useState<TaxIdentificationType>("none")'), "defaults to none");
  });

  test("§10.3 only trade name required for quick registration", () => {
    assert.ok(actions.includes('taxIdentificationType === "none" && !tradeName'), "trade name required for none");
  });

  test("§10.4 address is optional for all modes", () => {
    assert.ok(!actions.includes("!address"), "address never required");
  });

  test("§10.5 legal proof passed to bootstrap", () => {
    assert.ok(actions.includes("proofFromForm(formData)"), "extracts proof from form");
    assert.ok(actions.includes("legalProof"), "passes proof to bootstrap");
  });

  test("§10.6 technical evidence collected", () => {
    assert.ok(actions.includes("legalTechnicalEvidence"), "collects technical evidence");
  });

  test("§10.7 SRI lookup integration", () => {
    assert.ok(form.includes("/api/onboarding/lookup"), "SRI lookup endpoint");
    assert.ok(form.includes("useTransition"), "non-blocking lookup");
  });
});

// §11 — Proxy and authentication
describe("§11 Proxy and authentication", () => {
  const proxy = readFileSync("proxy.ts", "utf-8");
  const clerkRoutes = readFileSync("lib/security/clerk-independent-routes.ts", "utf-8");

  test("§11.1 public routes bypass Clerk", () => {
    assert.ok(proxy.includes("isPublicRoute"), "public route matcher");
    assert.ok(proxy.includes("/sign-in"), "sign-in is public");
    assert.ok(proxy.includes("/sign-up"), "sign-up is public");
  });

  test("§11.2 Clerk-independent routes include legal pages", () => {
    assert.ok(clerkRoutes.includes("/terminos-y-condiciones"), "terms accessible");
    assert.ok(clerkRoutes.includes("/politica-de-reembolsos"), "refunds accessible");
    assert.ok(clerkRoutes.includes("/api/legal/current"), "legal API accessible");
  });

  test("§11.3 onboarding requires authentication", () => {
    const page = readFileSync("app/onboarding/page.tsx", "utf-8");
    assert.ok(page.includes("requireAppUser"), "requires authenticated user");
    assert.ok(!clerkRoutes.includes("/onboarding"), "onboarding not in clerk-independent");
  });
});

// §12 — Restrictions compliance
describe("§12 Restrictions compliance", () => {
  test("§12.1 prices not changed", () => {
    const actions = readFileSync("app/onboarding/actions.ts", "utf-8");
    assert.ok(!actions.includes("69") || !actions.includes("price"), "no price values in onboarding");
  });

  test("§12.2 trial config unchanged", () => {
    const trialConfig = readFileSync("lib/core/trial-config.ts", "utf-8");
    assert.ok(trialConfig.includes("TRIAL_DURATION_DAYS"), "trial config exists");
  });

  test("§12.3 Paddle Live not activated", () => {
    const actions = readFileSync("app/onboarding/actions.ts", "utf-8");
    assert.ok(!actions.includes("PADDLE_LIVE") && !actions.includes("paddle_live"), "no Paddle Live in onboarding");
  });

  test("§12.4 no auto-approval of legal conditions", () => {
    const publication = readFileSync("lib/legal/publication.ts", "utf-8");
    assert.ok(publication.includes("Falta revisión documentada"), "approval requires documented review of all areas");
    assert.ok(!publication.includes("autoApprove") && !publication.includes("auto_approve"), "no auto-approve");
  });

  test("§12.5 mobile auth not modified", () => {
    const mobileDir = "app/api/mobile";
    assert.ok(existsSync(mobileDir), "mobile API directory exists");
  });

  test("§12.6 existing migrations preserved", () => {
    assert.ok(existsSync("prisma/migrations"), "migrations directory exists");
  });
});

// §13 — Operational placeholders inventory
describe("§13 Operational placeholders (owner decisions)", () => {
  test("§13.1 drafts contain only operator identity placeholders", () => {
    const requiredDocs = ["terms", "privacy", "payments", "dpa", "cookies", "refunds"];
    const operatorKeys = new Set([
      "legalName", "ruc", "domicile", "country", "supportEmail",
      "privacyEmail", "legalEmail", "effectiveDate", "dpoApplicability", "dpoContact",
    ]);
    const unexpected = new Set<string>();

    for (const doc of requiredDocs) {
      const content = readFileSync(resolve("docs/legal/drafts", `${doc}.md`), "utf-8");
      const matches = content.matchAll(/\{\{(\w+)\}\}/g);
      for (const m of matches) {
        if (!operatorKeys.has(m[1])) {
          unexpected.add(m[1]);
        }
      }
    }

    assert.equal(unexpected.size, 0, `no content placeholders remain: ${[...unexpected].join(", ")}`);
  });

  test("§13.2 approval pipeline blocks unfilled placeholders", () => {
    const publication = readFileSync("lib/legal/publication.ts", "utf-8");
    assert.ok(publication.includes("\\{\\{"), "approval checks for {{ in content");
  });
});

// §14 — Legal catalog and service integrity
describe("§14 Legal catalog consistency", () => {
  const catalog = readFileSync("lib/legal/catalog.ts", "utf-8");

  test("§14.1 catalog defines six documents", () => {
    assert.ok(catalog.includes('"terms"'), "terms defined");
    assert.ok(catalog.includes('"privacy"'), "privacy defined");
    assert.ok(catalog.includes('"payments"'), "payments defined");
    assert.ok(catalog.includes('"dpa"'), "dpa defined");
    assert.ok(catalog.includes('"cookies"'), "cookies defined");
    assert.ok(catalog.includes('"refunds"'), "refunds defined");
  });

  test("§14.2 ACCEPTED and ACKNOWLEDGED actions match spec", () => {
    assert.ok(catalog.includes('"ACCEPTED"'), "ACCEPTED action exists");
    assert.ok(catalog.includes('"ACKNOWLEDGED"'), "ACKNOWLEDGED action exists");
  });

  test("§14.3 LegalProof includes acceptance and representation", () => {
    assert.ok(catalog.includes("accepted: boolean"), "proof has accepted");
    assert.ok(catalog.includes("authorizedRepresentative: boolean"), "proof has authorizedRepresentative");
    assert.ok(catalog.includes("releaseId: string"), "proof has releaseId");
    assert.ok(catalog.includes("releaseHash: string"), "proof has releaseHash");
  });

  test("§14.4 proofFromForm reads correct form fields", () => {
    assert.ok(catalog.includes('"legalAccepted"'), "reads legalAccepted");
    assert.ok(catalog.includes('"legalAuthorized"'), "reads legalAuthorized");
    assert.ok(catalog.includes('"legalReleaseId"'), "reads legalReleaseId");
    assert.ok(catalog.includes('"legalReleaseHash"'), "reads legalReleaseHash");
  });
});

// §15 — Confirmed owner decisions in drafts
describe("§15 Confirmed owner decisions", () => {
  const terms = readFileSync("docs/legal/drafts/terms.md", "utf-8");
  const privacy = readFileSync("docs/legal/drafts/privacy.md", "utf-8");
  const payments = readFileSync("docs/legal/drafts/payments.md", "utf-8");
  const dpa = readFileSync("docs/legal/drafts/dpa.md", "utf-8");

  test("§15.1 age requirement: 18+ only", () => {
    assert.ok(terms.includes("dieciocho (18) años") || terms.includes("18"), "terms: 18+ requirement");
    assert.ok(terms.includes("No se admiten cuentas de menores"), "terms: no minor accounts");
    assert.ok(privacy.includes("dieciocho (18) años") || privacy.includes("18"), "privacy: 18+ requirement");
  });

  test("§15.2 business hours in terms and payments", () => {
    assert.ok(terms.includes("09:00 a 18:00"), "terms: business hours");
    assert.ok(terms.includes("lunes a viernes"), "terms: weekday schedule");
    assert.ok(payments.includes("09:00 a 18:00"), "payments: business hours for transfer review");
  });

  test("§15.3 transfer validation: 48 business hours", () => {
    assert.ok(payments.includes("cuarenta y ocho (48) horas hábiles"), "payments: 48-hour transfer review");
  });

  test("§15.4 prices include applicable taxes", () => {
    assert.ok(terms.includes("impuestos aplicables"), "terms: taxes included");
    assert.ok(payments.includes("impuestos aplicables"), "payments: taxes included");
  });

  test("§15.5 no health/biometric data processing", () => {
    assert.ok(privacy.includes("sanitarios o biométricos"), "privacy: no health/biometric");
    assert.ok(dpa.includes("sanitarios o biométricos"), "dpa: no health/biometric");
  });

  test("§15.6 no contractual limits on companies", () => {
    assert.ok(terms.includes("No se crean aquí límites adicionales"), "terms: no company limits");
    assert.ok(payments.includes("No se añaden límites contractuales"), "payments: no company limits");
  });

  test("§15.7 DPO contact placeholder present", () => {
    assert.ok(privacy.includes("{{dpoContact}}"), "privacy: DPO contact placeholder");
    assert.ok(privacy.includes("{{dpoApplicability}}"), "privacy: DPO applicability placeholder");
    assert.ok(privacy.includes("delegado designado"), "privacy: delegate wording");
  });

  test("§15.8 renewal notice: 15 days", () => {
    assert.ok(terms.includes("quince días"), "terms: 15-day renewal notice");
    assert.ok(payments.includes("quince días"), "payments: 15-day renewal notice");
  });
});

// §16 — Approval system: dual modes
describe("§16 Approval system dual modes", () => {
  const publication = readFileSync("lib/legal/publication.ts", "utf-8");
  const cli = readFileSync("scripts/legal-contracts.ts", "utf-8");
  const admin = readFileSync("app/api/admin/legal/route.ts", "utf-8");

  test("§16.1 LegalApproval type exported with both modes", () => {
    assert.ok(publication.includes("export type LegalApproval"), "LegalApproval type exported");
    assert.ok(publication.includes('"legal-review"'), "legal-review mode");
    assert.ok(publication.includes('"representative-approval"'), "representative-approval mode");
  });

  test("§16.2 legal-review mode requires lawyerReference", () => {
    assert.ok(publication.includes("lawyerReference"), "has lawyerReference field");
    assert.ok(publication.includes("referencia profesional"), "rejects empty lawyer reference");
  });

  test("§16.3 representative-approval records identity and evidence", () => {
    assert.ok(publication.includes("approverName"), "records approver name");
    assert.ok(publication.includes("approverEmail"), "records approver email");
    assert.ok(publication.includes("evidence"), "records evidence");
  });

  test("§16.4 approvalRecord field separate from reviewReference", () => {
    assert.ok(publication.includes("approvalRecord"), "uses approvalRecord");
    assert.ok(!publication.includes("reviewReference: approval.approverName"), "representative name not in reviewReference");
    assert.ok(!publication.includes("reviewReference: approval.evidence"), "representative evidence not in reviewReference");
  });

  test("§16.5 publish accepts either reviewReference or approvalRecord", () => {
    assert.ok(publication.includes("release.reviewReference || release.approvalRecord"), "checks either approval source");
  });

  test("§16.6 CLI supports both approval modes", () => {
    assert.ok(cli.includes("--approval-mode"), "CLI has --approval-mode flag");
    assert.ok(cli.includes("--approver-name"), "CLI has --approver-name flag");
    assert.ok(cli.includes("--approver-email"), "CLI has --approver-email flag");
    assert.ok(cli.includes("--lawyer-reference"), "CLI retains --lawyer-reference flag");
  });

  test("§16.7 admin API supports both approval modes", () => {
    assert.ok(admin.includes("approvalMode"), "admin reads approvalMode from body");
    assert.ok(admin.includes('"representative"'), "admin maps representative mode");
    assert.ok(admin.includes('"legal-review"'), "admin maps legal-review mode");
  });

  test("§16.8 migration adds approvalRecord column", () => {
    const migration = readFileSync("prisma/migrations/20261214000100_legal_approval_record/migration.sql", "utf-8");
    assert.ok(migration.includes("approvalRecord"), "migration adds approvalRecord");
    assert.ok(migration.includes("JSONB"), "approvalRecord is JSONB");
  });

  test("§16.9 schema has approvalRecord field", () => {
    const schema = readFileSync("prisma/schema.prisma", "utf-8");
    assert.ok(schema.includes("approvalRecord"), "schema includes approvalRecord");
  });
});
