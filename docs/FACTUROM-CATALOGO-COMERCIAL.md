# Facturom: catálogo comercial e integraciones IA

Fecha: 13 de diciembre de 2026 (America/Guayaquil). Desarrollo local; sin despliegue, push ni cambios en Sofía, Ely, n8n o Chatwoot.

## Auditoría inicial y reutilización

| Área | Estado anterior | Resultado |
| --- | --- | --- |
| `LightweightProduct` | Nombre, descripción, comentario adicional, códigos, cuatro precios, stock y bodegas existentes | Se reutilizan, sin duplicar descripción ni información adicional |
| `imageStorageKey` | Referencia única, sin galería ni descarga API v1 | Se mantiene como referencia a la principal; registro diferido de imágenes anteriores al abrir la galería |
| Almacenamiento | Servicio local; validaba extensión/MIME declarados, sin decodificación ni aislamiento estricto de rutas | Se amplía el servicio existente; no se agrega otro catálogo ni almacenamiento externo |
| Docker | Bind mount persistente de `product-images` ya configurado | Se reutiliza sin cambiar el compose |
| Formularios | Editor de inventario con pestañas; sin carga de fotografías | Nueva pestaña «Catálogo comercial» y galería en creación/edición |
| Integración | Registro de rutas, gateway, claves, roles, scopes, auditoría, límites e idempotencia PostgreSQL | Se reutilizan; dos rutas de fotografías, sin duplicar productos/clientes/stock/pedidos |
| Inventario | Saldos físicos por bodega y actualización transaccional, sin reservas | Reservas al confirmar, exclusión mutua, lectura consistente y guardas SQL |
| Órdenes | Borrador/confirmada/cancelada/convertida; confirmación no reservaba | Confirmación reserva; cancelación libera; venta consume reserva en la misma transacción |
| Conversión web | Creaba borrador; no transportaba correctamente líneas y origen hasta la venta | Usa `lines`, `unitPrice`, descuento porcentual y `sourceOrderId` hasta el servicio de venta |
| Clientes | `customerType`, `groupName`, `balance`, `isActive`; sin autorización de crédito/despacho | Se reutilizan y solo se añaden autorización, anticipo, plazo, límite y bloqueo comercial |

## Implementación

Producto: `commercialName`, `searchAliases`, `commercialDescription`, `benefits`, `composition`, `usageInstructions`, `precautions`, `wholesaleEnabled`, `retailEnabled`, `wholesaleMinimum`, `wholesalePriceLevels`, `retailPriceLevels`. Datos opcionales; los productos anteriores conservan valores y referencias. Alias se normalizan a minúsculas; la búsqueda admite coincidencia exacta de alias y parcial de nombre/códigos. `description` y `additionalComment` mantienen sus usos existentes. Las empresas redactan el contenido; no se generan afirmaciones sanitarias.

Galería: selección múltiple, visualización, clasificación, principal, orden, reemplazo y eliminación. Hasta 20 fotos/producto, 5 MiB/foto, 25 MiB/carga. JPG/JPEG/PNG/WEBP; validación de extensión, MIME real, decodificación, dimensiones (mínimo 16 px, máximo 12.000 px por lado y 40 megapíxeles), rechazo de animación y reescritura que elimina metadatos/payloads añadidos. Se conserva resolución para etiquetas: JPEG calidad 95, PNG comprimido y WEBP sin pérdida. Un archivo inválido rechaza la carga completa. El reemplazo conserva el identificador y deshabilita su uso externo hasta nueva autorización.

`ProductImage` guarda referencias y metadatos, sin binarios ni Base64. La FK compuesta impide asignar imágenes a otro tenant. Un índice parcial garantiza una sola principal. Las imágenes anteriores se registran una vez y permanecen privadas; si el archivo anterior es inválido o falta, se conserva `imageStorageKey` y no se fabrica una imagen.

Almacenamiento: clave única `{tenant}/{product}/{uuid}.{ext}`; compatibilidad con `{tenant}/{uuid}.{ext}` anterior. Archivos 0600 y directorios nuevos 0700. Validación de claves y directorios reales, rechazo de symlinks y apertura `O_NOFOLLOW`. Reserva de 100 MiB libres en disco y cuota predeterminada de 1 GiB/tenant, incluyendo archivos retenidos. `ProductImageStorage` abstrae escritura/lectura/eliminación para sustituir posteriormente el adaptador local sin cambiar agentes o API. `sharp` se declara dependencia directa; ya estaba instalado por Next.js.

