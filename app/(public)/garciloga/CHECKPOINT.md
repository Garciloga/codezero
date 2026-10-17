# GARCILOGA — Frente 6: Portal web y experiencia visual
Fecha: 2026-10-16
Repositorio: `Garciloga/codezero`
Rama exclusiva: `workstream/public-experience`
Último commit de implementación antes de este checkpoint: `2d2069ccae6a4fb1740e938c1aadeaf7d9abccca`.

## Estado vigente (resumen ejecutivo)

**Fecha:** 2026-10-17. **Rama:** `workstream/public-experience`. **HEAD de código revisado:** `4a9f00901856344686220a9d5bc0d59b8bdc9897`.
**Diferencia con main:** 73 commits adelante, 0 atrás; 26 archivos modificados, todos de propiedad del Frente 6.

- Portal de 11 rutas para explorar 4 módulos conceptuales, demo ficticia, recorrido y planes de aprendizaje publicados; sin operaciones reales de datos ni cobros en estos componentes.
- QA de sólo lectura opcional: matriz 11 rutas × 8 tamaños × 3 motores, controles de accesibilidad, recursos, navegación, seguridad y errores. **No se ha ejecutado en navegadores reales.**
- **67 casos definidos** en `tests/public-experience.test.mjs`: 56 estructurales síncronos evaluados sin fallos en dos lotes de JS aislado con fuentes de GitHub y 11 asíncronos pendientes de ejecución en checkout.
- Simulación aislada del nuevo clasificador de errores: 6/6 casos correctos; no es una prueba E2E.
- **P0 pendiente:** obtener checkout/worktree QA con dependencias instaladas y ejecutar `node --test tests/public-experience.test.mjs`, `npm run typecheck`, `npm run build`, Playwright/axe y pruebas visuales/lector de pantalla.
- **Integración externa pendiente:** propietario de `VivoShell` debe reconocer `/garciloga/**` como público según `INTEGRATION_HANDOFF.md`; este frente no debe modificar shell ni archivos de otros frentes.
- Sin merge ni despliegue; producción intacta. No está terminado.

## Estado de partida y cambios concurrentes

- Al comenzar: `workstream/public-experience` = `e095609a71f130069552b814c21a340d1561734f`; `main` = `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`.
- Durante esta sesión apareció un commit adicional `10415305bd5c998729f6298524362303bc017db7` creado concurrentemente: mejora lenguaje de límites ilimitados de planes y conserva en la URL el módulo de demo seleccionado. Se detectó al fallar una operación de GitHub; se verificó su contenido y se preservó, evitando sobrescribir el trabajo.
- Los cambios nuevos de este ciclo se guardaron posteriormente sobre el HEAD actualizado. Comparación final previa a este checkpoint: rama 31 commits ahead, 0 behind de main, 23 archivos modificados exclusivamente en `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`.

## Implementación conservada

- Landing `/garciloga`, catálogo `/garciloga/modulos`, cuatro páginas de módulo `/garciloga/modulos/[id]`, demo `/garciloga/demo`, recorrido `/garciloga/recorrido`, FAQ `/garciloga/preguntas`, planes comerciales aprobados `/garciloga/planes` y contacto `/garciloga/contacto`.
- Componentes y CSS propios, menús móvil/escritorio, soporte de alto contraste, anuncios accesibles, estados loading/error/404 y noindex por defecto. Sin checkout, formularios de datos reales ni enlaces a APIs de escritura.
- Los datos y decisiones de demo y storyboard son ficticios. La vista de planes consume el catálogo real mediante `getPublicPlans()` y no crea precios empresariales imaginarios.

## Nuevos commits de este ciclo

