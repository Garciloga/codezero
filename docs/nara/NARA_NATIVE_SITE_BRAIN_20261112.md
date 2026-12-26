# Nara Native Site Brain · bloque inicial (12 de noviembre de 2026)

> **Estado más reciente, 12 noviembre 2026:** La migración SQL se reconstruyó al detectar un archivo corrupto y se aplicó con éxito **solo a garciloga-qa**. Confirmado mediante consultas: `nara_site_pages` existe, RLS está activo, `anon`/`authenticated` no pueden consultar la tabla ni ejecutar `nara_site_search`, mientras `service_role` sí. La búsqueda devuelve **cero documentos** porque no se ha realizado ingesta real. La base de **producción no se modificó**, no hay despliegue del PR ni cron programado. El contenido de bloques anteriores describe el estado antes de esta verificación.\n\n
## Objetivo no negociable
Nara debe responder exclusivamente con información pública publicada por Garciloga. No se usan ChatGPT, Claude, Gemini, embeddings de terceros, modelos preentrenados ni fuentes web externas. Ninguna llamada a APIs de modelos existe en esta implementación.

**Precisión:** la versión inicial es un índice léxico de conocimiento y un buscador de extractos citados. No es todavía una red neuronal entrenada desde cero ni un asistente generativo avanzado. Indexar contenido nuevo significa actualizar el conocimiento consultable, no ajustar pesos de un modelo.

## Implementado en la rama
- `lib/nara/site-brain.mjs`: allowlist fuerte de dominios HTTPS de Garciloga; rutas privadas bloqueadas; normalización; extracción de texto visible y enlaces; búsqueda conservadora con fuentes.
- `lib/nara/site-crawler.mjs`: sitemap y enlaces internos, límites de páginas/tamaño/tiempo/redirecciones, sin cookies ni credenciales, hashes y reconciliación.
- `scripts/nara-site-learn.mjs`: genera instantánea local en `.cache/nara-site-snapshot.json`; no toca producción.
- Migración `nara_site_pages`: almacenamiento persistente solo de páginas públicas; RLS habilitada; función de búsqueda solo para `service_role`; evidencia caduca a los 30 días si no se verifica de nuevo.
- `/api/admin/nara-site-brain`: GET de estado y POST de sincronización por lotes (propietario únicamente).
- `/api/nara/conocimiento`: POST autenticado de preguntas; rate limit y bloqueo de posibles secretos; recupera documentos sin APIs de IA y entrega extracto + fuentes.
- `/nara/conocimiento`: UI aislada, responsive y compatible con claro/oscuro, oculta por feature flag.
- Pruebas unitarias de aislamiento de dominio, extracción, redirecciones, citas, rechazo de evidencia insuficiente y reconciliación.

## Activación posterior (NO realizada en esta rama)
1. Revisar código y ejecutar `node --test tests/nara-native-site-brain.test.mjs`; luego `npm run typecheck`.
2. Aplicar migración SQL en el proyecto correcto con control de cambios; verificar RLS y permisos.
3. Revisar `NEXT_PUBLIC_APP_URL` para que sitemap.xml emita URLs de `garciloga.com`; asegurar que el sitio sea accesible desde el runtime de Vercel.
4. Activar `GARCILOGA_NARA_SITE_BRAIN_ENABLED=1` inicialmente en Preview.
5. Iniciar sesión como OWNER, POST a `/api/admin/nara-site-brain` con `{"offset":0,"batch":5}`, avanzar con `nextOffset` hasta completar y observar `failures` y `storedPages`.
6. Probar preguntas reales desde `/nara/conocimiento` y registrar cobertura, citas correctas, preguntas sin evidencia y latencias.
7. No habilitar en producción sin cobertura y pruebas comprobadas; no ejecutar despliegues por este documento.

La consulta se rehúsa a inventar datos cuando falta evidencia. Para precios, legalidad, planes, características recién lanzadas o versiones, el extracto debe verificarse con la fuente publicada y actualización editorial.

## Limitaciones verificables
- Solo páginas públicas renderizadas como HTML. La web autenticada, pantallas tras login, pantallas exclusivamente client-side, PDFs, imágenes, vídeos y contenido privado de cada empresa **NO están en el índice**.
- Sitemap inaccesible: el explorador local todavía puede seguir enlaces desde la portada, pero la sincronización administrativa por lote solo alcanza la portada; no indicar cobertura completa.
- Los documentos publicados podrían estar desactualizados. La fuente no es evidencia de que una funcionalidad esté desplegada o legalmente certificada.
- Ranking léxico: entiende variantes menores, pero no implica razonamiento generativo, comprensión semántica profunda, multilingüismo completo ni aprendizaje neuronal.
- Solo responde con extractos del sitio, no con conocimiento de personas, prospectos, bases de datos, código privado ni materiales externos.

