import assert from "node:assert/strict";
import { resolve } from "node:path";
import test, { mock } from "node:test";
import { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";

const D = (value: Prisma.Decimal.Value) => new Prisma.Decimal(value);
type Note = { id: string; tenantId: string; sourceSriDocumentId: string; total: Prisma.Decimal; status: string; number: number; effectsApplied: boolean; items: Array<{ productId: string | null; code: string | null; productName: string; quantity: number }> };
let sourceStatus = "AUTHORIZED", tenantId = "tenant-a", role: "owner" | "seller" = "owner";
let notes: Note[] = [], writes = 0, lockHook: (() => void) | undefined;
let queue = Promise.resolve();
const db = {
  $queryRaw: async () => { lockHook?.(); lockHook = undefined; return []; },
  sriDocument: { findFirst: async ({ where }: { where: { tenantId: string; status: string } }) => where.tenantId === tenantId && where.status === sourceStatus ? {
    id: "doc-a", sourceType: "BASIC_SALE", sourceId: "sale-a", grandTotal: D(100), customerName: "Cliente original", customerIdentification: "123", customerEmail: null, accessKey: "key",
  } : null },
  lightweightSale: { findFirst: async () => ({ status: "completed" }) },
  lightweightSaleItem: { findMany: async () => [{ productId: "product-a", quantity: 10, product: { id: "product-a", tenantId, name: "Producto", primaryCode: "ABC" } }] },
  salesCreditNote: {
    findMany: async () => notes.filter((note) => note.status !== "CANCELLED"),
    findFirst: async ({ where }: { where: { id?: string; tenantId: string } }) => where.id ? notes.find((note) => note.id === where.id && note.tenantId === where.tenantId) ?? null : [...notes].sort((a, b) => b.number - a.number)[0] ?? null,
    create: async ({ data }: { data: Omit<Note, "id" | "items"> & { items: { create: Note["items"] } } }) => {
      writes++;
      const note = { ...data, id: `note-${notes.length}`, effectsApplied: false, items: data.items.create };
      notes.push(note);
      return note;
    },
    updateMany: async ({ where }: { where: { id: string; tenantId: string; status: { in: string[] } } }) => {
      const note = notes.find((n) => n.id === where.id && n.tenantId === where.tenantId && where.status.in.includes(n.status));
      if (!note) return { count: 0 };
      note.status = "CANCELLED"; writes++; return { count: 1 };
    },
  },
  $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
    const previous = queue;
    let unlock!: () => void;
    queue = new Promise<void>((resolve) => { unlock = resolve; });
    await previous;
    try { return await fn(db); } finally { unlock(); }
  },
};
mock.module(resolve("lib/security/server-only.ts"), { namedExports: {} });
mock.module(resolve("lib/db/prisma.ts"), { namedExports: { getPrismaClient: () => db } });
mock.module(resolve("lib/core/require-dashboard-session.ts"), { namedExports: { requireDashboardSession: async () => ({ tenant: { id: "tenant-a" }, user: { id: "user-a", role } }) } });
mock.module(resolve("lib/core/tenant-operational-access.ts"), { namedExports: { requireTenantOperationalAccess: async () => {} } });
let service: typeof import("./sales-documents");
let effects: typeof import("./credit-note-effects");
let createRoute: typeof import("../../app/api/facturacion/credit-notes/route");
let noteRoute: typeof import("../../app/api/facturacion/credit-notes/[noteId]/route");
test.before(async () => {
  service = await import("./sales-documents"); effects = await import("./credit-note-effects");
  createRoute = await import("../../app/api/facturacion/credit-notes/route"); noteRoute = await import("../../app/api/facturacion/credit-notes/[noteId]/route");
});
function input(quantity = 2) {
  return { sourceSriDocumentId: "doc-a", total: quantity * 10, subtotal: quantity * 10, tax: 0, items: [{ productId: "product-a", productName: "Producto", quantity, unitPrice: 10, subtotal: quantity * 10, total: quantity * 10 }] };
}
function seedNote(status = "AUTHORIZED", amount = 90, effectsApplied = false) {
  notes.push({ id: "existing", tenantId, sourceSriDocumentId: "doc-a", total: D(amount), status, number: 1, effectsApplied, items: [{ productId: "product-a", code: "ABC", productName: "Producto", quantity: amount / 10 }] });
}
test.beforeEach(() => { sourceStatus = "AUTHORIZED"; tenantId = "tenant-a"; role = "owner"; notes = []; writes = 0; lockHook = undefined; queue = Promise.resolve(); });

