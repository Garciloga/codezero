# Detroid · entrega técnica del 26 octubre 2026

## Corte vigente · núcleo candidato de comparación, bloque 20

Base: 303d2952bed830ac377823eca03838ff1739c68a. Se prepararon saved-comparison.ts y ocho escenarios de prueba, sin enlazarlos al servicio/API/UI. Comparación pura por replay de dos intentos distintos y terminados del mismo escenario/versionado, alineando por nodo y conservando secuencias, ayuda y justificaciones. Repetir el caso no genera evidencia independiente. La autenticación, política, propiedad personal de ambos y comprobación de revisiones deben implementarse en el futuro servicio; el módulo no es un límite de autorización.

**Pruebas, TypeScript y build del candidato: NOT RUN.** El ejecutor se desconectó y luego confirmó que no existe un entorno utilizable; el contexto lo marca unavailable. GitHub permanece accesible. Los resultados 148/148 y 225/225 siguientes son del bloque 19, no del candidato nuevo. Contrato, límites, ocho escenarios preparados y comandos pendientes en [COMPARISON-CANDIDATE-20261026.md](./COMPARISON-CANDIDATE-20261026.md).

**Avance base conservado: 27%; ampliado N/D.** Sin incremento por código no validado. No se alteraron archivos de ejecución existentes, SQL, API/UI, flags, producción ni despliegue. Pendiente recuperar un entorno, ejecutar las pruebas y completar autorización/presentación antes de conectar el flujo.

## Corte anterior validado · recuperación de intentos personales, bloque 19

Base de código: 84fdce56700558583a153a0c0571127f96f80b67, PR #262. Alcance base D1–D14: **27% estimado**; ampliado: **N/D**. D2/D8 parciales: se puede buscar y abrir un intento personal guardado sin conservar su URL. Ningún D/epic completo. Sin despliegue ni habilitación para usuarios.

GET view=attempts deriva la persona exclusivamente de la sesión activa; rechaza ID de persona/organización/intento y parámetros desconocidos. La RPC candidata SECURITY INVOKER, con search_path vacío y EXECUTE solo para service_role, comprueba perfil activo y filtra por propietario. Devuelve únicamente ID de intento/escenario/versión, nombre de empresa simulada, revisión y fechas de creación/guardado: no carga ni devuelve comandos, justificaciones, métricas, evidencia o propietarios. El servicio consulta el registro confiable para marcar disponibilidad de la versión sin enviar contenido del escenario.

El índice candidato (owner_id,created_at DESC,id DESC) permite consultar diez filas por página y una adicional para continuidad. Cursor por fecha de creación e ID, preservando microsegundos y empates. Renombrar o guardar decisiones solo modifica updated_at, por lo que no mueve el límite de paginación. Los intentos creados después de una consulta aparecen al actualizar la primera página. La lista no estima progreso ni finalización desde comandos parciales.

La UI ES/EN/PT/FR permite consultar, actualizar y ver intentos anteriores; distingue consulta fallida de una página vacía confirmada, indica el intento abierto y no enlaza versiones no disponibles. Las fechas se presentan en America/Mexico_City. Los enlaces internos vuelven a pasar por la página y la autorización del intento completo. La consulta no inicia casos automáticamente; mantiene aviso de copiar borradores antes de cambiar de intento. No añade almacenamiento local ni promete sincronización offline. Al perder acceso se limpia todo el player y se invalida su petición en vuelo; una respuesta tardía ya no puede reinstalar el intento retirado.

Validación ejecutada: suite conjunta Detroid + competency-matrix + training-plans + enfoque-experience + f6-mobile-shell **148/148 PASS**; npm run build **PASS**, incluidos TypeScript sobre el parche final y **225/225 páginas estáticas**. npm run typecheck también pasó durante la implementación; no se repitió npm test global. Seis escenarios nuevos cubren metadatos sin texto privado, reanudación por servicio nuevo con nueva comprobación de perfil, paginación con fechas empatadas/microsegundos tras renombrado y alta intermedia, aislamiento entre propietarios, RPC denegada a roles cliente, versiones desconocidas, endpoint privado y rechazo de selectores, contrato cliente/reintento/cursor circular/error distinto de vacío y SSR localizado con escape de nombres/enlaces locales. PGlite y sesión HTTP simulada; no Auth/JWT/Supabase remoto ni concurrencia en conexiones independientes.

