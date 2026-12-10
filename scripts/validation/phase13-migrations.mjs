// Isolated PostgreSQL validation. Never reads or reuses a configured DATABASE_URL.
import assert from "node:assert/strict";
import { execFileSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:net";

const repo = resolve(import.meta.dirname, "../..");
const pgBin = process.env.PHASE13_POSTGRES_BIN ?? "/opt/homebrew/opt/postgresql@16/bin";
assert.ok(existsSync(join(pgBin, "initdb")), "Set PHASE13_POSTGRES_BIN to local PostgreSQL binaries");
const temporary = mkdtempSync(join(tmpdir(), "facturom-phase13-"));
const cluster = join(temporary, "cluster");
const socket = join(temporary, "socket");
execFileSync("mkdir", [socket]);
const reservation = createServer();
await new Promise((done) => reservation.listen(0, "127.0.0.1", done));
const port = reservation.address().port;
await new Promise((done) => reservation.close(done));
const url = `postgresql://phase13@127.0.0.1:${port}/phase13?schema=public`;
const childEnv = { ...process.env, DATABASE_URL: url, DIRECT_URL: url };
const run = (file, args, options = {}) => execFileSync(file, args, { cwd: repo, env: childEnv, encoding: "utf8", stdio: "pipe", ...options });
const sql = (statement) => run(join(pgBin, "psql"), ["-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(port), "-U", "phase13", "-d", "phase13", "-Atc", statement]);
let started = false;
try {
  run(join(pgBin, "initdb"), ["-D", cluster, "-U", "phase13", "--auth=trust", "--no-locale", "-E", "UTF8"]);
  run(join(pgBin, "pg_ctl"), ["-D", cluster, "-l", join(temporary, "postgres.log"), "-o", `-h 127.0.0.1 -p ${port} -k ${socket}`, "-w", "start"]);
  started = true;
  run(join(pgBin, "createdb"), ["-h", "127.0.0.1", "-p", String(port), "-U", "phase13", "phase13"]);
  // HEAD is the repository baseline before the uncommitted 1.2 and 1.3 changes.
  const baseline = run("git", ["show", "HEAD:prisma/schema.prisma"]);
  const schema = join(temporary, "baseline.prisma");
  writeFileSync(schema, baseline);
  run(resolve(repo, "node_modules/.bin/prisma"), ["db", "push", "--schema", schema, "--skip-generate"]);
  sql(`INSERT INTO "Tenant" (id,name,slug,"updatedAt") VALUES ('tenant-history','History','phase13-history',NOW()),('tenant-other','Other','phase13-other',NOW());
    INSERT INTO "LightweightSale" (id,"tenantId",status,total,"paymentStatus","updatedAt") VALUES ('historical-sale','tenant-history','paid',115,'paid',NOW());
    INSERT INTO "LightweightPayment" (id,"saleId",method,amount) VALUES ('historical-payment','historical-sale','card',115);
    INSERT INTO "TreasuryAccount" (id,"tenantId",type,name,"createdByUserId","updatedAt") VALUES ('historical-card','tenant-history','CARD','Card','operator',NOW()),('historical-cash','tenant-history','CASH','Cash','operator',NOW());
    INSERT INTO "CashSession" (id,"tenantId","cashAccountId","openedByUserId","openingAmount",status,"closedAt","expectedClosingAmount","countedClosingAmount","differenceAmount") VALUES ('closed-session','tenant-history','historical-cash','operator',100,'CLOSED',NOW(),100,100,0);
    INSERT INTO "TreasuryMovement" (id,"tenantId","accountId","movementType",direction,amount,date,description,"sourceType","sourceId","salePaymentId","createdByUserId","updatedAt") VALUES ('historical-collection','tenant-history','historical-card','CARD_COLLECTION','IN',115,NOW(),'Historical collection','SALE_PAYMENT','historical-payment','historical-payment','operator',NOW());
    INSERT INTO "CardTransaction" (id,"tenantId","cardAccountId","saleId","sourceId","grossAmount","feeAmount","netAmount","transactionDate",status,"settledAt","createdByUserId") VALUES ('settled-card','tenant-history','historical-card','historical-sale','historical-payment',115,3,112,NOW(),'SETTLED',NOW(),'operator');`);
  const snapshots = ["LightweightPayment", "TreasuryAccount", "CashSession", "TreasuryMovement", "CardTransaction"];
  const before = snapshots.map((table) => sql(`SELECT row_to_json(t) FROM "${table}" t ORDER BY id;`));
  const originalSale = JSON.parse(sql('SELECT row_to_json(t) FROM "LightweightSale" t;').trim());
  const migrationNames = ["20261201120000_phase_1_2_cancellation_fields", "20261201130000_phase_1_3_refunds", "20261201140000_phase_2_treasury_close"];
  for (const migration of migrationNames) sql(readFileSync(join(repo, "prisma/migrations", migration, "migration.sql"), "utf8"));
  snapshots.forEach((table, index) => {
    const parseRows = (value) => value.trim().split("\n").filter(Boolean).map((row) => JSON.parse(row));
    const original = parseRows(before[index]);
    const migrated = parseRows(sql(`SELECT row_to_json(t) FROM "${table}" t ORDER BY id;`));
    assert.equal(migrated.length, original.length, `${table}: historical row count`);
    original.forEach((row, position) => {
      for (const [key, value] of Object.entries(row)) assert.deepEqual(migrated[position][key], value, `${table}: historical ${key}`);
      for (const [key, value] of Object.entries(migrated[position])) if (!(key in row)) assert.equal(value, null, `${table}: additive nullable ${key}`);
    });
  });
  const migratedSale = JSON.parse(sql('SELECT row_to_json(t) FROM "LightweightSale" t;').trim());
  for (const [key, value] of Object.entries(originalSale)) assert.deepEqual(migratedSale[key], value, `Sale historical field ${key}`);
  for (const field of ["canceledAt", "cancelReason", "canceledByUserId"]) assert.equal(migratedSale[field], null);
  assert.equal(sql('SELECT COUNT(*) FROM "SaleRefundObligation";').trim(), "0");
  assert.equal(sql('SELECT COUNT(*) FROM "SaleRefund";').trim(), "0");
  sql(`INSERT INTO "SaleRefundObligation" (id,"tenantId","saleId","collectedAmount","createdByUserId") VALUES ('valid-obligation','tenant-history','historical-sale',115,'operator');`);
  assert.throws(() => sql(`INSERT INTO "SaleRefundObligation" (id,"tenantId","saleId","collectedAmount","createdByUserId") VALUES ('foreign-obligation','tenant-other','historical-sale',115,'operator');`), /foreign key|unique constraint/);
  sql("SELECT pg_advisory_xact_lock(hashtext('tenant-history'),hashtext('sales-credit-note-number'))::text;");
  sql("SELECT pg_advisory_xact_lock(hashtext('tenant-history'),hashtext('accounting-journal-number'))::text;");
  assert.equal(sql('SELECT \'SALE_REFUND\'::"TreasuryMovementType", \'SALE_REFUND\'::"TreasurySourceType";').trim(), "SALE_REFUND|SALE_REFUND");
  const parallelSql = promisify(execFile);
  const concurrentInsert = `BEGIN; SELECT id FROM "LightweightSale" WHERE id='historical-sale' AND "tenantId"='tenant-history' FOR UPDATE; SELECT pg_sleep(0.1); INSERT INTO "SaleRefundObligation" (id,"tenantId","saleId","collectedAmount","createdByUserId") VALUES ('ignored-duplicate','tenant-history','historical-sale',115,'operator') ON CONFLICT ("saleId") DO NOTHING; COMMIT;`;
  await Promise.all([1,2].map(() => parallelSql(join(pgBin, "psql"), ["-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(port), "-U", "phase13", "-d", "phase13", "-Atc", concurrentInsert], { env: childEnv })));
  assert.equal(sql('SELECT COUNT(*) FROM "SaleRefundObligation";').trim(), "1");
  sql(`INSERT INTO "TreasuryMovement" (id,"tenantId","accountId","movementType",direction,amount,date,description,"sourceType","sourceId","createdByUserId","updatedAt") VALUES ('refund-movement','tenant-history','historical-cash','ADJUSTMENT','OUT',10,NOW(),'Real refund evidence','REVERSAL','refund-key','operator',NOW()),('refund-movement-2','tenant-history','historical-cash','ADJUSTMENT','OUT',10,NOW(),'Second refund evidence','REVERSAL','refund-key-2','operator',NOW());`);
  const refundInsert = (id, movement, journal, key, reference) => `INSERT INTO "SaleRefund" (id,"tenantId","obligationId","saleId","salePaymentId","originalMovementId","originalSessionId","movementId","journalEntryId",amount,method,reference,"paidAt","responsibleUserId",evidence,"requestKey","requestFingerprint") VALUES ('${id}','tenant-history','valid-obligation','historical-sale','historical-payment','historical-collection','closed-session','${movement}','${journal}',10,'cash','${reference}',NOW(),'operator','test evidence','${key}','test-fingerprint');`;
  sql(refundInsert("refund-a", "refund-movement", "journal-a", "same-key", "same-reference"));
  assert.throws(() => sql(refundInsert("refund-b", "refund-movement-2", "journal-b", "same-key", "other-reference")), /unique constraint/);
  assert.throws(() => sql(refundInsert("refund-b", "refund-movement-2", "journal-b", "other-key", "same-reference")), /unique constraint/);
  assert.throws(() => sql('UPDATE "SaleRefundObligation" SET "refundedAmount"=-1 WHERE id=\'valid-obligation\';'), /check constraint/);
  assert.throws(() => sql('UPDATE "SaleRefundObligation" SET "refundedAmount"=116 WHERE id=\'valid-obligation\';'), /check constraint/);
  assert.throws(() => sql('UPDATE "SaleRefund" SET amount=0 WHERE id=\'refund-a\';'), /check constraint/);
  sql(`INSERT INTO "LightweightSale" (id,"tenantId",status,total,"paymentStatus","updatedAt") VALUES ('foreign-sale','tenant-other','paid',20,'paid',NOW()); INSERT INTO "LightweightPayment" (id,"saleId",method,amount) VALUES ('foreign-payment','foreign-sale','cash',20);`);
  assert.throws(() => sql('UPDATE "SaleRefund" SET "salePaymentId"=\'foreign-payment\' WHERE id=\'refund-a\';'), /foreign key/);
  assert.throws(() => sql('UPDATE "SaleRefund" SET "tenantId"=\'tenant-other\' WHERE id=\'refund-a\';'), /foreign key/);
  const concurrentRefund = `BEGIN; SELECT id FROM "SaleRefundObligation" WHERE id='valid-obligation' AND "tenantId"='tenant-history' FOR UPDATE; SELECT pg_sleep(0.1); UPDATE "SaleRefundObligation" SET "refundedAmount"="refundedAmount"+80 WHERE id='valid-obligation' AND "refundedAmount"+80 <= "collectedAmount" RETURNING "refundedAmount"; COMMIT;`;
  const competing = await Promise.all([1,2].map(() => parallelSql(join(pgBin, "psql"), ["-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(port), "-U", "phase13", "-d", "phase13", "-Atc", concurrentRefund], { env: childEnv })));
  assert.equal(competing.filter((result) => result.stdout.includes("UPDATE 1")).length, 1);
  assert.equal(sql('SELECT "refundedAmount" FROM "SaleRefundObligation" WHERE id=\'valid-obligation\';').trim(), "80.00");
  // Prisma compares a real migrated database to the final schema; check constraints are intentionally SQL-only.
  run(resolve(repo, "node_modules/.bin/prisma"), ["migrate", "diff", "--from-url", url, "--to-schema-datamodel", resolve(repo, "prisma/schema.prisma"), "--exit-code"]);
  if (process.argv.includes("--phase2")) {
    const integration = run(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/validation/phase2-treasury-postgres.ts"], { env: { ...childEnv, FACTUROM_ISOLATED_TREASURY_TEST: "yes" } });
    console.log(integration.trim());
  }
  console.log(JSON.stringify({ postgres: run(join(pgBin, "postgres"), ["--version"]).trim(), migrations: migrationNames, baseline: "HEAD schema", checks: ["preexisting sale preserved", "payments preserved", "SETTLED preserved", "closed session preserved", "collections preserved", "no fabricated refunds", "tenant foreign key enforced", "concurrent obligations serialized", "advisory lock syntax valid", "duplicate request blocked", "duplicate real reference blocked", "negative/overrefund bounds enforced", "foreign payment blocked", "foreign refund tenant blocked", "competing refunds serialized", "schema diff empty"], result: "PASS", productionConnections: 0, artifactDirectory: temporary }, null, 2));
} finally {
  if (started) run(join(pgBin, "pg_ctl"), ["-D", cluster, "-m", "fast", "-w", "stop"]);
}