- `5d5da7a779c86dc3086b774677925640eac72021`: extensión opcional de `qa/browser-smoke.mjs` para auditoría automatizada axe WCAG 2.0/2.1 A/AA a 375 px en Chromium, diagnóstico de errores JavaScript no capturados y registro de fallas de lanzamiento de navegadores.
- `7d20802e20558216c8e94c17c1f7d96eee53cd01`: documentación operativa de axe en `QA_BROWSER.md`, sin dependencias nuevas compartidas.
- `92c042a2b547ffe527bfd47335868535927e0c49`: dos tests de regresión para auditoría de accesibilidad opcional y fallos de navegador.
- `2d2069ccae6a4fb1740e938c1aadeaf7d9abccca`: test ejecutable de las fuentes puras de escenarios mediante transpile TypeScript en contexto aislado, validando áreas, etapas, respuestas y enlaces.

## Validaciones realmente efectuadas

- 30 definiciones de tests en `tests/public-experience.test.mjs`; 26 casos estructurales síncronos comprobados contra fuentes recuperadas de GitHub en dos grupos, sin fallas. **Cuatro casos asíncronos**, incluido el de transpile TypeScript, requieren checkout real y **NO se ejecutaron**.
- Verificación aislada adicional de la lógica de datos de `content.ts` y `recorrido/content.ts`: 4 áreas únicas, 4 etapas, indices correctos 0/1/2/3, fallback a etapa 0 y cuatro opciones de decisión válidas (una respuesta correcta en rango por cada área).
- Sintaxis del script QA evaluada mediante parser JS aislado, satisfactoria. **Ni axe ni Playwright se han ejecutado**.
- Sin runs GitHub Actions ni commit statuses para la rama al consultar. Nada se fusionó ni desplegó.
- El entorno actual no permite clonar la fuente privada en un worktree local ni dispone de dependencias del repositorio.

## Bloqueos prioritarios, no declarar 100%

1. Obtener checkout/worktree independiente y ejecutar `node --test tests/public-experience.test.mjs`, `npm run typecheck`, `npm run build`; corregir los fallos reales.
2. Ejecutar `qa/browser-smoke.mjs` en localhost o una preview autorizada, con `GARCILOGA_RUN_AXE=1` y dependencias de QA temporales; revisar 11 rutas × 5 anchuras × 3 motores, los informes de JavaScript y auditoría axe.
3. Auditoría manual WCAG, NVDA/VoiceOver, teclado, zoom 200%/400%, contrastes forzados y movimiento reducido.
4. Lighthouse/Core Web Vitals: medir LCP, INP y CLS, sin resultados inventados.
5. Coordinación con propietario del `app/components/vivo-shell.tsx` global: usuarios autenticados pueden ver el shell interno en `/garciloga`; no modificar este archivo desde el frente público.
6. Validar textos de disponibilidad y planes empresariales con responsables antes de publicar, indexar o habilitar preview comercial.
7. No merges ni despliegues sin autorización explícita.

## Continuidad

En el próximo «Continúa», recuperar de nuevo el HEAD real de main y `workstream/public-experience`, porque otro proceso puede escribir en la misma rama. No repetir tareas ya completadas y usar comprobación optimista de HEAD o SHA del blob antes de escribir. Sólo editar `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`.

**Estado: avance verificado en GitHub; compilación, navegador y auditoría integral pendientes. No terminado.**

## Adenda — enlace de teclado y coordinación (misma fecha)

Cambios del ciclo actual preservados de forma concurrente y verificados después de actualizar el HEAD:

- `10415305bd5c998729f6298524362303bc017db7`: límites ilimitados explicados correctamente en planes y deep links de la demo sincronizados con la selección.
- `ba56d978658e3893a1f7c5143f540cced58ad558`: mejora de contraste de texto pequeño del tablero.
- `cf5bb07923839ad8d3966b4a2c08cbab1c60e622`: enlace "Saltar al contenido de Garciloga" con destino enfocable dentro del layout propio y visibilidad al enfocar.
- `df8ecd059304fdc224e2c7dc700473085d6c58ba`: prueba estructural del enlace y foco.
- `db0f09eaf2fcd5e93003511de1d769acfa440766`: `INTEGRATION_HANDOFF.md` con contrato exacto para tratar `/garciloga` y todas las rutas hijas como públicas dentro de `VivoShell` **por el responsable del shell**, sin invadir el archivo compartido.

