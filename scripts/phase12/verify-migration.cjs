/* eslint-disable @typescript-eslint/no-require-imports */
// Creates and retains a new local test DB. Never accepts a remote/production URL.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
async function main() {
  const configured = process.env.FACTUROM_PHASE12_TEST_DATABASE_URL;
  if (!configured) throw new Error('Set explicit local *_test URL');
  const url = new URL(configured); assert.ok(['localhost','127.0.0.1'].includes(url.hostname) && url.pathname.endsWith('_test'));
  const dir = process.env.FACTUROM_PHASE12_EVIDENCE_DIR || '/tmp/facturom-phase12-evidence'; fs.mkdirSync(dir,{recursive:true});
  const exec = (cmd,args) => { const result=spawnSync(cmd,args,{encoding:'utf8',maxBuffer:20*1024*1024}); if(result.status!==0) throw new Error(`${cmd} failed: ${result.stderr}`); return result.stdout; };
  const baseline=path.join(dir,'migration-before.prisma'); fs.writeFileSync(baseline,exec('git',['show','a27e131:prisma/schema.prisma']));
  const sql=path.join(dir,'migration-baseline.sql'); fs.writeFileSync(sql,exec('node',['node_modules/prisma/build/index.js','migrate','diff','--from-empty','--to-schema-datamodel',baseline,'--script']));
  const name=`facturom_phase12_migration_${Date.now()}_test`; exec('createdb',['-h',url.hostname,'-p',url.port||'5432','-U',url.username,name]); url.pathname=`/${name}`;
  const psql=(args) => exec('psql',[url.href,'-X','-v','ON_ERROR_STOP=1',...args]); psql(['-f',sql]);
  // Prisma schema diffs exclude custom guards. Preserve the deployed F10 guards.
  const guards=path.join(dir,'migration-baseline-guards.sql'); fs.writeFileSync(guards,'-- A second line of defence'+fs.readFileSync('prisma/migrations/20261213000100_commercial_catalog/migration.sql','utf8').split('-- A second line of defence')[1]); psql(['-f',guards]);
  const db=new PrismaClient({datasourceUrl:url.href});
  try {
    const tenant=await db.tenant.create({data:{name:'Historical migration fixture',slug:`history-${Date.now()}`,status:'active'}});
    const user=await db.user.create({data:{name:'Historical administrator',email:`migration-${Date.now()}@example.test`,status:'active'}});
    await db.lightweightProduct.create({data:{tenantId:tenant.id,name:'Historical stock',primaryCode:'000123',price:12.50,stock:7,commercialDescription:'Preserve historical catalog'}});
    const snapshot=()=>psql(['-Atc',`SELECT jsonb_build_object('tenant',(SELECT to_jsonb(t) FROM "Tenant" t WHERE id='${tenant.id}'),'user',(SELECT to_jsonb(u) FROM "User" u WHERE id='${user.id}'),'products',(SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM "LightweightProduct" p WHERE "tenantId"='${tenant.id}'))::text;`]).trim();
    const before=snapshot(); psql(['-f','prisma/migrations/20261216000100_phase12_support/migration.sql']); assert.equal(snapshot(),before,'historical data is unchanged');
    await assert.rejects(db.adminSupportSession.create({data:{adminUserId:user.id,adminEmail:user.email,tenantId:tenant.id,reason:'Authorized test reason',scope:['products'],expiresAt:new Date(Date.now()+60000)}}));
    const session=await db.adminSupportSession.create({data:{adminUserId:user.id,adminEmail:user.email,tenantId:tenant.id,reason:'Authorized test reason',authorizationRef:'LOCAL-TICKET',scope:['products'],expiresAt:new Date(Date.now()+60000)}});
    await assert.rejects(db.adminSupportSession.create({data:{adminUserId:user.id,adminEmail:user.email,tenantId:tenant.id,reason:'Concurrent unauthorized duplicate',authorizationRef:'LOCAL-TICKET',scope:['products'],expiresAt:new Date(Date.now()+60000)}}));
    await assert.rejects(db.adminSupportAuditEntry.create({data:{sessionId:session.id,tenantId:'foreign-tenant',adminEmail:user.email,operation:'test',result:'denied'}}));
    assert.equal(psql(['-Atc',`SELECT count(*) FROM pg_trigger WHERE tgname IN ('facturom_reserved_stock','facturom_reservation_available');`]).trim(),'2');
    const result={result:'PASS',database:name,baseline:'a27e131',migration:'20261216000100_phase12_support',historicalDataPreserved:true,documentedAuthorizationConstraint:true,oneActiveSessionConstraint:true,auditTenantForeignKey:true,catalogReservationGuards:2}; fs.writeFileSync(path.join(dir,'migration-result.json'),JSON.stringify(result,null,2)); console.log(JSON.stringify(result,null,2));
  } finally { await db.$disconnect(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