QA --bundle-only compila componentes reales del player/índice/análisis/entrega/devolución con **3 comprobaciones PASS** de exclusión de narrativa futura, rúbrica y reglas de prácticas. El guion Chromium se amplió para abrir el mismo intento desde la lista sin guardar su enlace. Navegador **NOT RUN** por la restricción de sockets documentada antes, sin nueva solicitud de permisos; tampoco se certifica el caso de revocación con respuesta tardía en navegador. Las 186 comprobaciones históricas no corresponden al índice nuevo.

El SQL sigue en local_qa_drafts, sin tablas nuevas ni migración/instalación remota; añade un índice y una lectura privada. El inventario focal se regenera con hashes locales y conserva pins/metadatos QA anteriores. No se ejecutaron advisors remotos. Sin despliegue, producción, flags, Stripe ni APK. Pendientes permisos corporativos, planes persistentes, 23 capítulos, reconciliación main/migraciones, navegador y validación Auth/aislamiento reales antes de activación.

## Corte anterior · devolución humana y correcciones, bloque 18

Base de código: 678c790aa90914e6801ddb11e87b65c8a71eb7e2, PR #262. Alcance base D1–D14: **26% estimado**; ampliado: **N/D**. Seguimiento académico parcial: el participante ya puede consultar la devolución de su entregable y revisiones anteriores. Los planes existentes requieren organización y metas de competencia; no se reutilizaron como planes personales ni se creó un modelo paralelo. Persistencia, aceptación y seguimiento de planes siguen pendientes. Ningún D/epic completo.

GET view=feedback usa sesión y acceso al intento terminado, comprueba propiedad personal y delega en una RPC candidata SECURITY INVOKER reservada al servicio. La SQL vuelve a comprobar perfil activo, intento y vínculo propio y filtra learning_evidence_history por entrega/persona/contexto/actividad y revisión admin/manager. No lee autoevaluaciones como devolución humana. Devuelve solo identificadores de historial/cursor, comentario, autonomía observada, observaciones críticas, fecha y versión de rúbrica. No devuelve campos de propuesta, puntajes, organización o identificadores de quien revisó; el comentario se conserva tal como fue escrito. No crea tablas ni escribe revisiones.

La lectura devuelve diez registros por página y consulta once para detectar continuidad. Ordena por observed_at e id descendentes, usando el índice existente por submission_id para acotar el historial a la entrega. El cursor conserva los microsegundos de PostgreSQL y el UUID para evitar pérdidas al empatar fechas. Una corrección nueva aparece al refrescar la devolución actual y no desplaza los registros anteriores detrás de un cursor ya leído. Los cursores son límites de paginación, no autorizaciones. Servicio/API/adaptador/cliente validan sus tipos y asociación al intento/entrega; errores o RPC ausente no se convierten en pendiente ni historial vacío.

Tras consultar el estado revisado de la entrega, el panel ES/EN/PT/FR permite leer la devolución, consultar la más reciente o pasar a revisiones anteriores. Diferencia la más reciente de esa consulta de registros históricos y recuerda que el registro de revisión no concede aprobación ni competencias. Los comentarios se muestran como texto escapado, sin traducción automática ni enlaces ejecutables. Al paginar se retira la página anterior mientras se consulta y se puede repetir el mismo cursor tras un error. La pérdida de acceso retira todos los datos privados a través del flujo del player. No se modifica el entregable ya enviado ni se asignan acciones desde la devolución.

Validación ejecutada: npm run typecheck **PASS**; suite conjunta Detroid + competency-matrix + training-plans + enfoque-experience + f6-mobile-shell **142/142 PASS**; npm run build **PASS**, incluidos TypeScript y **225/225 páginas estáticas**. No se repitió npm test global. Ocho escenarios nuevos cubren comentarios y correcciones reales con las funciones académicas existentes, exclusión de autoevaluación, renombrado posterior, paginación con empate de fechas/UUID/microsegundos e inserción intermedia, denegación a terceros/inactivos/roles cliente, GET privado y cursores inválidos, vínculo de entrega/revisión en cliente, error distinto de ausencia y SSR en cuatro idiomas con escape de comentarios. Las pruebas usan PGlite y sesión HTTP simulada. El bundle QA real del player/formulario/análisis/devolución compiló con **3 comprobaciones PASS** y navegador **NOT RUN**. El guion Chromium se amplió para la devolución; interacción en navegador pendiente por el bloqueo de sockets anterior, sin nueva solicitud de permisos.