**Concurrencia observada:** otros commits de QA/axe fueron incorporados sobre la misma rama durante esta sesión; se detectó el cambio de HEAD y se ajustaron nuestras escrituras sobre el último estado conocido. No revertir ni sobrescribir esas mejoras. Todas las modificaciones verificadas siguen dentro del dominio exclusivo de este frente.

**Comprobaciones puntuales** sobre los archivos recuperados de GitHub: 8/8 de fuente de precios aprobada, formato de límites, enlace compartible, skip link, foco, contraste de caption, tests y contrato de handoff. La suite completa de Node, TypeScript/Next build, Playwright, axe y Core Web Vitals **sigue sin ejecutarse**; no afirmar 100%. No merger ni despliegue.

## Adenda — observadores de rendimiento y enlaces de recorrido

Fecha: 2026-10-16. Rama inspeccionada en `c4ec449a0b291b1d1d02067968458ba9ee521b91`.

### Nuevos cambios del ciclo

- `60ab331da34abd904159e351a3aca2a50dcd02e4`: observadores de laboratorio optativos para LCP, CLS y duración máxima de eventos, sin salida de red y sin presentar duración de eventos como INP de usuarios. Activar únicamente con `GARCILOGA_RUN_VITALS=1` en QA autorizado.
- `25c0d376d0d3a5bd7e10b8e3d9af2133f85db3b1`: cálculo de CLS corregido por ventanas de sesión (máximo cinco segundos por ventana y separación de un segundo entre desplazamientos). Nuevo test asíncrono con PerformanceObserver simulado.
- `c4ec449a0b291b1d1d02067968458ba9ee521b91`: selección de etapa del recorrido persistida en el parámetro `?etapa=`, solo con IDs definidos; verificación de deep link incluida en el QA del navegador.
- El script Playwright y `QA_BROWSER.md` se mantienen dentro de `app/(public)/garciloga/**` y no se ejecutan sin un entorno local o preview autorizado.

### Validaciones realizadas

- **29/29 casos estructurales síncronos** de `tests/public-experience.test.mjs` satisfactorios en evaluaciones JavaScript en memoria, con archivos exactos recuperados de GitHub en dos grupos. **5 pruebas asíncronas** requieren checkout y no han sido ejecutadas. La suite completa `node --test` no se ha corrido en este entorno.
- Se ejecutó el observador de laboratorio con `PerformanceObserver` simulado: 5/5 comprobaciones satisfactorias. Datos de ejemplo: LCP 208 ms, CLS 0.12 y duración máxima de evento 120 ms. **Valores sintéticos de prueba, no métricas del producto ni de clientes.**
- Vercel consultado en modo solo lectura: proyecto `codezero` identificado; **no existen deployments listados** para la rama `workstream/public-experience` en la consulta. No se solicitó ni ejecutó despliegue.
- GitHub no reporta estados CI del commit de la última modificación inspeccionada.

### Pendientes prioritarios

1. Checkout/worktree independiente: `node --test tests/public-experience.test.mjs`, `npm run typecheck` y `npm run build`, incluidas las cinco pruebas asíncronas.
2. Ejecutar el script Playwright en localhost o vista previa expresamente autorizada, completar axe/WCAG, 200%-400% de zoom, lector de pantalla, capturas, Lighthouse y Core Web Vitals. No usar las métricas sintéticas como resultados.
3. Validar el comportamiento público de `/garciloga/**` con usuarios autenticados. El contrato está documentado en `INTEGRATION_HANDOFF.md`; **no editar `VivoShell` desde este frente**.
4. Validar copy de disponibilidad comercial antes de publicar. No fusionar ni desplegar sin autorización.

El próximo «Continúa» debe recuperar HEAD y checkpoint reales antes de escribir, por la posibilidad de commits concurrentes. Solo archivos exclusivos del Frente 6.

**Estado: avances guardados; build, QA navegador y validación visual pendientes. No terminado.**

