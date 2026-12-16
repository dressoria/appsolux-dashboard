# Facturom — Cierre consolidado de fases 11 y 12

Fecha: 16 de diciembre de 2026, America/Guayaquil. Rama `master`; base `a27e131`. Trabajo local sin commit, push ni despliegue. La versión de producción indicada por el propietario continúa siendo `a27e131`.

Este informe sustituye las conclusiones provisionales de estas fases. El registro maestro anterior se conserva como historial; sus menciones antiguas a migraciones pendientes no son un inventario del servidor actual.

## Estado de las fases

| Fase | Resultado local |
|---|---|
| 11 y 11.1: asistente SRI | Conservado: notificación, asistente, firma, configuración fiscal y automatizaciones. 50 pruebas propias aprobadas. |
| 12.1: soporte administrativo | Contexto efectivo de empresa destino con identidad real, autorización documentada, alcance explícito, caducidad, revocación, barra permanente y auditoría. Verificado importando existencias desde el navegador. |
| 12.2: creación rápida | Catálogo real desde factura, POS y proforma; categoría, unidad, bodega e IVA oficiales; producto y apertura atómicos, idempotencia persistida. Factura y POS verificados en navegador. |
| 12.3: importación/exportación | Tres modalidades completas para maestros; plantillas/exportaciones compatibles; validación de archivos y referencias; saldos y documentos conservan sus reglas de inmutabilidad y deduplicación. |

## Correcciones realizadas

- El soporte anterior registraba sesiones, pero no cambiaba de forma segura el contexto de datos. Ahora el proxy valida la sesión y la identidad autenticada, sobrescribe los encabezados internos de ruta/método y aplica una política de denegación predeterminada. El usuario efectivo conserva el ID y correo del administrador; cambia únicamente el contexto autorizado de empresa y sus permisos explícitos.
- La cookie de soporte es HttpOnly, SameSite strict y Secure en producción. Una sesión vencida o revocada bloquea el acceso hasta salir del soporte. La salida funciona también después de vencer y comprueba el origen público de la solicitud, incluso detrás del proxy de Next.
- Una restricción PostgreSQL permite una sola sesión activa por administrador. La creación exige motivo, referencia de autorización, alcance y duración entre 5 y 480 minutos. El inicio y su auditoría se guardan juntos.
- Se bloquean emisión/firma/anulación SRI, tesorería, secretos, contratos, propietarios, claves API, rutas desconocidas y eliminaciones. Los IDs y referencias de escritura se validan contra el destino. Los intentos rechazados también quedan registrados.
- Las importaciones de clientes y proveedores dejan de inventar correos, teléfonos o direcciones. La identificación inválida produce revisión; no existe fallback que la acepte tras un error. Los clientes sin identificación siguen las reglas del editor existente.
- Las coincidencias ambiguas se presentan para revisión. La confirmación vuelve a consultar los datos dentro de una transacción serializada por empresa y módulo, incluyendo carreras entre previsualización y confirmación.
- `create_skip_existing`, `upsert` y `update_only` llegan desde la interfaz hasta la persistencia y auditoría. Las celdas vacías conservan valores salvo autorización explícita; las columnas ausentes se conservan incluso con esa autorización.
- La importación comercial resuelve categoría, unidad, marca y bodega por nombres/códigos del destino. No reutiliza IDs internos del origen.
- El archivo de productos exporta `stock_inicial` vacío y muestra existencias en `stock_actual_informativo`. La apertura requiere selección explícita y solo se aplica a productos nuevos, mediante el motor oficial de movimientos. Reimportar no modifica stock, reservas ni asientos.
- La creación rápida usa una clave estable por solicitud y un registro persistente en AuditLog. Una carrera o reintento devuelve el mismo producto; un fallo en apertura revierte producto y movimiento. Los servicios no generan inventario. Se corrigió la incorporación del producto recién creado al carrito POS y se impide cerrar el modal durante el guardado.
- Las ventas históricas usaban clasificaciones tributarias incompatibles con el enum de Prisma. Ahora usan el catálogo oficial compartido. Se añadieron exportaciones históricas importables y exportaciones de saldos iniciales, sin convertir reportes financieros en operaciones de importación.
- El puente antiguo de ERPNext incorpora los tres modos y conserva precios, unidad, categoría, tipo de cliente y territorio ausentes al actualizar. La reimportación no abre stock de productos existentes. Su contrato se prueba con la frontera externa sustituida; no se ejecutaron llamadas reales a ERPNext.
- Se reutilizan componentes de modalidades e importación, se ofrecen CSV/XLSX y se identifica el CSV informativo como reporte. El CTA de creación es «Guardar y añadir a la venta», en fucsia `#FF0099`.

