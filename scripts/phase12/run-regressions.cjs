/* eslint-disable @typescript-eslint/no-require-imports */
const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path');
const root=process.cwd(),out=process.env.FACTUROM_PHASE12_EVIDENCE_DIR||'/tmp/facturom-phase12-evidence';fs.mkdirSync(out,{recursive:true});
const jobs=[
 ['phase11',process.execPath,['--experimental-strip-types','--test','lib/core/sri-wizard-status.test.ts']],
 ['erpnext-contract',process.execPath,['--experimental-test-module-mocks','--conditions=react-server','--import','tsx','--test','lib/core/phase12-erpnext-contract.test.ts']],
 ['phase12-existing',process.execPath,['--experimental-strip-types','--test','lib/core/phase12-admin-support.test.ts']],
 ...['customer-import','customer-editor','lightweight-suppliers','inventory','inventory-ui','proformas','invoice-editor-ui','purchases','sales-import-phase3','receipts-imports','billing','module-gates','treasury-closure','sri-regressions','sri-sales-stability','sri-cancellation','sri-phase41','sri-phase42','sri-phase43','sri-phase44','sri-phase45','sri-phase46','sri-phase47','legal-closure','mobile-auth','catalog','catalog-http','api'].map(key=>[key,'npm',['run',`test:${key}`]]),
 ['sales-import-postgres','npm',['run','test:sales-import-postgres']],
 ['product-imports',process.execPath,['--experimental-test-module-mocks','--conditions=react-server','--import','tsx','--test','lib/core/product-import.test.ts','lib/core/product-import-confirm.test.ts','lib/core/product-export.test.ts']],
 ['product-import-ui',process.execPath,['--experimental-test-module-mocks','--import','tsx','--test','lib/core/product-import-ui.test.ts']],
 ['accounting',process.execPath,['--conditions=react-server','--import','tsx','--test',...fs.readdirSync(path.join(root,'lib/core')).filter(name=>/accounting.*\.test\.ts$/.test(name)).map(name=>`lib/core/${name}`)]]
];
const results=[];for(const[name,cmd,args]of jobs){const log=path.join(out,`regression-${name}.log`),fd=fs.openSync(log,'w'),start=Date.now();const child=cp.spawnSync(cmd,args,{cwd:root,env:process.env,stdio:['ignore',fd,fd],timeout:180000});fs.closeSync(fd);const text=fs.readFileSync(log,'utf8'),stats={pass:Number(text.match(/(?:ℹ |# )pass (\d+)/)?.[1]||0),fail:Number(text.match(/(?:ℹ |# )fail (\d+)/)?.[1]||0),skipped:Number(text.match(/(?:ℹ |# )skipped (\d+)/)?.[1]||0)};results.push({name,code:child.status??-1,signal:child.signal,...stats,milliseconds:Date.now()-start,log});fs.writeFileSync(path.join(out,'regressions.json'),JSON.stringify(results,null,2));console.log(name,child.status??child.signal,stats);}
process.exitCode=results.some(r=>r.code!==0)?1:0;
