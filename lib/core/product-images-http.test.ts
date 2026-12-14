import assert from "node:assert/strict";
import { test, mock, before } from "node:test";
import { resolve } from "node:path";
let authenticated = true, permission = true, operational = true;
mock.module(resolve("lib/auth/current-user.ts"), { namedExports: { getCurrentUser: async () => authenticated ? { id: "user", tenant: { id: "authorized" } } : null } });
mock.module(resolve("lib/tenant/current-tenant.ts"), { namedExports: { getCurrentTenant: async () => ({ id: "authorized" }) } });
mock.module(resolve("lib/auth/permissions.ts"), { namedExports: { hasPermission: () => permission } });
mock.module(resolve("lib/core/tenant-operational-access.ts"), { namedExports: { requireTenantOperationalAccess: async () => { if (!operational) throw new Error("Suspended"); } } });
let http: typeof import("./product-images-http");
before(async () => { http = await import("./product-images-http"); });
test("session routes resolve tenant on server, enforce session, permission and operational access", async () => {
  assert.equal((await http.imageSession()).id, "authorized");
  authenticated = false; assert.equal((await http.imageHttp(async () => { await http.imageSession(); return Response.json({}); })).status, 401); authenticated = true;
  permission = false; assert.equal((await http.imageHttp(async () => { await http.imageSession(true); return Response.json({}); })).status, 403); permission = true;
  operational = false; await assert.rejects(http.imageSession(true)); operational = true;
});
test("multipart upload enforces streaming size limit and real File parts", async () => {
  const form = new FormData(); form.append("files", new File(["abc"], "test.png", { type: "image/png" })); form.append("files", "not a file");
  assert.equal((await http.imageForm(new Request("http://localhost/images", { method: "POST", body: form }))).length, 1);
  await assert.rejects(http.imageForm(new Request("http://localhost/images", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })));
  const huge = new Request("http://localhost/images", { method: "POST", headers: { "Content-Type": "multipart/form-data; boundary=x" }, body: new Uint8Array(26 * 1024 * 1024) });
  await assert.rejects(http.imageForm(huge), { status: 413 });
});
test("unexpected filesystem/decoder errors never leak private paths", async () => {
  const response = await http.imageHttp(async () => { throw new Error("ENOENT /private/tenant/secrets"); });
  assert.ok(!JSON.stringify(await response.json()).includes("/private"));
});