## Siguientes bloques para aspirar a una IA excepcional
1. **Cobertura certificada**: inventario de rutas públicas y contenidos autenticados mediante catálogos autorizados por rol, no scraping de sesiones ajenas; ingestión de datos estructurados públicos, políticas y documentación de producto verificadas.
2. **Aprendizaje automático seguro**: jobs recurrentes con hashes y versiones, detector de discrepancias, cuarentena de material sensible/obsoleto, evaluación de cobertura.
3. **Calidad**: corpus de al menos 300 preguntas Garciloga revisadas, métricas de precisión de citas, tasa de abstención, recalls por módulo, feedback consentido; sin incorporar preguntas de clientes al conocimiento de forma automática.
4. **Modelo propio, si realmente se desea**: investigar tokenizador, modelo pequeño con parámetros inicializados al azar, datos de entrenamiento **solo** de Garciloga con permiso, pruebas adversariales y presupuesto de hardware. No se debe prometer que un corpus de una web baste para una conversación avanzada.
5. **Integración progresiva** con Nara soporte actual, sin quitar su puerta editorial, permisos ni seguridad; soporte ES/EN y después idiomas que Garciloga tenga comprobados.

## Regla de salida
Decir "entrenada con todo Garciloga" requiere un informe real de cobertura por URL y permisos, un índice actualizado, pruebas de precisión y datos de entrenamiento suficientes para la capacidad que se anuncie. Una rama o PR no demuestra eso.


## Bloque 2: mejoras de precisión y aprendizaje programable (mismo PR #691)

- Nuevo motor extractivo `site-retrieval-v2.mjs`: segmenta páginas en párrafos literales, aprende frecuencias del corpus vigente (estadística estilo BM25), normaliza algunas conjugaciones y plurales y calcula coincidencia por pasaje. No genera texto nuevo, no utiliza modelos preentrenados ni internet fuera del dominio autorizado.
- API `/api/nara/conocimiento` utiliza el motor v2 y devuelve fuentes. El modelo estadístico se reconstruye de los candidatos vigentes en cada consulta: no implica entrenamiento neuronal ni memoria independiente de fuentes.
- Sincronizador compartido `site-sync-server.ts` actualiza hashes, fechas, y cuenta páginas nuevas, cambiadas o intactas.
- Aprendizaje periódico `/api/cron/nara-site-learn`, configurado para tres ejecuciones diarias, cuatro páginas públicas como máximo por ejecución. **Está desactivado salvo que se habiliten ambas variables** `GARCILOGA_NARA_SITE_BRAIN_ENABLED=1` y `GARCILOGA_NARA_SITE_AUTOLEARN_ENABLED=1`, además de un `CRON_SECRET` de al menos 32 caracteres. La programación no autoriza facturación nueva ni compra de servicios.
- Panel propietario `/admin/nara-conocimiento` enlazado desde `/admin` sólo cuando está habilitada la función: contadores de páginas, vigencia de 30 días, lectura manual por lotes de cinco y recibos con fallos.
- La lectura de respuestas requiere sesión, usa rate limiting y RLS. No consulta tablas de empresas, trabajadores o prospectos.
- Se incorporaron 6 pruebas unitarias locales del motor v2 y del planificador, ejecutadas en entorno aislado con los mismos algoritmos: **6 PASS**. El repositorio completo, `npm run typecheck` y el despliegue real siguen **NOT RUN** aquí.

### Verificación real imprescindible
1. Ejecutar migración bajo control de cambios en Preview; confirmar que los grants y la función sólo funcionen desde `service_role`.
2. Confirmar que `https://garciloga.com/sitemap.xml` publica URLs con ese dominio. Si el sitemap usa el dominio anterior u otro, la ingesta estricta se detendrá sin declarar cobertura.
3. Sincronizar manualmente todos los lotes, revisar URL fallidas y comparar páginas indexadas frente a páginas realmente visibles.
4. Comprobar citas por cada módulo con preguntas en español e inglés, privacidad, errores y contenido desactualizado. E2E no es requisito de integración según la política del proyecto.
5. Habilitar el modo de consulta en Preview. El cron está **sin programación**; cualquier programación futura requiere revisar consumo dentro de cuotas ya contratadas de Vercel/Supabase. **No se garantizan costos de hosting nulos.**
6. No publicar porcentajes de cobertura ni afirmar «entrenada con todo Garciloga» hasta tener evidencias reales; textos privados tras autenticación siguen fuera del índice por diseño.

### Estado de producción
Todo lo anterior está **únicamente en PR draft**, sin merge, migración aplicada, función habilitada ni despliegue confirmado. Aún no existe una copia verificada de todo el contenido real del sitio.


## Bloque 4 — integridad de las fuentes y evaluación de calidad

