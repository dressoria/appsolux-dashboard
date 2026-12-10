# Checklist de despliegue — Validación Ubuntu

Fecha: 2026-12-07. Uso: ejecutar paso a paso en servidor Ubuntu de staging antes del despliegue a producción.

## Prerrequisitos

- [ ] Ubuntu 22.04+ con Node.js 20+, npm, PostgreSQL 15+
- [ ] Clonar repositorio y checkout de la rama con cambios de Fases 1–4.6
- [ ] Archivo `.env` configurado con DATABASE_URL, CLERK_*, CRON_SECRET, SRI_PRODUCTION_SUBMISSION_ENABLED=false
- [ ] Certificado P12 de pruebas SRI disponible (NO usar certificado de producción)
- [ ] Resend API key configurada (para pruebas de email)

## 1. Base de datos

```bash
# Verificar conexión
npx prisma db pull --print 2>&1 | head -5

# Ejecutar las 7 migraciones pendientes en orden
npx prisma migrate deploy

# Verificar que el schema está sincronizado
npx prisma migrate status

# Generar cliente Prisma
npx prisma generate
```

- [ ] Las 7 migraciones aplicadas sin errores
- [ ] `prisma migrate status` muestra "Database schema is up to date"

## 2. Build y verificación estática

```bash
# TypeScript
npx tsc --noEmit

# Build Next.js
npm run build
```

- [ ] TypeScript: 0 errores
- [ ] Build Next.js: exitoso

## 3. Tests de integración

```bash
# Phase 4.6 (57 tests)
npm run test:sri-phase46

# Phase 4.5 regression (56 tests)
npm run test:sri-phase45

# Phase 4.1-4.4 regression
npm run test:sri-phase41
npm run test:sri-phase42
npm run test:sri-phase43
npm run test:sri-phase44
```

- [ ] Phase 4.6: 57/57 aprobados
- [ ] Phase 4.5: 56/56 aprobados
- [ ] Phase 4.1–4.4: todos aprobados

## 4. Verificación de rutas API

```bash
# Iniciar servidor de desarrollo
npm run dev &
sleep 10

# Verificar que las rutas responden (debe devolver 401 sin sesión)
for route in from-basic-sale from-credit-note from-debit-note from-settlement from-withholding from-remission-guide; do
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/sri/documents/$route)
  echo "$route: $STATUS (esperado: 401)"
done

# Verificar rutas internas (debe devolver 401 sin CRON_SECRET)
curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/internal/sri/signing/claim
echo " signing/claim (esperado: 401)"

kill %1
```

- [ ] Todas las rutas `from-*` responden 401 (autenticación requerida)
- [ ] Rutas internas responden 401 (CRON_SECRET requerido)

## 5. Verificación de certificado P12

```bash
# Desde la UI: Configuración SRI → Subir certificado P12 de prueba
# Verificar que se almacena cifrado y se puede usar para firmar XML de prueba
```

- [ ] Certificado P12 de prueba subido exitosamente
- [ ] Firma XAdES-BES genera XML firmado válido

## 6. Prueba controlada de emisión (ambiente pruebas SRI)

```bash
# IMPORTANTE: SRI_PRODUCTION_SUBMISSION_ENABLED debe ser false
# Usar ambiente de pruebas SRI (celcer.sri.gob.ec)

# Crear una venta de prueba → Emitir factura electrónica
# Verificar flujo completo: XML → firma → recepción → autorización → RIDE → email
```

- [ ] Factura (01): XML generado → firmado → recibido → autorizado → RIDE PDF generado
- [ ] Nota de crédito (04): flujo completo desde NC asociada a factura autorizada
- [ ] Nota de débito (05): flujo completo + efectos financieros (saldo incrementado, asiento SALE_DEBIT_NOTE)
- [ ] Liquidación (03): flujo completo desde compra sin RUC
- [ ] Retención (07): flujo completo desde retención de compra
- [ ] Guía de remisión (06): flujo completo sin efectos financieros

## 7. Verificación de workers

- [ ] Worker de ventas conecta y sincroniza sin errores (HMAC válido)
- [ ] Worker de compras conecta y sincroniza sin errores (HMAC válido)
- [ ] Cron de envío procesa cola sin errores (CRON_SECRET válido)

## 8. Verificación de seguridad

- [ ] Acceso cruzado entre tenants bloqueado (probar con 2 tenants distintos)
- [ ] RIDE solo se genera para documentos AUTHORIZED
- [ ] Efectos financieros son idempotentes (aplicar 2 veces, verificar que no duplica)
- [ ] No hay credenciales en logs del servidor

## 9. Post-validación

- [ ] Desactivar ambiente de pruebas SRI si ya no es necesario
- [ ] Documentar resultados de cada verificación
- [ ] Aprobar o rechazar paso a producción

## Notas

- NO habilitar `SRI_PRODUCTION_SUBMISSION_ENABLED=true` sin aprobación explícita
- NO usar certificado P12 de producción durante validación
- NO emitir comprobantes con datos reales durante pruebas
- Si alguna verificación falla, documentar y NO continuar al siguiente paso
