# Detroid · entrega técnica del 26 octubre 2026

## Corte vigente · página y continuidad, bloques 7–8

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