Documentación actual de Supabase consultada sobre permisos de funciones, invoker y revocación de grants por defecto. Revisión de seguridad local: función invoker, search_path vacío, grants anon/authenticated/public revocados, servicio únicamente y comprobación del propietario activo. No se ejecutaron advisors remotos ni se certifica Auth/JWT/RLS real o concurrencia en conexiones independientes. El SQL sigue como candidato en local_qa_drafts; no instalación remota, despliegue, flags, producción, Stripe ni APK. Inventario B0 focal regenerado con hashes locales; conserva pins y observaciones QA anteriores. Siguiente: QA de navegador, reconciliación main/migraciones y validación con sesiones reales antes de activación.

## Corte anterior · prácticas sugeridas en el análisis, bloque 17

Base de código: 51a1d5c216e09cebe16b1106766d25456c9901a9, PR #262. Alcance base D1–D14: **25% estimado**; ampliado: **N/D**. D4 parcial: propuestas de práctica implementadas; asignación, aceptación, persistencia, seguimiento y reevaluación con caso nuevo siguen pendientes. Ningún D/epic completo.

El debrief autorizado del intento terminado genera hasta tres prácticas con reglas explícitas para account-in-risk v1. Cada tarjeta contiene decisión/justificación de origen, motivo factual, objetivo y criterio para llevar al entregable/revisión. Las reglas proponen verificar alcance, sostener valor comercial, comprobar recuperación o hacer verificable el riesgo según las opciones elegidas. El orden sigue las decisiones; no se infieren brechas, rasgos o niveles desde las métricas. Otros escenarios/versiones sin mapa devuelven cero propuestas. El intento incompleto sigue rechazándose.

La UI ES/EN/PT/FR abre la exploración temporal existente desde la secuencia de origen y conserva la revisión original. La API vuelve a autorizar la apertura. Las tarjetas indican que son sugerencias: explorar no asigna tareas, marca cierres, escribe un plan ni genera evidencia independiente. El criterio de cierre es una propuesta para revisión humana, no una validación automática. La actualización de revisión/conflicto y la pérdida de acceso siguen el flujo de análisis existente. No se recomiendan cursos, matrículas o casos no disponibles.

Se mantiene el registro narrativo y las reglas en el servidor: el cliente recibe únicamente las tarjetas elegidas después de completar el caso, con su misma revisión. Un validador pequeño rechaza tarjetas con IDs duplicados, fuentes inexistentes, más de tres propuestas, estados completados o concesión de evidencia. Los textos/razonamientos se renderizan escapados. Las propuestas no se añaden a journey ni a las alternativas simuladas.

Validación ejecutada: npm run typecheck **PASS**; suite conjunta Detroid + competency-matrix + training-plans + enfoque-experience + f6-mobile-shell **134/134 PASS**; npm run build **PASS**, incluidos TypeScript y **225/225 páginas estáticas**. No se repitió npm test global. Las cinco pruebas nuevas recorren todas las rutas del primer caso, comprueban forks legales, idempotencia y caso/versiones sin mapa, SSR en cuatro idiomas con escape de texto, objetivo/criterio/aviso, selección del punto de partida y rechazo de respuestas de análisis inválidas. El modo --bundle-only del script QA compila el player/análisis/formulario/tarjetas reales y comprueba exclusión de narrativa futura, rúbrica y reglas/textos de prácticas (**3 comprobaciones PASS**, navegador **NOT RUN**). Se amplió el guion Chromium para la tarjeta, pero la interacción sigue pendiente por el bloqueo de sockets documentado en el bloque anterior; no se solicitó de nuevo acceso de red. No se atribuyen al bloque las 186 comprobaciones históricas.

Sin cambios SQL, instalación remota, despliegue, producción, flags, Stripe ni APK. Las pruebas PostgreSQL de regresión usan PGlite y sesiones HTTP simuladas; no acreditan Auth/Supabase remoto o concurrencia en dos conexiones. El inventario focal conserva sus observaciones remotas anteriores. Siguiente: QA de navegador permitida, reconciliación main/migraciones y ciclo persistente de plan/seguimiento con permisos antes de activación.

