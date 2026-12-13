BORRADOR NO PUBLICAR — versión 1.0.0 para revisión jurídica y operativa

ACUERDO DE TRATAMIENTO DE DATOS PERSONALES
Vigencia: [PENDIENTE: fecha efectiva de publicación]. Versión: la indicada en la publicación contractual.

1. Partes y roles
El cliente identificado en la contratación empresarial actúa como responsable cuando determina los fines y medios de sus tratamientos. BICODEX SYSTEMS S.A.S., RUC 1793242481001, nombre comercial Facturom, domicilio Mariano Pozo, Quito, Ecuador, actúa como encargado para las operaciones descritas que realiza por cuenta del cliente. Contacto de protección de datos: facturomecuador@gmail.com; notificaciones: facturomecuador@gmail.com. Los tratamientos propios del operador para cuenta, seguridad y contratación se rigen por la Política de Privacidad y sus bases respectivas, sin confundirlos con el encargo.

2. Objeto, duración, naturaleza y finalidad
El objeto es permitir la prestación de las funciones contratadas de software empresarial. El encargo comprende recepción, registro, organización, almacenamiento, consulta, cálculo, modificación, transmisión autorizada, exportación y supresión conforme a instrucciones, incluyendo operaciones de facturación, gestión comercial, inventario y contabilidad habilitadas. Su finalidad es ejecutar esos procesos de la empresa cliente, no explotar los datos para fines propios incompatibles. Se extiende durante la prestación y la fase de devolución, bloqueo o eliminación necesaria al finalizar, conforme a las obligaciones aplicables. Se documentan estos elementos, las categorías y responsabilidades para la relación escrita exigida por el artículo 41 del Reglamento General de la LOPDP.

3. Datos y titulares
Pueden comprender datos identificativos y de contacto, RUC y otras identificaciones, direcciones, relaciones comerciales, datos tributarios, documentos y movimientos económicos incorporados legítimamente por la empresa. Los titulares pueden ser representantes, usuarios autorizados, clientes, proveedores, trabajadores y otras personas vinculadas a sus operaciones. El cliente debe evitar categorías especiales o datos excesivos si la función no los requiere. Cualquier tratamiento de datos sensibles o de menores requiere evaluación y medidas adecuadas a su riesgo; no se presume autorizado por este acuerdo genérico. La descripción efectiva por módulo y las instrucciones adicionales se conservan en: La matriz de tratamiento distinguirá cuentas y autenticación, contratación y pagos, soporte, seguridad, datos comerciales y tributarios tratados por encargo. Para cada categoría se documentarán titulares, datos, finalidades, base jurídica, destinatarios, conservación, medidas y transferencias. [PENDIENTE: validar y adjuntar registro de actividades real]..

4. Instrucciones documentadas
El contrato, configuración autorizada, acciones de usuarios con permisos y solicitudes verificables del representante constituyen instrucciones en su ámbito. No autorizan accesos a otras empresas ni tratamientos ilícitos. El encargado no modificará fines ni comunicará datos para usos ajenos sin una habilitación válida. Si considera que una instrucción vulnera la normativa, informará al responsable y suspenderá la operación afectada mientras se determina su licitud, respetando obligaciones legales urgentes. Si una norma obliga al encargado a tratar o comunicar datos, informará antes cuando esté legalmente permitido y limitará la actuación a lo exigido.

5. Obligaciones del responsable
Debe establecer finalidades y bases jurídicas, facilitar información a titulares, documentar la licitud de los datos, configurar permisos y asegurar que sus instrucciones sean legítimas. Debe verificar la adecuación de los servicios a sus riesgos y colaborar en derechos e incidentes. No se le atribuye responsabilidad exclusiva por hechos del encargado. La contratación no sustituye evaluaciones de impacto, registros u otras obligaciones que legalmente le correspondan según su actividad.

6. Obligaciones del encargado y confidencialidad
Debe tratar los datos conforme a instrucciones válidas, limitar el acceso a quienes lo necesiten, exigir compromisos de confidencialidad, mantener medidas adecuadas al riesgo y cooperar con el responsable y autoridades. No debe copiar datos a entornos de prueba no autorizados ni incluir secretos o información innecesaria en logs. Debe conservar documentación del tratamiento y de sus controles que resulte aplicable y alertar de instrucciones o accesos sospechosos. Si decide fines y medios propios incompatibles con el encargo, su responsabilidad se determinará conforme a la ley por esas operaciones.

7. Medidas técnicas y organizativas
El servicio implementa control de sesiones, pertenencia y rol por tenant, permisos de API e integraciones y verificación de notificaciones del proveedor. Deben mantenerse separación entre empresas y entornos, gestión de credenciales, acceso mínimo del personal, revisión de accesos, copias, recuperación y respuesta a incidentes según lo efectivamente implantado. Las medidas verificadas en código fuente, su responsable, alcance y revisión son:

