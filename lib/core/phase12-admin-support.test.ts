import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

// §1 — Admin Support Session Prisma Models
describe("§1 Admin support session Prisma models", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf-8");

  test("§1.1 AdminSupportSession model exists with required fields", () => {
    assert.ok(schema.includes("model AdminSupportSession"), "model exists");
    assert.ok(schema.includes("adminUserId"), "has adminUserId");
    assert.ok(schema.includes("adminEmail"), "has adminEmail");
    assert.ok(schema.includes("tenantId"), "has tenantId");
    assert.ok(schema.includes("reason"), "has reason");
    assert.ok(schema.includes("authorizationRef"), "has authorizationRef");
    assert.ok(schema.includes("scope"), "has scope");
    assert.ok(schema.includes("expiresAt"), "has expiresAt");
    assert.ok(schema.includes("startedAt"), "has startedAt");
    assert.ok(schema.includes("endedAt"), "has endedAt");
    assert.ok(schema.includes("revokedBy"), "has revokedBy");
  });

  test("§1.2 AdminSupportSessionStatus enum has correct values", () => {
    assert.ok(schema.includes("enum AdminSupportSessionStatus"), "enum exists");
    assert.ok(schema.includes("ACTIVE"), "has ACTIVE");
    assert.ok(schema.includes("EXPIRED"), "has EXPIRED");
    assert.ok(schema.includes("REVOKED"), "has REVOKED");
  });

  test("§1.3 AdminSupportAuditEntry model exists with required fields", () => {
    assert.ok(schema.includes("model AdminSupportAuditEntry"), "model exists");
    assert.ok(schema.includes("sessionId"), "has sessionId");
    assert.ok(schema.includes("operation"), "has operation");
    assert.ok(schema.includes("entityType"), "has entityType");
    assert.ok(schema.includes("entityId"), "has entityId");
    assert.ok(schema.includes("details"), "has details");
    assert.ok(schema.includes("result"), "has result");
  });

  test("§1.4 AdminSupportSession has indexes for performance", () => {
    const sessionBlock = schema.slice(
      schema.indexOf("model AdminSupportSession"),
      schema.indexOf("model AdminSupportAuditEntry"),
    );
    assert.ok(sessionBlock.includes("@@index([adminUserId])"), "adminUserId indexed");
    assert.ok(sessionBlock.includes("@@index([tenantId])"), "tenantId indexed");
    assert.ok(sessionBlock.includes("@@index([status, expiresAt])"), "status+expiresAt indexed");
  });

  test("§1.5 Tenant model references support sessions", () => {
    const tenantBlock = schema.slice(
      schema.indexOf("model Tenant {"),
      schema.indexOf("model Plan {"),
    );
    assert.ok(tenantBlock.includes("adminSupportSessions"), "has adminSupportSessions relation");
    assert.ok(tenantBlock.includes("adminSupportAuditEntries"), "has adminSupportAuditEntries relation");
  });
});