## Corte anterior · formulario y estado de entrega, bloque 16

Base de código: d3d459f664d02031a1ea0ad89a50b5c73bffb0ea, PR #262. Alcance base D1–D14: **24% estimado**; ampliado: **N/D** hasta completar B0. Ningún D/epic completo. El corte anterior de 22% queda como histórico.

DetroidSubmission aparece al terminar el caso, antes del análisis. Primero consulta el estado autorizado; solo permite redactar tras una respuesta válida sin entrega. Ofrece propuesta y ayuda declarada en ES/EN/PT/FR. La petición queda congelada con UUID, revisión y borrador ante una respuesta perdida; confirma desde lectura posterior del recibo. Los conflictos consultan el recibo existente sin atribuir al borrador actual la entrega de otra pestaña. Un cambio de revisión sin recibo requiere recarga y conserva el texto para copiar. La longitud se verifica por puntos de código y por el límite JSON UTF-8 de 32000 bytes. El borrador permanece únicamente en memoria de la pestaña; no es almacenamiento offline ni recuperación tras recarga.

GET view=submission revalida sesión, acceso al intento y propiedad personal; responde private/no-store. La RPC candidata comprueba perfil activo y propietario, devuelve solo recibo o null y consulta el historial académico existente para distinguir pendiente de revisión registrada. No devuelve propuesta ni puntajes. Una revisión registrada no significa aprobación ni concede por sí misma competencia/certificado. El fallo del servicio/RPC no se convierte en ausencia de entrega. La revisión puede consultarse aunque se haya renombrado después el intento; el recibo conserva su revisión original. Acceso revocado retira los datos privados de la interfaz. El validador puro del recibo evita importar la rúbrica en el cliente.

Validación ejecutada sobre el parche: npm run typecheck **PASS**; suite conjunta Detroid + competency-matrix + training-plans + enfoque-experience + f6-mobile-shell **129/129 PASS**; npm run build **PASS**, incluidos TypeScript y **225/225 páginas estáticas**. Se añadieron siete escenarios: estado ausente/pendiente/revisado tras renombrar, privacidad y permisos SQL, RPC no disponible/malformada, GET privado real bajo sesión simulada, reintento cliente exacto, conciliación de conflictos y límites Unicode/readback. SQL y handlers se probaron con PGlite, sin Supabase/JWT remoto ni conexiones independientes. No se repitió npm test global.

Se amplió scripts/detroid-player-browser-qa.mjs para cubrir entregas en otra pestaña, copia del borrador, revisión y respuesta perdida con PostgreSQL real local. El bundle se compiló y comprobó sin narrativa futura ni rúbrica. **La ejecución Chromium del nuevo flujo no se completó**: el sandbox bloqueó setsockopt en su arranque (Operation not permitted). El intento posterior con permisos adicionales se canceló antes de iniciar. Las 186 comprobaciones del corte anterior siguen siendo históricas; no se atribuyen al formulario nuevo. Pendiente QA de interacción y accesibilidad en navegador.

Inventario focal regenerado con los hashes de las fuentes actuales, conservando las observaciones QA/pins anteriores; no constituye una nueva observación remota. SQL sigue en local_qa_drafts, sin instalar; no hubo despliegue, producción, flags, Stripe ni APK. Siguiente: comprobar el formulario en navegador permitido, reconciliar main/migraciones y validar instalación QA, Auth y aislamiento reales.

## Corte anterior · inventario focal y consumidores B1

Base reconciliada: c9f602d36e3e2985e9b7af0c602ffc2cfd1eee9a, incluidos el lector con sesión, los candidatos y el enlace académico B2 concurrentes. Main fijado para el inventario: f180d12e5f82db9bd58bc4ab7e40c28c6e1ca0a2. No se fusionaron main ni migraciones. Alcance base D1–D14: **22% estimado**; ampliado: **N/D**. Ningún D/epic completo.