Medidas de seguridad identificadas en código:
- Autenticación: Clerk con cookies HttpOnly, sesión propia appsolux_session firmada con HMAC-SHA256 y verificada con timingSafeEqual.
- Aislamiento multitenant: validación de pertenencia a empresa en cada operación servidor; bloqueos FOR UPDATE y FOR SHARE (~28 usos) para integridad transaccional.
- Permisos: roles por empresa, assertContractOwner para operaciones contractuales, assertInternalAdmin para administración.
- API Keys: autenticación con rate limiting (120 req/bucket), verificación timingSafeEqual en 9+ rutas.
- Webhooks: verificación de firma Paddle con timingSafeEqual.
- Bloqueos de publicación: pg_advisory_xact_lock para publicación legal.
- Hashing: SHA-256 para contenido legal y evidencia contractual.
- Evidencia técnica: IP y User-Agent hasheados con TTL configurable, separados de evidencia contractual.

[PENDIENTE: comprobar cifrado en reposo, accesos privilegiados al servidor, custodia de copias, procedimientos de recuperación, registros de acceso y procedimientos formales de seguridad].. No se afirman certificaciones, cifrado de todos los reposos o garantías de ausencia de incidentes sin evidencia. Ambas partes deben revisar las medidas frente a cambios de riesgo.

8. Subencargados
Solo podrán intervenir subencargados con autorización previa documentada que cubra los servicios y datos necesarios y obligaciones equivalentes de protección. El listado aprobado debe identificar entidad, servicio, ubicación, finalidad y rol:

Subencargados verificados en código:
- Clerk, Inc. (EE. UU.): autenticación, recibe email, nombre, identificadores de usuario. Encargado.
- PostgreSQL: base de datos principal, todos los datos de la aplicación. Ubicación según variable DATABASE_URL del despliegue.
- Redis (ioredis): pub/sub de eventos de conversación. Ubicación según variable REDIS_URL del despliegue.
- Supabase: flujo de autenticación alternativo (legado). Ubicación según variable SUPABASE_URL del despliegue.
- SRI Ecuador (sri.gob.ec): servicios tributarios nacionales, datos fiscales. Ecuador.

Paddle.com Market Ltd (Reino Unido) actúa como Merchant of Record (responsable independiente de la relación de compra), no como subencargado.

Integraciones contempladas en código cuya activación depende de la configuración de cada empresa:
- Chatwoot (autoalojado): conversaciones y contactos.
- ERPNext (autoalojado): datos empresariales.
- n8n (autoalojado): flujos de aprovisionamiento.
- Evolution API (autoalojado): conexión WhatsApp.
- Meta API (Meta Platforms, EE. UU.): WhatsApp Cloud API, Instagram, Messenger.

[PENDIENTE: verificar entidades contractuales exactas, regiones de despliegue efectivas de PostgreSQL/Redis/Supabase, acuerdos de tratamiento formales y proveedor de correo electrónico].. El procedimiento de cambios, comunicación previa y objeción fundada debe permitir evaluar la sustitución o una salida razonable antes de habilitar un nuevo flujo: Antes de incorporar o sustituir un subencargado, evaluar el servicio, datos, rol, ubicación y garantías; comunicar el cambio con antelación suficiente al responsable, permitir objeción fundada y resolverla antes de iniciar el flujo afectado, conforme a la autorización contractual y la ley.. No se considera autorización ilimitada a cualquier tercero. El uso de subencargados no elimina las obligaciones ni la responsabilidad legal del encargado frente al responsable.

9. Transferencias y acceso internacional
Las instrucciones no legitiman por sí solas una transferencia internacional. Deben verificarse la base, salvaguardas y garantías adecuadas a cada flujo según la LOPDP, su Reglamento y normativa SPDP vigente. Las ubicaciones identificadas en código son:

Transferencias internacionales verificadas:
- Clerk, Inc.: EE. UU. — datos de autenticación (email, nombre, identificadores).
- Paddle.com Market Ltd: Reino Unido — datos de checkout y compra (como responsable independiente, no como subencargado).
- SRI Ecuador: Ecuador (nacional) — datos tributarios.
- PostgreSQL, Redis, Supabase: ubicación según variables de entorno del despliegue (DATABASE_URL, REDIS_URL, SUPABASE_URL).
- Integraciones autoalojadas (Chatwoot, ERPNext, n8n, Evolution API): ubicación según infraestructura del operador.
- Meta API: EE. UU. — datos de mensajería cuando la empresa active la integración.

Antes de habilitar flujos internacionales se identificarán destino, destinatario, rol, datos, finalidad y mecanismo jurídico aplicable; se informará a los titulares y se documentarán las garantías. [PENDIENTE: comprobar regiones de despliegue efectivas, acuerdos de proveedores, garantías reconocidas por la LOPDP y registros exigibles].. Debe informarse al responsable sobre requerimientos incompatibles o cambios relevantes en las garantías cuando sea legalmente permitido. Las decisiones deben documentarse antes de habilitar nuevos destinos.