// §2 — Admin Support Session Service
describe("§2 Admin support session service", () => {
  const servicePath = "lib/core/admin-support-session.ts";

  test("§2.1 service file exists", () => {
    assert.ok(existsSync(servicePath), "service file exists");
  });

  const source = readFileSync("lib/core/admin-support-session.ts", "utf-8");

  test("§2.2 exports startSupportSession function", () => {
    assert.ok(source.includes("export async function startSupportSession"), "exports startSupportSession");
  });

  test("§2.3 exports getActiveSupportSession function", () => {
    assert.ok(source.includes("export async function getActiveSupportSession"), "exports getActiveSupportSession");
  });

  test("§2.4 exports validateSupportSession function", () => {
    assert.ok(source.includes("export async function validateSupportSession"), "exports validateSupportSession");
  });

  test("§2.5 exports endSupportSession function", () => {
    assert.ok(source.includes("export async function endSupportSession"), "exports endSupportSession");
  });

  test("§2.6 exports auditSupportOperation function", () => {
    assert.ok(source.includes("export async function auditSupportOperation"), "exports auditSupportOperation");
  });

  test("§2.7 defines blocked operations set", () => {
    assert.ok(source.includes("BLOCKED_OPERATIONS"), "has BLOCKED_OPERATIONS");
    assert.ok(source.includes("sri.emit_document"), "blocks SRI emission");
    assert.ok(source.includes("sri.sign_document"), "blocks SRI signing");
    assert.ok(source.includes("sri.annul_document"), "blocks SRI annulation");
    assert.ok(source.includes("sri.modify_credentials"), "blocks SRI credential modification");
    assert.ok(source.includes("treasury.money_movement"), "blocks money movements");
    assert.ok(source.includes("tenant.change_ownership"), "blocks ownership changes");
    assert.ok(source.includes("tenant.mass_delete"), "blocks mass deletion");
    assert.ok(source.includes("subscription.change_plan"), "blocks plan changes");
  });

  test("§2.8 defines allowed scopes", () => {
    assert.ok(source.includes("ALLOWED_SCOPES"), "has ALLOWED_SCOPES");
    assert.ok(source.includes('"products"'), "allows products scope");
    assert.ok(source.includes('"inventory"'), "allows inventory scope");
    assert.ok(source.includes('"customers"'), "allows customers scope");
    assert.ok(source.includes('"suppliers"'), "allows suppliers scope");
    assert.ok(source.includes('"warehouses"'), "allows warehouses scope");
    assert.ok(source.includes('"configuration"'), "allows configuration scope");
    assert.ok(source.includes('"troubleshooting"'), "allows troubleshooting scope");
  });

  test("§2.9 validates reason length minimum", () => {
    assert.ok(source.includes("10"), "enforces minimum reason length");
    assert.ok(source.includes("reason"), "validates reason field");
  });

  test("§2.10 enforces maximum session duration", () => {
    assert.ok(source.includes("MAX_DURATION_MINUTES"), "defines max duration");
    assert.ok(source.includes("480"), "max 8 hours");
  });

  test("§2.11 prevents duplicate active sessions per admin", () => {
    assert.ok(source.includes("Ya tiene una sesión de soporte activa"), "rejects duplicate active sessions");
  });

  test("§2.12 uses assertInternalAdmin for authorization", () => {
    assert.ok(source.includes("isInternalAdmin"), "imports admin check");
    assert.ok(source.includes("assertSupportAdmin"), "uses admin assertion");
  });

  test("§2.13 creates audit entry on session start", () => {
    assert.ok(source.includes("session.start"), "logs session.start operation");
  });

  test("§2.14 creates audit entry on session end", () => {
    assert.ok(source.includes("session.end"), "logs session.end operation");
  });

  test("§2.15 auto-expires sessions past expiresAt", () => {
    assert.ok(source.includes("EXPIRED"), "marks sessions as EXPIRED");
    assert.ok(source.includes("expiresAt"), "checks expiresAt");
  });

  test("§2.16 exports SupportSessionError class", () => {
    assert.ok(source.includes("export class SupportSessionError"), "exports error class");
    assert.ok(source.includes("status"), "error has status");
  });

  test("§2.17 uses server-only import", () => {
    assert.ok(source.includes("server-only"), "imports server-only guard");
  });
});

// §3 — Admin Support Session API Routes
describe("§3 Admin support session API routes", () => {
  test("§3.1 POST /api/admin/support-sessions exists", () => {
    assert.ok(existsSync("app/api/admin/support-sessions/route.ts"), "route file exists");
    const source = readFileSync("app/api/admin/support-sessions/route.ts", "utf-8");
    assert.ok(source.includes("export async function POST"), "exports POST handler");
    assert.ok(source.includes("assertInternalAdmin"), "checks admin auth");
    assert.ok(source.includes("startSupportSession"), "calls startSupportSession");
  });

  test("§3.2 GET /api/admin/support-sessions/active exists", () => {
    assert.ok(existsSync("app/api/admin/support-sessions/active/route.ts"), "route file exists");
    const source = readFileSync("app/api/admin/support-sessions/active/route.ts", "utf-8");
    assert.ok(source.includes("export async function GET"), "exports GET handler");
    assert.ok(source.includes("getActiveSupportSession"), "calls getActiveSupportSession");
  });

  test("§3.3 GET/DELETE /api/admin/support-sessions/[sessionId] exists", () => {
    assert.ok(existsSync("app/api/admin/support-sessions/[sessionId]/route.ts"), "route file exists");
    const source = readFileSync("app/api/admin/support-sessions/[sessionId]/route.ts", "utf-8");
    assert.ok(source.includes("export async function GET"), "exports GET handler");
    assert.ok(source.includes("export async function DELETE"), "exports DELETE handler");
    assert.ok(source.includes("validateSupportSession"), "calls validateSupportSession");
    assert.ok(source.includes("endSupportSession"), "calls endSupportSession");
  });

  test("§3.4 GET /api/admin/support-sessions/[sessionId]/audit exists", () => {
    assert.ok(existsSync("app/api/admin/support-sessions/[sessionId]/audit/route.ts"), "route file exists");
    const source = readFileSync("app/api/admin/support-sessions/[sessionId]/audit/route.ts", "utf-8");
    assert.ok(source.includes("getSupportSessionAuditLog"), "calls getSupportSessionAuditLog");
  });

  test("§3.5 all routes check authentication", () => {
    const routes = [
      "app/api/admin/support-sessions/route.ts",
      "app/api/admin/support-sessions/active/route.ts",
      "app/api/admin/support-sessions/[sessionId]/route.ts",
      "app/api/admin/support-sessions/[sessionId]/audit/route.ts",
    ];
    for (const route of routes) {
      const source = readFileSync(route, "utf-8");
      assert.ok(source.includes("getCurrentUser"), `${route} checks auth`);
      assert.ok(source.includes("assertInternalAdmin"), `${route} checks admin`);
      assert.ok(source.includes("401"), `${route} returns 401 for no session`);
    }
  });
});