- `app/sitemap.ts` emite URLs canónicas del dominio verificado `https://garciloga.com` en vez del hostname heredado `codezero-nine.vercel.app`. Solo surte efecto al desplegar el cambio.
- `lib/nara/site-crawler.mjs` únicamente extrae texto dentro de `<main>`; omite las páginas que indican `noindex` (un `Cache-Control: private` no las excluye: Next.js lo envía en toda página pública dinámica), valida tipos HTML/XML, registra `skipped` y limita los cuerpos recibidos. Una página omitida no cuenta como aprendida.
- `lib/nara/site-brain.mjs` bloquea rutas privadas `/help/tickets`, `/dashboard`, `/api`, etc. y variantes codificadas, sin rastrear sesiones autenticadas.
- `lib/nara/site-coverage.mjs` calcula cobertura del sitemap **solo** cuando el manifiesto se ha verificado, usando URL canónica, fecha de lectura en los últimos 30 días y hash. Excluye URLs ajenas y páginas obsoletas.
- API de propietario con `{"mode":"audit"}` y panel `/admin/nara-conocimiento` para ver páginas presentes, faltantes, caducadas y fuera del sitemap. Terminar el último lote nunca implica por sí solo 100%.
- `lib/nara/site-evaluation.mjs` compara respuestas con un conjunto de preguntas y citas revisadas por humanos. Rechaza testcases privados/no revisados. La exactitud se muestra solo con al menos **30 casos públicos revisados**.
- `docs/nara/native-ai-golden-cases.json` contiene 16 preguntas **aún sin revisar**, cubriendo módulos funcionales y consultas fuera de dominio. No cuentan para métricas hasta revisar evidencia.
- Comandos offline: `npm run nara:site:learn -- --max-pages=250` (requiere sitemap, aborta si hay más páginas que el límite, sin enviar nada a la DB) y `npm run nara:site:evaluate` (requiere snapshot real y casos revisados). `npm run test:nara:native` incluye ahora las pruebas de cobertura y evaluación.
- Comprobación de sintaxis en entorno JS aislado: 9/9 módulos y pruebas relevantes parsean después de retirar importaciones para la comprobación. **No sustituye** pruebas Node reales, chequeo TypeScript ni la validación de Vercel/Preview.
- Web/sitemap real no accesible desde la herramienta web de esta sesión: no hay mediciones de páginas aprendidas en producción.

**Riesgos pendientes:** páginas públicas renderizadas únicamente con JS y rutas privadas tras login seguirán fuera del índice; la cobertura del sitemap no equivale a conocimiento de toda la aplicación ni a calidad de respuestas. Si se quiere cubrirlas, publicar documentación canónica verificada y libre de datos de inquilinos para que forme parte de Garciloga. Reentrenamiento de una red neuronal desde cero sigue siendo una etapa de investigación posterior, no una función completada.

**Estado:** PR draft #691. Sin merge, migración SQL aplicada, sincronización de producción ni despliegue.


## Bloque 5: cron interoperable, presupuesto cero y mapa de lagunas por módulo (12 nov 2026)

- Vercel Cron envía literalmente `Authorization: Bearer <CRON_SECRET>`. La función antigua usaba HMAC, incompatibilidad que impedía ejecuciones válidas. `site-cron-auth.mjs` comprueba ahora el valor original, rechazando credenciales ausentes, demasiado cortas o erróneas. Suite `nara-native-cron-auth.test.mjs` añadida.
- Para **no generar nuevas invocaciones automáticas sin control de gastos**, se quitó la entrada de Nara de `vercel.json`. La ruta del cron permanece implementada pero **no se llama por horario**. No existen nuevos costes de proveedores de IA. Una activación posterior debe revisar cuotas.
- QA Supabase (proyecto `garciloga-qa`) se consultó con SELECT/metadata: `nara_site_pages` y `nara_site_search` todavía no existen; la migración sigue pendiente, no se aplicó ninguna mutación.
- Un SELECT read-only en QA verificó que PostgreSQL permite `to_tsquery('simple','configur:*')` para encontrar `configuran`, y que la validación de URL acepta el dominio propio y rechaza otro dominio.
- `site-topic-audit.mjs` + script `npm run nara:site:topics` identifican menciones reales o documentación ausente de 14 áreas (Prisma, Talent, Harkat, Control Horario, Time Off, Presence Shield, etc.). Una **mención no certifica** que el módulo esté implementado ni que la respuesta sea precisa.
- Test offline de temas y de autenticación añadidos al comando `npm run test:nara:native`. Su ejecución completa en Node real sigue pendiente: las validaciones por inspección no sustituyen una corrida de pruebas.
- El sitemap y las páginas en producción no fueron accesibles desde este ambiente de consulta. Sin cobertura real, no se anuncia porcentaje de conocimiento aprendido.

**Sin merge, despliegue, ingesta ni migración aplicada.**


**Validación funcional adicional en QA:** se insertó un documento sintético temporal dentro de un bloque SQL atómico, se comprobó que `configur` localiza un texto con `configuran` y que una consulta con caracteres no permitidos no produce resultados. El documento fue eliminado en la misma operación; lectura posterior confirmó **0 filas restantes**. No se incorporaron documentos al conocimiento de Nara. Este test SQL no es una validación de frontend ni reemplaza los tests Node/TypeScript.


## Bloque 6 — diagnóstico de lectura real y retiro de conocimiento despublicado