## Matriz de compatibilidad

| Módulo | Archivo importable y vuelta | Actualización y efectos |
|---|---|---|
| Clientes | Plantilla XLSX; exportación XLSX/CSV; ambos vuelven por el importador real | Tres modos, fiscal ID o nombre único sin identificación; contactos vacíos conservados; sin duplicados. |
| Proveedores | Plantilla XLSX; exportación XLSX/CSV; ambos vuelven por el importador real | Tres modos, permisos ERP y plan, ID válido; sin contactos ficticios. |
| Productos y servicios | Plantillas V1/V2 de 20 columnas; XLSX/CSV exportados compatibles | Tres modos; IVA oficial; referencias de destino; apertura solo nueva y autorizada. |
| Existencias | Columna de apertura en productos nuevos; existencias actuales informativas | Ajustes, conteos y transferencias usan sus motores oficiales. El archivo de catálogo no sustituye una operación de ajuste. |
| Bodegas, categorías, unidades y marcas | Maestros administrados mediante sus pantallas y APIs; referencias comerciales del catálogo | No tenían importador independiente XLSX/CSV. No se presenta un reporte como plantilla de importación. Bodegas predeterminadas se actualizan atómicamente y por tenant. |
| Ventas históricas | Plantilla XLSX y exportación importable XLSX/CSV desde el consolidado | Deduplicación de comprobantes. Histórico no altera inventario/contabilidad; migración y venta nueva conservan motores oficiales y pruebas existentes. Un comprobante importado no se sobrescribe como un maestro. |
| Comprobantes XML de ventas | XML SRI mediante los importadores existentes | Conservan formato y reglas documentales; no se emiten ni autorizan comprobantes reales en estas pruebas. |
| Compras | XML/TXT SRI mediante los importadores existentes | Los reportes XLSX/PDF de compras son informativos; no son archivos de carga. Regresión de compras aprobada. |
| Plan de cuentas | Plantilla XLSX y exportación oficial XLSX/CSV compatibles | Tres modos; referencias por código; actualiza descripción/referencias permitidas, conserva estructura y no genera asientos. |
| Saldos iniciales por cobrar/pagar | Plantillas CSV/XLSX y exportaciones CSV/XLSX compatibles | Identificación y número/fecha del documento determinan deduplicación. No modifica saldos ya importados ni simula cobros o asientos. |
| Conciliación bancaria | Plantilla CSV de estado bancario y lectura CSV/XLSX existentes | Previsualización/confirmación de líneas con las reglas de conciliación; los reportes de movimientos siguen siendo informativos. |
| Reportes contables, financieros y generales | PDF/XLSX/CSV informativos | No se anuncian como archivos reimportables. CSV exportado protegido contra inyección de fórmulas. |
| Puente ERPNext antiguo | Plantillas CSV de clientes/productos; tres modos de previsualización/confirmación | Integración externa separada del catálogo nativo. Contrato aislado probado; no se certifica una vuelta contra ERPNext remoto ni se inventan credenciales. |

## Seguridad de archivos y entradas

El lector compartido limita archivos a 5 MB, 2.000 filas y 150 columnas; tesorería mantiene su límite inferior de 4 MB/1.000 filas. Los cuerpos JSON y multipart se acotan mientras se leen. El XLSX se inspecciona antes de cargar ExcelJS: estructura ZIP, cantidad de entradas, tamaño expandido total/por entrada, relación de compresión, traversal, macros, objetos incrustados, fórmulas, enlaces externos y entidades XML. Se rechazan encabezados equivalentes duplicados, IDs internos, fórmulas y celdas excesivas. Se verificaron archivos XLSX/CSV reales, ZIP comprimido abusivamente y referencias externas.

Los teléfonos `+593…` y códigos `000123` se conservan. Los números ambiguos `1,234` y `1.234` se rechazan; los formatos inequívocos y celdas numéricas reales se normalizan sin cambiar la precisión monetaria permitida. Booleanos inválidos y fechas inexistentes/ambiguas se rechazan. Fechas sin zona usan Ecuador; un timestamp con zona conserva su instante y las fechas Excel con hora conservan esa hora.

## Validación y evidencia

Los resultados finales y códigos de salida están en [validation-results.json](evidence/phase12/validation-results.json). El [manifiesto de archivos](evidence/phase12/changed-files.md) incluye archivos nuevos, modificaciones anteriores conservadas y cambios de cierre.