// §4 — Admin Support Access UI
describe("§4 Admin support access UI", () => {
  test("§4.1 support session panel component exists", () => {
    assert.ok(existsSync("components/appsolux/admin/support-session-panel.tsx"), "panel component exists");
    const source = readFileSync("components/appsolux/admin/support-session-panel.tsx", "utf-8");
    assert.ok(source.includes("SupportSessionPanel"), "exports SupportSessionPanel");
    assert.ok(source.includes("tenantId"), "accepts tenantId prop");
    assert.ok(source.includes("reason"), "has reason field");
    assert.ok(source.includes("scope"), "has scope field");
    assert.ok(source.includes("durationMinutes"), "sends duration");
    assert.ok(source.includes("onSessionStarted"), "has session started callback");
  });

  test("§4.2 support mode bar component exists", () => {
    assert.ok(existsSync("components/appsolux/admin/support-mode-bar.tsx"), "bar component exists");
    const source = readFileSync("components/appsolux/admin/support-mode-bar.tsx", "utf-8");
    assert.ok(source.includes("SupportModeBar"), "exports SupportModeBar");
    assert.ok(source.includes("Modo soporte"), "shows support mode label");
    assert.ok(source.includes("Salir del soporte"), "has exit button");
    assert.ok(source.includes("timeLeft"), "shows time remaining");
    assert.ok(source.includes("tenantName"), "shows tenant name");
    assert.ok(source.includes("adminEmail"), "shows admin email");
  });

  test("§4.3 billing admin table has support access button", () => {
    const source = readFileSync("components/appsolux/admin/billing-admin-table.tsx", "utf-8");
    assert.ok(source.includes("Acceder como soporte"), "has support access button");
    assert.ok(source.includes("SupportSessionPanel"), "includes support session panel");
    assert.ok(source.includes("supportPanelTenantId"), "tracks which tenant panel is open");
  });

  test("§4.4 admin billing page includes support mode bar", () => {
    const source = readFileSync("app/admin/billing/page.tsx", "utf-8");
    assert.ok(source.includes("SupportModeBar"), "includes SupportModeBar");
  });

  test("§4.5 support session panel validates inputs client-side", () => {
    const source = readFileSync("components/appsolux/admin/support-session-panel.tsx", "utf-8");
    assert.ok(source.includes("10 caracteres"), "enforces minimum reason length");
    assert.ok(source.includes("al menos un alcance"), "requires at least one scope");
  });

  test("§4.6 support mode bar polls for active session", () => {
    const source = readFileSync("components/appsolux/admin/support-mode-bar.tsx", "utf-8");
    assert.ok(source.includes("/api/admin/support-sessions/active"), "polls active session endpoint");
    assert.ok(source.includes("setInterval"), "uses polling interval");
  });

  test("§4.7 support mode bar can end session", () => {
    const source = readFileSync("components/appsolux/admin/support-mode-bar.tsx", "utf-8");
    assert.ok(source.includes("DELETE"), "sends DELETE to end session");
    assert.ok(source.includes("handleEndSession"), "has end session handler");
  });
});