## Adenda — QA aislado, seguro y navegación asistiva

Fecha: 2026-10-16. Rama inspeccionada en `27f227a9a4e17793b14dc3ea541967221335e940`.

### Avances implementados

- `b279a41cb739bdfd23685831898477020433f3e3`: el navegador de QA prohíbe service workers (`serviceWorkers: "block"`) además de interceptar métodos HTTP de escritura para impedir que un worker omita la interceptación. El smoke testing suma una acción de decisión ilustrativa y la verificación con teclado del enlace `Saltar al contenido`. La lista de actividades deja de anunciarse simultáneamente con el resumen del filtro; un único `role="status"` anuncia el recuento.
- `27f227a9a4e17793b14dc3ea541967221335e940`: el QA remoto exige HTTPS, host con sufijo `.vercel.app` y coincidencia exacta con `GARCILOGA_QA_APPROVED_HOST`, además de `GARCILOGA_ALLOW_EXTERNAL_QA=1`. Se mantiene permitido `localhost` sin despliegues. Validar siempre que el host específico corresponda a preview, no producción.
- Las modificaciones quedan limitadas a `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`. No se tocó shell, módulo empresarial, configuración compartida ni pipelines CI.

### Evidencia y restricciones

- Suite de `tests/public-experience.test.mjs` ampliada a **37 casos**: **32 estructurales síncronos** evaluados en un ejecutor JavaScript aislado sobre fuentes exactas de GitHub, en dos grupos, sin fallos. **5 casos asíncronos no ejecutados** porque requieren checkout completo. No equivale a haber ejecutado `node --test`.
- Validación adicional sobre archivos de GitHub: sintaxis básica JavaScript del script de navegador y del observador de métricas comprobada con un parser aislado; 8 controles de seguridad y deduplicación de anuncios positivos.
- La política de destino remoto no prueba la naturaleza preview/producción de una URL `.vercel.app`, así que **la autorización y verificación humana del entorno siguen siendo requisitos**.
- Chromium/Firefox/WebKit, axe, Lighthouse, LCP/CLS reales, `npm run typecheck`, `npm run build` y QA de usuarios autenticados **no se han ejecutado ni validado**. No afirmar cumplimiento WCAG general ni readiness comercial.

### Próximo trabajo imprescindible

1. Obtener un checkout independiente autorizado del repositorio con dependencias instaladas para ejecutar los 37 tests, compilación TS/Next y corregir errores reales.
2. Usar el entorno local de QA o un preview aprobado de la rama exacta para ejecutar la matriz de 11 rutas × 5 viewports × 3 navegadores, capturas, axe y observaciones LCP/CLS de laboratorio. No presentar datos sintéticos como métricas reales.
3. Verificar manualmente lector de pantalla, zoom y navegación de teclado; coordinar la clasificación pública del componente compartido `VivoShell` según `INTEGRATION_HANDOFF.md` con su propietario, sin modificarlo desde Frente 6.
4. No fusionar ni desplegar sin autorización explícita.

**Estado: avances verificables guardados, validación integral de ejecución pendiente. No terminado.**

## Adenda — auditoría WCAG completa, navegación teclado y QA de decisiones

Fecha: 2026-10-16. Último HEAD de código verificado: `b9c9e0f35890283cddce64874f6043758f1a7984`. Comparación antes de esta adenda: 46 commits por delante y 0 por detrás de `main`.

### Nuevas modificaciones persistidas

1. `beabb78f0e76cef5bc1eeeb209985f4d2469b0d2`: se registran **todas** las infracciones axe de las etiquetas WCAG A/AA activadas, no solo `serious`/`critical`. El informe ahora guarda auditorías separadas de visitas, evitando un doble recuento cuando se ejecuta axe. Los errores JS de navegación identifican mejor la ruta actual.
2. `658788d7eb649f6d4c530e98fb2a5ca737380397`: el selector de etapas del recorrido acepta ArrowLeft/ArrowRight, ArrowUp/ArrowDown, Home y End, actualiza `?etapa=` y conserva el foco del botón. La herramienta de navegador prueba inicio/fin y navegación circular.
3. `b9c9e0f35890283cddce64874f6043758f1a7984`: pruebas de respuesta incorrecta, restablecimiento de retroalimentación y respuesta correcta en la demo de soporte; etiquetas axe ampliadas a WCAG 2.2 AA y guía de ejecución PowerShell en `QA_BROWSER.md`.