Clientes: nuevas condiciones `dispatchWithoutAdvance=false`, `prepaymentRequired=true`, `creditTermsDays=null`, `creditLimit=null`, `commercialBlocked=false`. La clasificación sigue usando **`customerType`**; no se crea una clasificación duplicada. Solo owner/admin editan las condiciones en la ficha del cliente; cada cambio genera auditoría. Las credenciales API no pueden modificar autorizaciones, anticipo, plazo, límite o bloqueo. En ventas API, un saldo a crédito exige autorización explícita, ausencia de bloqueo, plazo y límite suficientes. El saldo acumulado se comprueba dentro de la transacción de venta. Las operaciones web de personal conservan sus permisos actuales.

## Inventario y reservas

- Crear orden genera borrador y no promete stock. Las líneas de texto libre anteriores pueden guardarse en borrador; confirmar requiere productos identificados. Confirmar reserva la demanda acumulada de todos sus ítems por bodega.
- Se agregan líneas duplicadas y componentes compartidos de combos. Servicios y productos sin control no reservan unidades. Combos vacíos, anidados o con componentes ajenos/inactivos se rechazan al reservar.
- Ventas, confirmaciones y actualizaciones compartidas de saldos serializan por tenant con bloqueo PostgreSQL transaccional. Guardas SQL adicionales impiden reducir, mover o eliminar un saldo comprometido y serializan reservas contra el saldo físico.
- `GET /inventory/stock` lee saldos y reservas en la misma transacción `REPEATABLE READ`; devuelve físico, reservado y disponible.
- Vencimiento técnico predeterminado: 30 minutos (`SALES_ORDER_RESERVATION_MINUTES`, rango 1–10.080). Las reservas vencidas dejan de restar disponibilidad inmediatamente, sin depender de cron. Se comparan tiempos SQL en UTC, aunque PostgreSQL use America/Guayaquil.
- Cancelar elimina reservas. Una orden vencida requiere cancelación y un nuevo pedido confirmado; no se renueva automáticamente.
- `POST /sales` con `sourceOrderId` exige orden confirmada, mismo cliente, bodega, productos y cantidades. Revalida composición/control de inventario. Libera su reserva y descuenta físico **en la misma transacción**; un error revierte ambos efectos.
- La orden queda `CONVERTED` con `convertedSaleId`; una segunda conversión se rechaza. Reintentos de la misma petición API usan la idempotencia existente.
- Órdenes históricas confirmadas sin reservas se pueden convertir tras revalidar disponibilidad; no se reserva retroactivamente stock que ya pudo haberse vendido.
- Los ajustes antiguos sin bodega rechazan cambios si el producto tiene reservas vigentes; se usa el ajuste por bodega existente.

## Migración

`prisma/migrations/20261213000100_commercial_catalog/migration.sql`.

Añade campos, `ProductImage`, `InventoryReservation`, índices, FK compuestas, restricciones y triggers. No elimina columnas/tablas ni transforma destructivamente datos previos. No modifica scopes guardados. Regenerar cliente Prisma después de aplicar la migración durante el futuro despliegue consolidado. **No se ejecutó migración ni despliegue en producción.**

La validación local también aplica la migración legal pendiente `20261214000100_legal_approval_record` para comprobar convivencia entre fases; ese desarrollo conserva su autoría y alcance independientes.

## API y scopes definitivos

Base: `https://<dominio-facturom>/api/v1`. Secreto únicamente en `Authorization: Bearer <API_KEY>` o `X-API-Key`; nunca en URLs. La empresa se resuelve desde la clave. No enviar `tenantId`.

| Método y ruta | Scopes |
| --- | --- |
| GET `/products`, `/products/{id}` | `products:read`; `products:images:read` para incluir fotos |
| GET `/products/{id}/images` | `products:read`, `products:images:read` |
| GET `/products/{id}/images/{imageId}` | `products:read`, `products:images:read` |
| GET `/inventory/stock` | `stock:read` |
| GET `/customers`, `/customers/{id}` | `customers:read`; `customers:terms:read` para las condiciones nuevas |
| POST `/proformas` | `proformas:create` |
| POST `/sales/orders` | `orders:create` |
| GET `/sales/orders`, `/sales/orders/{id}` | `orders:read` |
| POST `/sales/orders/{id}/confirm`, `/cancel` | `orders:update` |
| POST `/sales` con `sourceOrderId` (si se autoriza conversión) | `sales:create` |

