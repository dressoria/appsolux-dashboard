BORRADOR NO PUBLICAR — versión 1.0.0 para revisión jurídica y operativa

POLÍTICA DE PRIVACIDAD DE FACTUROM
Vigencia: [PENDIENTE: fecha efectiva de publicación]. Versión: la indicada en esta publicación.

1. Identidad y roles
BICODEX SYSTEMS S.A.S., RUC 1793242481001, nombre comercial Facturom, domicilio Mariano Pozo, Quito, Ecuador, es responsable de los tratamientos propios necesarios para cuentas, contratación, administración comercial, seguridad y atención de derechos. Privacidad: facturomecuador@gmail.com. Notificaciones legales: facturomecuador@gmail.com. Soporte: facturomecuador@gmail.com. Evaluación de obligación de delegado: [PENDIENTE: evaluación documentada de obligatoriedad del delegado]. Contacto de delegado, si corresponde: [PENDIENTE: contacto del delegado si corresponde].
Cuando una empresa utiliza Facturom para gestionar datos de clientes, proveedores, empleados u otras personas, puede actuar como responsable de esos tratamientos. Facturom actúa como encargado en la medida en que procesa esos datos por cuenta e instrucciones documentadas de la empresa. El DPA regula esa relación. Estos roles no dependen solamente de la etiqueta contractual: se determinan por las finalidades y decisiones efectivas de cada tratamiento.

2. Datos tratados
Según las funciones utilizadas, pueden tratarse nombres, correos, identificadores de autenticación y representación; razón social, RUC, direcciones y contactos empresariales; membresías y permisos; datos de clientes y proveedores; documentos de ventas, compras, inventario, contabilidad e información tributaria o financiera incorporada por la empresa. Los pagos aportan plan, ciclo, importe, referencias, identificadores del proveedor, estados y períodos. En transferencias se conserva el comprobante cargado, que puede contener datos personales y bancarios: no deben adjuntarse datos innecesarios.
Se registran operaciones críticas, información técnica de seguridad y evidencia contractual: usuario, empresa, texto y versión, hash y fecha de servidor. Los metadatos técnicos adicionales solo se conservan según configuración aprobada, minimización y vencimiento; no se utiliza la aceptación contractual como autorización para publicidad. Paddle recibe los datos necesarios para su checkout y puede recoger directamente información de pago que no se envía a Facturom como número completo de tarjeta. Las integraciones habilitadas pueden tratar los datos necesarios para su función; la API exige credenciales y permisos específicos.

3. Finalidades y bases jurídicas
La cuenta, prestación contratada y soporte se gestionan sobre la base de la relación contractual y las medidas precontractuales que correspondan. La documentación y atención a autoridades se sustentan en las obligaciones legales concretamente aplicables. La seguridad y prevención de fraude pueden apoyarse en interés legítimo cuando proceda, previa evaluación de necesidad, proporcionalidad e impacto; no se invoca esa base de forma universal. Los tratamientos opcionales que requieran consentimiento deben ofrecer información específica, opción separada y revocación, sin condicionar indebidamente el servicio. La empresa cliente debe identificar la base jurídica de los datos que encarga tratar; no se presume que todos sus titulares consintieron ni que todo tratamiento requiere consentimiento.
La matriz operativa aprobada identifica finalidades y bases por conjunto de datos, destinatarios y operaciones: La matriz de tratamiento distinguirá cuentas y autenticación, contratación y pagos, soporte, seguridad, datos comerciales y tributarios tratados por encargo. Para cada categoría se documentarán titulares, datos, finalidades, base jurídica, destinatarios, conservación, medidas y transferencias. [PENDIENTE: validar y adjuntar registro de actividades real].. No se reutilizarán datos de una empresa para fines incompatibles ni para publicidad ajena sin una base válida y la información correspondiente.

4. Proveedores, integraciones y destinatarios
Clerk presta autenticación en el flujo configurado; Paddle procesa pagos recurrentes como Merchant of Record y realiza sus propios tratamientos del comprador. El software contempla integraciones de ERPNext, Chatwoot, n8n, Evolution y servicios Meta, cuya existencia en el código no acredita que todas estén activas ni que reciban todos los datos. La activación debe limitarse al alcance autorizado por cada empresa. Los servicios de infraestructura, base de datos, almacenamiento, comunicaciones y sus ubicaciones efectivas se detallan a continuación según inspección del código fuente:

Proveedores verificados en código:
- Clerk, Inc. (EE. UU.): autenticación, recibe email, nombre, identificadores de usuario. Encargado.
- Paddle.com Market Ltd (Reino Unido): pagos como Merchant of Record, recibe datos de checkout y comprador. Responsable independiente de la relación de compra.
- PostgreSQL: base de datos principal, todos los datos de la aplicación. Ubicación según variable DATABASE_URL del despliegue.
- Redis (ioredis): pub/sub de eventos de conversación. Ubicación según variable REDIS_URL del despliegue.
- Supabase: flujo de autenticación alternativo (legado). Ubicación según variable SUPABASE_URL del despliegue.
- SRI Ecuador (sri.gob.ec): servicios tributarios nacionales, datos fiscales. Ecuador.