- `POST /api/admin/nara-site-brain` con `{"mode":"diagnostic"}`: comprueba desde el runtime de la aplicación que el sitemap exclusivo de Garciloga responde y enumera URLs permitidas. No escribe en base de datos y es **solo del propietario**, con controles de sesión, origen y frecuencia.
- La pantalla `/admin/nara-conocimiento` presenta el botón **Probar conexión al sitio** para ejecutar el diagnóstico antes de intentar importar contenido.
- El crawler diferencia páginas que desaparecen definitivamente (404/410), respuestas privadas/noindex, redirecciones hacia rutas autenticadas y páginas públicas redirigidas a otra URL. No indexa bajo URLs antiguas ni confunde fallas temporales 5xx con un retiro permanente.
- `lib/nara/site-sync-server.ts` elimina del índice de Nara las versiones anteriores **únicamente** de las URLs revisadas que pasaron a ser no públicas, fueron retiradas o no ofrecen contenido público indexable. Una falla al eliminar bloquea el lote antes de agregar nueva evidencia.
- La política de retiro está centralizada en `lib/nara/site-sync-policy.mjs`; **un timeout o error 5xx no justifica borrar el índice**. Las fallas de red conservan la fecha original de verificación, de modo que la información deja de responder al vencer 30 días.
- API y panel del propietario reportan cuántas páginas fueron retiradas (`retired`) en cada lote.
- Pruebas de regresión de 404/410, `noindex`, redirección a login, redirección pública y errores temporales añadidas a `npm run test:nara:native`.
- **Verificación de sintaxis aislada de 18/18 archivos JS:** correcta. Pendiente ejecución integral `node --test`, compilación Next.js, QA end-to-end de API y revisión del sitio real.
- Conexión externa al sitio: las herramientas de consulta no pudieron acceder a `https://garciloga.com` ni a `https://garciloga.com/sitemap.xml`; no se importó contenido ni se calculó cobertura real. En Vercel el proyecto `codezero` tiene un despliegue READY de `main` anterior a este PR, pero ello no demuestra que el sitemap sea recuperable desde el runtime.
- Seguridad: ninguna lectura usa cookies de usuarios o credenciales de otros sitios; no se importan datos privados de organizaciones, empleados o clientes.

**Estado real:** la migración está aplicada exclusivamente en Supabase QA; la biblioteca de QA permanece con 0 documentos verificados. El PR no está fusionado ni desplegado y el cron nuevo sigue sin estar programado para evitar gastos no aprobados.


## Bloque 7 — Arranque parcial y sitemaps múltiples (12 nov 2026)

- **Recuperación sin sitemap válido**: API administrativa propietaria acepta `{"mode":"bootstrap"}`, navega desde la portada pública, sigue únicamente enlaces admitidos por la misma lista de dominios/rutas, no lee cookies ni sesiones y limita cada ejecución a **cinco páginas**. El panel muestra el botón "Explorar hasta 5 páginas públicas".
- El modo `bootstrap` se identifica como **exploración parcial**, devuelve `coveragePercent: null`, `sitemapVerified: false` y `fullCoverageVerified: false`; nunca proclama que Nara aprendió toda la web. La sincronización por sitemap sigue siendo el camino de cobertura completa cuando pueda verificarse.
- **Índices de sitemap**: `discoverSitePages` acepta `<urlset>` o un `<sitemapindex>` que referencie hasta **4** archivos XML XML de rutas de sitemap de garciloga.com. Los hijos sólo pueden venir del dominio autorizado, HTTPS sin credenciales, consultas ni fragmentos. Los URL finales se validan igualmente como páginas públicas. Ni un error de XML ni un índice vacío se consideran cobertura completa.
- Se añadieron casos de prueba Node en `tests/nara-native-site-brain.test.mjs` para índices XML correctos, hijos maliciosos, exploración de portada y restricción de enlaces privados/externos.
- **Pruebas funcionales aisladas ejecutadas** (sobre los módulos reales obtenidos de GitHub, usando adaptadores de URL y normalización en un entorno JS sin Node): **7/7 comprobaciones satisfactorias** de retiro de fuentes no públicas, auditoría de cobertura, abstención y búsqueda extractiva, y mapa de temas. Esto **no reemplaza** las pruebas nativas de Node/Next.
- El crawler y las pruebas nuevas se comprobaron con el analizador de sintaxis de JavaScript. **No se ejecutó la suite Node completa**: el entorno local no dispone de una copia autenticada del repositorio privado y no tiene resolución DNS hacia garciloga.com o GitHub; no forzamos GitHub Actions ni E2E.
- Herramientas web tampoco pudieron abrir `https://garciloga.com` o su sitemap. El contenido público real no pudo importarse, por lo que el índice QA continúa sin páginas verificadas. Tras desplegar Preview con la bandera habilitada para QA, el propietario podrá ejecutar primero el diagnóstico y luego `bootstrap` o sincronización por sitemap.

**Sin cambios en base de producción, sin merge ni despliegue del PR, sin API de modelos externos, sin cron automático de Nara y sin nuevos gastos contratados.**

**Revisión de integración del modo bootstrap:** se corrigió la lista de modos aceptados por la API para incluir explícitamente `bootstrap` junto con `audit` y `diagnostic`. Se ajustaron los tiempos de lectura del sitemap y el lote para reducir la probabilidad de exceder los límites de ejecución del servidor. Ninguna de estas operaciones fue activada en producción.


## Bloque 8 — almacenamiento QA-only, filtros del corpus y citas verificables