Ely: seleccionar explícitamente `products:read`, `products:images:read`, `stock:read`, `customers:read`, `customers:terms:read`, `proformas:create`, `proformas:read`, `orders:create`, `orders:read`, `orders:update`. Agregar `warehouses:read` si consultará bodegas. `sales:create` es opcional para registrar ventas; no es necesario para consultar y reservar pedidos. No conceder administración de productos, precios, cartera, claves o condiciones de crédito a una credencial operativa de ventas.

Catálogo de scopes versión 2. **Full Access sigue siendo un snapshot explícito:** ninguna clave anterior recibe permisos nuevos automáticamente. La revocación, membresía y rol se revalidan en cada solicitud. `customers:terms:read` condiciona también los clientes anidados en ventas; las rutas privadas y `storageKey` nunca se publican.

Las rutas web de galería permanecen bajo `/api/inventory/products/{productId}/images[/{imageId}]` con sesión y permisos ERP (lectura/administración); no son endpoints adicionales para n8n. Condiciones administrativas: PATCH `/api/basic/customers/{customerId}/commercial-terms`, solo sesión owner/admin.

## Ejemplos de solicitudes y respuestas

IDs y dominio son marcadores de ejemplo. Los decimales de PostgreSQL se serializan como cadenas. `requestId` lo genera el gateway. Las respuestas de producto/cliente incluyen los campos operativos existentes; aquí se muestran los campos relevantes para integrar.

### Consultar catálogo mayorista y alias

```http
GET /api/v1/products?q=hidratante&channel=wholesale&page=1&pageSize=50
Authorization: Bearer <API_KEY>
```

```json
{
  "ok": true,
  "data": {
    "items": [{
      "id": "<PRODUCT_ID>",
      "primaryCode": "CREMA-001",
      "name": "Crema corporal",
      "commercialName": "Crema corporal suave",
      "searchAliases": ["hidratante", "cuerpo"],
      "description": "Descripción general existente",
      "commercialDescription": "Contenido redactado por la empresa",
      "benefits": "Beneficios autorizados por la empresa",
      "composition": "Ingredientes según etiqueta",
      "usageInstructions": "Instrucciones según etiqueta",
      "precautions": "Precauciones según etiqueta",
      "additionalComment": "Información adicional existente",
      "wholesaleEnabled": true,
      "wholesaleMinimum": "6",
      "wholesalePriceLevels": ["price3"],
      "price3": "8",
      "authorizedPrices": {"price3": "8"},
      "images": [{
        "id": "<IMAGE_ID>", "mimeType": "image/jpeg", "byteSize": 143520,
        "width": 1600, "height": 1200, "category": "FRONT", "position": 0,
        "isPrimary": true, "externalEnabled": true,
        "downloadUrl": "/api/v1/products/<PRODUCT_ID>/images/<IMAGE_ID>"
      }]
    }],
    "total": 1
  },
  "meta": {"page": 1, "pageSize": 50, "requestId": "<REQUEST_ID>"}
}
```

`channel=wholesale|retail` devuelve solo los niveles seleccionados para ese canal. Sin `channel`, `products:read` conserva los cuatro precios del contrato anterior. No se introducen restricciones por clave a niveles individuales. Un canal sin habilitación explícita devuelve `authorizedPrices: {}`. No interpretar un campo comercial vacío como autorización o recomendación.

Detalle: `GET /api/v1/products/<PRODUCT_ID>?channel=wholesale`; lista de fotos: `GET /api/v1/products/<PRODUCT_ID>/images`. Esta última devuelve `{"ok":true,"data":[<metadatos anteriores>],"meta":{"requestId":"<REQUEST_ID>"}}`.

### Existencias por bodega

```http
GET /api/v1/inventory/stock?productId=<PRODUCT_ID>&warehouseId=<WAREHOUSE_ID>
Authorization: Bearer <API_KEY>
```

