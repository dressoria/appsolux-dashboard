/* eslint-disable @typescript-eslint/no-require-imports */
// Real product form and gallery in Chromium; HTTP fixtures keep this independent
// of authentication providers and never connect to production.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const esbuild = require('esbuild');
const { chromium } = require('playwright');
async function main() {
  const project = path.resolve(__dirname, '../..'), temp = await fs.mkdtemp(path.join(os.tmpdir(), 'facturom-catalog-browser-'));
  let server, browser; const errors = [], writes = [], checks = [];
  try {
    await esbuild.build({ stdin: { resolveDir: project, loader: 'tsx', contents: `
      import React from 'react'; import {createRoot} from 'react-dom/client';
      import {ProductFormClient} from '@/app/facturacion/products/product-form-client';
      import {CustomerTermsEditor} from '@/components/appsolux/customers/customer-terms-editor';
      const edit = location.search.includes('edit');
      createRoot(document.getElementById('root')).render(<><ProductFormClient mode={edit ? 'edit' : 'create'} product={edit ? {id:'product-a',name:'Producto anterior',type:'SERVICE',trackInventory:false,price:'12',imageStorageKey:'private'} : undefined} warehouses={[]} categories={[]} brands={[]} units={[]} /><CustomerTermsEditor customerId="customer-a" initial={{customerType:null, dispatchWithoutAdvance:false,prepaymentRequired:true,commercialBlocked:false,creditTermsDays:null,creditLimit:null}} /></>);
    ` }, bundle: true, outfile: path.join(temp, 'app.js'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' }, plugins: [{ name: 'next-navigation', setup(build) {
      build.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'navigation', namespace: 'fixture' }));
      build.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const useRouter = () => ({push:url=>window.__navigation=url,refresh(){}});' }));
    } }] });
    server = http.createServer(async (req, res) => { res.setHeader('Content-Type', req.url === '/app.js' ? 'application/javascript' : 'text/html'); res.end(req.url === '/app.js' ? await fs.readFile(path.join(temp, 'app.js')) : '<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Catálogo</title><div id="root"></div><script src="/app.js"></script></html>'); });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = await chromium.launch({ headless: true, ...(process.env.FACTUROM_CHROME_PATH ? { executablePath: process.env.FACTUROM_CHROME_PATH } : {}) });
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    page.on('pageerror', error => errors.push(error.message));
    let photos = [], uploadCount = 0, failNextUpload = false;
    const png = await require('sharp')({ create: { width: 100, height: 100, channels: 3, background: 'white' } }).png().toBuffer();
    await page.route('**/api/**', async route => {
      const req = route.request(), url = new URL(req.url()), method = req.method();
      if (url.pathname.endsWith('/images') && method === 'GET') return route.fulfill({ json: photos });
      if (url.pathname.includes('/images/') && method === 'GET') return route.fulfill({ contentType: 'image/png', body: png });
      if (url.pathname.endsWith('/images') && method === 'POST') {
        uploadCount++; writes.push({ type: 'upload', body: req.postDataBuffer().toString('latin1') });
        if (failNextUpload) { failNextUpload = false; return route.fulfill({ status: 400, json: { message: 'Carga de prueba fallida.' } }); }
        photos = [1, 2].map((n, index) => ({ id: `image-${n}`, downloadUrl: `/api/inventory/products/product-a/images/image-${n}`, category: 'OTHER', externalEnabled: false, isPrimary: n === 1, position: index }));
        return route.fulfill({ status: 201, json: photos });
      }
      if (url.pathname.includes('/images/')) {
        const id = url.pathname.split('/').pop();
        if (method === 'PATCH') { const body = req.postDataJSON(); writes.push({ type: 'photo-patch', body }); if (body.isPrimary) photos.forEach(p => p.isPrimary = p.id === id); Object.assign(photos.find(p => p.id === id), body); if (body.position !== undefined) { const p = photos.find(p => p.id === id); photos = photos.filter(p => p.id !== id); photos.splice(body.position, 0, p); } }
        if (method === 'PUT') writes.push({ type: 'replace' });
        if (method === 'DELETE') { writes.push({ type: 'delete' }); photos = photos.filter(p => p.id !== id); }
        return route.fulfill({ json: { ok: true } });
      }
      writes.push({ type: url.pathname.includes('commercial-terms') ? 'terms' : 'product', method, body: req.postDataJSON() });
      return route.fulfill({ status: method === 'POST' ? 201 : 200, json: { id: 'product-a', ok: true } });
    });
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(origin); await page.getByLabel('Nombre *', { exact: true }).fill('Crema comercial');
    await page.getByRole('button', { name: 'Catálogo comercial', exact: true }).click();
    await page.getByLabel('Nombre comercial', { exact: true }).fill('Crema suave');
    await page.getByLabel('Alias de búsqueda (separados por comas)', { exact: true }).fill('Hidratante, Cuerpo');
    await page.getByText('Habilitar venta mayorista', { exact: true }).click();
    await page.getByLabel('Cantidad mínima mayorista', { exact: true }).fill('6');
    await page.locator('fieldset').filter({ has: page.getByText('Habilitar venta mayorista', { exact: true }) }).getByText('C - Mayorista', { exact: true }).click();
    await page.getByLabel('Subir fotografías', { exact: true }).setInputFiles([{ name: 'frente.png', mimeType: 'image/png', buffer: png }, { name: 'ingredientes.png', mimeType: 'image/png', buffer: png }]);
    assert.ok(await page.getByText('2 fotografías seleccionadas.', { exact: false }).isVisible());
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await page.waitForFunction(() => !!window.__navigation);
    const saved = writes.find(w => w.type === 'product'); assert.equal(saved.method, 'POST'); assert.equal(saved.body.commercialName, 'Crema suave'); assert.deepEqual(saved.body.searchAliases, ['hidratante', 'cuerpo']); assert.deepEqual(saved.body.wholesalePriceLevels, ['price3']); assert.equal(saved.body.wholesaleMinimum, 6);
    assert.ok(writes.find(w => w.type === 'upload').body.includes('frente.png')); assert.ok(writes.find(w => w.type === 'upload').body.includes('ingredientes.png'));
    checks.push('Creación: contenido comercial, alias, canales, precios y carga múltiple');
    await page.goto(`${origin}?edit`); await page.getByRole('button', { name: 'Catálogo comercial', exact: true }).click();
    await page.getByLabel('Clasificación fotografía 2', { exact: true }).selectOption('INGREDIENTS');
    await page.waitForFunction(() => document.querySelectorAll('img').length === 2);
    await page.getByText('Disponible para integraciones', { exact: true }).last().click();
    await page.getByRole('button', { name: 'Hacer principal', exact: true }).click();
    await page.getByRole('button', { name: 'Mover fotografía 2 antes', exact: true }).click();
    await page.getByLabel('Reemplazar fotografía 1', { exact: true }).setInputFiles({ name: 'reemplazo.png', mimeType: 'image/png', buffer: png });
    await page.waitForFunction(() => !document.querySelector('input[type=file]').disabled);
    await page.getByRole('button', { name: 'Eliminar', exact: true }).first().click();
    await page.waitForFunction(() => document.querySelectorAll('img').length === 1);
    assert.ok(writes.some(w => w.type === 'replace')); assert.ok(writes.some(w => w.type === 'delete')); assert.ok(writes.some(w => w.type === 'photo-patch' && w.body.externalEnabled === true));
    checks.push('Edición: visualizar, clasificar, habilitar, elegir principal, reordenar, reemplazar y eliminar');
    await page.getByText('Autorizar despacho sin anticipo', { exact: true }).click(); await page.getByLabel('Plazo de crédito', { exact: true }).fill('30'); await page.getByLabel('Límite de crédito', { exact: true }).fill('500');
    await page.getByRole('button', { name: 'Guardar condiciones', exact: true }).click(); await page.getByText('Condiciones guardadas.', { exact: true }).waitFor();
    const terms = writes.find(w => w.type === 'terms'); assert.equal(terms.body.dispatchWithoutAdvance, true); assert.equal(terms.body.prepaymentRequired, false); checks.push('Condiciones: anticipo, autorización explícita y plazo/límite de crédito');
    // A failed initial upload must not POST a duplicate product on retry.
    await page.goto(origin); await page.getByLabel('Nombre *', { exact: true }).fill('Reintento'); await page.getByRole('button', { name: 'Catálogo comercial', exact: true }).click();
    await page.getByLabel('Subir fotografías', { exact: true }).setInputFiles({ name: 'frente.png', mimeType: 'image/png', buffer: png }); failNextUpload = true;
    const countBefore = writes.filter(w => w.type === 'product' && w.method === 'POST').length;
    await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.getByRole('alert').waitFor(); await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForFunction(() => !!window.__navigation);
    assert.equal(writes.filter(w => w.type === 'product' && w.method === 'POST').length, countBefore + 1); assert.ok(uploadCount >= 3); checks.push('Reintento de carga sin duplicar el producto creado');
    assert.deepEqual(errors, []); console.log(JSON.stringify({ result: 'PASS', checks, browserErrors: errors }, null, 2));
  } finally { if (browser) await browser.close(); if (server) await new Promise(resolve => server.close(resolve)); await fs.rm(temp, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
