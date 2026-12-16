/* eslint-disable @typescript-eslint/no-require-imports */
// Authenticated browser against the real Next app, real signed local sessions,
// real API handlers and isolated PostgreSQL. No production identity or services.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const ExcelJS = require('exceljs');
async function main() {
  const url = process.env.FACTUROM_PHASE12_TEST_DATABASE_URL;
  if (!url || !['localhost','127.0.0.1'].includes(new URL(url).hostname) || !new URL(url).pathname.endsWith('_test')) throw new Error('Requires explicit local *_test database.');
  const fixture = JSON.parse(await fs.readFile(process.env.FACTUROM_PHASE12_BROWSER_FIXTURE, 'utf8'));
  const evidence = process.env.FACTUROM_PHASE12_EVIDENCE_DIR || '/tmp/facturom-phase12-evidence'; await fs.mkdir(evidence, {recursive:true});
  const port = await new Promise(resolve => { const socket = net.createServer(); socket.listen(0,'127.0.0.1',()=>{const p=socket.address().port;socket.close(()=>resolve(p));}); });
  const origin = `http://127.0.0.1:${port}`;
  const log = require('node:fs').createWriteStream(path.join(evidence,'browser-server.log'));
  const server = spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--port',String(port),'--hostname','127.0.0.1'], {cwd:process.cwd(),env:{...process.env,DATABASE_URL:url,APPSOLUX_AUTH_PROVIDER:'current',APPSOLUX_ENABLE_DEV_SESSION:'false',APPSOLUX_AUTH_SECRET:fixture.secret,APPSOLUX_INTERNAL_ADMIN_EMAILS:fixture.email,NEXT_PUBLIC_APP_URL:origin},stdio:['ignore','pipe','pipe']}); server.stdout.pipe(log); server.stderr.pipe(log);
  let browser; const checks=[]; const errors=[];
  try {
    let ready=false;for(let i=0;i<120;i++){try{const res=await fetch(`${origin}/brand/facturom-icon.png`);if(res.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));} assert.ok(ready,'local app ready');
    browser=await chromium.launch({headless:true,executablePath:process.env.FACTUROM_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}); const context=await browser.newContext({viewport:{width:1440,height:1000}});
    await context.addCookies([{name:'appsolux_session',value:fixture.token,url:origin,httpOnly:true,sameSite:'Lax'}]);
    await context.request.delete(`${origin}/api/admin/support-sessions/active`);
    const page=await context.newPage(); globalThis.evidencePage=page;page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`${origin}/facturacion/products`,{waitUntil:'networkidle',timeout:120000});
    await page.getByRole('heading',{name:/Productos/i}).first().waitFor({timeout:30000});
    await page.getByLabel('Modalidad de importación').selectOption('upsert');
    await page.screenshot({path:path.join(evidence,'products-import-modes.png'),fullPage:true});checks.push('Catálogo autenticado y modalidades de importación visibles');
    await page.goto(`${origin}/facturacion/sales/new`,{waitUntil:'networkidle',timeout:120000});
    await page.getByLabel('Buscar producto',{exact:true}).fill('Servicio nuevo navegador');
    await page.getByRole('button',{name:'Crear nuevo producto',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Crear producto o servicio'});await dialog.waitFor();
    await dialog.getByRole('button',{name:'Servicio',exact:true}).click();
    await dialog.getByPlaceholder('0.00').first().fill('12.50');
    await page.screenshot({path:path.join(evidence,'quick-product-modal.png'),fullPage:true});
    const createdResponse=page.waitForResponse(res=>res.url().endsWith('/api/inventory/products')&&res.request().method()==='POST');
    await dialog.getByRole('button',{name:'Guardar y añadir a la venta',exact:true}).click();
    const created=await createdResponse;assert.equal(created.status(),201,await created.text());
    const product=await created.json();assert.equal(product.type,'SERVICE');assert.equal(product.tenantId,fixture.tenantId);
    await page.getByRole('region',{name:'Productos de la factura'}).getByRole('row').filter({hasText:'Servicio nuevo navegador'}).first().waitFor();
    await page.getByLabel('Cantidad de Servicio nuevo navegador',{exact:true}).fill('3');await page.getByLabel('Cantidad de Servicio nuevo navegador',{exact:true}).press('Tab');
    await page.getByLabel('Descuento porcentual de Servicio nuevo navegador',{exact:true}).fill('7');await page.getByLabel('Descuento porcentual de Servicio nuevo navegador',{exact:true}).press('Tab');
    await page.getByLabel('Observación de Servicio nuevo navegador',{exact:true}).fill('Estado conservado');
    assert.equal(await page.getByLabel('Cantidad de Servicio nuevo navegador',{exact:true}).inputValue(),'3','quantity entered before quick creation');assert.equal(await page.getByLabel('Descuento porcentual de Servicio nuevo navegador',{exact:true}).inputValue(),'7','discount entered before quick creation');
    await page.getByLabel('Buscar producto',{exact:true}).fill('Segundo servicio navegador');await page.getByRole('button',{name:'Crear nuevo producto',exact:true}).click();
    const secondDialog=page.getByRole('dialog');await secondDialog.getByRole('button',{name:'Servicio',exact:true}).click();await secondDialog.getByPlaceholder('0.00').first().fill('2.00');await secondDialog.getByRole('button',{name:'Guardar y añadir a la venta',exact:true}).click();await secondDialog.waitFor({state:'hidden'});
    assert.equal(await page.getByLabel('Cantidad de Servicio nuevo navegador',{exact:true}).inputValue(),'3');assert.equal(await page.getByLabel('Descuento porcentual de Servicio nuevo navegador',{exact:true}).inputValue(),'7');assert.equal(await page.getByLabel('Observación de Servicio nuevo navegador',{exact:true}).inputValue(),'Estado conservado');
    await page.getByText('CONSUMIDOR FINAL',{exact:false}).first().waitFor();assert.ok(page.url().includes('/facturacion/sales/new'));await page.screenshot({path:path.join(evidence,'quick-product-invoice.png'),fullPage:true});checks.push('Factura: creación real de servicio y adición sin recargar');
    await page.goto(`${origin}/facturacion/pos`,{waitUntil:'networkidle',timeout:120000});
    await page.getByPlaceholder('Buscar producto o código').fill('Servicio POS navegador');
    const createButton=page.getByRole('button',{name:'Crear nuevo producto',exact:true});await createButton.waitFor({timeout:30000});await createButton.click();
    const posDialog=page.getByRole('dialog');await posDialog.getByRole('button',{name:'Servicio',exact:true}).click();await posDialog.getByPlaceholder('Nombre del producto o servicio').fill('Servicio POS navegador');await posDialog.getByPlaceholder('0.00').first().fill('9.99');
    await posDialog.getByRole('button',{name:'Guardar y añadir a la venta',exact:true}).click();await posDialog.waitFor({state:'hidden'});await page.getByText('Servicio POS navegador',{exact:true}).first().waitFor();
    await page.screenshot({path:path.join(evidence,'quick-product-pos.png'),fullPage:true});checks.push('POS: servicio real añadido al carrito conservando la pantalla');
    const support=await context.request.post(`${origin}/api/admin/support-sessions`,{data:{tenantId:fixture.otherTenantId,reason:'Importación de inventario autorizada en navegador',authorizationRef:'LOCAL-BROWSER-TICKET',scope:['products','inventory','customers','suppliers','warehouses'],durationMinutes:30}});assert.equal(support.status(),200,await support.text());
    await page.goto(`${origin}/facturacion/products`,{waitUntil:'networkidle',timeout:120000});await page.getByText('Modo soporte',{exact:true}).waitFor();await page.getByText(fixture.otherTenantName,{exact:true}).first().waitFor();
    const supportCode=`BROWSER-${Date.now()}`;const workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('Productos');sheet.addRow(['tipo','codigo','nombre','iva','pvp_publico','costo','stock_inicial','controlar_inventario']);sheet.addRow(['PRODUCTO',supportCode,'Importación soporte navegador','0','8.00','3.00','4','true']);
    await page.getByText('Cargar existencias iniciales únicamente en productos nuevos',{exact:true}).click();
    await page.getByLabel('Archivo de productos CSV o XLSX').setInputFiles({name:'soporte.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await workbook.xlsx.writeBuffer())});
    await page.getByRole('button',{name:'Confirmar importación',exact:true}).waitFor();const confirmation=page.waitForResponse(res=>res.url().endsWith('/api/inventory/products/import/confirm')&&res.request().method()==='POST',{timeout:60000});
    await page.getByRole('button',{name:'Confirmar importación',exact:true}).click();const confirmed=await confirmation;assert.equal(confirmed.status(),200,await confirmed.text());await page.getByText('Importación soporte navegador',{exact:true}).first().waitFor();
    const stock=await context.request.get(`${origin}/api/inventory/products?q=${supportCode}`);assert.equal(stock.status(),200);const payload=await stock.json();assert.equal(payload.items[0].primaryCode,supportCode);assert.equal(payload.items[0].tenantId,fixture.otherTenantId);assert.equal(payload.items[0].stock,4);
    assert.equal((await context.request.post(`${origin}/api/treasury/transfers`,{data:{}})).status(),403);
    assert.equal((await context.request.post(`${origin}/api/sri/documents`,{data:{}})).status(),403);
    await page.screenshot({path:path.join(evidence,'support-tenant-import.png'),fullPage:true});checks.push('Soporte: empresa destino, barra persistente, importación real con stock y bloqueo financiero/SRI');
    await page.getByRole('button',{name:'Salir del soporte',exact:true}).click();await page.waitForURL('**/admin/billing',{timeout:60000});
    assert.ok((await page.getByRole('button',{name:'Acceder como soporte',exact:true}).count())>0);checks.push('Salida revoca soporte y vuelve al panel del administrador real');
    assert.deepEqual(errors,[]);await fs.writeFile(path.join(evidence,'browser-result.json'),JSON.stringify({result:'PASS',checks,errors},null,2));console.log(JSON.stringify({result:'PASS',checks,errors},null,2));
  }catch(error){await fs.writeFile(path.join(evidence,'browser-errors.json'),JSON.stringify({errors,error:String(error)},null,2));if(globalThis.evidencePage){await globalThis.evidencePage.screenshot({path:path.join(evidence,'browser-failure.png'),fullPage:true});await fs.writeFile(path.join(evidence,'browser-failure.html'),await globalThis.evidencePage.content());}throw error;}finally{if(browser)await browser.close();server.kill('SIGTERM');await new Promise(resolve=>server.once('exit',resolve));log.end();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