### Comprobaciones efectuadas de verdad

- `tests/public-experience.test.mjs` contiene **40 pruebas**: las 35 estructurales síncronas se evaluaron sobre contenido recuperado de GitHub en dos ejecuciones de un harness JavaScript en memoria, **sin errores**. Las 5 asíncronas siguen sin ejecutarse: necesitan archivos y dependencias del repositorio completo. Este conteo no significa haber ejecutado `node --test` en un worktree.
- La sintaxis JavaScript del script browser-smoke se comprobó mediante parser aislado, satisfactoria. Este chequeo no equivale a lanzar Playwright.
- El primer caso de la demo de soporte sigue teniendo `correct: 1`, por lo que el script verifica intencionadamente la opción índice 0 como incorrecta y la índice 1 como correcta.
- No se ha ejecutado Playwright, axe, Lighthouse, Next build, typecheck ni medidas reales; tampoco ha habido autorización de despliegue.
- Todas las modificaciones se han mantenido en `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`. El shell compartido y producción no se modificaron.

### Siguiente pendiente que requiere entorno de ejecución

1. Obtener worktree independiente: `node --test tests/public-experience.test.mjs`, `npm run typecheck`, `npm run build`.
2. Levantar QA local y ejecutar `qa/browser-smoke.mjs` opcionalmente con `GARCILOGA_RUN_AXE=1` y `GARCILOGA_RUN_VITALS=1`; validar las capturas, problemas WCAG, zoom, lector de pantalla y compatibilidad del shell.
3. Coordinar con propietario de `VivoShell` la clasificación de las rutas públicas (documentado en `INTEGRATION_HANDOFF.md`). No editar componentes de otros frentes.
4. Cualquier preview remoto debe corresponder al commit autorizado en una vista previa confirmada; **sin desplegar por defecto**.

**Estado: código y pruebas estructurales al día; compilación y QA navegador no verificados. No terminado.**

## Adenda — compartir enlaces seguros de vistas ficticias

Fecha: 2026-10-16. HEAD recuperado antes de guardar: `93e2e08a302db2d797f223dfe3413f13ca3344b8`.

### Cambios efectivamente implementados

1. `816fdcd7801fccbb4b39bd2bcad7fca1643cbc4b`: componente `share-preview-link.tsx` que ofrece «Copiar enlace de esta vista» para demo y recorrido. Construye la URL desde el origen actual y rutas públicas permitidas, sin arrastrar parámetros ajenos. Usa Clipboard API sólo después de una interacción directa; cuando falta permiso muestra un campo de texto de solo lectura y seleccionable. El botón y el estado de copia ofrecen etiquetas accesibles. Estilos propios responsivos y de contraste forzado.
2. `1c83ff21aac886da6683d575fef22bc9dda3799d`: reinicio del estado de copia al cambiar de módulo o etapa para no informar erróneamente que el enlace nuevo ya fue copiado.
3. `93e2e08a302db2d797f223dfe3413f13ca3344b8`: cobertura optativa Playwright del enlace compartido para el módulo de soporte, simulando portapapeles permitido y denegado sin copiar datos al portapapeles real.
4. Actualización de copy conceptual del catálogo: ya no se afirma que los módulos empresariales **están conectados**. La página mantiene visibles los estados de disponibilidad y las limitaciones de las demostraciones.

### Verificaciones efectuadas y límites