test("K11 rejects quantity beyond authoritative original, ignoring browser maxQuantity", async () => {
  const body = input(11); Object.assign(body.items[0], { maxQuantity: 9999 });
  await assert.rejects(service.createSalesCreditNote("tenant-a", "user-a", body)); assert.equal(writes, 0);
});
test("K11 aggregates duplicate products within the same request", async () => {
  const body = input(6); body.items.push({ ...body.items[0] }); body.total = body.subtotal = 100;
  await assert.rejects(service.createSalesCreditNote("tenant-a", "user-a", body), /cantidad/); assert.equal(writes, 0);
});
test("K12 rejects cumulative note totals beyond source invoice", async () => {
  seedNote(); await assert.rejects(service.createSalesCreditNote("tenant-a", "user-a", input()), /acumulado/); assert.equal(writes, 0);
});
test("K13 concurrent notes serialize limits and only one succeeds", async () => {
  const results = await Promise.allSettled([service.createSalesCreditNote("tenant-a", "user-a", input(6)), service.createSalesCreditNote("tenant-a", "user-a", input(6))]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1); assert.equal(notes.length, 1);
});
test("K19 refuses a source invoice of another tenant", async () => {
  await assert.rejects(service.createSalesCreditNote("tenant-b", "user-a", input()), /tenant/); assert.equal(writes, 0);
});
test("K20 rechecks invoice authorization after acquiring lock", async () => {
  lockHook = () => { sourceStatus = "CANCELLED"; };
  await assert.rejects(service.createSalesCreditNote("tenant-a", "user-a", input()), /AUTORIZADA/); assert.equal(writes, 0);
});
test("source product name resolves legacy UI lines without productId", async () => {
  const body = input(); delete (body.items[0] as Partial<typeof body.items[0]>).productId;
  await service.createSalesCreditNote("tenant-a", "user-a", body);
  assert.equal(notes[0].items[0].productId, "product-a"); assert.equal(notes[0].status, "DRAFT");
});
test("unrelated product cannot bypass authoritative quantities", async () => {
  const body = input(); body.items[0].productId = "other-tenant-product";
  await assert.rejects(service.createSalesCreditNote("tenant-a", "user-a", body), /no pertenece/); assert.equal(writes, 0);
});
test("NaN and Infinity cannot bypass quantity validation", async () => {
  for (const invalid of [NaN, Infinity]) { const body = input(); body.items[0].quantity = invalid; await assert.rejects(service.createSalesCreditNote("tenant-a", "user-a", body), /finitos/); }
  assert.equal(writes, 0);
});
test("forged line totals are rejected before any note is created", async () => {
  const body = input(); body.items[0].unitPrice = 1;
  await assert.rejects(service.createSalesCreditNote("tenant-a", "user-a", body), /importes/); assert.equal(writes, 0);
});
test("K14-18 deferred: repeated authorized NC effects create no fictitious or duplicate effects", async () => {
  seedNote("AUTHORIZED", 90, true);
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await effects.applyCreditNoteEffects("tenant-a", "existing", "user-a");
    assert.equal(result.applied, false);
    assert.equal(result.alreadyApplied, true);
  }
  assert.equal(writes, 0); assert.equal(notes[0].status, "AUTHORIZED");
});
test("NC effects preserve authorization and tenant guards", async () => {
  seedNote("DRAFT");
  await assert.rejects(effects.applyCreditNoteEffects("tenant-a", "existing", "user-a"), /AUTORIZADA/);
  await assert.rejects(effects.applyCreditNoteEffects("tenant-b", "existing", "user-a"), (error: unknown) => error instanceof effects.CreditNoteEffectsError && error.status === 404);
  assert.equal(writes, 0);
});
test("NC POST and PATCH reject seller without cancellation permission", async () => {
  role = "seller";
  const create = await createRoute.POST(new NextRequest("http://local/api/facturacion/credit-notes", { method: "POST", body: JSON.stringify(input()) }));
  const cancel = await noteRoute.PATCH(new NextRequest("http://local/api/facturacion/credit-notes/existing", { method: "PATCH", body: JSON.stringify({ action: "cancel" }) }), { params: Promise.resolve({ noteId: "existing" }) });
  assert.equal(create.status, 403); assert.equal(cancel.status, 403); assert.equal(writes, 0);
});
test("NC PATCH allows only DRAFT and REJECTED and preserves tenant isolation", async () => {
  for (const status of ["DRAFT", "REJECTED", "PENDING_SRI", "AUTHORIZED", "CANCELLED"]) {
    notes = []; seedNote(status);
    const response = await noteRoute.PATCH(new NextRequest("http://local/api/facturacion/credit-notes/existing", { method: "PATCH", body: JSON.stringify({ action: "cancel" }) }), { params: Promise.resolve({ noteId: "existing" }) });
    assert.equal(response.status, ["DRAFT", "REJECTED"].includes(status) ? 200 : 409);
  }
  notes = []; seedNote("DRAFT"); notes[0].tenantId = "tenant-b";
  const response = await noteRoute.PATCH(new NextRequest("http://local/api/facturacion/credit-notes/existing", { method: "PATCH", body: JSON.stringify({ action: "cancel" }) }), { params: Promise.resolve({ noteId: "existing" }) });
  assert.equal(response.status, 404); assert.equal(notes[0].status, "DRAFT");
});