- `lib/nara/site-storage-guard.mjs`: **cierre de escrituras para el piloto**. La ingesta exige `GARCILOGA_NARA_SITE_BRAIN_ENABLED=1`, un entorno no productivo, y `NEXT_PUBLIC_SUPABASE_URL=https://lfbviwinvgcydgcpfezp.supabase.co` (proyecto existente Garciloga QA). `lib/admin.ts` usa esta misma URL para `createAdminSupabase`, verificado por lectura del repositorio. Una futura ingesta a producción requiere revisión y cambio explícito del código; no basta activar una variable por accidente.
- `lib/nara/site-sync-server.ts` aplica esta comprobación **antes de iniciar rastreo o abrir el cliente privilegiado**. La API de propietario no consulta la tabla equivocada si QA no está configurado; devuelve estado `storageApproved:false` con métricas no disponibles (no presenta ceros falsos). El panel administrativo muestra advertencia y deshabilita botones que escriben. El diagnóstico de sitemap permanece disponible por ser de solo lectura.
- `lib/nara/site-evidence-safety.mjs`: detección conservadora de señales de claves privadas, tokens de proveedores y texto de secuestro de instrucciones en contenido que parecía público. El extractor HTML y la clasificación extractiva rechazan esos documentos; no se publican respuestas ni citas desde ellos. **No es un detector universal de datos personales, ni reemplaza revisión editorial**.
- Preguntas sobre Garciloga ahora muestran en cada cita la **fecha de última comprobación** aportada por `source_checked_at` de la RPC de Supabase. No se inventan fechas; sin metadatos, no se muestra la fecha.
- Suite de pruebas Nara extendida con `tests/nara-native-storage-guard.test.mjs` y `tests/nara-native-evidence-safety.test.mjs`; sigue sin exigir E2E.
- **Verificación real en Node 22:** 5/5 pruebas unitarias aisladas de seguridad en copias idénticas de `site-storage-guard.mjs` y `site-evidence-safety.mjs`. Longitud y hash FNV-1a de ambas copias coinciden con las versiones del PR. Además 12/12 controles de funciones ejecutados sobre los originales en un entorno JavaScript aislado. **No se ha ejecutado todavía la suite entera del repositorio ni el typecheck**.
- Consultas de solo lectura a Supabase confirmaron: QA tiene `nara_site_pages`, RLS activo, 0 documentos y sin SELECT ni EXECUTE para `authenticated`; producción no tiene esta tabla. No hubo inserciones nuevas ni nuevas migraciones en este bloque.
- Los lectores web y DNS del contenedor no acceden a garciloga.com o su sitemap. Por eso **ninguna página real fue indexada todavía**. El progreso técnico no es una medición de conocimiento aprendido.

**Estado:** el PR sigue en borrador; sin merge, despliegue, activación de cron o cargos de proveedores externos. Solo se permitieron consultas de lectura en QA/producción.


**Comprobación de preparación de Vercel Preview:** se inspeccionaron solamente las claves, los destinos y las ramas de las variables de entorno, **sin descifrar valores secretos**. El filtro de Vercel por la rama `feat/nara-native-site-brain-20261112` no devolvió variables específicas de esa rama; pueden existir variables Preview generales, pero esta revisión no verificó que apunten a QA. El guardia de ingesta sigue bloqueando escrituras hasta confirmar la URL de QA mediante la propia configuración del servidor. No se realizó ninguna modificación de variables de entorno ni despliegue.


## Bloque 9 — diagnóstico de preparación para la primera ingesta (12 nov 2026)

**Hallazgos comprobados, sin suposiciones:**
- La consulta externa de `https://garciloga.com/` y `https://garciloga.com/sitemap.xml` sigue sin obtener contenido mediante las herramientas disponibles; el entorno del contenedor tampoco resuelve el dominio por DNS. **No hay páginas reales importadas.**
- Se inspeccionó Vercel de forma read-only: **0 despliegues Preview** de `feat/nara-native-site-brain-20261112`. Sin un Preview correcto no se puede ejercitar el botón propietario, ni la ingesta real.
- Lectura SQL en `garciloga-qa` confirmó **0 filas** en `public.nara_site_pages`, RLS activo y SELECT deshabilitado para `anon` y `authenticated`. Producción no se alteró.
- Las plantillas fuente de las principales rutas públicas (inicio, planes, precios, descripción, cómo funciona, programas, preguntas frecuentes y ayuda) contienen un elemento `<main>`. Esto **no verifica el HTML en producción**, pero confirma que su estructura de código puede ser procesada por el extractor.

**Código añadido/corregido:**
- `app/robots.ts` ahora anuncia el **sitemap canónico `https://garciloga.com/sitemap.xml`** independientemente de `NEXT_PUBLIC_APP_URL` y de los dominios temporales de Preview.
- La lista de exclusiones del rastreador público se alineó con `robots.ts` para bloquear también `/analytics`, `/learn`, `/tutor`, `/certificate` y `/reset-password`. Se añadieron aserciones de regresión.
- `lib/nara/site-readiness.mjs` separa **tres señales**: portada accesible/indexable, sitemap válido y almacenamiento exclusivo en QA. Devuelve `ready_for_sitemap`, `partial_bootstrap_only` o `not_ready` sin inventar cobertura. El diagnóstico **nunca almacena datos**.
- El POST administrativo `{"mode":"diagnostic"}` prueba portada y sitemap por separado, de forma concurrente y con límite de 4,5 segundos por lectura, conservando autenticación y control de frecuencia. Devuelve el reporte aunque una de las fuentes no esté accesible.
- El panel muestra una acción siguiente específica: conectar QA en Preview, verificar portada, explorar parcialmente hasta cinco URLs o iniciar sincronización por sitemap. La función de diagnóstico no usa secretos en el cliente.
- `tests/nara-native-readiness.test.mjs` añadido a `npm run test:nara:native`. Se ejecutaron **6/6 pruebas reales de Node 22** en una carpeta aislada con copias **idénticas (longitud y FNV-1a)** de `site-readiness.mjs` y su archivo de pruebas en el PR. No equivalen a compilar toda la aplicación.
- **No se ejecutaron pruebas E2E**. Se conservan cron desactivado, bloqueo de escrituras fuera de QA y ninguna dependencia nueva.

