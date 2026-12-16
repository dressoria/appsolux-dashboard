/* eslint-disable @typescript-eslint/no-require-imports */
const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path');
const url=process.env.FACTUROM_PHASE12_TEST_DATABASE_URL;
if(!url||!['localhost','127.0.0.1'].includes(new URL(url).hostname)||!new URL(url).pathname.endsWith('_test'))throw new Error('Set explicit local *_test URL');
const out=process.env.FACTUROM_PHASE12_EVIDENCE_DIR||'/tmp/facturom-phase12-evidence';fs.mkdirSync(out,{recursive:true});
const files=[...new Set([...cp.execFileSync('git',['diff','--name-only','HEAD'],{encoding:'utf8'}).trim().split('\n'),...cp.execFileSync('git',['ls-files','--others','--exclude-standard'],{encoding:'utf8'}).trim().split('\n')])].filter(p=>/\.(ts|tsx|js|cjs|mjs)$/.test(p));
const env={...process.env,DATABASE_URL:url,APPSOLUX_AUTH_PROVIDER:'clerk',NODE_OPTIONS:'--max-old-space-size=3072'};
if(process.env.FACTUROM_PHASE12_CLERK_PUBLIC_KEY_FILE)env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=fs.readFileSync(process.env.FACTUROM_PHASE12_CLERK_PUBLIC_KEY_FILE,'utf8').trim();
if(!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)throw new Error('Provide the existing Clerk publishable key in the environment or FACTUROM_PHASE12_CLERK_PUBLIC_KEY_FILE. Never use a secret key here.');
const jobs=[['prisma-validate',['node_modules/prisma/build/index.js','validate']],['prisma-generate',['node_modules/prisma/build/index.js','generate']],['lint',['node_modules/eslint/bin/eslint.js',...files,'--max-warnings','0','--format','json']],['types',['node_modules/typescript/bin/tsc','--noEmit']],['build',['node_modules/next/dist/bin/next','build','--webpack']]];
const results=[];for(const[name,args]of jobs){const log=path.join(out,`${name}.log`),fd=fs.openSync(log,'w'),start=Date.now();const child=cp.spawnSync(process.execPath,args,{env,stdio:['ignore',fd,fd],timeout:900000});fs.closeSync(fd);results.push({name,code:child.status??-1,signal:child.signal,milliseconds:Date.now()-start,log,...(name==='lint'?{files:files.length}:{})});fs.writeFileSync(path.join(out,'build-results.json'),JSON.stringify(results,null,2));console.log(name,child.status??child.signal);if(child.status!==0){process.exitCode=1;break;}}