El inventario B0 focal cubre 33 archivos, diez claves canónicas, cinco epics, doce pins de main y metadatos de cuatro tablas en garciloga-qa, con sus políticas observadas. No leyó filas de personas, no alteró esquemas y no certifica Auth/JWT/RLS de usuario. La tabla candidata de intentos sigue sin instalar en esa QA. B0 integral permanece pendiente; consultar B0-RECONCILIATION-20261026.md y los tres JSON de referencia.

Se añadió CompetencyProvenance, componente de servidor usado por /competencies y /pasaporte. Consume training.competencyView sin nuevas consultas ni cálculos; muestra nivel validado separado del provisional, ausencia de evidencia, expectativa, conteos, revisión humana y enlaces al historial privado existente. /competencies pasa el summary ya calculado al panel anterior para conservar fecha/perfil. El pasaporte deja de imprimir nivel validado 0/4 si el valor canónico es null. Traducciones ES/EN/PT/FR; no nueva superficie pública ni exportación.

Validación conjunta ejecutada: `npm run typecheck` PASS; `node --test --test-isolation=none tests/detroid-*.test.mjs tests/competency-matrix.test.mjs tests/training-plans.test.mjs tests/enfoque-experience.test.mjs tests/f6-mobile-shell.test.mjs` **122/122 PASS**. Incluye 12 pruebas de candidatos, nueve del enlace académico B2 concurrente y cuatro SSR nuevas de procedencia: desconocido sin 0/4, revisión/fechas, exclusión de otro contexto, pendiente sin nivel y cuatro idiomas/enlaces locales. No es la suite npm test global ni un login real. El panel nuevo no tiene QA de navegador/lector físico en este bloque; las 186 comprobaciones del player son históricas.

Build: **npm run build PASS**, también en la repetición conjunta tras integrar los candidatos concurrentes: compilación, comprobación de tipos y 225/225 páginas estáticas. Se usa la API JavaScript de TypeScript mediante experimental.useTypeScriptCli=false, documentada en el Next instalado 16.4.2 y compatible con TypeScript 5.9.3. No se usa ignoreBuildErrors ni se modifican paquetes o tsconfig. Se mantiene el ajuste condicional de cpus. Esto supera el fallo histórico de captura de tsc --showConfig; no acredita sesiones ni servicios remotos.

Sin despliegue, flags, producción, SQL remoto, Stripe ni APK. Siguiente: reconciliar los 18 archivos de main pendientes, completar permisos/publicación/ventanas y validar persistencia/auth real antes de preparar release. No insertar candidatos Detroid como evidencia académica ni conceder competencias por decisiones simuladas.

## Corte anterior · análisis y alternativas, bloques 9–10

Base de código: 31f8a20d3bd9b995ba8133b0af0185dcc07819b6. Antes de publicar se integraron los commits documentales hasta f367b7f037f8a37cb63c9b2cc553a1830c21c9a6 y el lector canónico de competencias de 0a8b552438a390421552f8ba8c96286e464b042e. Se preservaron sus archivos y se volvieron a ejecutar TypeScript y la suite conjunta. El lector no está conectado a esta UI y su integración no sustituye B0/B1 completos. Estimación del alcance base D1–D14 al cierre: **20%** (18% al conectar análisis; 20% con exploración y comparación). Avance global ampliado con G3/G2/G6/G13/G17: **N/D hasta B0**. Ningún D1–D14 completo. Los cortes siguientes son históricos.

La sala de análisis aparece después de completar el capítulo y carga el debrief autorizado: métricas simuladas antes/después, consecuencias diferidas con decisión causal y uso de ayudas. Mantiene el requisito de revisión; no calcula competencias validadas ni recomienda promociones. Todavía no registra planes de acción o revisiones humanas.

La exploración permite elegir una decisión recorrida, abrir sus opciones permitidas y probar una alternativa diferente. Cada paso se reconstruye en servidor sobre el prefijo original. Solo al terminar la rama se comparan resultados finales. La rama es temporal, se pierde al cerrar/recargar y no escribe en el intento ni genera evidencia independiente. Su cierre devuelve la vista original, sin operación de restauración en base de datos.

`GET view=debrief` y `POST action=explore` se presentan en ES/EN/PT/FR en el servidor. POST acepta `?locale=es|en|pt|fr`, rechazando parámetros desconocidos, duplicados o locales no admitidos. No se envía el registro narrativo al bundle cliente. Cada respuesta de análisis/exploración debe corresponder al mismo ID y revisión original; una diferencia descarta la vista desactualizada y exige recarga. Los errores de sesión retiran todos los datos privados. El reintento de una exploración conserva el cuerpo y los IDs originales de esa petición.