- 35 ejecuciones de regresión: 1.715 pruebas aprobadas (actualizado tras cierre de Fases 13-14), cero fallos y 46 omitidas (PostgreSQL y API con DB). Incluyen 50 del asistente SRI; 60 de soporte/creación rápida; clientes/proveedores; productos/inventario; POS/factura/proformas; compras/ventas; tesorería/contabilidad; SRI; legales; API v1; catálogo/reservas y autenticación móvil. Incluyen una prueba de contrato ERPNext con dobles externos; no es una ejecución remota.
- 17 pruebas adicionales con PostgreSQL local aislado: plantillas oficiales y exportaciones reales XLSX/CSV, tres modos, reintentos/concurrencia, identidad y alcances de soporte, rechazo de IDs ajenos, límites de plan, actualizaciones parciales, ambigüedad y traslado de maestros entre empresas. El catálogo reimportado conserva las reservas existentes y resuelve las referencias por los IDs del destino.
- Navegador autenticado con sesión HMAC real de un administrador de prueba, servidor Next y PostgreSQL reales, sin interceptar HTTP: catálogo/modalidades, factura con cantidades/descuentos/observaciones y cliente conservados al crear otra línea, servicio desde POS, importación de inventario desde soporte con stock real, bloqueo financiero/SRI y salida al panel. Se usó el proveedor local `current`; el login interactivo remoto de Clerk no fue ejecutado.
- Migración aplicada sobre un esquema `a27e131` nuevo con datos históricos: conservación de tenant/usuario/productos, autorización obligatoria, unicidad de sesión activa, FK compuesta de auditoría y permanencia de los dos triggers de reservas de Fase 10.
- Prisma validate/generate, TypeScript completo y ESLint de todos los archivos fuente modificados se ejecutan mediante `verify-build.cjs`, que detiene la secuencia si un comando falla. El build usa Webpack y heap máximo de 3 GB, igual que el Dockerfile. El primer intento con Turbopack se interrumpió por presión de memoria local; no se contabiliza como build aprobado.

Las bases y logs de prueba se conservan en `/tmp/facturom-phase12-evidence`; los fixtures de sesión son privados y no se copian a la documentación. Las capturas contienen únicamente empresas y contactos sintéticos:

- [Modalidades del catálogo](evidence/phase12/products-import-modes.png).
- [Modal de creación rápida](evidence/phase12/quick-product-modal.png).
- [Creación rápida en factura](evidence/phase12/quick-product-invoice.png).
- [Creación rápida en POS](evidence/phase12/quick-product-pos.png).
- [Soporte e importación de inventario](evidence/phase12/support-tenant-import.png).

## Fallos anteriores y límites de la comprobación

Se extrajo `a27e131` a un directorio temporal independiente, conservando el checkout de trabajo. Sobre la misma base aislada se reprodujeron los cuatro fallos de API v1 y los cinco del adaptador de tesorería. La comparación de conteos y casos está en la evidencia JSON.

Los fallos de API se debían a fixtures/expectativas: nota de crédito sin ítems de factura origen, cierre de caja sin sessionId, expectativa antigua de bloqueo de anulación frente al motor vigente de obligaciones de devolución, y efectos en cascada sobre el documento SRI. Se corrigieron las pruebas para comprobar el flujo oficial y la obligación real de devolución, sin simular movimientos financieros. El adaptador de tesorería no reconocía el lock de disponibilidad incorporado en Fase 10; se añadió el soporte del lock y se verificó por separado en PostgreSQL. Las expectativas antiguas de contactos ficticios, IVA no compatible y CTA azul se actualizaron a los requisitos actuales.

No se ejecutó Docker en este equipo porque el CLI no está instalado. No se verificaron un login interactivo de Clerk, ERPNext remoto, emisión SRI real, workers ni integraciones externas. No son resultados aprobados ni se sustituyeron por credenciales inventadas. El build usa la clave **publicable** existente obtenida de la página pública de acceso; no se obtuvo ni usó una clave secreta de Clerk. La validación autenticada usa exclusivamente identidades y tenants de prueba locales.

## Migración pendiente desde a27e131

Únicamente `prisma/migrations/20261216000100_phase12_support/migration.sql`: enum de estado, tablas de sesiones/auditoría, índices, FKs y restricciones de soporte. Es aditiva y no elimina ni reescribe tablas comerciales. Los cambios de Fase 11, importación y creación rápida no requieren otras columnas. La idempotencia usa AuditLog existente.

## Despliegue consolidado preparado, no ejecutado

Desde el directorio del proyecto en Ubuntu, con el contenido local revisado trasladado al servidor y la configuración vigente conservada. Estos comandos son instrucciones; no se ejecutaron contra producción.

1. Conservar una copia de seguridad verificable de PostgreSQL y de los volúmenes seguros existentes. No realizar limpieza adicional. Registrar la imagen actualmente en ejecución:

   ```sh
   FACTUROM_PREVIOUS_IMAGE=$(docker inspect --format '{{.Image}}' app-bionvers-dashboard)
   docker image tag "$FACTUROM_PREVIOUS_IMAGE" facturom-dashboard:before-phase12-20261216
   ```