**Límite fundamental:** el motor actual es un recuperador estadístico extractivo de páginas públicas de Garciloga, **no un nuevo modelo neuronal de lenguaje entrenado desde cero**. Su calidad real solo podrá medirse tras importar fuentes públicas auténticas y revisar casos de preguntas/respuestas.


### Bloque 9 — verificaciones finales de infraestructura y contratos

- **Dominio público, read-only:** Vercel confirma que `garciloga.com` está asociado a `codezero`, marcado como `verified: true` y que la configuración del dominio reporta `misconfigured: false` y `ipStatus: no-change`. Esto **no garantiza** que el HTML responda desde las herramientas sin DNS ni prueba la conectividad del futuro Preview.
- **Permisos de QA, read-only:** existen perfiles con rol `owner` y estado `active` en el proyecto QA (consulta agregada, sin IDs). Esto evita inferir que no hay ningún propietario, pero no demuestra que la sesión concreta del usuario esté autorizada.
- **Pruebas del módulo nuevo, repetidas con Node 22:** 6/6 aprobadas. Se comparó longitud y huella FNV-1a del módulo y pruebas locales con sus archivos GitHub y son idénticas.
- **Contrato TypeScript aislado:** `tsc --noEmit --strict --module NodeNext --moduleResolution NodeNext --target ES2022` se ejecutó sin errores sobre la declaración `site-readiness.d.mts` y un consumidor mínimo. La declaración local coincide exactamente con GitHub por longitud y FNV-1a. Esto **no sustituye** un chequeo TypeScript completo de Next.js.
- **Aún no hay Preview para PR #691.** No se creó despliegue ni variables de entorno, ni se tocó la configuración de DNS. La etapa de ingesta real continúa bloqueada.


## Bloque 11 — Primer corpus público real de garciloga.com y Preview QA (12 nov 2026)

### Fuente verificada
- La cuenta Vercel devolvió `200 OK` y `application/xml` desde `https://garciloga.com/sitemap.xml`. El XML lista **31 URL canónicas**, todas bajo `https://garciloga.com`.
- Se verificaron páginas públicas reales: HTML `200 OK`, tipo `text/html`, títulos legibles, y `<main>` sustantivo. El HTML de inicio, planes, productos y programas llega mediante **Next.js streaming**: primero hay un `<main aria-busy="true">` esquelético y después otro `<main>` verdadero en el segmento HTML que Next.js inserta al hidratar. El extractor anterior elegía el primero y descartaba páginas valiosas. La revisión en `lib/nara/site-brain.mjs` excluye scripts/estilos, descarta skeletons y selecciona el `<main>` público más sustantivo. Las pruebas `nara-native-site-brain.test.mjs` cubren este caso.
- El propietario puede ejecutar desde el panel un nuevo `POST {"mode":"preview"}`: explora máximo **tres URL públicas** y muestra títulos/recuentos **sin guardar contenido** ni conectarse a la tabla de conocimiento.

### Población inicial del corpus **QA únicamente**
- Se verificó cada URL frente al sitemap público, la lista segura de `siteUrl`, el HTTP 200 y el tipo HTML. Los textos se extrajeron del contenido público con el código fuente `extractPage` de la rama, ejecutado de manera aislada con un adaptador de URL para dominios canónicos; se aplicó `publicSiteTextSafe` a título y texto. Las ingestas iniciales se realizaron por conector SQL autenticado a **`garciloga-qa`**, calculando `SHA-256` en PostgreSQL, sin tocar tablas de clientes/empleados ni bases productivas. La operación es un **seeding inicial directo a QA**, no una prueba de que la ruta del panel haya ejecutado un crawl autónomo.
- Verificación posterior: **31 filas**, **31 URLs canónicas distintas**, **31 hashes distintos**, **163,885 caracteres públicos de texto**, todos con `last_checked_at` válido. Comparación exacta con sitemap: 31/31, **cero URL faltantes y cero URL sobrantes**. La base de producción continúa sin la tabla `nara_site_pages`.
- Este dato indica **100% de cobertura de URL del sitemap consultado en esa fecha**, no cobertura de funciones protegidas, precisión perfecta ni entrenamiento de un modelo neuronal. No se recogieron datos autenticados.

### Conexión segura Preview
- Se configuraron **cinco variables exclusivas** de Vercel para `feat/nara-native-site-brain-20261112`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CODEZERO_ENVIRONMENT=sandbox` y `GARCILOGA_NARA_SITE_BRAIN_ENABLED=1`.
- Las tres primeras se reutilizaron de una **rama QA del mismo proyecto**, con URL comprobada igual a `https://lfbviwinvgcydgcpfezp.supabase.co` y clave pública idéntica a una activa de Supabase QA. Las claves secretas se almacenaron cifradas en Vercel, nunca se imprimieron ni añadieron a Git. No se activó `GARCILOGA_NARA_SITE_AUTOLEARN_ENABLED` ni se añadió cron.
- El guardia `approvedSiteLearningStorage` exige ahora **URL exacta QA, bandera activada, entorno no productivo y presencia de credenciales públicas y administrativas**, además de mantener los controles de propietario y ruta interna.