- **44 tests definidos** en `tests/public-experience.test.mjs`; los **39 tests estructurales síncronos** se comprobaron mediante un evaluador JS aislado contra archivos recuperados de GitHub, divididos en dos lotes complementarios, **sin errores**. **Cinco tests asíncronos no ejecutados**; requieren checkout completo, herramientas y dependencias. Este resultado no equivale a `node --test`.
- Contrastes calculados del nuevo botón de compartir (texto sobre blanco 8.96:1), estado (6.80:1 sobre papel) y entrada manual (12.26:1 sobre blanco). Comprobaciones puntuales, no auditoría WCAG integral.
- No se ejecutó el script Playwright, ni axe, Lighthouse, compilación Next, CI ni QA visual autenticada. No se afirma que la experiencia está lista para producción.
- El trabajo sigue aislado en `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`; sin tocar otros frentes.

### Continuidad requerida

Conservar commits y evitar repetir auditorías. Priorizar conseguir un checkout/worktree QA independiente para ejecutar `node --test tests/public-experience.test.mjs`, `npm run typecheck`, `npm run build`, Playwright, axe y vistas móviles con zoom. Coordinar la clasificación pública de `/garciloga/**` con propietario de VivoShell mediante `INTEGRATION_HANDOFF.md`; no modificar el shell desde este frente. No desplegar ni fusionar sin autorización explícita.

**Estado: implementación ampliada y comprobaciones estructurales favorables; QA integral pendiente. No terminado.**

## Adenda — lista permitida para compartir y orden móvil accesible

Fecha: 2026-10-16. Rama `workstream/public-experience`. HEAD de código previo al checkpoint: `08d444119917ade47de3f853a8fc0879969f69a9`.

### Cambios de código conservados en el ciclo

- `77456314f157eb76664eb01ad9c2c12a5be0b03a`: `share-preview-link.tsx` ahora valida el identificador contra las listas de 4 módulos (`PRODUCT_AREAS`) y 4 etapas (`STORY_STEPS`) antes de construir cualquier URL o tocar el portapapeles. Si llega un valor desconocido, muestra un mensaje accesible y no genera enlace. En la disposición de móvil se eliminó el `order:-1` de la ficha ficticia, para mantener un orden visual igual al orden semántico/lector de pantalla.
- `08d444119917ade47de3f853a8fc0879969f69a9`: foco visible explícito en los `<summary>` nativos del menú móvil y FAQ, también bajo `forced-colors: active`. Revisión de QA documentada sin tocar estilos globales ni otros frentes.
- Tres nuevos tests estructurales en `tests/public-experience.test.mjs`: IDs permitidos y guardia antes de copiar; igualdad entre orden visual y semántico; indicador de foco en controles de divulgación.

### Evidencia y limitaciones

- **47 tests declarados**: **42 aserciones estructurales síncronas verificadas, sin errores**, mediante dos grupos de ejecución de un harness JS en memoria sobre el código exacto recuperado de GitHub; **5 tests asíncronos no ejecutados** por requerir checkout y dependencias. Esto **no equivale** a ejecutar `node --test` ni demuestra que Next.js compile.
- No se ejecutaron navegador Chromium/Firefox/WebKit, axe, Lighthouse, compilación, CI, TypeScript, ni pruebas end-to-end.
- El runtime local disponible tiene Node y TypeScript global, pero no puede resolver DNS de GitHub para clonar el repositorio privado y no contiene las dependencias ni el árbol completo de este proyecto. Ejecutar desde un worktree verificado en QA sigue siendo obligatorio.
- No se hizo merge ni despliegue; no modificar `app/components/vivo-shell.tsx` ni ningún archivo fuera de `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`.

### Próximo bloqueo crítico

1. Checkout independiente con dependencias QA: `node --test tests/public-experience.test.mjs`, `npm run typecheck`, `npm run build`. Corregir fallos reales, no limitarse a regex.
2. Preview autorizado de la rama exacta o localhost QA para Playwright (11 rutas × 5 viewports × 3 motores), axe, contraste, navegación con teclado y capturas; medir rendimiento sin confundir laboratorio con métricas de usuarios.
3. Integrar tratamiento público de `/garciloga/**` en el shell bajo responsabilidad del frente propietario, según `INTEGRATION_HANDOFF.md`.
4. Validar disponibilidad comercial y copy contra el estado real de módulos; mantener `noindex` hasta liberación expresa.