10. Derechos de titulares
El encargado prestará asistencia para localizar, consultar, rectificar, exportar, restringir o eliminar datos cuando proceda y técnicamente corresponda. Las solicitudes recibidas directamente se comunicarán al responsable sin dilación, con tiempo suficiente para cumplir los términos legales; no se responderá por cuenta del cliente más allá de la instrucción o habilitación aplicable. Las obligaciones propias de Facturom como responsable no se eluden mediante esta remisión. El procedimiento, contactos y seguimiento son: Las solicitudes se reciben en facturomecuador@gmail.com. Se registrará fecha, derecho ejercido y alcance, se verificará identidad con datos mínimos, se asignará responsable y se responderá dentro del plazo legal aplicable. Si Facturom actúa por encargo, remitirá la solicitud al cliente responsable y prestará asistencia. Se documentará la respuesta y se informará sobre reclamación ante la SPDP..

11. Vulneraciones de seguridad
El encargado comunicará al responsable las vulneraciones de que tenga conocimiento sin dilación indebida y dentro de los términos aplicables, aportando naturaleza, categorías, alcance disponible, posibles consecuencias, medidas y contacto, mediante comunicaciones progresivas si falta información. Colaborará en contención, investigación y notificaciones a titulares y autoridades. El procedimiento debe contemplar los términos legales aplicables al encargado, incluyendo la comunicación al responsable en el término previsto por la LOPDP y su normativa, y los deberes del responsable frente a la SPDP. El plan verificado es: Registrar y clasificar incidentes; contener el acceso, preservar evidencia, evaluar alcance y riesgo, comunicar al responsable cuando se actúe por encargo y notificar a autoridades y titulares cuando corresponda dentro de los plazos legales. Documentar recuperación, medidas correctivas y cierre. [PENDIENTE: asignar responsables, contactos de emergencia y probar el procedimiento].. No se condiciona la notificación a tener un diagnóstico completo ni a la aceptación de confidencialidad que impida cumplir la ley.

12. Asistencia, comprobación y auditoría
El encargado facilitará información razonablemente necesaria para demostrar sus obligaciones y cooperará en evaluaciones de impacto, riesgos y consultas cuando corresponda. Se permitirán verificaciones proporcionadas, coordinadas para preservar seguridad, continuidad y datos de otros clientes; la coordinación no podrá vaciar derechos de auditoría o facultades de autoridades. No se concede acceso indiscriminado a otras empresas, código o secretos ajenos que no resulte necesario para el fin legítimo de la comprobación.

13. Devolución, eliminación y conservación
Al finalizar, el responsable podrá solicitar devolución o eliminación por un canal verificado. Se utilizarán los mecanismos disponibles y asistencia necesaria, comunicando formatos, alcance y limitaciones reales antes de ejecutar medidas irreversibles. La conservación excepcional exige obligación legal o justificación válida; esos datos quedarán restringidos y separados en la forma exigible, sin reutilización para la prestación ordinaria. Las copias y respaldos tendrán un ciclo de expiración documentado y protección durante su retención. El procedimiento y plazos aprobados, incluidas las obligaciones tributarias y gestión de litigios, son: El representante autorizado podrá solicitar exportación y cierre por el correo de soporte. Se verificará identidad, alcance, formatos y obligaciones de conservación; se facilitará la devolución disponible y se restringirán o eliminarán datos cuando proceda. Se documentará el cierre y la expiración de copias. [PENDIENTE: validar alcance de exportación, plazos y proceso técnico de eliminación].. Plazos de conservación identificados en código:
- Sesión de usuario (appsolux_session): 7 días, renovable.
- Evidencia técnica de aceptación contractual (IP/User-Agent hasheados): configurable mediante LEGAL_TECHNICAL_RETENTION_DAYS (máximo 365 días), separada de la evidencia contractual permanente.
- Evidencia contractual (texto, versión, hash, fecha): conservada durante la relación y posteriores obligaciones legales.
- Registros de auditoría: sin limpieza automática programada identificada en código.
- Datos comerciales y tributarios: sin ciclo de eliminación automática identificado.

Los datos se conservarán durante la prestación y posteriormente solo en la medida necesaria para obligaciones legales, reclamaciones o instrucciones legítimas. Se distinguirán comprobantes tributarios, contratos, cuentas, soporte, logs y respaldos, con restricciones de acceso y eliminación al vencer el plazo. [PENDIENTE: aprobar plazos concretos por categoría, ciclo de respaldos y procedimiento de purga para registros de auditoría].. No se promete una eliminación inmediata de todas las copias ni se conserva indefinidamente sin fundamento.

14. Responsabilidad y vigencia
Cada parte conserva sus obligaciones y responde por sus hechos según la ley. Este DPA no elimina la responsabilidad de Facturom ni restringe los derechos de titulares, potestades de autoridades o reparaciones legalmente procedentes. No se excluyen dolo o negligencia grave ni se trasladan automáticamente multas o daños ajenos sin analizar imputación. Las instrucciones y cambios materiales quedarán documentados, y la evidencia contractual conserva las versiones aplicables. Ante incompatibilidad prevalecen las normas imperativas de protección de datos; los ajustes necesarios deben formalizarse sin reducir esa protección.