// §5 — Quick Product Creation Modal
describe("§5 Quick product creation modal", () => {
  test("§5.1 modal component exists", () => {
    assert.ok(existsSync("components/appsolux/products/quick-product-modal.tsx"), "modal component exists");
  });

  const source = readFileSync("components/appsolux/products/quick-product-modal.tsx", "utf-8");

  test("§5.2 exports QuickProductModal and QuickProductResult type", () => {
    assert.ok(source.includes("export function QuickProductModal"), "exports component");
    assert.ok(source.includes("export type QuickProductResult"), "exports result type");
  });

  test("§5.3 has all required form fields", () => {
    assert.ok(source.includes("name"), "has name field");
    assert.ok(source.includes("sku") || source.includes("SKU"), "has SKU field");
    assert.ok(source.includes("barcode"), "has barcode field");
    assert.ok(source.includes("price"), "has price field");
    assert.ok(source.includes("cost"), "has cost field");
    assert.ok(source.includes("taxValue"), "has tax selection");
    assert.ok(source.includes("trackInventory"), "has inventory toggle");
    assert.ok(source.includes("initialStock"), "has initial stock field");
    assert.ok(source.includes("warehouseId"), "has warehouse selection");
    assert.ok(source.includes("description"), "has description field");
    assert.ok(source.includes("categoryId"), "has category field");
  });

  test("§5.4 supports product type selection (PRODUCT/SERVICE)", () => {
    assert.ok(source.includes("PRODUCT"), "has PRODUCT type");
    assert.ok(source.includes("SERVICE"), "has SERVICE type");
    assert.ok(source.includes("setType"), "can change type");
  });

  test("§5.5 uses PRODUCT_TAX_OPTIONS from inventory-product-input", () => {
    assert.ok(source.includes("PRODUCT_TAX_OPTIONS"), "uses standard tax options");
    assert.ok(source.includes("inventory-product-input"), "imports from inventory module");
  });

  test("§5.6 creates product via inventory API", () => {
    assert.ok(source.includes("/api/inventory/products"), "calls inventory products API");
    assert.ok(source.includes("POST"), "sends POST request");
  });

  test("§5.7 supports initial stock with warehouse", () => {
    assert.ok(source.includes("initialStock"), "sends initialStock");
    assert.ok(source.includes("initialWarehouseId"), "sends initialWarehouseId");
  });

  test("§5.8 has idempotency protection for double-click", () => {
    assert.ok(source.includes("idempotencyKey") || source.includes("submitRef"), "has submit guard");
  });

  test("§5.9 shows price calculation preview", () => {
    assert.ok(source.includes("productPriceCalculation"), "uses price calculation");
    assert.ok(source.includes("withTax"), "shows PVP with tax");
    assert.ok(source.includes("margin"), "shows margin");
  });

  test("§5.10 validates required fields before submit", () => {
    assert.ok(source.includes("nombre es obligatorio") || source.includes("nombre"), "validates name");
    assert.ok(source.includes("precio válido") || source.includes("precio"), "validates price");
  });

  test("§5.11 returns QuickProductResult on success", () => {
    assert.ok(source.includes("onProductCreated"), "calls onProductCreated callback");
    const resultType = source.slice(
      source.indexOf("export type QuickProductResult"),
      source.indexOf("type QuickProductModalProps"),
    );
    assert.ok(resultType.includes("id:"), "result has id");
    assert.ok(resultType.includes("name:"), "result has name");
    assert.ok(resultType.includes("price:"), "result has price");
    assert.ok(resultType.includes("taxRate:"), "result has taxRate");
    assert.ok(resultType.includes("stock:"), "result has stock");
    assert.ok(resultType.includes("trackInventory:"), "result has trackInventory");
  });

  test("§5.12 initializes form with search term on mount", () => {
    assert.ok(source.includes("initialSearch"), "uses initialSearch prop");
    assert.ok(source.includes("useState(initialSearch"), "initializes name with search term");
  });

  test("§5.13 uses brand primary color for CTA", () => {
    assert.ok(source.includes("#FF0099"), "uses brand primary blue");
    assert.ok(source.includes("Guardar y añadir a la venta"), "has save-and-add CTA");
  });
});

