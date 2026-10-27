# Frente 3 · Experiencia web y Android Detroid

Inicio: 2026-10-26. Actualizado: 2026-10-27. Rama exclusiva: `work/detroid-262-experience`.
PR principal: [#262 — detroid](https://github.com/Garciloga/codezero/pull/262), OPEN/DRAFT.
Punto de partida verificado tanto por GitHub como por `git rev-parse HEAD`:
`fd8be3ca651be71040e143ce688a525cc404cf45`. Sin fusiones, despliegue o APK.

## Inventario y decisiones

Se revisaron `/detroid`, `/decisions`, los componentes `detroid-*`, el cliente,
las cinco fuentes de localización previas, los dos scripts de navegador,
README, PROGRESS, roadmap y documentación de validación. La experiencia ya
incluía creación, reanudación e índice de intentos, decisiones, justificación,
ayuda, confianza declarada, recorrido, análisis, alternativa temporal,
prácticas sugeridas, entrega académica y consulta de revisión. Se amplían estos
componentes; no se reemplazan ni se crea otro motor, servicio o cálculo.

`mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt` utiliza
WebView y controles nativos del shell. Se mejora la web compartida, sin tocar
manifest, navegación, configuración o componentes nativos. No hay un módulo
Detroid nativo independiente que justifique duplicar reglas.

## Bloque 1 · Navegación del recorrido y acceso rápido

Código visual: `dea7825`. QA: `58e6d41`.

- Visor existente con minimapa secuencial de los puntos autorizados, selección,
  centrado contenido y retorno al punto actual. No representa etapas futuras.
- Flechas izquierda/derecha, Home y End entre nodos; los enlaces causales también
  trasladan el foco al nodo de origen. Alternativa textual conservada.
- Detalle lateral desde 960 px; paneles apilados en móvil. Navegador numérico
  compacto hasta 600 px con nombres accesibles completos. Texto de escritorio
  truncado visualmente en el minimapa, disponible completo al seleccionar.
- Widgets reutilizables de campaña activa y siguiente decisión/estado de cierre.
  Accesos rápidos a intentos, recorrido y decisión o cierre mediante anclas.
- Indicador explícito de red disponible/desconectada. `navigator.onLine` solo
  informa de la red del navegador: nunca garantiza acceso al servidor ni guardado.
  No hay escrituras automáticas al recuperar conexión ni almacenamiento offline.
- Nuevas etiquetas completas ES/EN/PT/FR; recorrido reutiliza las ya existentes.
  Temas, objetivos táctiles de 44 px y movimiento reducido conservados.

Los widgets consumen `AttemptJourney`, su nodo actual y su estado `finished`.
No producen porcentajes, competencias, niveles, brechas, revisión aprobada ni
recomendaciones. El cierre de capítulo sigue separado de la certificación.

### Conexión y fixtures

En producto se utiliza exclusivamente la API personal existente `/api/detroid`,
con lectura autorizada, readback, reintentos idénticos y control de revisión.
No se añadió ningún endpoint. La ruta sigue sometida a su flag y autorización
existentes; no se ha activado ni instalado SQL en un entorno remoto.

Los fixtures se limitan a QA aislada. Los widgets muestran explícitamente
`DEVELOPMENT FIXTURE` en sus capturas; el visor usa datos simulados identificados.
El player de integración usa handlers y servicio reales con PostgreSQL PGlite
desechable, identidad y límite de peticiones simulados. No equivale a Auth/RLS
remoto ni a una sesión de usuario real.

### Escritorio y Android

Mismo contrato y acciones. Escritorio muestra minimapa con títulos abreviados y
panel lateral; móvil utiliza índices táctiles, anclas y paneles apilados. Solo el
árbol tiene desplazamiento horizontal contenido; no se captura el gesto vertical
de la página. El zoom conserva texto legible. No se cambió el shell Android.

Anchos CSS automatizados: 320, 360, 390, 412, 480, 960 y 1440 px. 480 px es una
comprobación adicional, no una prueba física de Galaxy S25 Ultra. WebView,
TalkBack, teclado físico Android y Galaxy S25 Ultra siguen pendientes de prueba.

## QA del bloque

Los resultados pertenecen al código de esta rama, no a cifras históricas del PR.

| Comando | Resultado | Alcance |
| --- | --- | --- |
| `npm run typecheck` | PASS | Proyecto completo, repetido tras añadir widgets. |
| `node --test --test-isolation=none tests/detroid-*.test.mjs` | 132/132 PASS | Motor, cliente, contratos, handlers y PGlite; no identidad remota. |
| `node scripts/detroid-journey-browser-qa.mjs` | 172 comprobaciones PASS | Chromium real, siete anchos, dos temas, teclado, selección, causalidad y ausencia de nodos futuros. |
| `node scripts/detroid-experience-browser-qa.mjs` | 227 comprobaciones PASS | Chromium real, cuatro idiomas, siete anchos, dos temas, objetivos táctiles, foco y eventos de conexión. |
| `node scripts/detroid-player-browser-qa.mjs` | 209 comprobaciones PASS | Chromium → handlers → servicio → PGlite, identidad simulada; incluye retirada de widgets al revocar acceso. |
| `git diff --check` | PASS | Sin errores de espacios. |
| Build completo | NOT RUN | No se atribuye el build histórico a este bloque. |

Inicialmente ambos scripts de navegador fallaron al arrancar Chromium por
`setsockopt: Operation not permitted`. Se ejecutaron de nuevo con permiso de red
adicional del sandbox, sin cambiar políticas ni desactivar verificaciones TLS.
Hubo una desconexión transitoria del ejecutor; se recuperó el workspace.

La primera ejecución integral llegó a una entrega concurrente y recibió HTTP 503
`DETROID_UNAVAILABLE`. Se localizó el defecto en el propio adaptador PGlite del
script: devolvía solo `error.code`, descartando `error.message`, necesario para
reconocer `DETROID_ALREADY_SUBMITTED`. Se corrigió el adaptador para conservar
ambos campos, como hacen las pruebas de servicio existentes. No se cambió API,
SQL, motor ni se sustituyó el conflicto por una respuesta prefabricada. El script
conserva respuestas de fixtures en el directorio temporal si vuelve a fallar.

No se afirma auditoría completa de contraste ni prueba humana de lector de
pantalla. Se comprobaron foco, semántica, tamaños y overflow automatizados;
NVDA/VoiceOver/TalkBack y contraste con todas las personalizaciones requieren
una sesión manual. La organización no está soportada por la ruta personal:
no se simula un selector ni se atribuye aislamiento corporativo a esta QA.

### Cobertura y límites de los estados

- Inicio sin intento, carga de análisis/revisión y errores de transporte: ejercitados
  por el player; lista vacía y contratos inválidos también tienen pruebas Node.
- Guardado concurrente, borrador retenido, reintento tras respuesta perdida y
  revocación de sesión: player con dos pestañas/identidad simulada.
- Respuesta tardía tras desmontaje/cambio de contexto: pendiente al cierre del
  bloque 1, cubierta por los escenarios adicionales del bloque 2.
- Forbidden corporativo, cambio real de organización y revocación de membresía:
  pendientes de contrato e integración autorizados. La ruta es personal.
- Lectores de pantalla reales y comprobación completa de contraste: pendientes.

### Evidencia visual

Capturas de componentes aislados con fixtures, no de producción:

- [Recorrido escritorio](evidence/f3-block-01/journey-desktop.png)
- [Recorrido móvil](evidence/f3-block-01/journey-mobile.png)
- [Widgets escritorio](evidence/f3-block-01/widgets-desktop.png)
- [Widgets móvil](evidence/f3-block-01/widgets-mobile.png)
- [Player integrado con PGlite](evidence/f3-block-01/player-mobile.png)

Logs reales en `evidence/f3-block-01/`. No contienen credenciales ni datos reales.

## Dependencias de contrato · solicitud para Frente 2/4

Esta tabla es una propuesta documentada; no implica que se haya enviado un
mensaje a otros equipos ni que exista un contrato aprobado.

| Elemento pendiente | Extensión o integración necesaria | Comportamiento hasta entonces |
| --- | --- | --- |
| Información consultada en cada decisión | Proyección autorizada de información disponible/consultada y referencias, con versión | No inventar consultas ni exponer narrativa futura. |
| Progreso por etapa/campaña | Identificador y nombre de etapa, posición y total autorizado del servicio | Mostrar solo puntos conocidos y estado actual, sin porcentaje local. |
| Panel profesional, brechas y evidencias | Contrato publicado del Frente 2 con procedencia canónica del Frente 4, permisos, revisión y datos insuficientes | Reutilizar entrega/revisión existente; no leer de nuevo ni recalcular competencias. |
| Recorrido profesional | Referencias y permisos de itinerarios, objetivos y evidencias del servicio | Componente visual pendiente; no modificar páginas corporativas. |
| Comparación de intentos guardados | Endpoint validado con autorización personal de ambos intentos y versionado | Candidato puro del HEAD no conectado; exploración temporal existente se conserva. |
| Plan de práctica persistente | Contrato de plan/acciones, fechas, estado y autorización | Reutilizar recomendaciones del análisis, sin crear asignaciones o planes locales. |
| Organización | Contrato de sesión/contexto e invalidación por organización acordado con integrador | Ruta personal existente, sin cambiar shell ni acceso corporativo. |

## Avance al cierre del bloque 1

Frente 3: **10% estimado del alcance solicitado**, estimación de planificación,
no métrica del producto. Primer bloque visual implementado y probado en parte;
el panel profesional, etapas completas, comparación guardada, plan persistente,
integración corporativa y validación Android física siguen pendientes. No se
modifica la estimación global previa del PR (27% del alcance base).

Siguiente entrega: completar revisión manual de
accesibilidad/WebView con integrador y conectar paneles de evidencias/etapas
cuando los Frentes 2/4 publiquen contratos. Mientras tanto, se pueden desarrollar
componentes desacoplados con fixtures explícitos, sin presentarlos como funciones
conectadas. No se solicita una API alternativa ni un segundo lector canónico.

## Bloque 2 · Continuidad, historial y revisión · 2026-10-27

Código: `fe9f085`. Continuación exclusiva sobre `4d7c41b` del Frente 3. Se volvió a consultar el PR
principal: permanece OPEN/DRAFT y su HEAD sigue en `fd8be3c`; no hay un endpoint
nuevo validado de comparación que conectar. No se incorporaron cambios de otras
ramas.

### Pantallas y widgets terminados

- El visor abre con el punto actual visible dentro de su propio viewport, sin
  robar foco ni mover verticalmente la página. Un `ResizeObserver` mantiene
  visible el nodo seleccionado al cambiar ancho o zoom; se desconecta al desmontar.
- El índice privado existente presenta tarjetas adaptables, fechas del servicio,
  indicación del intento actual y enlaces táctiles de reanudación de 44 px.
  Se conserva la paginación y la nueva autorización al abrir cada intento.
- Nuevo widget reutilizable `detroid-review-summary.tsx`: presenta únicamente
  estado y fecha del recibo académico autorizado. Conserva el aviso de que la
  entrega o revisión no equivalen a aprobación de competencias.
- Prácticas sugeridas existentes en tarjetas, con su origen, objetivo y criterio
  originales. No se crea un plan persistente ni se seleccionan recomendaciones
  en el navegador.
- La exploración temporal puede cerrarse mientras está cargando, sin esperar al
  servicio. Cancelar invalida la petición y permite abrir otra alternativa.
  El guardado de decisiones y entregables conserva su protocolo de reintento.

### Respuestas tardías y foco

El análisis ahora comprueba identidad de petición y señal de aborto **antes** de
aplicar resultados. Player, índice, recibo y feedback también rechazan resultados
que resuelven tras vencer la señal. Los callbacks de foco del análisis, player,
índice y feedback comprueban que su petición continúa vigente antes de enfocar.
No se depende exclusivamente de que `fetch` respete el aborto.

La prueba Chromium retiene en memoria una respuesta **real ya recibida** del
handler y la devuelve después, ignorando deliberadamente la cancelación del
transporte para exigir las guardas de componente. Comprueba:

1. Respuesta vencida a los 20 segundos: no confirma carga, ofrece reintento y la
   consulta nueva recupera el análisis. El reloj se adelanta en Chromium, no se
   espera físicamente 20 segundos ni se altera el reloj del servicio.
2. Cerrar una exploración pendiente y abrir otra desde un punto distinto: la
   respuesta antigua no sustituye la alternativa nueva ni roba el foco.
3. Revocar sesión mediante una consulta independiente mientras el análisis está
   retenido: desaparecen datos y widgets; liberar la respuesta anterior no los
   vuelve a mostrar.

Una primera prueba de foco no esperaba el callback legítimo de la consulta nueva.
Se corrigió la sincronización para esperar ese foco antes de enfocar el enlace
externo y liberar la respuesta antigua; no se eliminó la aserción de foco.

### Integración, escritorio y Android

Todo el código de producto sigue conectado exclusivamente a los contratos
personales existentes. No se añadieron fixtures al producto, API, SQL, cálculo de
progreso o competencias ni lectores canónicos. El widget académico reutiliza el
recibo que ya consultaba el formulario. Las etiquetas se reutilizan completas en
ES/EN/PT/FR.

Escritorio distribuye tarjetas según el espacio disponible; móvil las apila y
mantiene los controles de 44 px. Se prueba el cambio de ancho del árbol; esto no
acredita rotación en hardware Android. Shell nativo, manifest y configuración
compartida intactos. WebView físico, Galaxy S25 Ultra y lectores de pantalla
manuales siguen pendientes.

### Validación y evidencia del bloque 2

| Verificación | Resultado | Alcance |
| --- | --- | --- |
| TypeScript del proyecto | PASS | `npm run typecheck`, salida 0 tras el ajuste de ResizeObserver. |
| Suite Detroid | 132/132 PASS | `node --test --test-isolation=none tests/detroid-*.test.mjs`; sin Auth/RLS remoto. |
| Visor Chromium | 201 comprobaciones PASS | Siete anchos, dos temas, reanudación sin robo de foco y cambio de ancho. |
| Player Chromium | 234 comprobaciones PASS | Repetición final con recibo/revisión, cuatro idiomas, tarjetas de intentos, respuestas tardías, cancelación y señal vencida. |
| `git diff --check` | PASS | Revisión de cambios dentro de archivos de propiedad F3. |
| Build y Android físico | NOT RUN | Sin despliegue ni APK. |

Capturas: [árbol móvil](evidence/f3-block-02/journey-mobile.png),
[árbol escritorio](evidence/f3-block-02/journey-desktop.png),
[intentos móvil](evidence/f3-block-02/attempts-mobile.png),
[intentos escritorio](evidence/f3-block-02/attempts-desktop.png),
[revisión pendiente](evidence/f3-block-02/review-pending.png) y
[devolución humana](evidence/f3-block-02/review-feedback.png).

Logs del bloque: `evidence/f3-block-02/`. Los datos de navegador son
fixtures de desarrollo o PGlite desechable, con identidad simulada. Las capturas
no corresponden a producción. El bloque 1 conserva su propia evidencia histórica.

### Avance vigente y siguiente entrega

Frente 3: **15% estimado del alcance solicitado**, estimación de planificación.
Se avanza en continuidad, historial y presentación de revisión; el panel
profesional canónico, etapas completas, comparación guardada, plan persistente y
contexto corporativo siguen pendientes de los contratos enumerados arriba.
No se modifica el 27% histórico del alcance base global del PR.

Siguiente entrega: integrar el panel profesional cuando el Frente 2 publique su
proyección autorizada con procedencia del Frente 4; mientras tanto, verificar
accesibilidad manual y WebView con el integrador. No se afirma paridad nativa.

## Bloque 3 · Propuesta desacoplada de panel profesional · 2026-10-27

Base del bloque: `51e0453`, rama exclusiva del Frente 3. PR #262 consultado de
nuevo: HEAD `fd8be3c`, OPEN/DRAFT, sin nuevo endpoint validado de comparación o
panel profesional. Este bloque entrega una **propuesta visual con fixtures**;
no activa un panel profesional en `/detroid` ni cambia páginas corporativas.

### Componentes y reutilización

Nuevo `app/components/detroid-professional-panel.tsx`, con CSS y etiquetas propias
ES/EN/PT/FR en `lib/localization/detroid-professional.ts`. Reutiliza sin modificar:

- `enterprise/competency-provenance.tsx`: niveles, señal provisional, cobertura,
  referencias, última revisión, contexto, versión del perfil y fecha de lectura.
- `detroid-review-summary.tsx`: recibo académico y aviso de que una revisión
  registrada no equivale por sí sola a aprobación, competencia o certificado.
- `detroid-practice-actions.tsx`: recomendaciones, decisión de origen, objetivo
  y criterio proporcionados por el servicio existente.

No se duplican pantallas, lectores, nombres de competencias, reglas de selección,
rúbricas, niveles, progreso ni cálculos de brechas. La información insuficiente
se presenta como tal; no se resta un nivel esperado para inventar una brecha.

El panel recibe tipos existentes: retorno de `canonicalCompetencyView`,
`AcademicEvidenceReceipt` y `DebriefView`. La unión `ProfessionalPanelState` es
un modelo de presentación de React, **no una API alternativa ni un contrato de
servidor nuevo**. No hace peticiones ni conserva snapshots en estado local.

### Estados y cambio de contexto

- Loading: consulta en curso con `aria-busy` y anuncio de estado.
- Empty: lectura profesional ausente; nunca se presenta como nivel cero.
- Error: consulta fallida; reintento delegado mediante callback al host.
- Forbidden: retira procedencia, recibo y recomendaciones anteriores.
- Ready: presenta exclusivamente las proyecciones suministradas por el host.
- Recibo desconocido: no se supone revisión pendiente o aprobada.
- Recomendaciones no disponibles y lista vacía: mensajes diferentes; ninguna
  de las dos acredita dominio o ausencia de necesidades de formación.

Al cambiar contexto o fecha de la vista canónica se desmontan sus disclosures
para no conservar abiertos los detalles anteriores. En las pruebas el host pasa
primero estados sin datos y después un snapshot distinto; se comprueba retirada
de referencias anteriores. Esto **no acredita** aislamiento multiempresa,
revocación de membresías o autorización real en el servidor.

### Conectado frente a desarrollo

Los tres componentes reutilizados ya están conectados en sus flujos anteriores;
**la nueva composición no está montada en producto**. Los fixtures se generan
en Node mediante las funciones canónicas/de servicio existentes; no se calculan
niveles en el navegador. La vista previa muestra un aviso destacado, traducido,
de que los niveles, fuentes y revisiones son ficticios.

`mode='development'` conserva ese aviso, utiliza referencias locales de fixture
y desactiva la exploración de prácticas. No abre evidencias privadas reales.
`mode='authorized'` es una declaración del integrador, no una comprobación de
permisos: exige que el host ya haya autorizado cada lectura y emparejado vista,
recibo y debrief del mismo usuario/contexto. Sin callback, las prácticas siguen
desactivadas. No hay ninguna ruta que active este modo en este bloque.

El integrador deberá retirar el snapshot en cuanto cambie sesión/organización,
cancelar las peticiones anteriores y entregar datos coherentes de la proyección
publicada por F2/F4. No se invoca un segundo lector canónico para lograrlo.
El contrato final de servicio permanece separado de las props del componente.

### Escritorio y Android

Desde 960 px se muestra procedencia a la izquierda y revisión/prácticas apiladas
a la derecha, evitando la gran zona vacía observada en la primera captura.
En móvil se apilan las secciones; los disclosures y las referencias conservan
nombres accesibles, objetivos táctiles de 44 px y teclado. No se añaden gestos
ni navegación al shell nativo.

Se respetan tema claro/oscuro y movimiento reducido. Las pruebas de contraste
cubren colores computados de párrafos y enlaces sobre el fondo sólido del panel
en los fixtures probados (mínimo 4,5:1). No cubren toda personalización, capas
translúcidas, controles desactivados ni equivalen a una auditoría WCAG completa.

### QA real del bloque 3

| Comando | Resultado | Límite |
| --- | --- | --- |
| `npm run typecheck` | PASS, salida 0 | Proyecto completo con el componente nuevo. |
| `node scripts/detroid-professional-browser-qa.mjs` | **690 comprobaciones Chromium PASS** | Fixtures, siete anchos, cuatro idiomas y ambos temas. |
| `git diff --check` | PASS | Sin cambios fuera del ámbito F3. |
| Suite Detroid anterior | No repetida en este bloque | Los 132 PASS del bloque 2 son históricos; no se reasignan. |
| Build, Auth/RLS remoto, Android físico y lector de pantalla humano | NOT RUN | No hay despliegue ni APK. |

Chromium comprueba identidad de valores/referencias canónicas, desconocido sin
0/4, revisión recibida, exploración desactivada, teclado, objetivos táctiles,
overflow, estados, reintento delegado, retirada de datos al perder acceso y
reseteo de disclosures al cambiar contexto. También comprueba que el bundle
no incluye la función canónica de cálculo, rúbricas o registro narrativo futuro.

La primera matriz completó 634 comprobaciones; se revisaron capturas y después
se repitió la matriz con la distribución corregida y contraste, obteniendo 690.
No se suman ambas ejecuciones como comprobaciones distintas del resultado final.

Evidencia: [escritorio](evidence/f3-block-03/professional-desktop.png),
[móvil oscuro](evidence/f3-block-03/professional-mobile.png),
[log Chromium](evidence/f3-block-03/professional-browser.txt) y
[log TypeScript](evidence/f3-block-03/typecheck.txt).
Todas las capturas corresponden a datos de desarrollo explícitos.

### Avance vigente y siguiente entrega

Frente 3: **20% estimado del alcance solicitado**, estimación de planificación
que incluye esta propuesta visual probada, aún sin integración de servicio.
No significa 20% desplegado ni modifica la estimación global del PR.

Siguiente entrega: conectar este panel solo cuando F2 publique el contrato
estable y F4 confirme su procedencia/autorización y contexto. Comparación de
intentos guardados, etapas completas, plan persistente y validación física
Android siguen pendientes. Hasta entonces, el componente queda disponible para
revisión del integrador, sin modificar sus páginas o su shell.

## Bloque 4 · Recorrido guardado y exploración distinguibles · 2026-10-27

Base: `87b447d`, continuación exclusiva del Frente 3. PR principal consultado
al iniciar: sigue OPEN/DRAFT en `fd8be3c`, sin nuevos endpoints estables. Este
bloque amplía el visor conectado existente; no reemplaza el árbol ni añade una
API de comparación de intentos guardados.

### Pantallas y navegación terminadas

- El árbol guardado muestra su identidad explícita y recuerda que los hechos
  pertenecen a una empresa simulada y no validan competencias.
- El árbol temporal se distingue por etiqueta, aviso persistente, acento y borde
  discontinuo. El texto indica que no modifica el intento guardado ni añade
  evidencia profesional independiente; el color no es la única distinción.
- Los nodos previos a `forkSequence`, ya publicados por el servicio, muestran
  «Tramo previo conservado» con borde continuo. Desde la bifurcación se muestra
  «Tramo de exploración» con borde discontinuo, incluido su punto actual.
- Botones anterior/siguiente entre los nodos autorizados. Se desactivan en los
  extremos y trasladan el foco solo dentro del árbol correspondiente.
- Regreso al punto de bifurcación del servicio, sin nueva consulta ni cálculo de
  rutas. Se conservan regreso al punto actual, teclado, minimapa y enlaces causales.
- Indicador de selección con índice y número de **puntos visibles**, no porcentaje
  de progreso ni total de etapas/campaña. No se conoce ni infiere el futuro.

Se añadieron etiquetas completas ES/EN/PT/FR en
`lib/localization/detroid-journey-navigation.ts`. Las nuevas props son de
presentación: no alteran `Journey` ni `ExplorationView`. La secuencia de
bifurcación viene de `branch.forkSequence`; no se compara ni puntúa el recorrido
localmente. Los consumidores previos sin etiquetas nuevas siguen siendo válidos.

### Conexión y diferencias escritorio/Android

Se conecta a las proyecciones ya existentes de `/api/detroid`: recorrido original
del player y exploración temporal del análisis. No hay fixtures en el producto,
activación de flags, escrituras nuevas, API, motor, SQL o lector canónico nuevos.
El panel profesional del bloque 3 continúa desacoplado.

Escritorio mantiene detalle lateral; móvil conserva paneles apilados y controles
que se distribuyen en filas. La selección siempre queda dentro del viewport del
árbol, sin capturar scroll vertical, modificar el shell Android ni añadir gestos.
Se prueban tema claro/oscuro, movimiento reducido y los siete anchos CSS anteriores.
Galaxy S25 Ultra y WebView físicos siguen pendientes; Chromium no acredita paridad
nativa.

### QA real del bloque 4

| Comando | Resultado | Alcance |
| --- | --- | --- |
| `npm run typecheck` | PASS, salida 0 | Proyecto completo. |
| Pruebas focales de journey/page/analysis con `--test-isolation=none` | **11/11 PASS** | Regresión SSR/contratos de las áreas modificadas. |
| `node scripts/detroid-journey-browser-qa.mjs` | **341 comprobaciones Chromium PASS** | Siete anchos, dos temas; incluye original y exploración con prefijo conservado. |
| `node scripts/detroid-player-browser-qa.mjs` | **248 comprobaciones Chromium PASS** | Handlers/servicio/PGlite, cuatro idiomas, guardado concurrente, respuestas tardías y retirada de datos conservados. |
| `git diff --check` | PASS | Archivos del ámbito F3. |
| Build, Android físico y lector humano | NOT RUN | Sin despliegue ni APK. |

Las aserciones nuevas comprueban límites de navegación, foco de bifurcación,
prefijo conservado exacto, separación del recorrido guardado, leyenda localizada,
bordes continuos/discontinuos y ausencia de escenas futuras. La prueba integral
sigue comprobando que explorar no modifica ningún campo persistido del intento.
No se reapropian los resultados históricos de los otros bloques.

Los fixtures solo se generan en QA mediante las funciones existentes. El visor
usa la empresa `DEVELOPMENT`; el player usa PostgreSQL PGlite e identidad
simulada, no Auth/RLS remoto.

Evidencia: [guardado móvil](evidence/f3-block-04/saved-mobile.png),
[exploración móvil](evidence/f3-block-04/exploration-mobile.png),
[exploración escritorio](evidence/f3-block-04/exploration-desktop.png) y logs en
`evidence/f3-block-04/`. Las capturas son de desarrollo, no de producción.

### Avance vigente y siguiente entrega

Frente 3: **25% estimado del alcance solicitado**, estimación de planificación,
no de despliegue ni una medición profesional. Avanza la experiencia conectada
del árbol y alternativas; permanecen pendientes el contrato del panel
profesional, etapas completas, comparación guardada, plan persistente y
validación física Android.

Siguiente entrega: integrar las proyecciones que publique F2/F4 y completar la
aceptación manual/WebView con el integrador. La navegación por puntos visibles
no sustituye el widget de progreso por etapas cuando exista su contrato.