```json
{
  "ok": true,
  "data": {"items": [{
    "id": "<BALANCE_ID>", "productId": "<PRODUCT_ID>", "warehouseId": "<WAREHOUSE_ID>",
    "quantity": "100", "physicalQuantity": "100", "reservedQuantity": "12", "availableQuantity": "88",
    "product": {"id": "<PRODUCT_ID>", "name": "Crema corporal", "primaryCode": "CREMA-001"},
    "warehouse": {"id": "<WAREHOUSE_ID>", "name": "Principal"}
  }], "total": 1},
  "meta": {"page": 1, "pageSize": 50, "requestId": "<REQUEST_ID>"}
}
```

La lectura no compromete unidades: confirmar el pedido revalida y reserva.

### Cliente y condiciones

```http
GET /api/v1/customers/<CUSTOMER_ID>
Authorization: Bearer <API_KEY>
```

```json
{
  "ok": true,
  "data": {
    "customer": {
      "id": "<CUSTOMER_ID>", "name": "Cliente nuevo", "customerType": "Mayorista",
      "groupName": "Grupo existente", "isActive": true, "balance": "0",
      "dispatchWithoutAdvance": false, "prepaymentRequired": true,
      "creditTermsDays": null, "creditLimit": null, "commercialBlocked": false
    },
    "summary": {"totalSales": 0, "totalPurchased": "0", "pendingBalance": "0", "lastSaleAt": null},
    "recentSales": []
  },
  "meta": {"requestId": "<REQUEST_ID>"}
}
```

La estructura de `summary` conserva el contrato del servicio existente. `GET /customers?q=<texto>` devuelve `data.items` y `data.total`. Sin `customers:terms:read` se omiten los cinco campos nuevos. Intentar modificarlos por PATCH `/customers/{id}` devuelve 403 `CUSTOMER_TERMS_READ_ONLY`.

### Crear proforma con precios existentes

```http
POST /api/v1/proformas
Authorization: Bearer <API_KEY>
Content-Type: application/json
Idempotency-Key: <EVENT_ID>-proforma

{"customerId":"<CUSTOMER_ID>","items":[{"productId":"<PRODUCT_ID>","quantity":6,"unitPrice":8}]}
```

Respuesta 201 de ejemplo para un producto con IVA 0%:

```json
{
  "ok": true,
  "data": {
    "id": "<PROFORMA_ID>", "tenantId": "<TENANT_RESUELTO_POR_LA_CLAVE>",
    "number": "PRO-2026-000001", "customerId": "<CUSTOMER_ID>",
    "customerSnapshot": {"name":"Cliente","tradeName":null,"identification":"<IDENTIFICATION>","phone":null,"email":null,"address":null},
    "establishmentId": null, "establishmentSnapshot": null,
    "issueDate": "2026-12-13T17:00:00.000Z", "validUntil": null,
    "sellerId": "<USER_RESUELTO_POR_LA_CLAVE>", "sellerName": "Usuario autorizado",
    "observation": null, "subtotal": "48", "discount": "0", "tax": "0", "total": "48", "status": "ACTIVE",
    "createdBy": "<USER_RESUELTO_POR_LA_CLAVE>",
    "createdAt": "2026-12-13T17:00:00.000Z", "updatedAt": "2026-12-13T17:00:00.000Z",
    "items": [{
      "id":"<LINE_ID>","proformaId":"<PROFORMA_ID>","productId":"<PRODUCT_ID>",
      "code":"CREMA-001","productName":"Crema corporal","description":"Descripción general existente",
      "quantity":6,"unitPrice":"8","discount":"0","taxRate":"0","subtotal":"48","tax":"0","total":"48","observation":null
    }]
  },
  "meta": {"requestId":"<REQUEST_ID>"}
}
```

Las fechas, numeración e identidad las genera el servicio existente; los impuestos reales corresponden al producto. Las proformas no reservan stock.

### Crear, confirmar y cancelar pedido

```http
POST /api/v1/sales/orders
Authorization: Bearer <API_KEY>
Content-Type: application/json
Idempotency-Key: <EVENT_ID>-order

{
  "customerId":"<CUSTOMER_ID>","warehouseId":"<WAREHOUSE_ID>",
  "subtotal":48,"discount":0,"tax":0,"total":48,
  "items":[{"productId":"<PRODUCT_ID>","productName":"Crema corporal","quantity":6,"unitPrice":8,"discount":0,"taxRate":0,"subtotal":48,"tax":0,"total":48}]
}
```

