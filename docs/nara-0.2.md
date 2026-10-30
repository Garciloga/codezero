# Nara 0.2 — conversaciones guiadas

**Rama:** feat/nara-02-guided-conversation-20261030  
**Dependencia:** Nara 0.1 (PR #327); este PR se compara contra esa rama, NO directamente contra main.

## Capacidades
- Conversación guiada de hasta cuatro mensajes del usuario, con preguntas de diagnóstico específicas por etapa.
- Respuestas provenientes solo de la base pública de FAQs existentes (sin IA generativa).
- Clasificación orientativa de tickets según señales conocidas de Garciloga: cuenta, facturación, Android, certificados, tutor, academia, equipos y Prisma.
- Resumen de consulta y detalles en un borrador local que el usuario revisa, corrige y envía explícitamente desde /help/tickets.
- Conserva enlace a historial de tickets existente; no lee estados de tickets en el asistente.
- Nueva consulta elimina el historial del estado React; salir/recargar también lo descarta.
- Interfaz responsive usando el diseño de Nara 0.1, adaptable a PC/Android.

## Salvaguardas
- No se guardan conversaciones en la base ni se envían a proveedores externos.
- Ninguna lectura administrativa ni cruce entre empresas.
- El borrador usa sessionStorage, está asociado a userId, es de un solo uso y caduca a los 20 minutos.
- Las clasificaciones no conceden permisos, son editables y pasan validación en el API de soporte existente.
- No hay cambios de SQL, RLS, claves, planes o Stripe.
- Nunca confirmar que el ticket quedó creado hasta que el servidor lo confirme.
- Los usuarios no autenticados deben iniciar sesión para abrir un ticket.

## Pruebas
- node --test tests/nara-dialogue.test.mjs tests/nara-02-ticket.test.mjs
- npm run test:nara (incluye contratos anteriores)
- npm run build en Vercel preview
- Pendiente: QA de navegadores/móviles y pruebas end-to-end con usuarios de empresas distintas. El PR permanece draft hasta completar la revisión.

## Seguimiento de mejora de experiencia
- Preguntas diagnósticas adaptadas a la sección detectada (cuenta, facturación, Android, equipos, certificados y exámenes), evitando pedir claves o datos bancarios.
- El cliente puede finalizar la consulta con «Mi duda quedó resuelta»; la interfaz confirma que no se abrió ningún ticket.
- Reiniciar o resolver la consulta borra cualquier borrador anterior en sessionStorage de esa pestaña.
- Se agregaron pruebas de coherencia, transparencia y cierre de conversación.

## Tercer corte: revisión antes de escalar
- Resumen visible de todos los mensajes antes de crear el borrador de ticket; no inventa información adicional.
- Botón «Corregir» por intervención: conserva únicamente los mensajes anteriores y elimina los posteriores; vuelve a enfocar el campo de respuesta.
- El resumen y el borrador provienen de una sola función de datos para evitar discrepancias.
- Categoría y módulo son sugerencias; la corrección definitiva se hace en el formulario de tickets.
- No se envía nada desde la vista de Nara, no se añaden lecturas de datos privados y no se persiste el diálogo.
- Incluye pruebas unitarias y contratos UI de corrección, resúmenes y aislamiento de contexto.

## Puerta editorial de conocimiento (cuarto corte)
- Se revisó el catálogo real de FAQ de producción de forma **solo lectura**: 35 publicadas, algunas con marca, planes y métricas históricas.
- Se añadieron dos artículos cuidadosamente limitados como biblioteca inicial autorizada para las respuestas de Nara.
- El código valida slug y contenido exacto; un cambio editorial bloquea el artículo de manera preventiva.
- El catálogo público independiente /help conserva su comportamiento anterior; **esto no actualiza las respuestas públicas antiguas**.
- QA contiene 0 entradas en support_faqs, por lo que una prueba con contenido real requiere una carga de datos controlada aparte.
- Ver \`docs/nara-knowledge-audit-20261030.md\` para la cola de actualización y evidencias.


## Quinto corte: inicio guiado y privacidad de handoff
- Temas rápidos disponibles sin envío automático: cuenta, Android, facturación y Prisma.
- Progreso de diagnóstico accesible; sigue siendo guiado, no una IA generativa.
- Detección local conservadora de posibles contraseñas, tokens o tarjetas (incluye validación Luhn) en los mensajes del cliente.
- Si hay sospecha, se evita **copiar** la conversación al borrador de ticket; el usuario puede corregir el resumen o abrir un ticket vacío.
- Ningún dato se envía a un proveedor externo para esta detección. Es un aviso adicional, NO un filtro completo ni garantía de protección contra cualquier dato sensible.
- Verificación manual Android/PC y autenticación real siguen pendientes.

## Sexto corte: seguimiento seguro de casos
- Nara identifica preguntas de estado («¿Cómo va mi ticket?») sin inventar respuestas o estados.
- El Centro de ayuda lee **máximo 3** tickets recientes por usuario, usando el cliente Supabase de la sesión y un filtro explícito \`user_id = auth.uid()\`; RLS se conserva.
- El cliente de Nara recibe solo \`id\` numérico y etiqueta de estado, no asunto, descripción, mensajes, información empresarial ni datos de terceros.
- La vista muestra la hora de consulta de manera no estimada: informa que los estados corresponden al momento de cargar la página y deben actualizarse recargando.
- El enlace a cada caso utiliza la página autenticada existente con un segundo control \`.eq("user_id",user.id)\` en el servidor.
- No existe mutación del estado desde Nara. Todos los cambios y respuestas se siguen tramitando por el soporte ya establecido.
- QA verificado solo en lectura: 9 usuarios, 0 tickets, 0 mensajes, 0 FAQs. Las tablas tienen RLS activado, y la prueba multiusuario con tickets reales aún está pendiente.
- Sin nuevos servicios, migraciones ni uso de modelos IA.


## Séptimo corte: consulta directa de estados y actualización manual
- Nara trata «¿Cómo va mi ticket?» como consulta **terminada**, sin sugerir crear otro ticket ni incluirla en el resumen de diagnóstico.
- «Actualizar estados» ejecuta \`router.refresh()\` dentro de una transición del cliente para recuperar el mismo componente de servidor, sin un endpoint nuevo, sin escrituras y sin sondeos en segundo plano.
- No se garantiza tiempo real: las etiquetas son el estado reportado por la lectura de la sesión y cambian tras solicitar la actualización.
- El servidor sigue minimizando la consulta a \`id,status\`, \`user_id\` de la sesión, \`limit(3)\` y políticas RLS.
- Pruebas de contrato para evitar que un seguimiento abra tickets nuevos.

## Nueva mejora: seguimiento con respuesta pendiente
- Los casos con estado waiting_user se destacan en el apartado de seguimiento y dan acceso al hilo autenticado del ticket.
- La cantidad solo cubre los tres casos recientes recibidos del servidor; no implica el total de la cuenta.
- El indicador se calcula con el estado del ticket, sin inferir mensajes ni activar notificaciones.
- Prueba de RLS en QA completada el 30 de octubre: dos cuentas activas de organizaciones distintas solo pudieron leer sus propios tickets y mensajes de prueba. Toda la transacción fue revertida y se verificó que no quedaron datos residuales.
- El recorrido real de navegador y Android con sesión autenticada sigue pendiente.


## QA backend de creación y respuesta (30 oct 2026)
- En Supabase QA se probaron dos cuentas activas de empresas distintas, mediante una transacción revertida.
- La función real de soporte creó dos tickets y aceptó una respuesta de cada propietario; rechazó la respuesta de otra cuenta a un ticket ajeno.
- Cada cuenta pudo leer solo su ticket y sus dos mensajes; al concluir se confirmaron cero tickets, mensajes y registros de auditoría residuales.
- Las funciones privilegiadas no conceden permiso EXECUTE a roles anon/authenticated; solo el backend con service_role puede invocarlas.
- Un ticket que espera respuesta ahora enlaza desde Nara al campo de respuesta de la vista autenticada, con texto de contexto.
- Se añade un conjunto de pruebas de contrato API en prebuild. Esto NO sustituye un E2E de navegador o Android con cookies reales.


## Décimo corte: búsqueda de tickets antiguos por número
- Los clientes autenticados pueden ingresar el número de un ticket antiguo desde Nara, sin consultar datos arbitrarios en el navegador ni crear una API de búsqueda.
- Una función pura acepta solo números enteros positivos decimales acotados, sin signos, rutas relativas, parámetros ni notación exponencial.
- La navegación utiliza la página de detalle autenticada existente, que impone \`id\`, \`user_id\` y RLS y devuelve \`notFound()\` para tickets ajenos o inexistentes.
- La búsqueda no muestra resultados ni confirma la existencia de IDs de otras cuentas. No persiste el número ni crea nuevos tickets.
- Incluye pruebas de validación numérica, rutas y contrato de la lectura servidor.
- Aún está pendiente la prueba funcional completa de navegador autenticado (PC/Android) y revisión editorial del Centro de ayuda.


## Undécimo corte: instrucciones útiles según estado
- Para cada estado real del ticket Nara muestra una orientación clara y limitada: abrir historial, comprobar respuesta, contestar al equipo o iniciar una consulta nueva si el caso ya está cerrado.
- Todas las orientaciones se derivan del campo \`status\` ya autorizado; no consulta nuevos datos, no promete fechas, ni crea eventos o actualizaciones.
- Estados desconocidos, incluyendo nombres reservados del prototipo de JavaScript, muestran una orientación genérica sin inventar una clasificación.
- El componente sigue recibiendo solamente ID, etiqueta de estado, indicador de respuesta y orientación estática.
- Se añadieron pruebas unitarias de los cinco estados y del comportamiento de seguridad ante valores desconocidos.
- Siguen pendientes E2E de navegador con dos sesiones y QA visual Android/PC.


## Duodécimo corte: preparación contextual y privada para soporte
- Tras obtener un resumen de consulta, Nara muestra una guía de tres datos útiles según el módulo identificado (cuenta, facturación, Android, web, equipos, certificados, exámenes, aprendizaje, Tutor IA o Prisma).
- Si la clasificación es ambigua o desconocida, la guía es genérica. Todas las sugerencias son **opcionales**, no requisitos para crear el ticket.
- Las advertencias recuerdan no compartir contraseñas, CVV, datos privados de colaboradores ni decisiones de otros empleados.
- La lista es estática y local: no envía mensajes, no crea tickets, no ejecuta herramientas y no incorpora texto del usuario a las recomendaciones.
- Se añadieron pruebas de todos los módulos, rutas desconocidas y resistencia a claves reservadas de objetos.
- E2E visual PC/Android autenticado y ampliación editorial de FAQs siguen pendientes.


## Decimotercer corte: respuestas verificadas y feedback útil
- Siete respuestas verificadas contra funciones ya implementadas de Garciloga (abrir, consultar, responder y localizar tickets, corregir consultas, datos sensibles y límites de Nara) se ofrecen directamente desde código, sin depender de las FAQs antiguas en producción.
- Las siete guías se distinguen expresamente como «Guía verificada de Nara». El conjunto \`filterNaraApprovedFaqs\` sigue restringiendo las FAQs de base de datos al contenido revisado: no se abren excepciones al filtro editorial.
- Tras mostrar una respuesta, el cliente puede indicar «Sí, me ayudó» (cierra localmente sin ticket) o «No, necesito más ayuda» (mantiene su pregunta original y enfoca la siguiente intervención).
- No se envían analíticas, preferencias ni datos del usuario a servidores; el feedback de esta versión es temporal y local. No hay IA generativa, nuevos servicios, cambios de tablas ni cargos.
- La información anterior al mensaje se conserva hasta que el cliente inicia una nueva consulta o corrige explícitamente el texto. Se mantienen revisión humana y guardas de privacidad previas.
- Pruebas específicas cubren respuestas verificadas, clasificación de fuente, aislamiento editorial, privacidad y continuidad.
- El E2E autenticado con usuarios QA en navegador PC/Android sigue pendiente.


## Decimocuarto corte: respuestas verificadas durante la conversación
- El motor puede buscar guías verificadas cuando el segundo, tercer o cuarto mensaje añade información relevante, en lugar de consultar únicamente el primer mensaje.
- La búsqueda usa solo el mensaje nuevo, no concatena indiscriminadamente todos los detalles del caso. El máximo son dos artículos verificados por intervención.
- Se excluyen artículos ya mostrados en intervenciones anteriores para no repetirlos.
- Los botones «Sí, me ayudó» y «No, necesito más ayuda» se ofrecen en la última respuesta que contiene guías. Al continuar, la valoración se restablece y se conserva la conversación.
- Si se llegó al cuarto mensaje, una valoración negativa recomienda revisar un ticket o iniciar otra consulta, sin intentar enfocar un campo deshabilitado.
- Todo ocurre de forma local, sin nuevos proveedores, base de datos o envíos automáticos; el filtro editorial de las FAQs anteriores permanece intacto.


## Decimoquinto corte: traspaso seguro y verificable al soporte humano
- Nara explica exactamente qué se copiará al formulario: consulta y cantidad de detalles, y reitera que ningún ticket se crea hasta pulsar «Crear ticket» en el formulario autenticado.
- El botón de preparación ya no navega directamente: valida el resumen, vuelve a comprobar si contiene posibles datos sensibles, guarda el borrador local de un solo uso y **verifica por lectura** que quedó disponible antes de abrir el formulario.
- Si el navegador bloquea \`sessionStorage\` o se pierde el borrador, la conversación permanece visible y Nara muestra un error; el cliente puede reintentar o abrir un formulario sin resumen.
- Cada nueva preparación borra posibles borradores anteriores para evitar arrastrar datos de otra consulta; «Nueva consulta» también limpia número de caso, error de búsqueda y error de traspaso.
- El traslado no envía datos a un proveedor externo, no crea tickets automáticamente y conserva los controles existentes de identidad y RLS.
- Pruebas nuevas cubren éxito y lectura posterior, error de almacenamiento, datos sensibles, resumen inválido, borradores anteriores y separación por usuario.


## Decimosexto corte: control de datos antes del ticket
- La consulta inicial siempre es necesaria; el usuario puede seleccionar o excluir individualmente hasta tres detalles opcionales, sin borrarlos de la conversación local.
- Nara muestra la vista previa del contenido seleccionado para soporte. Solo ese subconjunto se revisa para detectar información potencialmente sensible y se incorpora al borrador.
- Un dato sospechoso excluido no se envía al borrador; si permanece en la consulta inicial o en detalles seleccionados, el traspaso se bloquea hasta corregirlo o excluirlo.
- \`parseNaraTicketDraft\` en el formulario aplica una segunda verificación conservadora, incluso frente a \`sessionStorage\` manipulado o borradores heredados.
- Las selecciones se limpian al corregir mensajes o iniciar una nueva consulta. No se modifica el historial de conversación mientras se selecciona.
- Advertencia: la detección de secretos es orientativa y no cubre todas las formas de datos sensibles. Se mantiene la revisión humana explícita antes de enviar.
- Añadidas pruebas de exclusión de datos, integridad del resumen, rechazo de credenciales y contratos de interfaz.


## Decimoséptimo corte: accesibilidad móvil y navegación segura (30/oct/2026)
- El historial guiado mantiene un contenedor desplazable con teclado (\`tabIndex=0\`) y una región \`role=log\` con anuncios limitados a nuevas entradas. Al añadir mensajes, desplaza solo el historial interno y no mueve el foco o la página completa.
- Cada detalle seleccionable tiene un nombre distinto para lector de pantalla. La selección actualiza un contador breve de contenido que se compartiría, sin reanunciar el texto entero de la vista previa.
- En pantallas compactas, el campo principal utiliza tamaño legible de 16px y un área táctil de 48px; controles relevantes tienen un mínimo táctil de 44px. Las tarjetas del resumen permiten envolver contenido para no desbordar el ancho.
- Se agregó ayuda contextual asociada al campo de consulta y límite de caracteres para quienes utilizan tecnologías de asistencia.
- Se mantienen sin cambios permisos, APIs, datos en tickets, validación de privacidad y comportamiento de las sesiones.
- Las pruebas de contratos y estructura de accesibilidad **no sustituyen** la validación manual con TalkBack, teclado, Android y navegadores autenticados.


## Decimoctavo corte: aviso de privacidad antes de registrar mensajes
- Nara revisa en el navegador el mensaje que se está escribiendo, antes de incorporarlo a su historial guiado. Si parece contener contraseñas, códigos, tokens o una tarjeta de pago, muestra una advertencia genérica que no repite el valor.
- El botón «Enviar» y el envío por teclado pasan por la misma comprobación. Si falla, el texto permanece en el campo para corregirlo, pero no se añade al historial de Nara.
- «Limpiar solo este mensaje» elimina el texto del campo sin borrar las intervenciones anteriores. Un nuevo mensaje o una corrección restablecen el aviso.
- El campo informa el error de manera accesible, con foco controlable y una alerta únicamente al intentar enviar. No se generan solicitudes a terceros ni registros en base de datos.
- Es una protección preventiva, no una garantía de detección de todos los datos privados. El usuario debe revisar la información que comparte.
- Se agregaron tests de credenciales, tarjetas, falsos positivos comunes, entradas incorrectas, preservación de contexto y contratos de interfaz.


## Decimonoveno corte: consistencia editorial y enlaces seguros de soporte
- Se corrigió un desfase: la respuesta editorial verificada «Cómo abrir un ticket» mencionaba un texto antiguo que ya no correspondía al botón real. Ahora la interfaz y el artículo usan el mismo literal exportado del módulo de copia compartida.
- Cuatro respuestas de ayuda verificadas incluyen enlaces directos a la ruta interna existente \`/help/tickets\`, que aplica la autenticación vigente: crear formulario vacío (claramente sin copiar el chat), consultar estados, responder y buscar tickets antiguos.
- Los enlaces no se extraen de la base de datos, del mensaje del usuario ni de las propias FAQs. Solo aparecen cuando la pregunta, respuesta y categoría coinciden exactamente con el artículo firmado en código; cualquier cambio editorial desactiva el enlace hasta nueva revisión.
- Las guías que no requieren un enlace no muestran acciones inventadas. No se crean tickets, cambian estados ni se solicitan nuevos permisos o proveedores.
- Pruebas nuevas validan coincidencia exacta de contenido, prevención de enlaces arbitrarios y sincronización de textos entre UI y ayuda.
- No sustituye el E2E autenticado ni la revisión de FAQs históricas.

- Antes de navegar desde cualquiera de los accesos directos editoriales, Nara borra el borrador previamente preparado en esa pestaña. Esto garantiza que «Abrir formulario sin copiar la conversación» no reutilice por accidente un borrador anterior. El traspaso que sí conserva contexto sigue disponible exclusivamente mediante el botón de preparación y su validación.


## Vigésimo corte: borradores únicamente por traspaso explícito
- Se corrigió un caso de privacidad: un borrador de Nara podía aparecer en \`/help/tickets\` al navegar normalmente desde otra área de la plataforma, siempre que siguiera vivo en \`sessionStorage\`.
- A partir de esta versión, solo el botón de Nara para «Revisar mi ticket antes de enviarlo» navega con el indicador local \`#nara-draft\` (sin secretos ni contenido). El formulario de tickets verifica exactamente ese indicador **antes de leer** el borrador temporal.
- Al abrir el formulario por cualquier otro enlace, se elimina el borrador anterior y se muestra el formulario vacío; no se reutiliza contenido sin intención expresa.
- Incluso con el indicador correcto, se mantienen el control por identidad del usuario, la vigencia temporal, la validación de campos, el escaneo preventivo y la confirmación manual. El fragmento no concede permisos.
- Se incorporaron pruebas offline del indicador exacto y de la ruta guardada. Pendiente la validación final en navegador autenticado PC y Android.