**Estado: código validado estructuralmente; compilación y QA real todavía pendientes. No terminado.**

## Adenda — verificación de seguridad QA y SEO permanente (2026-10-16)

- `fb04c56af3f86ce2ba0c7022134b13ea390daa4a`: el interceptor QA **registra como fallos** los POST/PUT/PATCH/DELETE bloqueados y GET a `/api/**` propios; deja de contar dos veces los errores JavaScript. No guarda cuerpos de solicitud, tokens ni query strings.
- `9111c231419081ea3266754a5079636974dbf0b3`: agrega 360, 390 y 412 px a la matriz móvil; la ruta ficticia `/garciloga/demo` debe continuar `noindex` aun si una publicación autorizada habilita indexación en marketing.
- `b4cbd4406da52f7b238d61118579e0a8adbc430b`: prueba aislada nueva que ejecuta el callback del interceptor contra cinco solicitudes HTTP simuladas, sin conectarse a la red.
- Verificación efectuada en esta sesión: cinco escenarios del interceptor **5/5 aprobados** usando solicitudes simuladas; 46/46 aserciones síncronas de los tests aprobadas en dos grupos sobre fuentes de GitHub; sintaxis del JS QA y vitals comprobada con parser aislado. **Seis pruebas asíncronas sin ejecutar**, incluyendo la nueva prueba de contrato en Node. No confundir simulaciones con tests E2E reales.
- Restricción permanente: sólo `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`; conservar `noindex` en demo y `noindex` por defecto en otras páginas. No alterar pipeline global ni producción.

**Estado: avance incremental guardado y verificado, pero compilación y QA real pendientes. No terminado.**

## Adenda — Historial del navegador y compatibilidad Next App Router

- `a30e56871ea916561330c9ab2e4b61d5bc92269b`: demo y recorrido registran cambios elegidos mediante `pushState`, restauran estado desde `popstate` y añaden pasos de Atrás/Adelante al guion Playwright. No se escriben datos empresariales.
- `a348fe5bc11802375f429576759c580273e952f9`: test ejecutable con `node:vm` que extrae los manejadores reales de ambos componentes, simula historial y valida selección, regreso, avance, reinicio y ausencia de duplicados.
- `3817062f187c88e7e3727059450d0b9da3a55552`: compatibilidad con Next: `pushState(null,...)` en vez de reenviar `window.history.state`. La API nativa de Next copia el estado interno cuando recibe null; reenviar `__NA` puede omitir su sincronización del router.
- `1b77ef452a338b6d8b4e2a1628fcaff1b9f5d80a`: corrección de regresión en el test que contaba dos comprobaciones de pestaña Soporte; ahora verifica tres lugares funcionalmente distintos (deep link, volver, tecla Fin).
- Evidencia: 10/10 escenarios de transiciones ejecutados en VM aislada con código de GitHub, 49/49 aserciones síncronas evaluadas en dos lotes sin fallos, **7 pruebas asíncronas no ejecutadas**. Son resultados de harness local / simulado, no aval de navegador real ni certificación WCAG. Pendientes un checkout completo y preview QA autorizado.
- Revisar navegación de teclado y conservación de foco durante una sesión de Playwright con Next 16 antes de confirmar preparación para publicar.

**Sigue en desarrollo. No terminado.**

## Adenda — saneamiento de enlaces profundos (2026-10-16)