| Comando | Resultado actual | Límite |
| --- | --- | --- |
| `node --test --test-isolation=none tests/detroid-*.test.mjs` | 61/61 PASS | 52 casos de Detroid/análisis y 9 del lector concurrente; identidad simulada en HTTP/SQL. |
| `npm run typecheck` | PASS | Proyecto completo. |
| `node scripts/detroid-player-browser-qa.mjs` | 186 comprobaciones PASS | Chromium → handlers → servicio → PGlite; sin login ni Supabase remoto reales. |
| `npm run build` | FAIL | Turbopack compiló en 55 s; permanece `Could not parse output from TypeScript's --showConfig.` Sin ignorar verificaciones. |
| `git diff --check` | PASS | Parche comprobado. |

La prueba de navegador carga el análisis, abre una rama sin comparación prematura, descarta una respuesta después de calcularla y reintenta el cuerpo exacto, completa la alternativa y verifica la diferencia de capacidad simulada de +15 del fixture. Comprueba que todos los campos del registro persistido original quedan idénticos, que cerrar descarta la alternativa, que un renombrado desde otra pestaña invalida el análisis y que perder acceso retira los datos. Repite debrief/preview en cuatro idiomas. Mantiene las comprobaciones previas del player en cinco anchos y dos temas; el análisis y la rama se inspeccionaron visualmente en móvil. No certifica un barrido completo de la sala de análisis en todos los anchos/temas ni lectores de pantalla.

Revisión React: carga por acción, sin solicitudes en efectos; limpieza de abortos; exclusión de envíos simultáneos; foco en encabezados al recibir resultados; formularios y tablas semánticos; narrativas y reglas de puntuación solo en servidor. Persisten los límites de instalación QA, autenticación real, permisos corporativos, build completo, estado entre capítulos y contenido restante.

## Corte anterior · página y continuidad, bloques 7–8

Base de estos bloques: 79cb9ae0aac2e1582dff56a360b5650f85b89322. Estimación de alcance al cierre: **16%** (14% al conectar página/formulario; 16% al verificar continuidad e idiomas). Ningún D1–D14 completo. Las secciones siguientes con 12%/41 pruebas corresponden al corte anterior.

La página `/detroid` permite comenzar un intento personal, registrar opción/justificación/confianza declarada/ayuda, confirmar guardado, consultar recorrido, renombrar la empresa y reanudar mediante `/detroid?attempt=<id>`. En decisiones individuales aparece un enlace solo si el flag sandbox está activo. No acepta organizaciones ni identidades desde parámetros. El servidor comprueba la sesión y autoriza el intento antes de serializarlo; la clave del componente separa cuenta/intento. La ruta recibe cabeceras private/no-store y noindex. No se modificaron flags ni bases remotas.

La UI conserva el cuerpo y requestId exactos ante una respuesta perdida, incluso si el servidor ya confirmó la transacción. Solo anuncia guardado después de leer el recorrido autorizado. Las revisiones antiguas requieren recarga explícita y preservan la justificación como borrador; no hacen sobrescritura automática. Al perder acceso se retira el recorrido. Los borradores no persisten tras cerrar/recargar la página; no hay cola offline ni promesa de sincronización sin red.

La interfaz y el primer capítulo tienen textos ES/EN/PT/FR. `presentation-server.ts` traduce únicamente los nodos/opciones ya presentes en la proyección autorizada; su registro narrativo nunca se importa en el bundle cliente. Se conservan IDs, revisión, efectos y razonamiento original del participante. `GET view=journey` admite locale validado; no modifica el escenario ni su evaluación. Las otras vistas técnicas de la API mantienen su contrato previo.

