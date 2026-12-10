import assert from "node:assert/strict";
import { resolve } from "node:path";
import test, { mock } from "node:test";

let canceledAtLock = false;
let concurrentDocument = false;
let creations = 0;
let locked = false;
const database = {
  $transaction: async <T>(run: (tx: unknown) => Promise<T>): Promise<T> => run(database),
  $queryRaw: async () => { locked = true; return []; },
  sriDocument: {
    findFirst: async () => locked && concurrentDocument ? { id: "existing-document" } : null,
    create: async () => { assert.equal(locked, true); creations++; return { id: "new-document" }; },
  },
  lightweightSale: {
    findFirst: async ({ where }: { where: { tenantId: string; id: string } }) => {
      assert.deepEqual(where, { id: "sale-race", tenantId: "tenant-race" });
      if (locked) return { status: canceledAtLock ? "canceled" : "completed" };
      return {
        status: "completed", customer: {}, sriPaymentCode: "01", items: [],
      };
    },
  },
  sriEstablishment: { findFirst: async () => ({ id: "establishment-race" }) },
  sriIssuePoint: { findFirst: async () => ({ id: "point-race" }) },
  sriDocumentSequence: { findFirst: async () => ({ id: "sequence-race" }) },
  lightweightPayment: { findMany: async () => [{ method: "cash", amount: "1.00" }] },
};
mock.module(resolve("lib/security/server-only.ts"), { namedExports: {} });
mock.module(resolve("lib/db/prisma.ts"), { namedExports: { getPrismaClient: () => database } });
mock.module(resolve("lib/core/tenant-operational-access.ts"), {
  namedExports: { requireTenantOperationalAccess: async () => undefined },
});
mock.module(resolve("lib/core/customer-fiscal.ts"), {
  namedExports: { validateCustomerForSriInvoice: () => ({ name: "Fixture", identification: "fixture", identificationType: "RUC" }) },
});
mock.module(resolve("lib/core/sri-tax-regime-service.ts"), {
  namedExports: { requireResolvedSriTaxRegime: async () => ({ environment: "TEST" }) },
});
let createDraftSriDocumentFromBasicSale: typeof import("./sri").createDraftSriDocumentFromBasicSale;
test.before(async () => { ({ createDraftSriDocumentFromBasicSale } = await import("./sri")); });
test.beforeEach(() => { canceledAtLock = false; concurrentDocument = false; creations = 0; locked = false; });
const create = () => createDraftSriDocumentFromBasicSale({ tenantId: "tenant-race", saleId: "sale-race" });

test("SRI draft rechecks cancelled sale after acquiring the cancellation lock", async () => {
  canceledAtLock = true;
  await assert.rejects(create(), /cancelada/);
  assert.equal(creations, 0);
});
test("SRI draft reuses a document committed while waiting for the sale lock", async () => {
  concurrentDocument = true;
  assert.deepEqual(await create(), { documentId: "existing-document", alreadyExists: true });
  assert.equal(creations, 0);
});
test("SRI draft creates once only after tenant-scoped sale lock and recheck", async () => {
  assert.deepEqual(await create(), { documentId: "new-document", alreadyExists: false });
  assert.equal(creations, 1);
});