### Calidad extractiva
- `site-retrieval-v2.mjs` permite responder a «¿Qué es Garciloga?» **solo** con una cita de la portada pública; una pregunta de esa clase sin portada sigue absteniéndose. Para planes y otras preguntas que reparten el tema entre varios párrafos, se añadió un fallback limitado: exige palabras de la pregunta en el título y evidencia corroboradora en el **mismo documento**, y devuelve texto literal de una página pública.
- Las preguntas de un solo tópico penalizan encabezados breves sin explicación. La evaluación sobre los 31 documentos pasó de elegir «Mes 2 Casos en Prisma y primeras evidencias» a una explicación extraída de FAQ sobre Academia/Prisma/Analytics. Se mantiene la negativa ante asuntos fuera de la web, incluido Saturno. Se añadieron regresiones a `nara-native-learning-v2.test.mjs`.
- La suite Node `test:nara:native` se añadió al `prebuild` del Preview **sin E2E**. Un build anterior detectó tres errores de mocks que usaban `https://garciloga.com` frente a `https://garciloga.com/`; se corrigieron. La validación de la versión final debe confirmarse en los logs del nuevo Preview.

**Límites pendientes**: verificar build final y sesión propietaria en Preview con credenciales QA, ejecutar rutas administrativas de lectura y lectura real del sitio desde el Preview (no solo las inspecciones autenticadas externas), y medir precisión con preguntas revisadas por el equipo. Sin merge a main, sin despliegue a producción, sin pagos adicionales activados, sin cron y sin pruebas E2E.

## Evaluación: banco ajustado vs. banco independiente (2026-11-13)

- `native-ai-golden-cases.json` (38 casos, revisados por el propietario) se usó para ajustar el motor; el
  enrutamiento `preferredPublicSource` se escribió mirando sus fallos, por lo que su puntaje está inflado.
- `native-ai-heldout-cases.json` (17 casos, **sin revisar**, nunca usados para ajustar) mide generalización:
  `npm run nara:site:evaluate -- --cases=docs/nara/native-ai-heldout-cases.json --include-unreviewed`.
- Limitación conocida: una pregunta como «¿Cuántos empleados tiene Garciloga?» coincide con «5 empleados»
  (tope de un plan). El motor es léxico y no distingue el sentido; revisión humana de respuestas numéricas.

## Operación: configuración, permisos, sincronización y recuperación (2026-11-13)