2. Conservar `.env.production`, los secretos existentes y la configuración real de Clerk. `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` y `NEXT_PUBLIC_APP_URL` deben corresponder a esta instalación; son argumentos de build. `APPSOLUX_AUTH_PROVIDER=clerk` debe coincidir en build y runtime. `CLERK_SECRET_KEY`, `DATABASE_URL`, secretos de sesión y la lista `APPSOLUX_INTERNAL_ADMIN_EMAILS` permanecen en runtime. No introducir secretos en build args. No cambiar planes, precios, trial ni contratos.

   ```sh
   docker compose --env-file .env.production -f docker-compose.prod.yml config --quiet
   docker compose --env-file .env.production -f docker-compose.prod.yml build app-bionvers-dashboard
   ```

   El Dockerfile conserva Node 20 Alpine, generación Prisma, salida standalone, dependencias completas para mantenimiento, certificados/XML/imagenes en volúmenes y usuario sin privilegios. Compila con `NODE_OPTIONS=--max-old-space-size=3072 npm run build -- --webpack`. `unzipper` se externaliza para no empaquetar su conector S3 opcional no utilizado.

3. Revisar el estado real de migraciones del servidor frente a `a27e131`. Aplicar la migración con la imagen nueva y después sustituir la aplicación:

   ```sh
   docker compose --env-file .env.production -f docker-compose.prod.yml run --rm --no-deps app-bionvers-dashboard npx prisma migrate deploy
   docker compose --env-file .env.production -f docker-compose.prod.yml up -d --no-deps app-bionvers-dashboard
   docker compose --env-file .env.production -f docker-compose.prod.yml ps
   docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail=100 app-bionvers-dashboard
   ```

4. Comprobar salud, login real de Clerk, asistente SRI, catálogo/galería, API v1 y reservas. Hacer las comprobaciones de soporte/importación sobre una empresa de prueba autorizada, salir del soporte y verificar los registros de auditoría. No emitir comprobantes tributarios para esta comprobación.

## Recuperación

La imagen anterior puede operar con las tablas nuevas sin usarlas. Para volver al código anterior, mantener base y volúmenes y utilizar una sobreescritura de Compose que apunte a `facturom-dashboard:before-phase12-20261216`, con `pull_policy: never`; iniciar con `up -d --no-deps --no-build`. Comprobar que se está usando la etiqueta anterior antes de sustituir el contenedor. No ejecutar `migrate reset`, no eliminar tablas de auditoría y no revertir datos comerciales. Restaurar la copia de seguridad solo si existe un incidente de datos confirmado y un procedimiento de recuperación aprobado.

## Reproducir comprobaciones locales

Los scripts exigen una URL explícita de PostgreSQL en localhost/127.0.0.1 y nombre terminado en `_test`:

```sh
export FACTUROM_PHASE12_TEST_DATABASE_URL='postgresql://USUARIO@127.0.0.1:5432/facturom_phase12_test'
export FACTUROM_API_TEST_DATABASE_URL="$FACTUROM_PHASE12_TEST_DATABASE_URL"
node scripts/phase12/verify-migration.cjs
node scripts/phase12/run-regressions.cjs
node --experimental-test-module-mocks --conditions=react-server --import tsx --test lib/core/phase12-postgres.test.ts
node scripts/phase12/verify-build.cjs
```

`verify-migration.cjs` crea y conserva una base local nueva; no prepara automáticamente la base elegida para las suites. Esta debe tener el esquema completo, la migración de soporte y los guards originales de catálogo. `verify-build.cjs` requiere la clave publicable existente de Clerk por entorno o `FACTUROM_PHASE12_CLERK_PUBLIC_KEY_FILE`. Para navegador, generar el fixture privado con `FACTUROM_PHASE12_BROWSER_FIXTURE` al ejecutar las pruebas PostgreSQL y ejecutar después `verify-browser.cjs`; requiere Chrome/Playwright existente. La documentación no incluye tokens ni secretos del fixture.

## Dictamen

**Preparado localmente para un único despliegue consolidado.** Los 1.706 casos de prueba, navegador, migración y verificaciones de producción locales finalizaron correctamente; los códigos de salida se conservan en la evidencia JSON. ESLint cubre 149 archivos fuente, sin errores ni advertencias. El despliegue y la comprobación posterior con los servicios reales siguen sin ejecutarse por las restricciones expresas del propietario. No se ha hecho commit, push, despliegue, modificación de datos de producción, cambios en Facturom Mobile, Sofía, Ely, contratos publicados, precios/trial, workers, Chatwoot o Evolution API.