| Comando | Resultado actual | Alcance |
| --- | --- | --- |
| `node --test --test-isolation=none tests/detroid-*.test.mjs` | 48/48 PASS | Incluye los siete casos nuevos de cliente, página y localización. |
| `node --test --test-isolation=none tests/advanced-assessment.test.mjs tests/workspace-sandbox.test.mjs tests/workspace-session.test.mjs` | 14/14 PASS | Regresión de decisiones existentes, flags y sesión. |
| `npm run typecheck` | PASS | Proyecto completo, incluidos página y player. |
| `npm run build` | FAIL | Durante este bloque Turbopack compiló en 59 s y Next volvió a fallar al capturar `tsc --showConfig`. Sin deshabilitar verificaciones. |
| `node scripts/detroid-player-browser-qa.mjs` | 152 comprobaciones PASS | Navegador → handlers → servicio → PostgreSQL PGlite; identidad/rate limit simulados. |
| `git diff --check` | PASS | Parche revisado. |

El script de navegador sirve una fixture interceptada en un dominio reservado de pruebas; no requiere servidor Next ni acceso a servicios reales. Ejecuta los handlers actuales y SQL DRAFT en PGlite: creación, guardado, respuesta perdida después del commit, retry idéntico sin duplicar, dos pestañas y revisión antigua, recuperación conservando el borrador, finalización, recarga, renombrado sin pérdida de historial y retirada de datos tras un 401. Comprueba cuatro idiomas × cinco anchos × dos temas, enlaces legibles, foco al terminar y ausencia de errores JS. Genera una captura/bundle en la carpeta temporal que imprime. La primera fixture tenía charset omitido; se corrigió a UTF-8 antes de la ejecución final. La identidad es simulada: esto no acredita login real, SSR completo de Next, cookies/JWT remotos, RLS completo de Supabase ni dos dispositivos físicos.

Revisión React aplicada: hooks sin condiciones, IDs estables, UUID solo en interacción, efectos limitados a limpieza de solicitudes, bloqueo de envíos simultáneos, datos autorizados mínimos en la frontera servidor/cliente, narrativa futura exclusivamente en servidor, formularios etiquetados y foco tras transición. El acceso de producción, datos corporativos, migración y la compilación completa continúan pendientes.

Siguiente bloque: reconciliar e instalar la persistencia en QA dedicada con advisors y probar sesión real; resolver permisos corporativos y completar interfaz de exploración/análisis, primera etapa y estado entre capítulos. No se declara disponible en producción.

## Corte anterior · base técnica del 12%

Base comprobada: PR #262, rama detroid, SHA 21b9b223b96e10aea57ef588b327dd4b1dfc80ab. Node 24.19.0, TypeScript 5.9.3, Next 16.4.2. Dependencias instaladas desde el lockfile, sin cambios de paquetes.

## Verificación ejecutada

| Comando | Resultado | Límite |
| --- | --- | --- |
| `node --test --test-isolation=none tests/detroid-*.test.mjs` | 41/41 PASS | 19 originales y 22 nuevas; no son pruebas de usuarios reales. Se usa isolation=none para observar los casos individuales: el aislamiento por procesos de este ejecutor solo devuelve el estado de cada archivo. |
| `npm run typecheck` | PASS | Proyecto completo. La línea base tenía seis TS18048 en engine.ts; se cambió el helper que lanza errores a declaración de función con retorno never, sin cambiar las decisiones. |
| `npm run build` | FAIL | Prebuild y compilación Turbopack completan; Next falla en `Could not parse output from TypeScript's --showConfig.` No es build completo aprobado. |
| `node scripts/detroid-journey-browser-qa.mjs` | 73 comprobaciones PASS | Chromium local, componente aislado con datos simulados, cinco anchos × dos temas; no prueba página autenticada, Android ni RLS remoto. |
| `git diff --check` | PASS | Sin errores de espacios del parche. |

El diagnóstico del build aisló que `node node_modules/typescript/bin/tsc --showConfig` devuelve JSON válido, mientras `runTypeScriptCli` de Next termina con código 0 y stdout vacío en este ejecutor. No se modificó Next, tsconfig ni se ignoraron errores para aparentar una compilación completa.

## Datos, permisos y concurrencia

`supabase/local_qa_drafts/detroid_attempt_store.DRAFT.sql` es un candidato, NO una migración instalada. Se probó el SQL exacto en PostgreSQL PGlite desechable, con roles anon/authenticated/service_role y fixtures mínimos de profiles. El caso sobre disco cierra la base, crea una instancia nueva y reconstruye el intento por replay; un reintento no agrega una decisión.