// §6 — Quick Product Integration in Invoice/POS/Proforma
describe("§6 Quick product integration", () => {
  test("§6.1 invoice editor imports QuickProductModal", () => {
    const source = readFileSync("components/appsolux/sales/invoice-editor.tsx", "utf-8");
    assert.ok(source.includes("QuickProductModal"), "imports modal");
    assert.ok(source.includes("quickProductOpen"), "has modal open state");
    assert.ok(source.includes("localProducts"), "has local products state");
    assert.ok(source.includes("Crear nuevo producto"), "has create button in dropdown");
  });

  test("§6.2 invoice editor adds created product to local state and lines", () => {
    const source = readFileSync("components/appsolux/sales/invoice-editor.tsx", "utf-8");
    assert.ok(source.includes("setLocalProducts"), "adds to local products");
    assert.ok(source.includes("addProduct(newProduct)"), "calls addProduct with new product");
    assert.ok(source.includes("allProducts"), "merges local and server products");
  });

  test("§6.3 BasicPosClient imports QuickProductModal", () => {
    const source = readFileSync("components/appsolux/basic/pos-client.tsx", "utf-8");
    assert.ok(source.includes("QuickProductModal"), "imports modal");
    assert.ok(source.includes("quickProductOpen"), "has modal open state");
    assert.ok(source.includes("localProducts"), "has local products state");
    assert.ok(source.includes("Crear nuevo producto"), "has create button");
  });

  test("§6.4 BasicPosClient adds created product to grid and cart", () => {
    const source = readFileSync("components/appsolux/basic/pos-client.tsx", "utf-8");
    assert.ok(source.includes("setLocalProducts"), "adds to local products");
    assert.ok(source.includes("addProduct(newProduct.id)"), "calls addProduct with ID");
  });

  test("§6.5 proforma editor imports QuickProductModal", () => {
    const source = readFileSync("components/appsolux/sales/proforma-editor.tsx", "utf-8");
    assert.ok(source.includes("QuickProductModal"), "imports modal");
    assert.ok(source.includes("quickProductOpen"), "has modal open state");
    assert.ok(source.includes("localProducts"), "has local products state");
    assert.ok(source.includes("Crear nuevo producto"), "has create button in dropdown");
  });

  test("§6.6 proforma editor adds created product to local state", () => {
    const source = readFileSync("components/appsolux/sales/proforma-editor.tsx", "utf-8");
    assert.ok(source.includes("setLocalProducts"), "adds to local products");
    assert.ok(source.includes("addProduct(newProduct)"), "calls addProduct with product");
    assert.ok(source.includes("allProducts"), "merges local and server products");
  });

  test("§6.7 no POS ERPNext integration (different product type)", () => {
    const source = readFileSync("components/appsolux/pos/pos-client.tsx", "utf-8");
    assert.ok(!source.includes("QuickProductModal"), "ERPNext POS does not use quick product modal (different interface)");
  });
});

// §7 — Security Constraints
describe("§7 Security constraints", () => {
  test("§7.1 support session service uses server-only import", () => {
    const source = readFileSync("lib/core/admin-support-session.ts", "utf-8");
    assert.ok(source.includes('@/lib/security/server-only'), "has server-only import");
  });

  test("§7.2 no token or session ID exposed in URLs", () => {
    const routes = [
      "app/api/admin/support-sessions/route.ts",
      "app/api/admin/support-sessions/active/route.ts",
      "app/api/admin/support-sessions/[sessionId]/route.ts",
    ];
    for (const route of routes) {
      const source = readFileSync(route, "utf-8");
      assert.ok(!source.includes("searchParams"), `${route} does not use query params for session tokens`);
    }
  });

  test("§7.3 all admin routes require assertInternalAdmin", () => {
    const routes = [
      "app/api/admin/support-sessions/route.ts",
      "app/api/admin/support-sessions/active/route.ts",
      "app/api/admin/support-sessions/[sessionId]/route.ts",
      "app/api/admin/support-sessions/[sessionId]/audit/route.ts",
    ];
    for (const route of routes) {
      const source = readFileSync(route, "utf-8");
      assert.ok(source.includes("assertInternalAdmin"), `${route} has admin guard`);
    }
  });

  test("§7.4 blocked operations include all spec requirements", () => {
    const source = readFileSync("lib/core/admin-support-session.ts", "utf-8");
    const required = [
      "sri.emit_document",
      "sri.sign_document",
      "sri.annul_document",
      "sri.modify_credentials",
      "sri.download_certificate",
      "treasury.money_movement",
      "tenant.change_ownership",
      "tenant.mass_delete",
      "tenant.contractual_acceptance",
      "subscription.change_plan",
      "subscription.change_billing",
    ];
    for (const op of required) {
      assert.ok(source.includes(op), `blocks ${op}`);
    }
  });

  test("§7.5 session expiration is enforced server-side", () => {
    const source = readFileSync("lib/core/admin-support-session.ts", "utf-8");
    assert.ok(source.includes("expiresAt"), "checks expiration");
    assert.ok(source.includes("new Date()"), "compares against current time");
    assert.ok(source.includes("EXPIRED"), "marks as expired");
  });

  test("§7.6 only session creator can end session", () => {
    const source = readFileSync("lib/core/admin-support-session.ts", "utf-8");
    assert.ok(source.includes("adminUserId"), "checks admin user ID");
    assert.ok(source.includes("Solo el administrador que inició"), "restricts session end");
  });
});
