# Garciloga · Orbit X · Frente 2: Prisma Experience

Fecha: 2026-10-28 · Rama exclusiva: `feat/orbit-x-f2-prisma-experience`  
PR maestro: #284 (sin modificaciones directas). Base inicial fija: `22ba9176203ed9fb70023a228a993e559875f3e1`.

## Auditoría del árbol e inspector existentes

- Árbol: la proyección `projectTreeWindow` limita a siete nodos visibles y solo conecta rutas y consecuencias observadas. Ya hay vista por etapas para móvil, selección Home/End, zoom/ajuste, opciones conocidas plegables y alternativa textual.
- Inspector: estados antes/después observados, tabla accesible, confianza autodeclarada, consecuencias diferidas, riesgo narrativo y competencias sin asignación por decisión.
- Falta detectada en esta fase: el minimapa SVG muestra el rectángulo visible y botones de pasos, pero no permite dirigir el desplazamiento con el cursor ni con el teclado.

## Primera entrega: cámara navegable del minimapa

- `minimap-viewport.ts`: matemáticas puras de porcentajes del minimapa, límites y desplazamiento mediante flechas/Home/End; maneja zoom, tamaños cero, valores no finitos y mapas más pequeños que el viewport.
- `decision-tree.tsx`: convierte la miniatura en control interactivo. Click/tap desplaza al punto correspondiente de la **ventana autorizada**. Flechas mueven el viewport sin seleccionar una nueva decisión; Home/End alcanzan extremos; Enter/Espacio centran la decisión elegida. La selección e inspector siguen invariantes.
- `decision-tree.module.css`: control con foco visible, hover y estados de nodos dentro del CSS Module, sin estilos globales.
- `tree-copy.ts`: instrucciones accesibles en es/en/pt/fr.
- `minimap-viewport.test.mjs`: nueve escenarios de límites, accesibilidad operativa y estabilidad numérica.

No se introducen rutas futuras, decisiones disponibles no autorizadas, motores nuevos, escritura académica ni promoción automática a competencias. Los datos son simulados cuando proceden del recorrido; el vínculo con competencias revisadas permanece **sin fuente autorizada** y el inspector mantiene explícitamente su ausencia.

## Validación y limitaciones

- Ejecutado localmente: `node --experimental-strip-types --test minimap-viewport.test.mjs` en Node v22.16.0, con copia exacta de la nueva utilidad y el test: **9 PASS, 0 FAIL**.
- Pendiente: ejecutar la suite completa sobre checkout GitHub, TypeScript semántico, compilación Next.js, render de React y prueba de dispositivo. Ninguno se declara aprobado.
- Los permisos y proyecciones anteriores se reutilizan tal cual. No se modifica `main`, #262, la rama maestra #284, producción, Supabase, Stripe, Android ni Analytics.

## Progreso exclusivo del Frente 2

Estimación propia por ocho objetivos funcionales, no relacionada con el avance maestro: **18% (+18 puntos porcentuales desde el inicio de este frente)**. Se atribuye solo a la auditoría y entrega parcial de navegación espacial; no certifica producción. Pendientes: pruebas integradas del minimapa, zoom centrado en cursor, vistas plegables ampliadas, detalles de riesgo y experiencia móvil real.


## Segunda entrega: zoom espacial e inspector plegable