La tabla privada tiene RLS y no concede acceso a clientes; solo service_role puede ejecutar la RPC con SECURITY INVOKER/search_path vacío. El actor se fija en el servidor desde workspaceUser/getUser; la RPC verifica y bloquea el perfil activo en cada operación. CAS bloquea la fila y exige revisión exacta, identidad/escenario inmutables y comandos anexados sin reescritura. Clientes no pueden enviar puntuaciones o resultados calculados.

Las carreras probadas son peticiones rivales serializadas por PGlite; falta validar concurrencia con dos conexiones PostgreSQL reales. No se certifica el esquema completo de Supabase, sus advisors, JWT de cuentas reales ni aislamiento corporativo. El adaptador inicial rechaza contextos corporativos; no habilita acceso de líderes por analogía.

La exploración requiere política confiable y finalización del intento; usa una copia del prefijo y no escribe en el repositorio ni concede evidencia independiente. Las comparaciones solo aparecen si la rama alternativa también termina. La proyección activa no contiene nodos no recorridos, puntuaciones de opciones ni consecuencias pendientes. El debrief enlaza consecuencias ya observadas con su decisión causal, sin afirmar niveles de competencia validados.

## API y activación de QA

`/api/detroid` requiere `CODEZERO_DETROID=1` y workspaceSandboxEnabled: entorno sandbox, proyecto/ref permitidos y nunca VERCEL_ENV=production. La sesión se obtiene con la infraestructura existente; no se aceptan actor, organización, versión o métricas desde el cliente. El escenario inicial lo elige el servidor. No se cambiaron flags, credenciales ni datos remotos.

GET: `?id=<attempt>&view=resume|journey|history|debrief` (resume por defecto).

POST application/json desde el mismo origen:

```json
{"action":"start","id":"<UUID generado una sola vez>","company":"Horizonte"}
```

```json
{"action":"submit","id":"<attempt>","revision":0,"command":{"requestId":"<UUID estable para este envío>","node":"request","choice":"investigate","reason":"Revisé el uso y el cambio de responsables.","confidence":70,"assistance":"independent"}}
```

Otras acciones: rename con id/revision/company; explore con id/forkSequence/commands. Un array vacío abre las opciones del punto autorizado sin revelar sucesores. La escritura limita cuerpo a 32 KB y consumo por cuenta; 409 indica conflicto que debe recargarse, nunca sobrescribirse. Las respuestas personales son private/no-store. Los errores de BD no se publican.

La prueba de handlers ejecuta Request/Response reales, servicio y SQL reales, con sesión y rate limit simulados. Cubre inicio, guardado, retry, reanudación, revisión antigua, historial seguro, análisis, exploración, cuenta ajena, origen, rate limit y perfil desactivado. No se afirma un login HTTP real ni un despliegue por esta prueba.

## Visor

DetroidJourney recibe únicamente la proyección autorizada, nombre y textos localizados del padre. No importa escenarios completos. Incluye scroll contenido, zoom 50–200%, ajuste dentro de ese rango, selección y enlace a causa, vuelta al punto actual con foco y lista textual accesible. No es aún el árbol completo de campaña, minimapa o visor de cientos de nodos. El renderizado escapa nombres y razonamientos.

El script QA usa webpack incluido con Next, React y TypeScript instalados; genera una fixture temporal y la renderiza en memoria en Chromium, sin navegar archivos ni consultar servicios. Comprueba 320/360/390/412/1280 px, claro/oscuro, ausencia de desbordamiento de página, controles, causas, foco, texto y ausencia de nodos futuros. Produce captura y bundle en una carpeta temporal indicada al terminar. En contenedores puede requerir el permiso de sockets del ejecutor para iniciar Chromium. Las etiquetas/locales provienen del padre; falta integrarlas con los catálogos reales y validar lectores de pantalla y todos los temas de Garciloga.

## Siguiente bloque del corte anterior (histórico)

Reconciliar el candidato con el esquema completo, crear la migración mediante CLI, ejecutar advisors y QA dedicada; cerrar permisos corporativos y revisión histórica de nombres. Después conectar página/formulario al API, probar sesión real y dos dispositivos, resolver build completo y continuar la primera etapa de referencia. Estimación de alcance actual: 12%; no implica disponibilidad comercial.