Integraciones contempladas en código pero cuya activación depende de la configuración de cada empresa:
- Chatwoot (autoalojado): conversaciones y contactos.
- ERPNext (autoalojado): datos empresariales.
- n8n (autoalojado): flujos de aprovisionamiento.
- Evolution API (autoalojado): conexión WhatsApp.
- Meta API (Meta Platforms, EE. UU.): WhatsApp Cloud API, Instagram, Messenger.

[PENDIENTE: verificar entidades contractuales exactas, regiones de despliegue efectivas de PostgreSQL/Redis/Supabase, acuerdos de tratamiento y proveedor de correo electrónico]..
Pueden comunicarse datos a autoridades cuando exista obligación o requerimiento válido y a asesores o prestadores estrictamente necesarios bajo garantías adecuadas. No se afirma que todos los proveedores sean encargados: su papel debe evaluarse, particularmente en autenticación, pagos y obligaciones propias del proveedor. Los secretos de integración son de uso servidor; no deben incorporarse a comprobantes, contratos o logs públicos.

5. Transferencias internacionales
La utilización de proveedores internacionales puede implicar acceso o tratamiento fuera de Ecuador. No se promete residencia exclusivamente ecuatoriana. Para cada flujo deben verificarse destinos, rol, datos, base de transferencia y garantías válidas conforme a la LOPDP, su Reglamento y normativa SPDP aplicable. La aceptación de estas condiciones no sustituye el mecanismo legal de transferencia. Transferencias internacionales identificadas en código:
- Clerk, Inc.: EE. UU. — datos de autenticación (email, nombre, identificadores).
- Paddle.com Market Ltd: Reino Unido — datos de checkout y compra (Merchant of Record).
- SRI Ecuador: Ecuador (nacional) — datos tributarios.
- PostgreSQL, Redis, Supabase: ubicación según variables de entorno del despliegue.
- Meta API: EE. UU. — datos de mensajería cuando la empresa active la integración.
- Integraciones autoalojadas: ubicación según infraestructura del operador.

Antes de habilitar flujos internacionales se identificarán destino, destinatario, rol, datos, finalidad y mecanismo jurídico aplicable; se informará a los titulares y se documentarán las garantías. [PENDIENTE: comprobar regiones de despliegue efectivas, acuerdos de proveedores y garantías reconocidas por la LOPDP].. Cualquier cambio relevante debe comunicarse y evaluarse antes de habilitar el flujo correspondiente.

6. Conservación
Se conserva la información durante el tiempo necesario para cada finalidad y para las obligaciones legales, tributarias, reclamaciones y bloqueos justificables. No se establece un plazo único para toda la información ni una conservación indefinida por conveniencia. Plazos de conservación identificados en código:
- Sesión de usuario (appsolux_session): 7 días, renovable.
- Evidencia técnica de aceptación contractual (IP/User-Agent hasheados): configurable mediante LEGAL_TECHNICAL_RETENTION_DAYS (máximo 365 días), separada de la evidencia contractual permanente.
- Evidencia contractual (texto, versión, hash, fecha): conservada durante la relación y posteriores obligaciones legales.
- Registros de auditoría: sin limpieza automática programada identificada en código.
- Datos comerciales y tributarios: sin ciclo de eliminación automática identificado.

Los datos se conservarán durante la prestación y posteriormente solo en la medida necesaria para obligaciones legales, reclamaciones o instrucciones legítimas. Se distinguirán comprobantes tributarios, contratos, cuentas, soporte, logs y respaldos, con restricciones de acceso y eliminación al vencer el plazo. [PENDIENTE: aprobar plazos concretos por categoría, ciclo de respaldos y procedimiento de purga para registros de auditoría].. La evidencia contractual conserva el texto íntegro de la versión aceptada; sus datos técnicos de mayor riesgo están separados y sujetos a vencimiento. Los respaldos requieren un ciclo de expiración y aislamiento que debe constar en esa matriz. La baja comercial no supone borrar automáticamente comprobantes sometidos a conservación legal.

7. Seguridad y acceso
El código incorpora sesiones autenticadas, controles de pertenencia y rol por empresa, límites y permisos de API Keys, hashes de claves y firmas de webhooks. La separación lógica multitenant exige validar cada operación en el servidor. Estas medidas no equivalen por sí solas a una certificación o a garantías absolutas. Los controles de infraestructura, cifrado, copias, acceso del personal, proveedores y recuperación efectivamente comprobados son:

Medidas de seguridad identificadas en código:
- Autenticación: Clerk con cookies HttpOnly; sesión propia appsolux_session firmada con HMAC-SHA256 y verificada con timingSafeEqual.
- Aislamiento multitenant: validación de pertenencia a empresa en cada operación servidor; bloqueos FOR UPDATE y FOR SHARE (~28 usos) para integridad transaccional.
- Permisos: roles por empresa, assertContractOwner para operaciones contractuales, assertInternalAdmin para administración.
- API Keys: autenticación con rate limiting (120 req/bucket), verificación timingSafeEqual en 9+ rutas.
- Webhooks: verificación de firma Paddle con timingSafeEqual.
- Bloqueos de publicación: pg_advisory_xact_lock para publicación legal.
- Hashing: SHA-256 para contenido legal y evidencia contractual.
- Evidencia técnica: IP y User-Agent hasheados con TTL configurable, separados de evidencia contractual.