Rama: \`feat/orbit-x-f2-prisma-experience\`. Commit de cámara \`704d821cbd3d227e16632eb4e12696df76ee1762\`; integración del componente \`dff3255cc333e87ab868240caa04a0b6032d998e\`.

### Código conectado

- \`tree-zoom.ts\`: escala mínima .05 y máxima 1.5, encaje en ambos ejes y preservación del punto debajo del cursor al hacer zoom. La cámara limita su desplazamiento al lienzo realmente escalado y rechaza entradas no finitas. No toca proyecciones ni narrativas.
- \`decision-tree.tsx\`: el zoom de la barra y las teclas +/− emplean la misma cámara. El atajo **Alt + rueda** ajusta el zoom bajo el cursor; **Ctrl/Meta + rueda no se intercepta** para mantener el zoom de página del navegador. \`useLayoutEffect\` actualiza el desplazamiento tras aplicar la escala; la selección deja de recentrarse por cada cambio de zoom. El botón de regreso conserva su centrado explícito del punto actual.
- \`tree-copy.ts\`: ayuda de las teclas y la rueda en es/en/pt/fr.
- \`decision-inspector.tsx\` y CSS encapsulado: indicadores y efectos causales pasan a controles nativos \`details/summary\`, abiertos de forma predeterminada para no ocultar observaciones ni navegación causal. Las alternativas se pliegan por defecto, sin cargar ni deducir opciones históricas. Riesgo narrativo y ausencia de una asociación de competencias permanecen visibles.
- \`tree-zoom.test.mjs\`: diez regresiones independientes de la cámara, incluidas escala, coordenadas, valores extremos, redimensionamiento y vuelta a la posición.

### Evidencia de verificación ejecutada

- \`node --experimental-strip-types --test tree-zoom.test.mjs minimap-viewport.test.mjs\`: **19 PASS / 0 FAIL**, Node 22.16.0, en una carpeta aislada con ambos módulos y pruebas.
- \`tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext tree-zoom.ts minimap-viewport.ts\`: **PASS**, TypeScript aislado de las utilidades (no TypeScript semántico de todo Next).
- \`git hash-object\` de los cuatro archivos aislados comparado con los blob SHA de GitHub: coincidencia exacta para las utilidades y sus tests (por ejemplo \`tree-zoom.ts\` = \`1bcd158f7316bb8f1332be877753df48ffc9c7ca\`; \`tree-zoom.test.mjs\` = \`89739696b6a7f2652ea6a5d0269c8b28084a8e9d\`).
- **16/16 verificaciones estáticas** sobre los archivos reales leídos de GitHub: anclaje, enfoque, accesibilidad, cierre de escuchas, controles nativos, límites de acceso y cuatro idiomas. No sustituyen ejecución de React ni de navegador real.
- **PENDIENTES/BLOCKED:** compilación Next.js y TS del checkout completo, eventos ReactDOM/teclado reales, capturas de contraste, Android real, checks de integración/CI de esta rama. No declarar certificación.

### Decisiones y riesgos

Se conserva el motor, el estado y el registro autorizados. La cámara no cambia selecciones ni escribe decisiones; eventos del teclado dentro de los nodos no activan el atajo del viewport. El inspector no calcula ni atribuye nuevas puntuaciones. Simulación, evidencia académica revisada y desempeño profesional observado siguen siendo conceptos separados. **Bloqueo vigente:** no hay fuente autorizada que asigne competencias a una decisión individual.

El cambio no implica ajuste de \`main\`, PR #262, rama maestra de #284, tablas, permisos, endpoints, dashboard Analytics ni Android. **NO MERGE / NO DEPLOY**.

### Avance del Frente 2 (indicador aislado)

**32% (+14 puntos porcentuales frente al 18% anterior).** Es una estimación del desarrollo de este frente, no la métrica maestra ni aceptación de producción. Falta refinar indicadores espaciales y de riesgo, probar la interacción integrada, mejorar los escenarios vacíos/error y certificar comportamiento responsive/teclado con sesiones autorizadas.


## Tercera entrega: foco causal y lectura del riesgo narrativo

Fecha: 2026-10-28. Rama `feat/orbit-x-f2-prisma-experience`. Sin alteraciones a la rama principal del PR #284.

### Cambios funcionales

- `causal-visual.ts`: proyección exclusivamente visual de las conexiones `observed_cause` ya registradas en `TreeWindow`. Filtra índices fuera de ventana, secuencias inválidas y duplicados; nunca deriva enlaces de métricas, alternativas o escenarios.
- `decision-tree.tsx`: selector de relaciones causales con tres modos (`all`, `focused`, `hidden`). La línea de ruta `path` permanece siempre visible; el modo enfocado representa sólo conexiones registradas incidentes en la selección. Se muestra conteo visible/registrado y se destaca la relación con el nodo elegido.
- Opciones conocidas: la pintura del árbol ahora requiere que el último nodo coincida con `journey.current`, tenga estado `current`, no posea decisión registrada y el intento no esté terminado. La lista sólo clona `id` y `label`, nunca transiciones, cambios de métricas ni futuro oculto.
- `risk-indicator.ts` y `decision-inspector.tsx`: se añade clasificación **direccional**, no de severidad: aumento, disminución, sin variación o ausencia de datos sobre el saldo ficticio `risk` ya autorizado. Se muestran antes/después/variación mediante `dl/dt/dd`; ninguna puntuación de éxito, riesgo real o competencia nueva.
- CSS Modules encapsulados e instrucciones/etiquetas en ES/EN/PT/FR. No se introducen dependencias nuevas ni se modifica navegación global.

### Pruebas ejecutadas y evidencia

- `causal-visual.test.mjs`: **8 PASS**; `risk-indicator.test.mjs`: **5 PASS** en Node 22.16 con type stripping.
- Repetición de regresiones de cámara (`tree-zoom.test.mjs`, 10) y minimapa (`minimap-viewport.test.mjs`, 9): **32 PASS / 0 FAIL** combinados en carpeta local de utilidades exactas.
- TypeScript 5.8.3 aislado de las cuatro utilidades: **PASS** con interfaces de tipos mínimas para imports de tipo. No acredita el typecheck de todo el repositorio.
- Comparación de los hashes Git de los cuatro archivos nuevos con blobs GitHub: **coincidencia exacta**.
- **18/18 verificaciones estáticas** sobre los TSX, CSS Modules, copys y helpers realmente publicados en GitHub. No equivalen a pruebas de hidratación ni de interacción React.
- **Pendientes:** pruebas ReactDOM integradas, build de Next, comportamiento real de puntero/teclado, pantallas móviles y Android, políticas RLS remotas; se evita consumir GitHub Actions innecesariamente.

### Bloqueos y decisiones de arquitectura

- No se ha recibido una fuente autoritativa de competencias por decisión: el inspector conserva su mensaje de ausencia y no convierte las métricas ficticias en certificación.
- La línea causal significa *efecto observado dentro del intento simulado*, no causalidad causal inferida de resultados profesionales reales.
- El PR maestro avanzó independientemente. Reconciliar diferencias antes de cualquier integración. DRAFT; sin merge, deploy, cambios en Stripe, Supabase, datos productivos o APK.

### Avance exclusivo del Frente 2

**44% (+12 puntos porcentuales desde el 32% anterior).** Estimación funcional interna, no indicador maestro ni certificación. Siguientes actividades: prueba DOM y de dispositivos, estados vacíos/error, interacción responsive y reconciliación con la rama maestra.


## Cuarta entrega · opciones paginadas y métricas móviles (28/10/2026)

**Problema auditado:** el contrato público permite hasta 1,000 etiquetas de opciones actuales. La presentación del lienzo y el inspector anterior las representaban todas simultáneamente, con alturas considerables, saturación visual y carga de DOM en móvil. La tabla de métricas también necesitaba desplazamiento horizontal en pantallas pequeñas.

### Código real y propiedad aislada

- `choice-page.ts`: proyección visual pura, máximo **6** etiquetas autorizadas por página (con límite máximo absoluto de 12 ante entradas de tamaño incorrectas), posiciones acotadas, páginas vacías estables y copia exclusivamente de `id/label` sin transiciones, consecuencias ni datos privados.
- `choice-page.test.mjs`: 8 pruebas Node para 1,000 opciones, última página, límites, valores inválidos, metadatos privados, ausencias y no desbordamiento.
- `decision-tree.tsx` + `decision-tree.module.css`: paginación del nodo actual en el lienzo, conteo visible y controles anterior/siguiente accesibles; no se vuelve a expandir todo el conjunto oculto. Se conservan el minimapa y el recorrido autorizado.
- `decision-inspector.tsx` + `decision-inspector.module.css`: consume la **misma página** desde el árbol, con controles propios cuando está desplegada la sección de alternativas. Las tarjetas de métricas móviles emplean `dl/dt/dd` y etiquetas localizadas; la tabla semántica original permanece para escritorio. Los estados de ausencia se representan sin convertirlos en cero.
- `tree-copy.ts`: términos nuevos de paginación para ES/EN/PT/FR. Estilos limitados a CSS Modules, breakpoint de 640 px para métricas y ajustes de tarjetas de etapas desde 480 px.

### Verificación real

- **40/40 PASS** ejecutadas con `node --experimental-strip-types --test` en Node v22.16.0 sobre módulos locales de utilidad: 8 paginación, 9 minimapa, 10 zoom, 8 causalidad y 5 riesgo.
- **TypeScript 5.8.3 PASS** aislado para cinco utilidades puras, con los stubs locales de tipos usados para referencias externas. Esto no es TypeScript semántico del repositorio completo.
- **Hashes verificados:** `choice-page.ts` = `bb940c2698318e083b00e4fc206775f2de7e8a7c`, `choice-page.test.mjs` = `5f4a62b2e3f44e83878067045c9ec228fe3a2ac4`; ambos idénticos a los blobs publicados y a los archivos probados localmente.
- **16/16** verificaciones estáticas sobre los archivos reales de GitHub: conexión de estado compartido, límites de DOM, semántica de datos, controles, copys multilingües y CSS.
- **PENDIENTE:** ejecución integral Next/build, typecheck completo, SSR/ReactDOM del árbol actualizado, capturas de móvil, comportamiento real de puntero/teclado y Android. No se contabiliza CI como aprobado y no se lanza una ejecución de Actions por el costo.
- Los controles de elección **no confirman decisiones**: únicamente muestran información autorizada; no hay acción de mutación ni petición API.

### Riesgos pendientes y restricciones

El enlace de competencias por decisión sigue **bloqueado** por ausencia de contrato canónico. Las métricas de simulación no representan evidencia académica revisada, certificaciones, resultados profesionales observados ni diagnósticos reales. Se siguen reutilizando los lectores y permisos actuales sin exponer escenarios futuros.

El PR #286 continúa DRAFT y separado de #284. No hay merge, deploy, cambios a main, PR #262, Stripe, Supabase remoto, fuentes canónicas, Analytics ni Android.

### Indicador aislado Frente 2

**55% (+11 puntos porcentuales desde el 44% anterior).** Es un porcentaje estimado de implementación de este frente; no representa aprobación, aceptación visual, seguridad de producción ni modifica los indicadores maestros. Próximo paso: pruebas ReactDOM/SSR y reconciliación segura con la rama maestra, además de estados vacíos/errores y QA móvil.


## Quinta entrega · foco al cambiar de ventana y smoke SSR preparado (28/10/2026)

### Hallazgo y corrección

La composición del servidor existente (\`experience-surface.tsx\`, sólo lectura durante esta entrega) ya protege el \`DetroidDecisionTree\`: lo monta únicamente para \`publicExperience.kind==='ready'\`, después de \`gateExperienceViews\`, y asigna una \`key\` derivada de \`journey.id + ':' + journey.revision\`. No se duplica este flujo ni se introducen comprobaciones de autorización client-side.

- \`decision-tree.tsx\`: los clics en nodos del lienzo y la selección de etapas solicitan \`navigate(index, true)\`, aprovechando la restauración de foco existente después de que cambie la ventana de siete nodos. Evita la pérdida de foco al desmontarse la tarjeta original.
- \`decision-stages.tsx\`: etiqueta accesible del rail con las instrucciones ya localizadas.
- \`decision-tree.module.css\`: foco visible, separación de scroll snap y soporte táctil \`pan-x\` en el rail, sin alterar Android ni estilos globales.
- Nuevo \`decision-tree-render.test.cjs\`: siete smoke tests de ReactDOMServer **listos para correr después de \`npm ci\`**: opciones autorizadas (6 de 16), ausencia de datos futuros, vista vacía, intento finalizado, inspector histórico, efectos ya observados, presentación de etapas y cuatro idiomas. Carga TSX local con TypeScript sin usar red, requests ni backend; simula sólo la dependencia visual de \`next/link\` y CSS Modules.

### Comprobaciones ejecutadas / pendientes

- \`node --experimental-strip-types --test *.test.mjs\` sobre los cinco módulos de utilidades de la copia local de trabajo: **40 PASS / 0 FAIL**. Estas son las regresiones de minimapa, zoom, causalidad, riesgo y paginación; no son pruebas de React.
- **17/17 inspecciones estáticas** de los archivos TSX, CSS, contrato SSR y pruebas leídas desde la rama GitHub, incluido análisis sintáctico del nuevo archivo CJS: PASS.
- **Las siete pruebas ReactDOMServer nuevas NO se ejecutaron**: este entorno local no cuenta con \`react\`/\`react-dom\` ni con las dependencias instaladas del repositorio. El archivo está entregado para ejecutar en un checkout aislado después de \`npm ci\` (sin iniciar Actions).
- Tampoco se ejecutaron build completo Next, typecheck integrado, pruebas táctiles en navegador real ni Android. No se declara QA integral.

### Seguridad y próximos pasos

Los smoke usan fixtures artificiales, nunca un acceso real a datos. No prueban autorización RLS; esta sigue en el servidor como condición preexistente. Las etiquetas no incluyen transiciones futuras ni evidencias académicas. Persisten bloqueados el enlace de competencias por decisión, la validación de dispositivos y la reconciliación del PR maestro (que avanza de forma independiente).

**Avance independiente estimado de F2: 60% (+5 pp frente al 55% anterior).** Es implementación y preparación de regresión; no equivale a certificación, CI o despliegue. PR #286 DRAFT, sin merge ni deploy, métricas maestras intactas.


## Sexta entrega · opciones visibles en móvil y tolerancia WebView (2026-10-28)

### Auditoría de la rama

- Al comenzar esta entrega, el PR #286 estaba DRAFT, fusionable y 41 commits por detrás de la rama maestra Orbit X. \`compare_commits\` desde el SHA inicial \`22ba9176203ed9fb70023a228a993e559875f3e1\` al master actual devolvió **cero modificaciones** en los archivos exclusivos \`app/components/detroid/experience/\` y esta documentación. Por tanto, no se realizó un merge/rebase de master sobre la rama aislada.
- Confirmado: \`experience-surface.tsx\` ya monta los componentes únicamente con vista \`ready\` y después del gate servidor; la clave por \`journey.id:revision\` fuerza remount del árbol en cambio de intento/revisión. La nueva utilidad de presentación no sustituye el control de acceso del servidor.

### Implementación

1. \`choice-visibility.ts\`: guardia de **presentación**, no de autorización, para permitir opciones del punto actual solo cuando el recorrido está activo, el índice corresponde al último nodo, el identificador coincide con \`journey.current\`, el estado es \`current\` y \`decision === null\`. Si falta alguna condición, no muestra etiquetas.
2. \`choice-visibility.test.mjs\`: ocho casos de regresión para históricos, intento terminado, ID incorrecto, decisión registrada, estado cambiado, índices inválidos, vacíos y ausencia indefinida de decisión.
3. \`decision-tree.tsx\`: la vista por etapas recibe un panel contiguo con las **seis opciones conocidas actuales** por página, paginación y conteos. El panel depende de la guardia anterior y solo representa \`id\` y \`label\` ya incluidos en la proyección personal pública autorizada. La selección de página sigue sincronizada con el lienzo y el inspector.
4. Compatibilidad Android WebView: el listener de \`matchMedia\` tiene fallback a \`document.documentElement.clientWidth\` y \`resize\`; el cálculo del viewport usa \`ResizeObserver\` si está disponible, con fallback a \`resize\` y cleanup simétrico. El lienzo declara \`touch-action: pan-x pan-y pinch-zoom\`, sin interceptar gestos de zoom nativo de navegador ni modificar código Android.
5. \`decision-tree.module.css\`: layout de opciones por tarjetas móviles, contenedor responsive, bordes con la paleta Orbit X heredada. Sin cambios globales ni exposición de contenidos ocultos.

### Evidencia verificable

- Ejecutadas **48/48 pruebas Node PASS** en \`/mnt/data/orbit-f2-check\`: 40 regresiones anteriores y 8 nuevas de la guardia. \`node --experimental-strip-types --test ./*.test.mjs\`; Node v22.16.0.
- Hash local \`git hash-object\` contra blob SHA GitHub: \`choice-visibility.ts\` = \`086cda6b13559798123812314dfd778aaa4ae4ec\`; \`choice-visibility.test.mjs\` = \`ab33573916a8b2d3f8fd076b83de58e5f81cdfc0\`. Coinciden; pruebas hechas sobre los mismos bytes.
- **16/16 comprobaciones estáticas** sobre archivos publicados: gate de opciones, panel móvil, paginación, ausencia de resultados futuros, listener fallback, CSS pinch, persistencia de pruebas de SSR.
- TypeScript aislado de la nueva utilidad: **transpilación sintáctica PASS**. No equivale al \`typecheck\` completo.
- Las **7 pruebas ReactDOMServer** de la entrega anterior siguen sin ejecutarse: el contenedor no tiene React/ReactDOM y no puede resolver el registro npm (\`EAI_AGAIN\`); no se iniciaron Actions para evitar costos. Build Next, pruebas ReactDOM, vistas móviles y Android reales permanecen pendientes. Esta ausencia **no** debe etiquetarse PASS.

### Condiciones de integración

- El indicador comercial sigue Prisma; Detroid permanece técnico interno. No se alteró contenido narrativo, árboles futuros, motores, seguridad/RLS, competencias, certificación, empresa, finanzas, app Android ni rama maestra.
- No se aprueba el despliegue hasta verificar las interacciones reales y resolver la reconciliación con el master. El bloqueo de competencias por decisión continúa por falta de contrato canónico.

**Avance estimado propio F2: 66% (+6 pp desde el 60% anterior)**. Los indicadores maestros se mantienen. **PR #286 DRAFT — NO MERGE — NO DEPLOY.**


## Séptima entrega · salto directo entre decisiones registradas (2026-10-28)

### Resultado funcional

Se incorporó un **acceso por número** al historial de Prisma, disponible tanto en lienzo de escritorio como en la vista por etapas de móvil. Permite llegar a cualquiera de los nodos ya autorizados sin recorrer centenares de tarjetas. Nunca obtiene nuevos nodos desde servidor ni solicita un futuro del escenario.

- \`tree-jump.ts\`: \`recordedTreeJump(input,total)\` acepta sólo enteros decimales positivos en el rango \`1..journey.nodes.length\`. Rechaza notación exponencial, fracciones, valores fuera de rango, entradas de más de ocho dígitos y conteos inválidos. Devuelve el índice ya registrado o \`null\`; es una función pura de presentación.
- \`decision-tree.tsx\`: formulario \`inputMode="numeric"\` con etiqueta \`label\` accesible, validación propia y error \`role="alert"\`; los saltos válidos reutilizan \`navigate(destination,true)\` para mantener selección e inspector, foco y proyección de siete nodos sincronizados. El formulario no navega a ninguna ruta.
- \`decision-tree.module.css\`: presentación responsive del formulario con tamaños táctiles y paleta de Garciloga, aislada al módulo.
- \`tree-copy.ts\`: etiquetas, acción y error en ES/EN/PT/FR.
- \`tree-jump.test.mjs\`: diez pruebas de límites, ruta futura inexistente, ceros, espacios, formatos inválidos, numerales Unicode, índices inicial/intermedio/final e overflow.

### Evidencia real de esta entrega

- \`node --experimental-strip-types --test ./*.test.mjs\` sobre el directorio aislado de utilidades: **58 PASS / 0 FAIL**, incluyendo las 48 pruebas anteriores y 10 nuevas (Node v22.16.0).
- \`tsc --noEmit --target es2022 --module nodenext --moduleResolution nodenext --strict --skipLibCheck tree-jump.ts\`: **PASS**, solo para la utilidad nueva.
- Los hashes locales de los dos archivos probados coinciden con los blobs publicados en GitHub:
  - \`tree-jump.ts\` → \`bfc7c3df29ff9119062c6da2edcb264a5af11c7f\`
  - \`tree-jump.test.mjs\` → \`0db1a5e125f66d2cc0028181dff8f93e7a5d2257\`
- **12/12 verificaciones estáticas** contra el TSX, CSS, copys y utilidades de GitHub: conexión al recorrido autorizado, foco, formato numérico móvil, mensaje accesible y etiquetas multilingües.
- **Bloqueados/sin ejecutar:** 7 smoke tests ReactDOMServer ya preparados, build Next, typecheck integrado, navegación real en dispositivos y pruebas de permisos RLS remotos. El entorno local carece de React y no puede resolver GitHub por DNS. No se incurrió en CI/Actions.

### Estado de reconciliación

En la comparación inicial de la entrega, la rama maestra estaba **61 commits por delante de la base de F2**, sin cambios en archivos exclusivos \`app/components/detroid/experience/\` ni en esta bitácora con respecto al SHA inicial. Es un dato del instante de comparación; la rama maestra continúa moviéndose. Se mantiene el aislamiento: sin merge, sin rebase y sin modificaciones a \`main\`, PR #262, PR maestro #284, motores, RLS, competencias, Stripe, producción o Android nativo.

**Avance estimado propio F2: 72% (+6 pp desde 66%).** Es avance de desarrollo y verificación aislada, no certificación ni indicador maestro. **PR #286 DRAFT · NO MERGE · NO DEPLOY.**


## Octava entrega · relaciones causales navegables por teclado y móvil (2026-10-28)

### Implementación

- \`causal-navigation.ts\`: proyección de texto exclusivamente a partir de \`TreeWindow.nodes\` y \`TreeWindow.links\` ya autorizados. Reutiliza \`projectCausalPresentation(window,-1,'all')\`, descarta rutas ordinarias, vínculos inválidos/duplicados y extremos fuera de la ventana. Copia solamente el índice y título de los extremos y la secuencia causal registrada; no lee escenarios, puntuaciones, certificaciones ni rutas futuras.
- \`decision-tree.tsx\`: nueva sección nativa \`details/summary\` para explorar las relaciones observadas. Cada conexión ofrece dos botones accesibles para saltar, con enfoque, al origen registrado o a la consecuencia observada. Funciona en presentación de etapas y en lienzo; no requiere un puntero preciso para seleccionar una línea SVG y no ejecuta decisiones.
- \`decision-tree.module.css\`: tarjetas de relaciones con foco y controles táctiles de 44px, disposición vertical en móvil. Sin afectar el panel global ni Android.
- \`tree-copy.ts\`: encabezado, instrucciones, origen/consecuencia y estado sin vínculos en ES/EN/PT/FR.

### Verificaciones ejecutadas (no confundir con CI)

- Nuevas pruebas \`causal-navigation.test.mjs\`: **8 PASS** (relaciones registradas, títulos autorizados, causalidad conocida, límites de ventana, duplicados, secuencias inválidas, vacío y metadatos privados).
- Regresión local completa de las **66 pruebas de utilidades** ejecutada con \`node --experimental-strip-types --test ./*.test.mjs\`: **66 PASS, 0 FAIL** en Node v22.16.0. Se preservan las 58 pruebas anteriores.
- TypeScript 5.8.3 aislado de \`causal-navigation.ts\` y \`causal-visual.ts\`, utilizando declaración local fiel \`node.title\` para \`TreeWindow\`: **PASS** con \`--noEmit --strict\`. No es el typecheck de Next.
- \`git hash-object\` para archivos de pruebas ejecutados y sus helpers coincide exactamente con los blobs GitHub: helper \`31ca86ea4bd58cf25712286b1de7c3ec020c65ea\`; prueba \`a9f67ae8940d17423f6b1eb5efbfebbd9bf6f14b\`.
- **15/15 verificaciones estáticas** de integración sobre los archivos de la rama GitHub: navegación a ambos extremos, textos, ausencia de links no observados, estado vacío, estilos encapsulados y copys locales.
- ReactDOMServer: **las siete pruebas previas aún están preparadas, no ejecutadas**. El contenedor no tiene \`react\`/\`react-dom\`, y \`npm view react@19.1.0\` falló con \`EAI_AGAIN\` ante \`registry.npmjs.org\`. No se elevó a PASS ni se ejecutaron GitHub Actions. Build Next.js, pruebas interactivas de teclado, Android real, RLS y la revisión de compatibilidad con master siguen pendientes.

### Estado y aislamiento

La base maestra avanza en paralelo. PR F2 #286 permanece DRAFT y sin fusión o despliegue. No cambió el motor de simulación, el contrato de permisos, Supabase, Stripe, PR #262, Analytics, los demás frentes ni archivos de la rama maestra.

**Avance estimado F2: 77% (+5 pp desde el 72% anterior)**. El avance es del código y de validación aislada. No certifica una entrega en producción ni altera métricas del PR maestro.


## Novena entrega · significado visual de rutas y opciones (28/10/2026)

### Defecto de UX corregido

El lienzo dibujaba líneas de **opciones actuales aún no seleccionadas** con \`styles.causalLine\`, el mismo estilo que los vínculos \`observed_cause\` realmente registrados. Esta representación podía dar a entender, incorrectamente, que existían consecuencias ya observadas para alternativas no elegidas.

- \`decision-tree.tsx\`: los conectores de alternativas usan exclusivamente \`styles.choiceLine\`, separado de las rutas \`path\` y de las causas \`observed_cause\`. Se añadió leyenda explícita solo cuando existen opciones actuales autorizadas. No se dibuja flecha de causalidad en conectores de alternativas.
- \`decision-tree.module.css\`: línea punteada neutral y leyenda \`choiceKey\`, sin aplicar colores de severidad ni resultados. Se contempla preferencia de mayor contraste.
- \`tree-copy.ts\`: aclaración «opción conocida, resultado no observado» en ES/EN/PT/FR.
- \`decision-tree.tsx\`: el botón de mostrar/ocultar opciones conocidas se ofrece tanto en modo lienzo como en etapas, únicamente cuando el nodo es el actual y las opciones fueron autorizadas. Así se puede revertir un ocultamiento iniciado en la vista de PC tras cambiar a móvil.
- Las instrucciones de zoom y leyenda del gráfico se presentan exclusivamente en modo lienzo; la vista por etapas conserva su ayuda accesible propia, evitando instrucciones inválidas para móvil.

### Evidencia y límites

- **66/66 PASS** en la regresión Node de utilidades puras existente, reejecutada localmente tras el commit con Node v22.16.0. No se modificaron estos módulos, por lo que se preserva la validez de sus pruebas.
- \`tsc --noEmit --strict\` en utilidades aisladas \`tree-zoom\`, \`minimap-viewport\`, \`choice-page\`, \`risk-indicator\` y \`tree-jump\`: **PASS** con TypeScript 5.8.3. No constituye typecheck de TSX ni de Next.js.
- **16/16 verificaciones estáticas sobre TSX/CSS/copy actuales de GitHub: PASS**, incluyendo estilos de clase para alternativas y vínculos observados, contenido traducido, ámbito de visibilidad, botón en ambas presentaciones y ausencia de efectos futuros inferidos.
- El contrato del servidor, motor, competencias, certificaciones y RLS no se tocaron. Los siete smoke tests ReactDOMServer siguen **no ejecutados**, por ausencia local de dependencias React y bloqueo DNS del registry npm. No se activó CI de GitHub Actions, ni se validaron navegador, Android o producción.
- La rama maestra cambia en paralelo y necesita reconciliación antes de integrar. No se realizó merge, rebase ni despliegue.

**Avance estimado propio de F2: 80% (+3 pp desde 77%).** Es progreso funcional aislado, no certificación ni indicador maestro. PR #286 permanece DRAFT.


## Décima entrega · resumen no evaluativo de variaciones observadas (28/10/2026)

### Objetivo y entrega real

El inspector del árbol permitía consultar métricas individuales, pero carecía de un resumen legible cuando el recorrido ya contenía múltiples indicadores simulados. Se implementó un panel compacto **sin calificación, riesgo inferido ni asociación de competencias**:

- \`metric-change-summary.ts\`: función pura \`summarizeObservedMetricChanges(metrics)\` que clasifica únicamente las variaciones de filas \`InspectorMetric\` ya autorizadas en cuatro recuentos: aumentaron, disminuyeron, sin cambio o sin comparación. Exige valores antes/después/variación finitos y preserva la ausencia; ignora entradas más allá de 128 filas, el límite del contrato de métricas del inspector. No combina valores, no genera puntajes globales, porcentajes, criterios de mejora o certificaciones.
- \`decision-inspector.tsx\`: muestra un resumen semántico \`dl/dt/dd\` dentro del disclosure de métricas **solo cuando existen filas autorizadas**. Conserva íntegramente la tabla histórica, las visualizaciones individuales, el saldo de riesgo y los vínculos hacia competencias validadas.
- \`decision-inspector.module.css\`: cuatro tarjetas compactas en escritorio y dos columnas bajo 500 px, con tokens de la paleta Garciloga y sin semáforos por «desempeño».
- \`inspector-copy.ts\`: título, cuatro categorías y nota explícita de interpretación neutral en ES, EN, PT y FR.
- \`metric-change-summary.test.mjs\`: 9 regresiones sobre diferencias positivas/negativas/cero, ausencias, overflow, valores negativos, entradas vacías, límite de 128 y no mutación ni generación de puntuación.

### Evidencia ejecutada

- **75/75 PASS** en \`node --experimental-strip-types --test ./*.test.mjs\`, carpeta de utilidades aisladas en Node v22.16.0: 66 pruebas anteriores y 9 nuevas.
- **TypeScript 5.8.3 PASS aislado**: \`tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck metric-change-summary.ts\`.
- Los hashes locales \`git hash-object\` de los archivos efectivamente probados coinciden con sus blobs en GitHub: \`metric-change-summary.ts\` = \`a8c3ca51d80bb1396e5fee63e0a742870dfb4e3e\`; \`metric-change-summary.test.mjs\` = \`0ece3d896c621071adde37f61183927613c6100c\`.
- **17/17 inspecciones estáticas PASS** del código publicado: límites y semántica de datos, integración con \`model.metrics\`, traducción, estados vacíos y CSS scoped. Estas inspecciones **no reemplazan** un render real de React.
- **Bloqueos pendientes:** siete tests ReactDOMServer ya preparados pero sin ejecutar (React y ReactDOM no están instalados en el contenedor), build Next, typecheck completo del repositorio, navegación real en Chrome/Android y comprobación de integración entre ramas. No se ejecutaron Actions, despliegues o cambios en datos remotos.

### Estado e integración

Se consultaron las ramas maestro Orbit X #284 y F2 #286. La verificación directa de GitHub REST mostró el PR #286 como \`mergeable: true\`, \`mergeable_state: clean\`; el snapshot normalizado temporalmente había reportado \`mergeable: false\`, por lo que la fusión no puede inferirse de un único snapshot durante recomputaciones. **No se fusionó ni rebasó.** El PR se mantiene DRAFT y debe reconciliarse y someterse a verificación integral antes de integración.

**Estimación independiente F2: 84% (+4 pp desde 80%)**. Esta cifra expresa avance de código y validación aislada, no QA final ni aprobación de producción. Los porcentajes maestros no cambian. Se mantienen intactos motor, rutas futuras, permisos, Stripe, Supabase, PR #262 y producción.


## Undécima entrega · paginación de consecuencias observadas (28/10/2026)

### Problema corregido

El contrato público autoriza como máximo 4,096 efectos diferidos ya registrados, y el inspector anterior hacía \`model.effects.map\` sin paginación. La alternativa textual expandía los mismos efectos en cada nodo de la ventana de 7, incluso cuando cada efecto contenía hasta 128 variaciones de métricas. Era un riesgo concreto de DOM masivo, memoria, accesibilidad táctil y tiempo de renderizado en Android.

### Código real

- \`observed-effects-page.ts\` implementa \`projectObservedEffectsPage\` con páginas de 4 efectos existentes, total/posición/límites y copia allowlist de \`key\`, \`causeSequence\`, \`observedSequence\` y hasta 128 filas \`metric/value\` por efecto. No construye transiciones, escenarios ni métricas nuevas. La información previamente autorizada sigue disponible en otras páginas.
- \`decision-inspector.tsx\` dibuja únicamente \`effectView.items\` y no el conjunto total. La sección de consecuencias diferidas conserva \`details/summary\`, botones para ir a la causa registrada, paginación anterior/siguiente, contador visible en \`aria-live\` y estados sin efectos. El estado visual se asocia al índice de nodo seleccionado para comenzar por la primera página al cambiar de decisión.
- \`decision-inspector.module.css\` estiliza navegación con controles táctiles y CSS Modules; no afecta estilos globales.
- \`decision-tree.tsx\` reemplaza la expansión ilimitada de efectos dentro de la alternativa textual por su recuento y un botón para seleccionar el nodo en el inspector, donde se consultan por páginas. No modifica los nodos que devuelve \`projectTreeWindow\`.
- \`tree-copy.ts\`: traducciones de los controles y del acceso al inspector en español, inglés, portugués y francés.
- \`observed-effects-page.test.mjs\`: 10 pruebas de 4,096 efectos (1,024 páginas), casos extremos, metadatos privados, \`null\`, límite de 128 métricas por efecto, datos inmutables y última página parcial.

### Verificación realizada, con límites explícitos

- En la copia local \`/mnt/data/orbit-f2-check\`, ejecuté \`node --experimental-strip-types --test ./*.test.mjs\`: **85 PASS / 0 FAIL** (75 existentes y 10 nuevas).
- \`tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck observed-effects-page.ts\`: **PASS aislado**.
- Los hashes \`git hash-object\` de los archivos efectivamente probados coinciden con GitHub: \`observed-effects-page.ts\` = \`ffbfc403ff271816c3ecc9b5eb10369e66eef6b2\`; \`observed-effects-page.test.mjs\` = \`e1011ec90c2c1211b67d56a8c9e71d851debe8ce\`.
- **14/14** comprobaciones estáticas sobre las seis rutas publicadas en GitHub: selección de página, límites de DOM, contadores, traducciones, CSS local y ausencia de expansión ilimitada en la alternativa textual.
- **Pendientes:** 7 pruebas ReactDOMServer preparadas pero no ejecutadas por falta de React/ReactDOM y acceso al registro npm; no se completó build Next.js, typecheck integrado, pruebas de navegador, Android o autorización remota. Las comprobaciones aisladas no certifican la interacción real.

### Integración

El PR #286 sigue DRAFT. No se modificaron el motor Detroid, rutas futuras, competencias, RLS, Stripe, Supabase remoto, Android nativo, otras ramas ni la rama maestra. No se hizo merge, rebase, despliegue ni ejecución de GitHub Actions.

**Estimación exclusiva Frente 2: 87% (+3 pp respecto del 84% anterior).** La cifra representa desarrollo funcional y pruebas aisladas, no aprobación de producción ni progreso del PR maestro.



## Duodécima entrega · foco a efectos desde historial accesible (2026-10-28)

### Corrección real

La alternativa textual del árbol contenía un botón para seleccionar un nodo con consecuencias observadas, pero su controlador hacía \`navigate(index,true)\`, moviendo el foco al nodo gráfico o al carrusel de etapas. Esto interrumpía el recorrido de usuarios de teclado y lectores de pantalla justo antes de mostrar el detalle esperado.

- \`decision-tree.tsx\` genera \`effectSummaryId\` con \`useId\` y se lo entrega al inspector, y lo coloca en \`aria-controls\` del botón del historial. La acción \`inspectRecordedEffects(index)\` selecciona exclusivamente un nodo del recorrido autorizado, no modifica ninguna decisión.
- Cuando cambia la selección, \`pendingEffectInspection\` espera a que React haya confirmado el render correspondiente y dirige el foco al \`summary\` de efectos; cuando ya es el nodo seleccionado, lo hace inmediatamente. Abre primero el \`details\` si estaba cerrado, luego enfoca con \`preventScroll\` y desplaza la sección a una zona visible. No altera la paginación de cuatro efectos ni la ventana histórica.
- \`decision-inspector.tsx\` admite \`effectsId\` opcional y asigna el identificador al \`summary\` nativo de la sección de efectos. Los usos autónomos del inspector mantienen un identificador por defecto.
- \`decision-tree-render.test.cjs\` añade **dos** casos al smoke pendiente: correspondencia de \`aria-controls\` con el \`summary\` de efectos y SSR inicial de nueve efectos con cuatro por página. Total: **9 tests ReactDOMServer preparados**.

### Comprobaciones verificadas

- Se reejecutó localmente \`node --experimental-strip-types --test /mnt/data/orbit-f2-check/*.test.mjs\`: **85 PASS / 0 FAIL** (utilidades existentes; no se modificaron en esta entrega).
- \`tsc --noEmit --target es2022 --module nodenext --moduleResolution nodenext --strict --skipLibCheck /mnt/data/orbit-f2-check/observed-effects-page.ts\`: **PASS aislado**.
- **19/19 verificaciones estáticas** ejecutadas sobre código TSX y pruebas recuperado directamente de GitHub: ID generado, \`aria-controls\`, foco después del commit, manejo del mismo nodo, apertura de \`details\`, preservación de paginación e integridad de la suite SSR. Análisis sintáctico del CJS nuevo: PASS.
- Las **9 pruebas ReactDOMServer NO están ejecutadas**: \`require('react-dom/server')\` da \`MODULE_NOT_FOUND\` en este contenedor. No debe interpretarse como renderizado certificado, test DOM de foco o QA Android. Tampoco se ha ejecutado el build/typecheck global ni CI.
- Al inicio de esta entrega la diferencia con la rama maestra era 99 commits detrás, con cero solapamientos en rutas exclusivas detectados mediante comparación de la base; sin merge/rebase. Comparación sujeta al avance concurrente del maestro.

### Estado

Se mantiene el aislamiento en el PR #286 DRAFT. Ningún cambio a la rama maestra, motores, permisos/RLS, Stripe, Supabase remoto, Android nativo, PR #262, rutas futuras ni producción.

**Avance independiente estimado: F2 88% (+1 pp desde el 87% anterior).** El aumento se limita a la corrección funcional y la preparación de pruebas; sigue bloqueada la validación ReactDOM/Next/Android antes de cerrar.


## Decimotercera entrega · mismo contrato de visibilidad en inspector y árbol (2026-10-28)

### Problema real corregido

\`decision-tree.tsx\` ocultaba correctamente las alternativas del punto actual a menos que el nodo autorizado tuviera \`decision === null\`, mientras que \`decision-inspector-model.ts\` usaba el chequeo más permisivo \`!decision\`. Por tanto, una proyección incompleta con \`decision\` omitida o \`undefined\` podía mostrar etiquetas en el inspector mientras el árbol y la vista móvil las ocultaban. **No se trataba de una vulneración demostrada del gate del servidor**, sino de una inconsistencia de presentación y defensa en profundidad.

### Código y aislamiento

- \`decision-inspector-model.ts\`: se importa \`canExposeCurrentChoiceLabels\` y se sustituye el predicado duplicado por \`const current=canExposeCurrentChoiceLabels(path,selected)\`. Ahora se comparte la validación estricta de nodo actual, índice histórico, estado, intento finalizado y \`decision === null\`. No se altera la autorización server, RLS o canon de decisiones.
- \`decision-inspector-guard.test.mjs\`: 9 tests nuevos contra el modelo real: caso válido, propiedad ausente, \`undefined\`, decisión registrada, recorrido finalizado, ID actual distinto, estado histórico/finalizado, selección histórica y recorridos vacíos. Aseguran que \`current\` y la lista de alternativas del inspector concuerden con el guard usado por árbol/etapas y no serialicen \`next\`, \`delta\` ni metadatos de futuras rutas.

### Ejecución y evidencias

- Test real local en \`/mnt/data/orbit-f2-check\`: \`node --experimental-strip-types --test ./*.test.mjs\` → **94 PASS / 0 FAIL** (85 anteriores + 9 nuevos).
- Copias de los dos archivos GitHub probados, verificados mediante \`git hash-object\`: modelo \`93c437a6b00cd3f4a5009f2215d6a23967aaef47\`; prueba \`5719ebedccdafaf222a9f0ae9422b8e70a772692\`. Coinciden con blobs GitHub; \`tree-projection.ts\` de la prueba local usa el mismo algoritmo \`clampTreeIndex\` original, pero el archivo de apoyo es parcial.
- \`tsc --noEmit --strict\` (TypeScript local) → **PASS aislado** para el modelo y el guard con declaración \`Journey\` mínima de pruebas en un árbol temporal separado. No equivale al typecheck del repo contra las fuentes canónicas reales.
- **10/10 inspecciones estáticas PASS** contra blobs GitHub: predicado compartido, casos regresivos y ausencia de serialización de rutas futuras.
- **Aún pendientes:** nueve tests \`ReactDOMServer\` preparados sin ejecución por dependencias React/ReactDOM ausentes, build Next y typecheck completo, QA táctil/lector de pantalla y Android real, autorización remota y reconciliación con la rama maestra. No se iniciaron Actions ni despliegues.

### Estado

PR #286 permanece DRAFT, sin merge o rebase, producción intacta. Los otros frentes, PR maestro #284, PR #262, Stripe, Supabase remoto, certificación y fuentes canónicas no fueron alterados.

**Avance estimado exclusivo F2: 89% (+1 pp desde 88%).** Esta métrica refleja la corrección de coherencia y su regresión aislada, sin atribuir aprobación integral ni sumar avance al panel maestro.


## Decimocuarta entrega · métricas paginadas y DOM acotado (28/10/2026)

### Problema y corrección

El inspector ya respetaba el contrato de 128 métricas por decisión, pero renderizaba **las 128 filas de tabla, 128 tarjetas móviles y sus comparaciones individuales** en cada selección. Esto es un costo innecesario para dispositivos de gama baja y usuarios de lectores de pantalla.

- \`metric-page.ts\`: proyección pura de **12 indicadores simulados por página**; copia solo \`metric\`, \`before\`, \`after\`, \`change\` previamente autorizados. Conserva el total, límites, rangos y paginación estricta sin generar una puntuación o evidencia académica.
- \`decision-inspector.tsx\`: tabla de escritorio, tarjetas móviles y comparaciones gráficas trabajan únicamente con \`metricView.items\`. Estado visual de página asociado a \`selected\`, con restablecimiento al cambiar de nodo; controles anterior/siguiente accesibles y deshabilitados en los límites. Los recuentos globales de aumentos, disminuciones, cambios y ausencias se siguen calculando sobre las **128 métricas autorizadas**, no solamente las 12 actuales. La sección de saldo de riesgo también conserva su origen completo.
- \`decision-inspector.module.css\` y \`inspector-copy.ts\`: estilo responsive propio y etiquetas de paginación ES/EN/PT/FR. Se mantienen las advertencias existentes: métricas simuladas, sin calificación ni certificación.
- \`metric-page.test.mjs\`: 9 pruebas nuevas con 128 entradas, última página parcial, casos inválidos, datos vacíos, \`null\` y metadatos privados, no mutación y cobertura total de las 11 páginas.
- \`decision-tree-render.test.cjs\`: una décima prueba SSR **preparada, no ejecutada**, para comprobar que el render inicial del inspector limita tabla, tarjetas y comparadores a la página de 12 métricas y nunca expone rutas futuras.

### Comprobaciones verificadas

- **103/103 pruebas Node PASS** en el directorio local de utilidades (\`node --experimental-strip-types --test ./*.test.mjs\`): 94 anteriores y 9 de paginación.
- **TypeScript 5.8.3 PASS aislado**, \`tsc --noEmit --strict\` sobre \`metric-page.ts\` con declaración mínima del tipo \`InspectorMetric\` en un directorio separado. El \`typecheck\` de la aplicación completa no se ejecutó.
- Hashes \`git hash-object\` local vs GitHub idénticos para archivos de prueba exactos: \`metric-page.ts\` = \`77893b115e53c3c3a01b6b498a0fd775e657d40c\`; \`metric-page.test.mjs\` = \`c43e0ba976eef807cb148f59193a5b23dad4f742\`.
- **17/17 revisiones estáticas PASS** sobre los archivos actuales de GitHub, incluidas traducciones, conexión de estado, ausencia de DOM ilimitado, preservación del resumen completo, semántica de datos y sintaxis del smoke CJS.
- **Las 10 pruebas ReactDOMServer siguen sin ejecutarse** por falta de dependencias \`react\`/\`react-dom\` del checkout completo. No se ejecutaron build Next, QA móvil real, browser, RLS remoto o GitHub Actions. Las pruebas aisladas no equivalen a certificación de integración.

### Estado e integración

La rama maestra sigue cambiando en paralelo. No se tocó la rama maestro #284, main, PR #262, rutas futuras, motor, competencias, permisos/RLS, Stripe, Supabase remoto, Android nativo ni producción. No se fusionó ni se desplegó.

**Avance estimado exclusivo Frente 2: 90% (+1 pp respecto del 89% anterior)**, sin modificar el porcentaje del PR maestro. El 10% restante consiste esencialmente en validación de ReactDOM/Next/Android y reconciliación con master; el porcentaje no implica aprobación para producción.


## Decimoquinta entrega · paginación por selección y cálculo estable del inspector (2026-10-28)

### Hallazgo y corrección

La paginación previa vinculaba cada estado de página a su nodo seleccionado, pero conservaba internamente la selección y las páginas de ese nodo al abandonar la vista. Si un usuario abría, por ejemplo, la página 8 de métricas en el nodo A, pasaba al nodo B (sin interactuar con sus páginas) y volvía a A, el inspector podía recuperar la página 8 anterior, en lugar de abrir la primera página. Este comportamiento no revelaba datos nuevos, pero era sorprendente y dificultaba la navegación móvil.

- \`inspector-paging.ts\`: estado de presentación único, con \`selected\`, \`metricsPage\` y \`effectsPage\`. \`pagesForSelectedNode\` preserva el estado cuando permanece la selección y **restablece ambas páginas** ante cualquier nodo nuevo. \`selectInspectorPage\` modifica únicamente el paginador solicitado, valida enteros y alinea la selección de manera atómica.
- \`decision-inspector.tsx\`: sustituye dos estados independientes por \`pageState\` único. La primera pintura de un nodo nuevo usa \`alignedPages\` (página 0) sin esperar al efecto; \`useEffect\` reconcilia el estado persistido después del cambio de selección para impedir recuperar páginas obsoletas al regresar. Los controles de avance/retroceso de métricas y consecuencias usan el mismo contrato. Se añadió \`useMemo\` a \`decisionInspector(journey,selected)\` para evitar reconstruir su modelo recorriendo hasta 5,001 nodos al avanzar páginas sin cambiar de decisión.
- No hay cambios de motor, decisiones, escenarios, métricas, permisos, saldo de riesgo, certificaciones ni estado de producción. La vista completa continúa disponible mediante sus páginas autorizadas.

### Evidencia ejecutada

- \`inspector-paging.test.mjs\` aporta **10 nuevas pruebas unitarias**: preservación de estado en el mismo nodo, independencia de paginadores, cambio A→B→A, eventos de página tras cambio de nodo, índices negativos/inválidos, estado inmutable y secuencias rápidas de selección.
- Ejecutado localmente \`node --experimental-strip-types --test ./*.test.mjs\`: **113/113 PASS** (103 existentes + 10 nuevos), cero fallos, Node v22.16.0.
- \`tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck inspector-paging.ts\`: **PASS aislado**. No es el typecheck de Next.js.
- Los archivos realmente probados tienen hashes Git locales idénticos a los blobs del PR: \`inspector-paging.ts\` = \`6d271c81a62d7380bdfd807fabf0fae1a2724046\`; \`inspector-paging.test.mjs\` = \`c05aaa125bcc4e201812d2ac95679f9cd5cb1365\`.
- **13/13 comprobaciones estáticas** de estado conectado al TSX publicado; \`useMemo\` verificable en la versión posterior del componente. Los 10 tests ReactDOMServer del frente permanecen **preparados, pero no ejecutados**: \`react\`, \`react-dom/server\` y \`next\` no se pueden resolver en el contenedor. No hubo build integral, QA Android, CI ni prueba de foco real.
- La rama maestra avanza en paralelo. Se mantiene PR #286 en DRAFT sin fusión, rebase o despliegue.

**Estimación de avance exclusiva de F2: 91% (+1 pp desde 90%).** La estimación solo refleja desarrollo y regresión aislada, no aprobación de producción ni incremento del indicador maestro.


## Decimosexta entrega · rendimiento del viewport y preflight cruzado (2026-10-28)

### Corrección funcional real

El árbol recreaba \`projectTreeWindow(journey,selected)\` en **cada** cambio de estado visual y, como consecuencia, volvía a generar las conexiones de causalidad y la lista navegable incluso al hacer scroll en el minimapa. Esta repetición es particularmente costosa cuando un intento autorizado contiene miles de nodos/aristas y el usuario interactúa con Chrome móvil o Android WebView.

- \`decision-tree.tsx\`: \`useMemo\` con dependencias exactas \`[journey,selected]\` para la ventana autorizada; memoriza también la página de opciones, las conexiones causales y la alternativa textual causal, con sus respectivas dependencias. **Cambiar de nodo, intento, modo causal o página de opciones sigue recalculando lo necesario.** El \`Journey\` continúa siendo el objeto público autorizado del servidor; el código no crea rutas futuras.
- \`visible-tree-area.ts\`: \`sameVisibleTreeArea\` comprueba posición, altura y ancho finitos, permitiendo ignorar muestras repetidas o variaciones subpíxel de hasta 0.25 unidades de mundo. El listener \`scroll\` y el \`ResizeObserver\` existente conservan sus mecanismos de actualización/cleanup; \`setVisibleArea\` devuelve el objeto anterior cuando no hay cambios relevantes, evitando rerenders completos del árbol y el inspector.
- \`visible-tree-area.test.mjs\`: 9 nuevos escenarios sobre igualdad, ruido subpíxel, desplazamientos vertical/horizontal relevantes, redimensionamiento/zoom, no-finitos, tolerancia estricta, inmutabilidad y rechazo de tolerancia negativa.

### Evidencia ejecutada

- Regresión local real en \`/mnt/data/orbit-f2-check\`, Node v22.16.0: \`node --experimental-strip-types --test ./*.test.mjs\` → **122 PASS / 0 FAIL** (113 existentes + 9 nuevos).
- \`tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck visible-tree-area.ts\` → **PASS** para la utilidad aislada. No es un \`tsc\` de la aplicación Next.js ni valida el TSX.
- Blobs de los dos archivos probados comprobados contra \`git hash-object\` locales: helper \`c83e7bfc30f0a321fee61159349d49553927136d\`; tests \`63892e50c37f374772aac05b8657f65bc69b210c\`. **Ambos coinciden exactamente con GitHub.**
- **14/14 verificaciones estáticas PASS** sobre los archivos recuperados de la rama publicada: dependencias de memoización, actualización de scroll, retención de límites y seguridad de proyección, limpieza de listeners. No se ejecutaron ReactDOMServer, tests reales de interacción móvil ni build integrado.

### Preflight read-only, con SHA inmutables

Se consultaron por GitHub cuatro PR DRAFT y se compararon **desde la base compartida** \`22ba9176203ed9fb70023a228a993e559875f3e1\`. Estos son snapshots, no promesas de que los heads seguirán fijos:

| Frente | PR | SHA fijado | Commits desde base | Rutas distintas |
| --- | --- | --- | ---: | ---: |
| Maestro | #284 | \`c6b23a7acd98b20fb349643939afcf0ce1e399db\` | 117 | 33 |
| Diseño | #285 | \`95c1b7d47c91b7d79751c3b933ba289e7368791e\` | 137 (incluye historia maestra heredada) | 40 |
| Prisma | #286 | \`897eaaaae3d8e6d20a41f7fb5220f0b047983f34\` | 41 | 37 |
| Móvil | #287 | \`22b84596d3050f4dfa39a09bdc01312191c97100\` | 93 | 26 |

- Comparación de listas de archivos F2 frente a Maestro, Diseño y Móvil: **0 solapamientos** en cada pareja a estos SHA. \`merge-base\` de F2 frente a cada frente coincidió con el SHA compartido original.
- Las 40 rutas del frente Diseño incluyen archivos heredados del maestro, por lo que **no deben contabilizarse como 40 cambios independientes de Diseño**.
- La comprobación de nombres de archivo **no verifica la cascada CSS**, los imports de un árbol fusionado ni rutas del shell móvil y Android WebView. El maestro ya identifica la revisión semántica \`PRISMA_MOBILE_INTERACTION\`; siguen pendientes pruebas de zoom, pan, foco, menu, zonas seguras y contraste combinados. Los manifests anteriores del maestro eran snapshots más viejos y no deben presentarse como cobertura actual.

### Bloqueos y estado

- **10 smoke tests ReactDOMServer preparados, no ejecutados**: en este contenedor no están instalados \`react\`, \`react-dom/server\` ni \`next\`. Tampoco es posible confirmar build Next, typecheck TSX integrado, Android real, CSS cruzado o RLS remoto.
- No se invocaron GitHub Actions ni se creó checkout de integración, merge, rebase o despliegue. Prisma y los demás frentes permanecen autónomos.
- **Avance estimado exclusivo F2: 92% (+1 pp desde 91%)** por menor coste de renderizado y evidencia de preflight, **sin** certificación de integración, sin mover el indicador maestro.


## Decimoséptima entrega · paginación consistente de opciones al regresar al punto actual (2026-10-28)

### Error y corrección

El árbol mantenía el estado \`choicePage\` independientemente de \`selected\`: tras ver la página 6 de opciones conocidas del punto actual, consultar un nodo histórico y volver al punto actual, la vista de etapas, el lienzo y el inspector podían recuperar esa página 6 sin aviso. Era una discrepancia con la paginación de efectos y métricas ya corregida en el Frente 2. No implicaba acceso nuevo a ramas futuras, pero era una regresión de orientación y accesibilidad.

- \`choice-selection.ts\` (nuevo): \`choiceSelectionForNode\` asocia selección y página, conserva referencias en una selección idéntica y restablece a página cero cada cambio de nodo; \`selectChoicePage\` valida números enteros no negativos y liga el evento a la selección que lo originó. Solo contiene estado de interfaz, sin leer escenarios.
- \`decision-tree.tsx\`: cambia un \`choicePage\` suelto por \`choiceSelection\` más la proyección inmediata \`choiceState\`; sincroniza el estado almacenado en \`useEffect([selected])\` después de cada cambio para evitar reactivar páginas históricas en visitas A→B→A. El setter compartido sigue alimentando los paginadores del lienzo, móvil e inspector; \`projectChoicePage\` conserva su protección de tamaño y valores autorizados.
- \`choice-selection.test.mjs\` (nuevo): **10 pruebas** que cubren estado inicial, página avanzada, navegación al historial, regreso al nodo actual, eventos sobre otra selección, índices inválidos, congelación de datos y visitas rápidas.
- No se tocó \`canExposeCurrentChoiceLabels\`, los contratos de permisos/RLS, el motor de decisiones, el servidor, las métricas, competencias ni ninguna rama ajena.

### Evidencia ejecutada

- \`node --experimental-strip-types --test ./*.test.mjs\` en \`/mnt/data/orbit-f2-check\`: **132/132 PASS, 0 FAIL**, 122 pruebas anteriores + 10 nuevas, Node v22.16.0.
- \`tsc --target es2022 --module NodeNext --moduleResolution NodeNext --noEmit --strict --skipLibCheck choice-selection.ts\`: **PASS** para la nueva utilidad aislada (TypeScript global). No es typecheck de Next/TSX.
- Hashes de archivos realmente ejecutados, mediante \`git hash-object\`, coinciden con los blobs del PR en GitHub:
  - \`choice-selection.ts\`: \`c2771cc825fb887ad48ef75874832e447a083ec3\`
  - \`choice-selection.test.mjs\`: \`1197aedd2ca9e9ebdcc497bb05b5f5e3b5682010\`
- **13/13 verificaciones estáticas PASS**, directamente sobre los archivos GitHub, confirmando setters compartidos, proyección de página sincronizada, respeto del guard de opciones y ausencia de nuevas fuentes de datos.
- **10 smoke tests ReactDOMServer siguen preparados y SIN ejecutar**: entorno sin dependencias React/ReactDOM/Next y sin registro npm funcional; no afirmar SSR/Chrome/Android ni typecheck de toda la aplicación aprobados.
- El preflight anterior de cuatro frentes fue de lectura, fijado por SHA y sin solapamientos de archivos F2. No prueba compatibilidad del shell de Diseño/Móvil ni QA.

### Estado

PR #286 DRAFT sin merge, rebase ni despliegue. No se usó GitHub Actions. Se mantienen intactos producción, Stripe, Supabase remoto, PR maestro #284, PR Detroid #262 y el porcentaje maestro.

**Estimación exclusiva F2: 93% (+1 pp desde 92%)**. La parte pendiente sigue concentrada en SSR real, integración Next, navegación/táctil en Android y reconciliación final.


## Decimoctava entrega · captura de puntero única en el lienzo (2026-10-28)

### Problema detectado y corregido

El gesto de arrastre con mouse capturaba el puntero sobre el lienzo, pero guardaba únicamente las coordenadas y la posición inicial del scroll. El controlador \`onPointerMove\` utilizaba la posición de cualquier evento posterior sin comprobar su identificador, y \`onPointerUp\`, \`onPointerCancel\` y \`onLostPointerCapture\` eliminaban el arrastre activo aunque pertenecieran a un segundo puntero. En un equipo híbrido mouse+táctil esto podía provocar saltos o terminar un gesto ajeno.

- \`canvas-pan.ts\`: \`beginCanvasPan\`, \`moveCanvasPan\` y \`finishCanvasPan\`, funciones puras con \`pointerId\`. Un gesto solo se mueve o termina por el puntero que lo inició; entradas inválidas y movimientos de otros punteros se ignoran. Las coordenadas del scroll siguen siendo valores que el navegador limita naturalmente según el viewport.
- \`decision-tree.tsx\`: se guarda \`CanvasPan\` en la ref, se bloquea una nueva captura mientras hay arrastre activo, se inicia únicamente con el botón primario del mouse fuera de botones, se mueve solo con el \`pointerId\` original, y se termina según el \`pointerId\` tanto en \`pointerup\` como en \`pointercancel\` y pérdida de captura. Los gestos táctiles nativos no se sustituyen por una implementación de pan táctil personalizada.
- \`canvas-pan.test.mjs\`: 10 nuevos casos de captura, desplazamiento, múltiples punteros, cancelación ajena/propia, nulos y no-finitos, inmutabilidad y convivencia híbrida.

### Pruebas realizadas

- Directorio local aislado \`/mnt/data/orbit-f2-check\`: \`node --experimental-strip-types --test ./*.test.mjs\` **142/142 PASS** (132 preexistentes + 10 nuevas), Node v22.16.0.
- \`tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck canvas-pan.ts\`: **PASS aislado**; no constituye typecheck de TSX o Next.
- Hashes de archivos ejecutados coinciden exactamente con los blobs de GitHub:
  - \`canvas-pan.ts\`: \`faf4e2f627ee616acb696bbbb3bdcb79d5c13bf4\`
  - \`canvas-pan.test.mjs\`: \`a8b032a113650aa2f128bdc7fe04c42b0abfe6a1\`
- **14/14 verificaciones estáticas PASS** de los módulos publicados, incluyendo control de identidad del puntero y limpieza de captura, preservación del minimapa y guardas de opciones autorizadas.
- **PENDIENTE / NO VERIFICADO:** 10 smoke tests ReactDOMServer del frente, build y typecheck completo de Next.js, interacción con navegador real y Android WebView. El entorno local carece de \`react\`, \`react-dom/server\` y \`next\` y no contiene los paquetes en caché. No se debe inferir un PASS de integración a partir de las pruebas de utilidades.

### Estado de integración y aislamiento

El trabajo continúa solo en \`feat/orbit-x-f2-prisma-experience\`, PR #286 DRAFT. No se hicieron merge/rebase, Actions, cambios en F1/F3/maestro, motor Detroid, RLS/Supabase remoto, Stripe, APK ni despliegues.

**Estimación independiente F2: 94% (+1 pp desde el 93% anterior).** Mide desarrollo y verificación aislada; falta aceptación real de React/Android y reconciliación antes de considerar el frente concluido. La métrica del maestro no se altera.


## Decimonovena entrega · visibilidad de opciones coherente entre lienzo, etapas e inspector (2026-10-28)

### Fallo corregido

El botón «Ocultar opciones conocidas» en el árbol afectaba a las etiquetas dibujadas en el lienzo y a la lista de etapas móviles, pero **no** se propagaba al \`DecisionInspector\`, que seguía mostrando las alternativas actuales y sus controles de paginación. Era una inconsistencia de preferencia visual, no una prueba de vulneración de autorización.

- \`decision-tree.tsx\`: transmite \`showChoices\` a \`DecisionInspector\` junto con la página compartida.
- \`decision-inspector.tsx\`: nuevo prop opcional \`showChoices=true\` para mantener compatibilidad de usos autónomos. Proyecta opciones visibles mediante \`projectPresentedChoicePage\` con el guard \`model.current\`. Al ocultarlas no renderiza etiquetas, totales ni paginación; muestra una explicación localizada. Las selecciones históricas conservan el mensaje de que sus alternativas no están autorizadas.
- \`choice-presentation.ts\`: combinación pura entre preferencia de visualización, validación de nodo actual y el límite existente de 6 etiquetas por página de \`projectChoicePage\`. El helper no sustituye los permisos/RLS ni reconstruye transiciones.
- \`inspector-copy.ts\`: mensaje «opciones ocultas en esta vista» en ES, EN, PT y FR.
- \`choice-presentation.test.mjs\`: 9 regresiones de visibilidad, ocultamiento incluso desde página avanzada, vista histórica, ausencia de metadatos de futuros escenarios, restauración, conjuntos vacíos, inmutabilidad y límites.
- \`decision-tree-render.test.cjs\`: añadida una prueba SSR que comprobará la ausencia de \`Visible choice\` del inspector cuando \`showChoices=false\`. Total **11 smoke tests preparados, aún no ejecutados**.

### Evidencia local y límites

- En \`/mnt/data/orbit-f2-check\`, \`node --experimental-strip-types --test ./*.test.mjs\`: **151 PASS / 0 FAIL** (142 existentes + 9 nuevos), Node v22.16.0.
- \`tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck --allowImportingTsExtensions choice-presentation.ts\`: **PASS aislado**, usando el módulo \`choice-page.ts\` disponible localmente. No es un typecheck del repositorio Next.js.
- Los blobs GitHub de los archivos ejecutados coinciden con \`git hash-object\` local: \`choice-presentation.ts\` = \`0167cd4f2b5e11cc4cdf0e277972a584334798ea\`; \`choice-presentation.test.mjs\` = \`0474fe5bc9eaa01e1596e9eba774e0d9f5086196\`.
- **15/15 verificaciones estáticas PASS** de las seis rutas publicadas, incluyendo propagación de \`showChoices\`, semántica de ausencia de opciones y traducciones. Se verificó sintaxis del test CJS, **no su ejecución ReactDOMServer**.
- Permanece sin ejecutar el build Next.js, typecheck completo, SSR con React/ReactDOM, interacciones navegador/Android real y smoke cruzado con F1/F3. Este contenedor sigue sin paquetes React/ReactDOM/Next. No se afirma aprobación de producción.

### Estado

PR #286 en DRAFT, sin merge, rebase, GitHub Actions ni despliegues. Sin cambios de \`main\`, maestro #284, F1/F3, Detroid #262, Stripe, datos Supabase remotos o RLS.

**Progreso estimado exclusivo F2: 95% (+1 pp desde 94%)**. La cifra es un seguimiento interno de desarrollo y pruebas aisladas; el 5% restante incluye validaciones de integración que aún no pueden certificarse. El panel maestro no cambia.


## Vigésima entrega · ciclo de vida de puntero y leyendas fieles al lienzo (2026-10-28)

### Hallazgos reales y código implementado

1. **Leyenda no sincronizada con el dibujo.** El lienzo mostraba la clave «opción conocida» incluso al ocultar las opciones, y mostraba la clave causal incluso cuando el filtro no dejaba conexiones visibles. Se ajustó el renderizado de ambas claves en \`decision-tree.tsx\` para depender de \`knownChoices.length>0\` y \`causalView.connections.length>0\`, respectivamente. La línea histórica de ruta mantiene su leyenda y la alternativa textual de conexiones registradas permanece disponible.
2. **Arrastre de canvas al alternar modos.** El puntero capturado podía dejar una referencia \`drag.current\` pendiente al sustituir el lienzo por la vista de etapas. Se añadió limpieza declarativa con \`useEffect([presentation])\` que anula ese gesto y el zoom pendiente al abandonar el canvas. Al volver al lienzo no se recupera una captura o zoom obsoletos. No modifica la política nativa de scroll táctil.
3. **Regresión preparada:** \`decision-tree-render.test.cjs\` incluye un caso adicional que verificará claves de opciones y conexiones causales del HTML estático en tres escenarios. **Total: 12 pruebas ReactDOMServer preparadas, NO ejecutadas.**

### Verificación y límites

- El commit \`13811828c21bfc21c4969770e66e38cd84eb24c8\` modificó exclusivamente \`app/components/detroid/experience/decision-tree.tsx\` y \`decision-tree-render.test.cjs\`. Hashes GitHub posteriores: TSX \`c13300aa333b3278aeb6706a3652a0d63d9ddbaf\`, test CJS \`fe0df85c005d7a2ddd1340c21cdd99ef2a57bcee\`.
- **13/13 verificaciones estáticas PASS** sobre los blobs recuperados de GitHub: dependencia de los indicadores visibles, limpieza al cambiar presentación, conservación de protección de punteros, control de acceso de opciones, retención del minimapa y sintaxis CJS. Estas revisiones NO demuestran ejecución interactiva ni render SSR.
- En el contenedor actual \`/mnt/data/orbit-f2-check\` NO EXISTE y \`require.resolve('react')\`, \`require.resolve('react-dom/server')\` y \`require.resolve('next')\` fallan. El repositorio remoto no es descargable desde este contenedor: el acceso DNS a \`github.com\` está bloqueado. Por tanto **NO se volvieron a ejecutar las 151 pruebas Node registradas en la entrega anterior**, ni los 12 casos ReactDOMServer, ni build/typecheck completo, ni QA Chrome/Android. Mantener el último conjunto previamente comprobado como evidencia histórica, sin atribuirlo a esta entrega.
- Para completar verificación en un checkout con dependencias instaladas, ejecutar directamente sin GitHub Actions: \`npm ci\`; \`node --test app/components/detroid/experience/decision-tree-render.test.cjs\`; \`npx tsc --noEmit\`; y revisar pan/minimapa/zoom en navegador y Android. Este bloque **no se ejecutó**.

### Integración

PR #286 continúa DRAFT hacia \`feat/orbit-x-integral-20261028\`. No se cambian PR maestro #284, F1, F3, main, motor Detroid #262, RLS/Stripe/Supabase remoto ni producción. No hubo merge, rebase, acciones ni despliegue.

**Avance estimado F2: 95% (+0 pp).** Sin evidencia de ReactDOM, Next y Android real no se incrementa el porcentaje por ajustes menores. El panel maestro continúa sin cambios.


## Vigesimoprimera entrega · captura segura en WebView sin gesto residual (2026-10-28)

### Hallazgo y solución

\`startPan\` guardaba \`drag.current\` **antes** de que \`setPointerCapture(pointerId)\` hubiera terminado correctamente. En un navegador o Android WebView, la captura puede fallar si el puntero ha sido cancelado/desmontado o si la implementación no la soporta. En ese escenario, el gesto quedaba marcado como activo y bloqueaba capturas posteriores.

- \`canvas-pan.ts\`: nueva función pura \`captureCanvasPan(pointerId,x,y,left,top,capture)\`. Primero comprueba la geometría/identificador con \`beginCanvasPan\`; solo devuelve un estado activo después de que la función de captura recibida complete sin excepción. Si falla, devuelve \`null\`, sin gesto residual.
- \`decision-tree.tsx\`: delega el inicio al helper con \`pointerId=>surface.setPointerCapture(pointerId)\`; asigna \`drag.current=start\` exclusivamente cuando la captura ha tenido éxito. Se mantienen los límites de mouse primario, identidad exclusiva del puntero, liberación al cancelar/perder la captura y desplazamiento táctil nativo.
- \`canvas-capture.test.mjs\`: 8 regresiones nuevas sobre éxito/fallo simulado de captura (incluido TypeError de WebView), entrada inválida sin invocar captura, ausencia de movimiento tras fallo, identidad del puntero, liberación correcta e inmutabilidad. **No se simula ni certifica un dispositivo Android real.**

### Evidencia verificable de esta entrega

- Ejecutado en contenedor aislado (Node 22.16.0) \`node --experimental-strip-types --test *.test.mjs\` sobre \`/mnt/data/prisma-f2-21\`: **8/8 PASS**, 0 FAIL.
- \`tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck canvas-pan.ts\`: **PASS** sobre la utilidad aislada. No equivale al typecheck integral.
- Hashes del archivo probado localmente y del archivo publicado en GitHub idénticos: \`canvas-pan.ts\` = \`ba9408d747a373bcf0470312321dfb22bef2fdba\`; \`canvas-capture.test.mjs\` = \`1fd71ff8a80010a9c37afbed702c19210452a72e\`.
- **12/12 comprobaciones estáticas PASS** sobre la última revisión GitHub: guardia previa a la captura, orden de activación de \`drag\`, liberación de puntero original, traducción/guarda de alternativas y ausencia de cambios de datos remotos.
- La ejecución de 151 pruebas unitarias anteriores sigue siendo evidencia **histórica** de entregas anteriores; **no se reejecutaron como conjunto** sobre este nuevo HEAD. Las 12 pruebas ReactDOMServer del frente **siguen preparadas, 0 ejecutadas**; faltan React/ReactDOM/Next, checkout, build Next y QA WebView/Android. No ejecutar GitHub Actions.

### Integración y avance

El PR #286 permanece DRAFT hacia \`feat/orbit-x-integral-20261028\`, sin merge/rebase/despliegue. Ninguna modificación al maestro #284, los demás frentes, Detroid #262, permisos/RLS, Stripe, Supabase remoto ni producción.

**F2 estimado: 95% (+0 pp)**. Corrección funcional validada aisladamente; las aprobaciones React/Next/Android siguen bloqueadas. No se actualiza el indicador maestro.