```json
{"ok":true,"data":{"ok":true,"id":"<ORDER_ID>","number":1},"meta":{"requestId":"<REQUEST_ID>"}}
```

```http
POST /api/v1/sales/orders/<ORDER_ID>/confirm
Authorization: Bearer <API_KEY>
Content-Type: application/json
Idempotency-Key: <EVENT_ID>-confirm

{}
```

Respuesta 200: `{"ok":true,"data":{"ok":true,"status":"CONFIRMED"},"meta":{"requestId":"<REQUEST_ID>"}}`. Sin disponible: 422 `BUSINESS_VALIDATION` y ninguna reserva parcial. Consultar la orden muestra `reservationExpiresAt`. La fecha de vencimiento es operativa, no una garantía de despacho.

Cancelar usa POST `/sales/orders/<ORDER_ID>/cancel`, cuerpo `{}` y otra clave estable `<EVENT_ID>-cancel`. Responde 200 con `status: "CANCELLED"` y libera sus reservas.

Para convertir, con autorización comercial y scope `sales:create`:

```http
POST /api/v1/sales
Authorization: Bearer <API_KEY>
Content-Type: application/json
Idempotency-Key: <EVENT_ID>-sale

{"sourceOrderId":"<ORDER_ID>","customerId":"<CUSTOMER_ID>","warehouseId":"<WAREHOUSE_ID>","paymentMethod":"credit","paidAmount":0,"items":[{"productId":"<PRODUCT_ID>","quantity":6,"unitPrice":8}]}
```

Devuelve la venta persistida (`data.id`, `data.total`, `data.items`, `data.payments`) y vincula `convertedSaleId`. Un cliente nuevo no autorizado recibe 422; no se crea venta ni se consume su reserva. Los ejemplos de crédito requieren autorización administrativa, plazo y límite reales. No registran depósitos ni pagos por sí solos fuera del flujo de ventas existente.

### Descarga binaria desde n8n

Nodo **HTTP Request**:

```json
{
  "method": "GET",
  "url": "={{ $env.FACTUROM_ORIGIN + $json.downloadUrl }}",
  "authentication": "genericCredentialType",
  "genericAuthType": "httpHeaderAuth",
  "options": {"response": {"response": {"responseFormat": "file", "outputPropertyName": "data"}}}
}
```

Credencial Header Auth: nombre `Authorization`, valor `Bearer <API_KEY>` guardado en credenciales de n8n. `FACTUROM_ORIGIN` es el origen HTTPS de Facturom, sin `/api/v1` final. La URL de descarga es relativa a ese origen. Configurar **Response Format: File**, **Put Output in Field: data**; el siguiente nodo recibe `$binary.data` y puede enviarlo como adjunto de Chatwoot desde el flujo independiente. No convertir el JSON de metadatos a imagen, no enviar la clave a Chatwoot y no reenviar autenticación a orígenes ajenos.

Respuesta de descarga: HTTP 200, `Content-Type: image/jpeg|image/png|image/webp`, `Content-Length`, `Content-Disposition: attachment`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`; cuerpo binario real, sin envoltorio JSON. Foto ajena, deshabilitada o ausente: 404; scope ausente: 403; clave revocada: 401.

## Persistencia, mantenimiento y respaldo

Volumen existente en `docker-compose.prod.yml`:

```yaml
volumes:
  - /home/ubuntu/appsolux-secure/product-images:/app/.appsolux-secure/product-images