- `c59ca5bef59b85f611f77c6e9ce6185c2f0136df`: se validan `area` y `etapa` contra los IDs del catálogo antes de usarlos como claves React, con valor inicial seguro ante parámetros repetidos, desconocidos o ausentes. En la selección, `history.pushState(null,` ya no propaga parámetros ajenos ni fragmentos; mantiene el historial legítimo.
- `b6d8ec3e58b9d7a3ec4bb914aa883255c12041a5`: se corrige una expresión de la prueba estructural para que coincida con el fallback implementado.
- `e288e8ad162feb51f2570d33063e9c71b1db603a`: pruebas de regresión ejecutables con Node VM para URL saneada y claves seguras, además de comprobación Playwright de eliminación de parámetros ajenos. Estas pruebas **están escritas, pero aún no ejecutadas con Node/Playwright en un checkout completo**.
- Verificación realmente realizada: 10/10 escenarios ejecutados en un harness JS aislado sobre los manejadores reales (seis de navegación/limpieza y cuatro de fallback de parámetro de demo). Evaluaciones de aserciones estructurales en dos subconjuntos de 30 y 10 aprobadas sin fallos; no contarlas como 40 tests independientes, pues pueden solaparse.
- Bloqueos reales: pruebas completas `node --test`, TypeScript `npm run typecheck`, Next build, pruebas en Chromium/Firefox/WebKit, accesibilidad manual y revisión de rutas públicas en sesión autenticada.
- Respeta `app/(public)/garciloga/**` y `tests/public-experience.test.mjs` únicamente. Sin intervención en datos reales, ni producción, ni otras ramas.

**No terminado.**

## Adenda — Errores de hidratación y continuidad del QA (2026-10-16)

- `699e52d21870fcc3649ee695fc5aa02e9c5d28d0`: nuevo registro categorizado de `console.error` (hidratación/otros), respuestas 4xx/5xx de scripts, CSS o fuentes propios. No se guardan textos de errores, rutas de recursos ni parámetros de URL.
- `b6e79071196e57518d33c738ac3c5fde271fe6d8`: se añade prueba asíncrona con VM de Node que ejecuta los dos manejadores sobre consola/respuestas simuladas y comprueba clasificación y privacidad.
- `bf4c8820fcb5f715da9c261d6e5109429cec8b71`: el navegador de QA registra fallos de contexto (`browser-context`) y de cierre (`browser-close`) sin abortar el resto de motores antes de escribir `results.json`.
- **Validaciones realizadas realmente:** 10/10 casos simulados de clasificación y no revelación de mensajes; **54/54 casos estructurales** evaluados por tandas complementarias sobre código de GitHub sin fallos; sintaxis aislada del script de QA correcta.
- **Aún no ejecutado:** 10 tests asíncronos, suite completa de Node, TypeScript, Next build, Playwright, axe y dispositivos reales; no se puede declarar 100 %.
- Trabajo limitado a `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`. No se tocó producción, no hubo merge ni despliegue.

**Estado: sigue en desarrollo. No terminado.**

## Adenda — Redacción de errores QA y corrección de CTA (2026-10-17)

- `a11c340f01c63aadbe182c01a85fe12cd2bc83f6`: el reporte JSON de QA registra **categorías seguras** para errores de lanzamiento, ruta, interacción, contexto, cierre y `pageerror`; suprime textos de excepción, stacks, nombres arbitrarios y rutas dinámicas de API que pudieran contener secretos. La prueba asíncrona nueva queda definida pero no ejecutada; se verificaron 6 escenarios equivalentes en un JS aislado.
- `4a9f00901856344686220a9d5bc0d59b8bdc9897`: el CTA «Iniciar recorrido» del landing ahora dirige a `/garciloga/recorrido` y se añade comprobación estructural que separa «Explorar demo» del recorrido narrativo.
- **Evidencia:** 56/56 comprobaciones estructurales evaluadas sobre archivos recuperados de GitHub en dos lotes complementarios sin fallos; 11 pruebas asíncronas sin ejecutar; 6/6 casos de clasificación segura en un simulador JS. No se ha ejecutado `node --test` en checkout, compilación Next.js ni Playwright.
- **Alcance:** únicamente `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`. Sin cambios en módulos compartidos, producción ni despliegues.

**Estado: en desarrollo; no certificado al 100 %.**