Las medidas deberán revisarse periódicamente y ajustarse al riesgo. [PENDIENTE: comprobar cifrado en reposo, accesos privilegiados al servidor, custodia de copias, procedimientos de recuperación y registros de acceso].. El cliente debe administrar correctamente sus usuarios; el proveedor mantiene sus obligaciones de seguridad y gestión diligente de incidentes.

8. Derechos y atención
Los titulares pueden solicitar información, acceso, rectificación, actualización, eliminación, oposición, portabilidad, suspensión y demás derechos aplicables, incluida la protección respecto de decisiones automatizadas en los supuestos legales. Las solicitudes se reciben en facturomecuador@gmail.com, con datos mínimos para identificar al solicitante y localizar el tratamiento. Se verificará identidad de forma proporcionada, sin exigir documentación innecesaria. Se informará de la recepción, trámite, respuesta, límites justificados y vías de reclamación dentro de los plazos legales que correspondan; no se añaden requisitos ni renuncias por este documento.
Si Facturom actúa como encargado, remitirá y asistirá al responsable competente, sin utilizar esa remisión para ignorar obligaciones propias. El canal de coordinación y escalamiento es: Las solicitudes se reciben en facturomecuador@gmail.com. Se registrará fecha, derecho ejercido y alcance, se verificará identidad con datos mínimos, se asignará responsable y se responderá dentro del plazo legal aplicable. Si Facturom actúa por encargo, remitirá la solicitud al cliente responsable y prestará asistencia. Se documentará la respuesta y se informará sobre reclamación ante la SPDP.. Cuando un tratamiento se base en consentimiento, puede retirarse sin afectar la licitud anterior; se explicarán las consecuencias concretas, sin impedir tratamientos que tengan otra base legítima. Puede reclamarse ante la Superintendencia de Protección de Datos Personales por sus canales oficiales y ante las autoridades competentes.

9. Funcionalidades asistidas e inteligencia artificial
El repositorio incluye asistentes de propuestas y cálculo de facturas mediante algoritmos locales que requieren revisión humana; no se ha identificado una llamada a un proveedor externo de modelos en esos motores. Sus propuestas no son asesoría ni determinan por sí solas una emisión tributaria. La persona usuaria debe revisar y confirmar datos, cálculos y documentos. No se declara que datos nunca salgan del sistema por otros módulos o integraciones. Antes de incorporar un proveedor externo, entrenamiento, perfilado o decisiones con efectos jurídicos, deben evaluarse base, transparencia, riesgos, transferencias y las disposiciones SPDP pertinentes de 2026. La evaluación del alcance real y controles aprobados es: Los asistentes locales generan propuestas sujetas a revisión humana. No se utilizarán para decisiones exclusivamente automatizadas con efectos jurídicos sin evaluación y salvaguardas aplicables. [PENDIENTE: verificar flujos reales de IA, proveedores, datos, finalidades y necesidad de evaluación de impacto]..

10. Incidentes
El proveedor debe investigar y contener vulneraciones, preservar evidencia necesaria, evaluar riesgos y comunicar al responsable, titulares o autoridades según su rol y los presupuestos y plazos legales. No se supedita la comunicación obligatoria a la finalización de la investigación. El procedimiento operativo, responsables y canal de escalamiento son: Registrar y clasificar incidentes; contener el acceso, preservar evidencia, evaluar alcance y riesgo, comunicar al responsable cuando se actúe por encargo y notificar a autoridades y titulares cuando corresponda dentro de los plazos legales. Documentar recuperación, medidas correctivas y cierre. [PENDIENTE: asignar responsables, contactos de emergencia y probar el procedimiento].. Quien detecte una posible vulneración puede avisar a facturomecuador@gmail.com sin divulgar datos de otras empresas.

11. Cookies y preferencias
La Política de Cookies detalla sesión, seguridad, pagos solicitados y preferencias de interfaz. No se incorporan herramientas propias de analítica o publicidad en esta versión. Las preferencias locales opcionales pueden rechazarse y modificarse; la autenticación necesaria sigue funcionando. Las tecnologías de proveedores deben inventariarse en la instalación real antes de aprobar la versión y al cambiar integraciones.

12. Menores, cambios y copias
El servicio se dirige a contratación empresarial por personas con capacidad y representación suficientes, no a contratación directa por menores. Si una empresa introduce legítimamente datos de menores, debe evaluar la protección reforzada que corresponda; la denominación B2B no excluye esa protección. Se evitará información sensible no necesaria. Las modificaciones se publicarán con versión y vigencia y se comunicarán cuando su relevancia lo exija. Las versiones anteriores de la información entregada permanecerán consultables en los términos del sistema contractual. Esta política informa; no exige un consentimiento general para legitimar todos los tratamientos.