```

Variables documentadas en `.env.production.example`:

```dotenv
PRODUCT_IMAGE_STORAGE_PATH=/app/.appsolux-secure/product-images
PRODUCT_IMAGE_TENANT_QUOTA_BYTES=1073741824
SALES_ORDER_RESERVATION_MINUTES=30
```

Ubuntu: preparar el directorio del host para UID/GID 1001 del contenedor, permiso 0700; conservar el bind mount al reconstruir. Para desarrollo local elegir una carpeta persistente escribible mediante `PRODUCT_IMAGE_STORAGE_PATH`. No publicar este directorio con Nginx/Next static. Cifrado y retención de respaldos siguen la infraestructura administrada por el operador.

Eliminar/reemplazar quita referencias dentro de la transacción y retiene el archivo 24 horas para limpieza segura y respaldos. Compensación de cargas fallidas elimina archivos escritos por esa carga; interrupciones del proceso se recuperan con el recolector. El recolector comprueba tanto `ProductImage` como `imageStorageKey`, serializa con cargas y omite enlaces simbólicos. Vista previa predeterminada:

```bash
npm run catalog:storage -- orphans
# Aplicar durante la ventana de mantenimiento elegida por el operador:
npm run catalog:storage -- orphans --apply
```

Respaldo conjunto, con `DATABASE_URL` y `PRODUCT_IMAGE_STORAGE_PATH` del entorno correcto ya configurados:

```bash
npm run catalog:storage -- backup /ruta-segura/respaldo-nuevo
```

Requiere `pg_dump` compatible y `tar` en el entorno de mantenimiento. Genera `database.dump`, `product-images.tar.gz`, `manifest.json`; el manifiesto completo solo se escribe si ambos respaldos finalizaron. El secreto de PostgreSQL pasa por entorno, no argumentos ni logs. Bloqueo de mantenimiento impide limpieza concurrente. Primero se copia el snapshot de DB y después los archivos retenidos; las subidas concurrentes solo pueden añadir archivos extra sin referencia en ese snapshot. Si queda `.maintenance.lock` tras una interrupción, verificar que no haya mantenimiento activo antes de retirarlo.

Restauración: detener escrituras del entorno **de destino**, restaurar `database.dump` con `pg_restore` en una DB vacía y el archivo de fotos con `tar -xzf` en un volumen vacío controlado; comprobar integridad del archivo antes de extraer, reponer UID/GID 1001 y permisos; configurar el mismo volumen/ruta, validar las referencias y solo entonces reabrir escrituras. No restaurar ni migrar producción desde estas pruebas. `test:catalog-migration` realiza un respaldo y restauración reales en PostgreSQL y directorios temporales, además de comprobar compatibilidad con datos anteriores.

## Validación local

Resultados ejecutados en esta sesión, sin pruebas omitidas para el catálogo:

| Verificación | Resultado |
| --- | --- |
| Catálogo: validación de entrada, imágenes y seguridad + PostgreSQL real | **22/22** (9 unitarias, 13 PostgreSQL) |
| HTTP con sesión, permisos, límite multipart y errores sin rutas privadas | **3/3** |
| Seguridad de API v1 y coherencia de OpenAPI/scopes | **19/19** |
| Navegador Chromium con componentes reales | **PASS**, 4 recorridos; sin errores de navegador |
| Migración, preservación de registros, compatibilidad con fase legal, respaldo/restauración reales | **PASS**, sin diferencias Prisma en la base temporal |
| Inventario existente | **179/179** |
| Proformas/POS existente | **7/7** |
| Compras existente | **48/48** |
| ESLint de archivos de este desarrollo, incluidos servicios compartidos | **PASS** |
| `npm run lint` general | **33 errores, 58 advertencias**, en archivos ajenos a este desarrollo |
| Suite PostgreSQL general de API | **20/24**, mismos cuatro fallos reproducidos sobre una copia limpia de `HEAD` |
| `npm run build`, incluido chequeo TypeScript | **PASS**, incluidas generación de 409 páginas y comprobación TypeScript final; 25 advertencias de tracing en otros servicios de almacenamiento existentes |

Fallos generales de API reproducidos también en `HEAD`: nota de crédito de prueba con ítem ajeno a factura (422 frente a 201 esperado); flujo de tesorería de prueba (422 frente a 201); anulación de venta con cobro (200 frente a 409 esperado); descarga/validación SRI de prueba (404 frente a 422 esperado). No se corrigieron aquí para preservar el alcance de las fases respectivas. El fixture de cliente de las pruebas antiguas se actualizó con una autorización administrativa explícita para que sus ventas a crédito no dependan de autorización implícita.

La comprobación independiente `npx tsc --noEmit` y las compilaciones completas fueron satisfactorias. El lint general y esos cuatro casos previos siguen siendo bloqueos para declarar todas las verificaciones del repositorio en verde; no invalidan los resultados del catálogo ni se presentan como aprobados.

Comandos reproducibles:

```bash
FACTUROM_API_TEST_DATABASE_URL='postgresql://<usuario>@127.0.0.1:5432/<base>_test' npm run test:catalog
npm run test:catalog-http
npm run test:catalog-browser
npm run test:catalog-migration
npm run test:api
npm run test:inventory
npm run test:proformas
npm run test:purchases
npx tsc --noEmit
npm run lint
npm run build
```

Las pruebas PostgreSQL exigen URL explícita a localhost y nombre terminado en `_test`; sin URL, sus casos se omiten. No confundir omisión con validación. La migración se aplica solo en la base aislada preparada para pruebas. El verificador de migración crea/elimina únicamente sus bases locales temporales y también comprueba la migración legal pendiente.

## Archivos del desarrollo

- Datos: `prisma/schema.prisma`, nueva migración `20261213000100_commercial_catalog`.
- Producto: `lib/core/inventory-product-input.ts`, `inventory-products.ts`, `product-commercial-input.ts`, `product-image-storage.ts`, `product-images.ts`, `product-images-http.ts`, `product-image-maintenance.ts`.
- Inventario/ventas: `lib/core/inventory-reservations.ts`, `inventory-stock.ts`, `sales-documents.ts`, `lightweight-pos.ts`; `app/api/basic/sales/route.ts`, `app/api/facturacion/sales-orders/[orderId]/route.ts`, `components/appsolux/sales/invoice-editor.tsx`.
- Clientes: `lib/core/customer-commercial-terms.ts`, `components/appsolux/customers/customer-terms-editor.tsx`, `app/facturacion/customers/[customerId]/page.tsx`, ruta administrativa `commercial-terms`.
- UI de producto: `app/facturacion/products/product-form-client.tsx`, `product-commercial-fields.tsx`, `product-gallery.tsx`; rutas de galería bajo `app/api/inventory/products/[productId]/images`.
- API v1: `lib/integration-api/catalog.ts`, `routes.ts`, `operations.ts`, `contracts.ts`, `openapi.ts`, `commercial.ts`, `gateway.ts`, `serialization.ts`, `references.ts`; pantalla `app/settings/integrations/api-docs/page.tsx`.
- Pruebas: `lib/core/product-commercial.test.ts`, `product-images-http.test.ts`, `lib/integration-api/commercial-postgres.test.ts`; adaptación de fixture autorizado en `postgres.test.ts` y scope condicional en `security.test.ts`.
- Operación/pruebas: `scripts/catalog/storage.ts`, `verify-migration.mjs`, `verify-browser.cjs`; `package.json`, `package-lock.json`, `.env.production.example`.
- Documentación: este informe, `docs/FACTUROM_API.md` y nueva entrada en `docs/FACTUROM-CIERRE-MAESTRO.md`.

Los archivos legales previamente modificados y su migración pertenecen a la fase paralela y no forman parte de este catálogo.

## Pendientes funcionales y límites reales

- Despliegue consolidado, migración de producción, permisos del volumen real y conexión de n8n/Chatwoot quedan pendientes por instrucción expresa. Ninguna credencial ni agente fue creado/modificado.
- La empresa debe cargar contenido comercial, habilitar canales, seleccionar sus niveles y habilitar explícitamente cada fotografía; no se inventan mínimos, descuentos ni afirmaciones.
- La cantidad mínima mayorista se publica como condición; las reglas definitivas de precios, anticipos y descuentos siguen pendientes. Los adaptadores existentes de proformas/ventas aceptan precios explícitos como antes: este desarrollo no introduce un motor de reglas comerciales ni impide esos precios personalizados. El agente debe usar los niveles autorizados consultados.
- POS mantiene cantidades enteras para ventas; las reservas y saldos soportan decimales como los pedidos existentes. No se amplía aquí la venta POS fraccionaria.
- No se agregan reservas retrospectivas a órdenes históricas. Las reservas vencidas permanecen como trazabilidad hasta cancelación o una política futura de retención, pero no reducen disponible.
- El verificador Chromium usa componentes reales con HTTP simulado. PostgreSQL y API v1 se prueban con persistencia y binarios reales; no se ejecutó la conexión externa con n8n/Chatwoot ni una reconstrucción Docker en Ubuntu desde este equipo.