**Variables (solo Preview/QA; nunca producción).** `GARCILOGA_NARA_SITE_BRAIN_ENABLED=1`,
`NEXT_PUBLIC_SUPABASE_URL=https://lfbviwinvgcydgcpfezp.supabase.co` (Garciloga QA exacto),
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`. El guardia `approvedSiteLearningStorage`
rechaza cualquier otro proyecto, `VERCEL_ENV=production`, URLs con usuario/puerto/subdominio extra y claves
ausentes. No hay cron en `vercel.json`; la ruta `/api/cron/nara-site-learn` existe pero no se programa.

**Permisos.** `GET/POST /api/admin/nara-site-brain`: solo `requireOwner` (rol `owner` y estado `active`);
POST exige `Origin` del mismo sitio (CSRF) y 12 solicitudes/10 min. `POST /api/nara/conocimiento`: cualquier
sesión autenticada, 30 solicitudes/10 min, solo preguntas públicas (se rechazan credenciales, cuentas,
empleados, salarios, ubicaciones). La tabla `nara_site_pages` solo es accesible para `service_role`.

**Sincronización manual (panel → API → sitemap → páginas públicas → extracción → QA).** Lotes de ≤5 páginas.
Páginas nuevas se agregan; modificadas se actualizan (hash SHA-256); sin cambios solo avanzan
`last_checked_at`; un mismo URL nunca genera dos filas (`PRIMARY KEY url` + deduplicación previa).
Se retiran únicamente URLs verificadas como inexistentes (404/410), `noindex`,
redirigidas a otra ruta o sin `<main>` público; los 5xx/timeouts se informan como error y conservan la
evidencia, que caduca a los 30 días. Reintentar es seguro (idempotente).

**Recuperación.** Error de escritura → `STORAGE_WRITE_FAILED`; el núcleo evita retirar
fuentes antiguas antes de confirmar el guardado de las páginas nuevas del mismo lote. Las operaciones
Supabase `upsert` y `delete` son solicitudes separadas, por lo que **no existe atomicidad total**
entre ambas; ante un error de retiro puede haberse aplicado una escritura anterior. Repetir el lote
es seguro por idempotencia y los cambios definitivos se auditan antes de aprobar publicación.
Documento retirado por error → volver a sincronizar su URL desde el sitio oficial.
No ejecutar `DROP` o `TRUNCATE` sin una autorización expresa: incluso en QA serían destructivos.

**Pruebas (sin E2E).** `npm run test:nara:native` incluye: integración de sincronización con el núcleo real
(`site-sync-core.mjs`) sobre cliente en memoria y `fetch` simulado, y autorización de rutas reales con
esbuild + dobles de Supabase. No sustituyen la verificación manual con una sesión de propietario real en
el Preview ni la comparación contra el sitemap de producción.

**Pendiente de producción.** Aplicar la migración `20261112203000` a producción, definir variables allí y
decidir cron/aprendizaje automático tras medir consumo. Nada de esto se hizo.

## Bloque 12 — precisión de respuestas en `/nara/conocimiento` (2026-11-15)

Rama `fix/nara-respuestas-precisas`. Sin merge, sin despliegue, sin cambios de esquema, Auth, RLS, Stripe, crawler ni lotes de sync. Todo sigue siendo extracto literal y citado; no hay generación ni LLM.

### Verificación previa de `nara_site_search`
La RPC sí está en el repo (`supabase/migrations/20261112203000_nara_native_site_brain.sql`) y la función desplegada en QA coincide (consulta de solo lectura a `pg_proc`). Semántica **OR**: devuelve toda página que casa con *cualquier* término (prefijo), ordenada por número de términos coincidentes, máximo 40. No bloquea preguntas con «individual» o «juicio»; el bloqueo estaba en el motor.

### P0
1. Sinónimos cerrados en la consulta: `juicio → criterio`, `individual → persona/personas`. Valen para veto, ancla y cobertura, y se envían también a la RPC (`searchTerms`). No existe `demo → demostración`.
2. Veto después de casar pasajes: con términos ausentes del sitio (≥20 % de la pregunta) solo se responde si un mismo pasaje contiene **todos** los términos conocidos y son al menos tres; en otro caso, abstención. La confianza baja a `low` cuando hay términos ausentes.
3. El ancla nunca recae en un término con `df = 0`.
4. En preguntas de precio solo se descartan «precio»/«costo»; «plan» se conserva.
5. `preferredPublicSource`: «qué es Garciloga Prisma» → `/soluciones`; precio + plan → `/planes`.
6. `/descargas` añadida a `app/sitemap.ts`. **No entra al índice hasta que el sitemap de producción la publique y se re-sincronice.**

### P1
7. Multi-pasaje solo con intención detectada (`answerMode`): `list` continúa con las líneas siguientes de la misma página en orden de documento (≤ 900 caracteres; una línea idéntica a otra ya mostrada no se repite) y `multi_entity` devuelve un bloque literal por entidad nombrada, cada uno con su fuente (`segments`). Por defecto sigue siendo un solo extracto.
8. Modo «sin precio publicado» (`answerMode: no_published_price`): frase fija + extracto descriptivo como contexto. **Texto aprobado por el propietario (2026-11-15):** «No hay un precio publicado para esto en las páginas públicas de Garciloga.» Solo ES; EN/PT/FR pendientes.

### P2
9. Banco de casos: `expectedAnswerContains` en los 17 casos que no lo tenían (11 del banco principal, 6 del independiente) y 11 casos nuevos. La evaluación añade `incomplete` (listas: `expectedAnswerContainsAll` y número de elementos pedido; precios: cifra publicada o aviso esperado con `expectedNoPublishedPrice`) y `reason` por fallo.
10. `evidenceConfidence` baja a `low` si se pide precio y no hay cifra, o se pide lista y faltan elementos.
11. La expansión de definiciones reconoce frases que empiezan por «entrena», «desarrolla», «conecta», «reúne» y «sirve para».

### Ajustes aprobados por el propietario («Hazlo», 2026-11-15)
- Instalación de la app: «instalar» + app/aplicación/Android/APK se enruta a `/descargas`; sinónimo `app → aplicación`; modo `steps` para preguntas «¿Cómo…?» (no «¿cómo funciona?»): devuelve el procedimiento publicado completo de la misma página (encabezado corto + pasos consecutivos, literal, ≤ 900 caracteres).
- Páginas de programa: en preguntas «qué incluye / qué aprenderé / qué programa hay / de qué trata», si el extracto es una etiqueta corta de navegación y el título o la URL de la página nombran el tema, se devuelve el encabezado de la página: su línea de nombre y la descripción que está justo debajo (dos líneas literales, misma fuente).
- Se mantienen el veto estricto, la URL ajustada de `pris-01`, la deduplicación de líneas repetidas en listas y la redacción propuesta de 5 casos.

### Medición con el índice real de QA (31 páginas, lectura SELECT, 2026-11-15)
- Banco principal revisado: **48/48 (100 %)**, 0 respuestas inventadas, 0 incompletas. Con el banco endurecido y antes de los ajustes daba 44/48.
- `form-09` (instalar la app de Android) pasa a `reviewed: true`. Se verificó con el HTML real de `/descargas` servido por el Preview de esta rama (`codezero-3a2dlr4td-codezerov1.vercel.app`, lectura vía Vercel), procesado por el extractor real `extractPage`: la respuesta sale de `/descargas` en modo `steps`, con «Instalar Garciloga desde el navegador». Con esas 32 páginas, el banco completo da 49/49. **En el índice de QA (31 páginas) este caso fallará hasta re-sincronizar con el sitemap que incluye `/descargas`.**
- El sitemap del Preview de esta rama ya lista `https://garciloga.com/descargas`.
- Banco independiente (no revisado): 16/17; el único fallo, `ho-16`, ya era un falso positivo antes de este bloque.

### Pendiente
Despliegue del sitemap con `/descargas`, re-sync QA (32 páginas), «Medir calidad y lagunas» con los casos nuevos, re-prueba de las 11 preguntas reales en el Preview y las versiones EN/PT/FR de los textos nuevos.
