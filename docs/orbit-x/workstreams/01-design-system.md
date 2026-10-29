# Orbit X · Frente 1 — Design System

- Fecha: 2026-10-28
- Repositorio: `Garciloga/codezero`
- Rama: `feat/orbit-x-f1-design-system`
- Punto de partida verificado: `22ba9176203ed9fb70023a228a993e559875f3e1` (HEAD del PR maestro #284 al iniciar).
- Destino de PR: `feat/orbit-x-integral-20261028` (DRAFT).

## Auditoría inicial (muestra verificable)

- `app/layout.tsx` importa 44 hojas CSS directamente y `app/globals.css` importa otras 24; son referencias, no necesariamente 68 archivos únicos.
- La tarjeta `.card` tiene reglas en `globals.css`, `vivo.css`, `design-system-20261022.css`, `executive-design-20261022.css` y `garciloga-unified-experience-20261024.css`. Existen cambios de borde, radio y elevación por orden de cascada.
- `garciloga-unified-experience-20261024.css` ya crea `--g26-card-*` y `--g26-shadow`, pero conserva valores antiguos fijos; `executive-design-20261022.css` mantiene otra elevación para `.card` y `.gx-panel`.
- `garciloga-animation-contrast-hotfix-20261024.css` usa reglas `!important` para corregir legibilidad. No se eliminan sin comprobar cada pantalla, variante de tema y selector afectado.
- Tipografías Inter (cuerpo) y Outfit (títulos) ya están autohospedadas por `next/font/local` en `app/layout.tsx`; los alias actuales viven en `lib/vivo-design.ts`. No es necesario duplicar cargas ni cambiar el logotipo.

## Primer cambio integrado

- `app/orbit-x-design-system.css`: capa semántica acotada a `.vivo-content` y `data-design=vivo`, con tokens de texto, tipografía, borde, superficie, elevaciones y movimiento.
- Migración progresiva sin borrar reglas históricas: las tarjetas actuales reciben alias `--g26-*` de tokens `--ox-*`. Conserva sus fondos particulares y las preferencias de color de cada cuenta.
- Ajuste no destructivo para claro/oscuro, texto secundario, estados `prefers-reduced-motion`, puntero hover y `forced-colors`.
- `app/layout.tsx`: carga la capa después de las hojas visuales históricas; los módulos de otros frentes y el branding quedan sin cambios.
- `tests/orbit-x-design-system.test.mjs`: cinco contratos de integración estática, alcance, tipografía, tema, movimiento y contraste forzado.

## Verificación y limitaciones

- Auditoría de archivos del SHA base: realizada con contenido real de GitHub.
- La validación del commit y los contratos se deben informar por separado según la ejecución real; no confundir inspección estática con `node --test`, build Next ni pruebas visuales.
- Pendiente: identificar selector por selector las sobrescrituras `!important` antes de retirar hojas antiguas. Validar casos de modo programado, paleta personalizada, componentes de rol y Android WebView.
- No se modificaron Analytics, Prisma, Detroid, navegación móvil, Android, Stripe, Supabase ni archivos del PR maestro.
- Sin merge ni despliegue; cambios exclusivamente en rama de Frente 1.

## Progreso de este frente

- Primera entrega: **20 %**, variación **+20 puntos porcentuales** desde una línea base operativa de 0 % para el Frente 1. Estimación de tareas, no certificación ni porcentaje global de Orbit X.
- Siguen pendientes: consolidación selectiva de overrides, QA visual de contrastes con navegador y revisión de estilos globales remanentes.

## Continuación 2 — alcance, auditor y refuerzo de accesibilidad

- Se mantiene la base original y el PR #285 DRAFT; el PR #284 avanzó diez commits al iniciar esta continuación.
- Eliminada la asignación indiscriminada `color: inherit` de los encabezados, que podía tapar colores semánticos de paneles especiales.
- Texto secundario limitado a KPI y paneles Orbit; no se reescribe globalmente `.muted`.
- Incorporado foco de teclado visible sin depender de hover ni de animaciones.
- Nuevo `scripts/orbit-x-style-audit.mjs` de solo lectura. Inventaría importaciones desde `app/layout.tsx`, sigue CSS `@import`, cuenta `!important` y detecta duplicaciones exactas de selector/propiedad con valores diferentes entre archivos.
- Los resultados del auditor son candidatos, no sustituyen un navegador: no modela especificidad, condiciones media ni DOM.
- Ejecutar en un checkout: `node scripts/orbit-x-style-audit.mjs --json` y `node --test tests/orbit-x-design-system.test.mjs`.

### Avance propio (corte 2)

- Estimación Frente 1: **35 %**; incremento **+15 pp** sobre el corte anterior de 20 %. Sin cambios al avance global de Orbit X.
- Pendientes: validar CSS calculado en navegador, retirar redundancias verificadas y realizar pruebas en modo programado, temas personalizados y WebView.
## Diagnóstico CSS dirigido — 13 archivos (corte 2)

- Auditoría de contenido real de GitHub en 13 hojas visuales: **68 declaraciones `!important`**; **3 candidatos** de mismo selector/propiedad con valores diferentes en archivos distintos (no equivale a errores CSS computados).
- Candidato 1: `html[data-design="vivo"] .vivo-content` color redefinido por Unified, Living y la nueva capa F1; se elimina el color explícito de F1 para conservar la precedencia del tema histórico y las preferencias de usuario.
- Candidatos 2 y 3: tipografía `font-size` y `line-height` del selector de tabs móviles entre `garciloga-unified-experience-20261024.css` e `inicio-legibility-20261024.css`. **Dependencia F3 Android/móvil**: no se cambian selectores ni archivo de navegación.
- Los resultados corresponden a muestra de 13 hojas, no a todas las importaciones. Es necesario ejecutar el auditor completo y contrastar el navegador en escritorio/WebView antes de eliminar overrides.
## Continuación 3 · auditoría de condiciones CSS

- El auditor pasa de regex de bloques planos a recorrido por llaves y delimitadores, conservando strings, paréntesis y líneas originales. Trata `@media`, `@supports`, `@container` y `@layer` como contextos de comparación distintos.
- Excluye declaraciones de `@keyframes` y comentarios, y cuenta `!important` como prioridad real en declaraciones, no apariciones textuales.
- `hotspots` incluye `context` y `important`; sigue siendo inventario de candidatos, no CSS computado ni demostración de contraste WCAG.
- Se añaden tres casos Node: líneas y URLs con `;`, dos temas con media queries distintas, y conteo de `!important` sin comentarios.
- Dependencias F3: diferencias de fuentes en tabs móviles quedan documentadas, sin edición de sus archivos.
- Avance Frente 1 estimado: **45 % (+10 pp desde 35 %)**. No modifica porcentaje global de Orbit X.
- Bloqueado: ejecución de Node en checkout íntegro, compilación Next y QA visual de navegador/WebView.
### Consolidación conservadora del legado Executive

- Se elimina exclusivamente el bloque duplicado `.card, .gx-panel` de `app/executive-design-20261022.css` (fondo/borde/sombra). La capa Unified ya mantiene esos fondos y bordes, y el CSS final Orbit X aplica bordes y elevación semántica.
- Permanecen intactos los tokens Executive claro/oscuro, la personalización, botones y los estilos de foco. Se incorpora regresión de presencia del reemplazo y ausencia del bloque anterior.
- No se modifica `app/design-system-20261022.css`: sus reglas existentes sirven de fallback y requieren pruebas de cascada antes de su consolidación.
- El ajuste no modifica estilos ni componentes de Prisma, Analytics, navegación móvil o Android.
## Continuación 4 — contraste oficial y radio semántico

- `app/orbit-x-design-system.css`: `--ox-radius-card` ahora reutiliza `--radio-tarjeta` de `lib/vivo-design.ts` (20px), en vez de mantener otro número independiente. Ninguna regla nueva toca el logo.
- `scripts/orbit-x-contrast-audit.mjs`: verificador de solo lectura, sin dependencias ni Actions, que lee colores oficiales `mobile/shared/executive-tokens.json` y colores reales del foco en `app/design-system-20261022.css`.
- 12 comparaciones de luminancia sRGB / WCAG: 10 para texto normal (mínimo 4.5:1) y 2 para indicador de foco no textual (mínimo 3:1); cubre claro y oscuro, canvas y tarjetas, textos principales/secundarios y acciones.
- Comprobación de datos reales de GitHub en este corte: **12/12 PASS**. No implica que una paleta personalizada o un componente renderizado tenga ese contraste.
- Añadidos cuatro contratos Node: reutilización de radio, matemáticas WCAG, 12 pares oficiales y simulación de fallo cuando un muted coincide con el fondo. Total F1: **17 tests** escritos.
- Ejecución en checkout: `node scripts/orbit-x-contrast-audit.mjs --json` y `node --test tests/orbit-x-design-system.test.mjs`.
- Avance operativo estimado exclusivo F1: **55 % (+10 pp vs. 45 %)**. No cambia el avance global del PR #284.
- Bloqueos: ejecución de Node sobre checkout completo, CSS calculado en browser, custom palette, Android WebView y reconciliación con avances concurrentes del maestro.

## Continuación 5 — paletas personalizadas, foco y modos de accesibilidad

- Nuevo comando de solo lectura: `node scripts/orbit-x-contrast-audit.mjs --palette-file ruta/a/colores-resueltos.json --json`. El archivo debe contener **paletas completas resueltas**, `{light:{...},dark:{...}}`, después de combinar valores predeterminados con personalización. No acepta preferencias parciales aisladas.
- `auditResolvedPalette` evalúa 22 pares en los modos claro y oscuro (20 de texto ≥4.5:1, 2 focos ≥3:1) siguiendo las claves reales de `PALETTE_FIELDS`; errores de formato también fallan.
- La capa F1 usa `--vivo-focus` para el anillo de foco antes de `--ds-focus`, respetando el color de foco configurado por el usuario y sus reglas previas.
- Preferencia `prefers-contrast: more`: bordes de tarjetas más distinguibles; `@media print`: sin sombras ni movimientos en tarjetas; colores forzados: foco del sistema `Highlight`.
- Cuatro contratos Node añadidos para paleta completa, fallo controlado, foco custom y accesibilidad de impresión; total actual de casos F1: **21** preparados.
- Las preferencias personalizadas pueden ser inseguras: este auditor las **reporta**, no fuerza colores sin autorización. No se modifica la lógica de cuentas, el editor de paletas ni datos de usuarios.
- Avance F1 estimado: **65% (+10 pp sobre 55%)**, sin modificar la métrica global Orbit X.
- Pendiente ejecutar suite completa y revisar CSS calculado en PC/Android, y reconciliar rama del PR #285 con #284.
### Compatibilidad con Windows y preflight por SHA (continuación 5)

- Los tests F1 reemplazan tres usos de `new URL(...).pathname` por `fileURLToPath(new URL(...))`, compatible con rutas Windows/PowerShell y caracteres escapados; prueba de regresión para resolver correctamente la raíz del proyecto.
- Comparación de GitHub basada en SHA original `22ba9176203ed9fb70023a228a993e559875f3e1`: maestro #284 en `1266564ae74e5a4631c225fb92cedc38342500b3` (39 commits, 20 archivos modificados), rama F1 en `7e033ec9c6e88a9fbb6faf639eea0d8e0a454c87` (8 commits, 7 archivos). **0 archivos con ruta coincidente**. Es un snapshot: no garantiza ausencia de conflictos semánticos/CSS en ejecución y caduca con nuevos commits.
- Comprobación funcional aislada del contenido JS real a través de V8, no suite Node: **6/6 contratos del contraste y 6/6 del auditor CSS PASS**. Las 22 comparaciones custom PASS se realizaron sobre una paleta artificial válida; al simular texto secundario igual al fondo se detectaron 2 fallas correctamente.
- La suite completa F1 sigue pendiente de `node --test` en un checkout. Se preparan **22 pruebas**; no se declaran PASS sin ejecutarlas.
- El avance del Frente 1 se mantiene **65% (+10 pp desde 55%)** para no confundir pruebas aisladas con certificación global.
## Continuación 6 — reconciliación real y selector de alto contraste

- Se incorporó el HEAD del PR maestro #284 `9199ecc3498a456ff3910be7d9ae6639e58ba59a` mediante **merge de dos padres exclusivamente en la rama F1**. SHA de merge: `3a3325018d1936d32fedaa7052aa85e8f7525bbc`. El árbol se creó a partir del árbol completo del maestro y se conservaron los siete blobs propios del F1, que no se solapaban por ruta.
- Post-merge `compare`: `status=ahead`, 10 commits delante y **0 detrás**, con únicamente los siete archivos F1 en la diferencia del PR. Se preservan ambos padres en la historia de Git. DRAFT, sin merge a main ni despliegue.
- Corregido un caso real de especificidad: en `prefers-contrast: more` el selector sin `data-appearance=dark` no sobreescribía `--ox-line` del bloque oscuro más específico. La versión nueva usa ambos selectores para que el contraste reforzado también funcione en tema oscuro.
- Añadido contrato de regresión de especificidad oscura. Este control sigue siendo estático; hace falta validar CSS calculado en navegador/WebView.
- **Frente 1 estimado: 75 % (+10 pp respecto a 65 %)**. El indicador global Orbit X permanece sin cambios.
## Continuación 7 — precedencia del foco en Windows High Contrast / forced colors

- Auditoría de cascada: `app/custom-appearance.css` tiene una asignación global `outline-color:var(--vivo-focus,var(--user-accent)) !important` que gana a la regla anterior sin prioridad de `app/orbit-x-design-system.css` cuando `forced-colors: active`.
- Solución mínima: en `app/custom-appearance.css` se añade una excepción acotada a `html[data-design="vivo"] .vivo-content :focus-visible` y a `@media (forced-colors: active)` con `outline-color: Highlight !important`. Su especificidad supera la regla heredada. No afecta a páginas públicas, logo, ni colores de preferencia fuera de ese modo.
- Se elimina la declaración redundante e inefectiva de foco `Highlight` en `app/orbit-x-design-system.css`; sigue habiendo `CanvasText` para bordes en forced-colors.
- Se añade un contrato Node de prioridad CSS; queda **24 contratos Node** redactados. La validación completa de navegador/Windows High Contrast sigue pendiente.
- Progreso F1 provisional **80 % (+5 pp sobre 75 %)**, no es certificación de UI ni progreso global de Orbit X.
### Reconciliación adicional y verificaciones de Continuación 7

- Rama F1 sincronizada con 15 commits del maestro al SHA `693401578e0709549f97e8369d82701f185505e9` mediante commit merge `8b81edf7323695e235802d8ab91460cca6518eeb`. Aplicación sin conflictos de nombres: 8 archivos exclusivos al F1; el maestro puede seguir avanzando después de este punto.
- Después del merge se realizaron **15/15 comprobaciones de código y ejecuciones funcionales aisladas en V8** sobre archivos reales consultados de GitHub. La paleta ejecutiva oficial conserva **12/12 contrastes PASS**, una paleta resuelta sintética **22/22 PASS**, y se detectaron **2 fallas intencionales** al degradar su color secundario.
- Los **24 tests nativos Node están escritos pero no ejecutados** en un checkout del repositorio; no se declara PASS de suite, compilación Next, screenshots, CSS computado ni Android WebView. No se iniciaron Actions de pago.
- Preflight local para uso futuro: `node --test tests/orbit-x-design-system.test.mjs`, `node scripts/orbit-x-contrast-audit.mjs --json` y `node scripts/orbit-x-style-audit.mjs --json`.
- Avance F1 estimado en **80 % (+5 pp)**. Para cierre: ejecución nativa en checkout real, temas personalizados/alto contraste con navegador, revisión visual y reconciliación final después de congelar el maestro.
## Continuación 8 — conflictos CSS de selectores agrupados

- `scripts/orbit-x-style-audit.mjs` ahora expande selectores unidos por comas al comparar declaraciones por selector y propiedad. La función `splitSelectorList` reconoce comas escapadas, selectores de atributos y funciones CSS (`:is`, `:where`, `:not`) para no producir coincidencias falsas.
- Se mantienen el conteo `declarations` sobre declaraciones de origen y los filtros de contexto de `@media`; solo se amplía el análisis de `hotspots`. Los resultados todavía son candidatos, nunca prueba de estilo computado.
- Dos contratos Node nuevos prueban agrupación, comas internas, escapes y no equivalencia de `:is(...)` con sus alternativas en un selector textual.
- Ejecución controlada previa sobre 12 archivos obtenidos de GitHub: **23/24 contratos F1 PASS en un intérprete JavaScript V8 aislado** con archivos simulados. El contrato de recorrido completo de 69 hojas quedó BLOQUEADO por límite de consultas; **no se ejecutó la suite nativa Node**. No elevar a certificado ese resultado.
- Progreso Frente 1 estimado **85% (+5 pp sobre 80%)**, pendiente suite nativa, QA visual, sincronización final y pruebas de integración. Progreso global Orbit X intacto.
### Corte de validación y reconciliación de la Continuación 8

- Se ejecutaron **25 de 26 contratos redactados en un harness JavaScript V8** sobre contenido real obtenido de GitHub y comprobaciones equivalentes. El contrato restante (`auditRepository` con todas las hojas del layout) quedó **BLOQUEADO** porque la extracción de más de 60 CSS excedió el límite de consultas de conexión; esto **no constituye** una ejecución de `node --test`.
- El nuevo detector de selectores agrupados superó 4/4 verificaciones funcionales dirigidas sobre declaraciones y pseudo-selectores con comas.
- Se registró un merge exclusivo en F1, commit `03fd3f113fa051e25e169e1346ad25ccb9f79785`, desde el SHA maestro congelado `4524137c12efb2417f4842b5c8156800924d0bbe`, incorporando 18 commits posteriores al último punto integrado. Comparación entre ese rango y los ocho archivos F1: **cero rutas coincidentes**.
- No se ejecutaron GitHub Actions ni se modificó `main`/producción/Stripe/Supabase. El maestro puede avanzar después de esta fotografía; revisar SHA antes de nueva integración.
- Progreso Frente 1 **85% (+5 puntos desde 80%)**, estimación de implementación; suite nativa Node, build Next, navegador claro/oscuro/custom y Android WebView pendientes. Avance global Orbit X intacto.
## Continuación 9 — importaciones reales y lexer seguro

- `stripCommentsPreservingLines` ahora distingue comentarios CSS verdaderos de `/* ... */` literales en `url("...")`, conservando offsets y números de línea. Evita que una URL válida se corrompa en la auditoría.
- `collectStyles` filtra comentarios y reconoce `@import` CSS **al inicio de línea**, para no seguir imports ficticios dentro de `content` ni en bloques comentados. El alcance continúa siendo imports CSS relativos entre comillas; `url(...)` o variantes no compatibles no se consideran cubiertas.
- Dos casos Node nuevos: preservar `/*literal*/` dentro de URL + líneas y recorrer un repositorio temporal de tres hojas con import duplicado, ciclo implícito, comentarios y strings. No hay efectos fuera del directorio temporal.
- La suite F1 cuenta ahora con **28 contratos**. El inventario de CSS histórico completo sigue pendiente de ejecución en un checkout; se incorpora una prueba autocontenida de `collectStyles` que sí puede ejecutarse sin toda la colección heredada.
- Avance estimado exclusivo Frente 1: **90% (+5 pp sobre 85%)** tras nuevas verificaciones; no modifica el avance global Orbit X.
### Evidencia final de la continuación 9

- Código lexer y fixtures `d849ce1cb54598e476c201173acd5f8d3ab9e5b7`: preserva `/*literal*/` dentro de URLs CSS y evita imports ficticios comentados o dentro de strings. El fixture incluye importaciones repetidas y un ciclo entre `one.css`/`two.css`.
- **27/28 contratos PASS** ejecutados en V8 sobre funciones extraídas de los archivos exactos de GitHub, con lectura de archivos simulada para fixtures temporales. La única prueba bloqueada es el inventario completo de todas las hojas CSS, porque no se dispone de una copia completa del repositorio. No equivale a Node test nativo.
- Reconciliación con maestro al SHA `a85aa2b5e841854a29993a74e4b659d708b95490`, commit de dos padres `cd022e71544f7ff5eb7a752c608a08bb7208971a`. Comparación inmediata: **20 commits por delante y cero detrás**, solo ocho archivos F1 distintos del maestro. Esta evidencia caduca si el maestro vuelve a cambiar.
- Ejecutar en checkout real (sin Actions): `node --test tests/orbit-x-design-system.test.mjs`; `node scripts/orbit-x-style-audit.mjs --json`; `node scripts/orbit-x-contrast-audit.mjs --json`; `npm run typecheck`. No se han corrido aún y por tanto no se certifican.
- Estimación de implementación F1: **90% (+5 pp desde 85%)**. Falta Node nativo, compilación Next.js, QA visual de tema programado/paletas personalizadas/Windows High Contrast y Android WebView.
- Seguridad operativa: rama F1 exclusivamente, PR #285 DRAFT, **NO MERGE / NO DEPLOY**; sin alterar progreso global Orbit X ni `main` ni producción.
## Continuación 10 — anidamiento CSS y `@scope`

- `scripts/orbit-x-style-audit.mjs` conserva la ruta de selectores padres (`nestingPath`) y reconoce `@scope` como contexto condicional. El auditor ya no mezcla `.status` anidados dentro de `.team` y `.person`, ni `.card` bajo distintos scopes; sigue identificando valores incompatibles cuando los contextos y padres sí coinciden.
- Dos nuevos tests Node redactados (total **30**): separación de `@scope` y reconocimiento de selectores padres. El resultado son candidatos de colisión textual, no CSS computado ni verificación del navegador.
- No se cambian reglas de estilo visual, navegación, Prisma, Android ni datos remotos. Queda pendiente suite Node completa, build y prueba visual.
- Frente 1: **92% estimado (+2 pp respecto a 90%)**, sujeto a certificación real en checkout y navegador. Progreso maestro Orbit X sin cambios.
### Cierre del corte 10 · validación aislada y reconciliación con maestro

- Commit de corrección: `3a8d75cc359ed3bd294875ab2c369239ff152062`. `@scope` ya diferencia contextos de CSS distintos y `nestingPath` separa reglas anidadas bajo padres diferentes. Se añaden dos contratos de regresión, para **30 redactados**.
- En un harness V8 de pruebas adaptadas, usando los archivos reales obtenidos de GitHub y un sistema de archivos simulado, **29/30 casos PASS**. El caso de inventario global `auditRepository` permanece **BLOQUEADO**, pues requiere CSS histórico que no está disponible íntegramente en el entorno de ejecución. No confundir con Node `--test` nativo.
- Reconciliación exclusiva del F1: merge de dos padres `0394ca665b4838e78b9677d25334766bbee23c75` al snapshot maestro `314c7d286998b0e7b447edbeb2d5ecf30c522979`. 28 commits adicionales del maestro, con 13 rutas modificadas distintas de los ocho archivos F1. Sin merge a master ni `main`.
- Validaciones todavía requeridas antes de certificar: checkout real con CSS completo, `node --test tests/orbit-x-design-system.test.mjs`, `node scripts/orbit-x-style-audit.mjs --json`, `node scripts/orbit-x-contrast-audit.mjs --json`, TypeScript/Next build y navegador/WebView con temas y preferencias.
- Avance **F1 92% (+2 pp desde 90%)**. Es estimación de preparación técnica y no certificación final; avance global Orbit X no modificado.
## Continuación 11 — pruebas herméticas y parsing de imports TSX

- El auditor ignora `import './ghost.css'` dentro de comentarios `/* ... */`, líneas `// ...` y cadenas TSX al exigir `import` al inicio de línea y eliminar comentarios preservando líneas.
- El contrato que antes mezclaba pruebas unitarias y el recorrido completo de más de 60 hojas CSS quedó desacoplado. `auditRepository` permanece disponible como auditor de integración mediante CLI, pero su recorrido total ya no bloquea una suite de diseño ejecutada sobre una copia parcial.
- Dos contratos nuevos: fixture autocontenido en directorio temporal con imports TSX comentados/stringificados; conteo y orden de imports del `layout.tsx` / `globals.css` reales. **32 contratos Node redactados**.
- El cambio no certifica Next build, CSS computado ni WebView. Se requiere ejecutar `node --test tests/orbit-x-design-system.test.mjs` en un checkout íntegro antes de cerrar el PR.
- Avance del Frente 1: **94% (+2 pp)** estimados de implementación, con validaciones de integración y render visual pendientes. Porcentaje global Orbit X sin cambios.
### Continuación 11 · evidencia de ejecución aislada y reconciliación (28/10/2026)

- Commit F1 de pruebas herméticas e importaciones TSX: `aa65cd9d72b3ef16827709e24bc8b626df14d9de`.
- Se ejecutaron los **32/32 contratos** en un entorno V8 aislado, sobre 12 archivos fuente recuperados del SHA real de GitHub y un sistema de archivos virtual para fixtures. Esto verifica la lógica en ese harness, **no significa ejecución nativa de `node --test`** ni CSS renderizado.
- El test del inventario de todos los CSS del `layout` ya no contamina la prueba unitaria: la revisión completa se mantiene como CLI `node scripts/orbit-x-style-audit.mjs --json` para un checkout real. Sin checkout completo disponible y con los sandboxes Vercel existentes detenidos, no se inició un nuevo recurso de pago.
- Reconciliación F1 exclusiva con maestro #284 SHA `c6b23a7acd98b20fb349643939afcf0ce1e399db`, commit de dos padres `624215290f1b1a36e17349dd9a4feb1235ca783a`; cuatro commits nuevos, ocho archivos propios de F1, cero rutas solapadas comprobadas.
- **Frente 1 estimado: 94% (+2 puntos desde 92%)**. Pendientes para certificación: Node test nativo, CLI CSS sobre todas las hojas reales, TypeScript/Next build, claro/oscuro/custom y WebView Android. El porcentaje global de Orbit X no se modifica.
- Rama DRAFT exclusivamente, **NO MERGE / NO DEPLOY / sin tocar `main`, Supabase, Stripe o producción**.

## OX-06 · Consolidación conservadora de CSS histórico

**Corte:** 28/10/2026. Este trabajo se realizó exclusivamente en `feat/orbit-x-f1-design-system` (PR #285 DRAFT), sin fusionar ni desplegar.

### CSS redundante retirado

Se verificó el orden real de carga en `app/layout.tsx`: `executive-structure-20261022.css` → `executive-refinement.css` → `garciloga-unified-experience-20261024.css` → `orbit-x-design-system.css`.

Dos declaraciones de `border-radius` en el primer archivo estaban reemplazadas bajo el mismo selector y contexto por `executive-refinement.css` y posteriormente por la capa Unified/Orbit X:

1. `html[data-design="vivo"] .gx-kpi`: se retiró `border-radius: var(--radio-tarjeta)` del legado Structure; permanece `border-radius:14px` en Refinement, más las capas de tema posteriores.
2. `html[data-design="vivo"] .gx-mission`: se retiró `border-radius: var(--radio-bloque)` de Structure; permanece `border-radius:16px` en Refinement y los valores posteriores.

**No se editó la tipografía ni la forma del logotipo de Garciloga**, ni se modificaron variables de tema, paletas personalizadas, accesibilidad, Prisma o Android.

### Auditoría incremental

`scripts/orbit-x-style-audit.mjs` ahora publica `repeatedValueCandidates` y `repeatedValueHotspots` además de los `collisionCandidates` preexistentes. Una repetición idéntica requiere mismo selector, propiedad, contexto, valor y prioridad `!important`; **sigue siendo un candidato**, no una eliminación automática. El auditor tampoco simula el CSS computado y no garantiza equivalencia de cascada ante layers, especificidad, temas o condiciones DOM.

En **ocho hojas CSS reales** de este corte, extraídas de GitHub, el auditor inspeccionó **608 declaraciones**. Tras retirar las dos reglas anteriores, quedaron **5 candidatos con valores distintos** y **1 candidato con valor idéntico** (tipografía del body entre Vivo y Design System). Se preservó el conflicto de fuente de `.vivo-logo` por ser parte de la identidad de marca. Las otras colisiones incluyen color de `.btn.accent`, `.public-dark`, `.vivo-kpis .accent` y el enlace activo del sidebar, sujetos a tema personalizado; no se eliminaron.

### Pruebas y estado

Se amplió `tests/orbit-x-design-system.test.mjs` para exigir orden de hojas, ausencia de ambos radios antiguos, presencia de los valores de Refinement, preservación del logotipo y clasificación correcta de declaraciones idénticas frente a diferentes prioridades. La función real del auditor obtenida de GitHub fue evaluada aisladamente en V8: **9 de 9** comprobaciones de fixtures y contenido real resultaron conformes. **No se ejecutó la suite `node --test`, Next build ni QA visual** sobre el conjunto de los cuatro PR.

**Estado de OX-06:** de `missing` a `partial` en el catálogo maestro después de esta entrega, condicionado a conservar la referencia a este PR. La consolidación general de hojas históricas continúa; retirar más reglas exige prueba de cascada calculada y revisión en claro/oscuro, paletas personalizadas y Android WebView.


## Continuación 13 — foco de teclado contra fondos generales y tarjetas

- Se amplió `orbit-x-contrast-audit.mjs` para auditar el foco sobre canvas y tarjeta, en claro y oscuro. Son **14 comparaciones oficiales** y **24 comparaciones de paleta personalizada resuelta**. No se cambian colores visuales ni logo.
- Verificado en V8 ejecutando código real del auditor: contraste oficial foco/canvas **4.62:1 claro**, **10.62:1 oscuro**, ambos superiores a 3:1. `14/14` Executive y `24/24` fixture de paleta personalizada; un foco blanco sobre canvas blanco falla aunque resalte sobre tarjeta negra.
- Añadidos **2 tests Node** de regresión. Las verificaciones V8 no sustituyen `node --test`, compilación Next, CSS calculado, Android WebView ni QA visual.
- **Avance estimado F1 permanece 94% (+0)** hasta ejecutar certificados nativos y visuales. Rama DRAFT, sin fusión ni despliegue.


## Continuación 14 — foco completo de teclado

- Foco visible de 3px en enlaces, botones, inputs, selects, textarea, summary, roles ARIA button/tab/switch y tabindex, limitado a .vivo-content. No se modifica logo ni páginas públicas.
- Dos contratos nuevos sobre foco y reduced-motion / forced-colors. Total redactados: 40.
- Sigue sin ejecutarse la suite Node nativa, build Next o CSS calculado en PC/Android. F1 permanece **94% (+0 pp)**, PR DRAFT sin fusión ni despliegue.

## Continuación 16 — prueba Chromium de CSS calculado y teclado

- Se preparó `scripts/orbit-x-browser-focus-check.mjs` como smoke reproducible sin backend, ejecutable en checkout con Playwright Chromium ya instalado: `node scripts/orbit-x-browser-focus-check.mjs`. Usa `CODEZERO_BROWSER_EXECUTABLE` opcional para el binario.
- Comprobación local aislada ejecutada con **Chromium real por Playwright Python** y CSS Orbit X cotejado byte a byte mediante FNV-1a con `app/orbit-x-design-system.css` del commit `fcb5899bfd27f74299dae0694a36bebae810b3c3`: **12/12 PASS** a 1 viewport en foco de tarjeta, botón, input, tab, link; foco fuera del workspace; temas claro/oscuro; reduced-motion; forced-colors. Orden Tab nativo comprobado adicionalmente: Sidebar→Card→Button→Input→Tab→Link→Public.
- Esta prueba de navegador es un fixture aislado: **NO es la plataforma Next.js completa** ni Android WebView. El script Node nuevo requiere ejecución en checkout con `@playwright/test` y Chromium y todavía no se ha ejecutado como Node; el script fuente se añade para reproducir un smoke similar en ambos anchos (375/1280).
- Pendiente: ejecución Node nativa de 40 contratos, script de navegador en checkout, `npm run typecheck`, build Next y QA final en app real. **F1 se mantiene 94% (+0 pp)** por prudencia hasta resultados completos.
- No se modificó el logo, prod, Stripe ni Supabase; PR #285 sigue DRAFT, sin fusión/despliegue.

## OX-06 · Consolidación de colores de acento y auditoría cromática offline

**Corte del 28/10/2026 — PR #285 DRAFT**. Se preservó el orden de importación explícito de `app/globals.css`: `vivo.css` se carga antes de `custom-appearance.css`.

Se retiraron **tres declaraciones `color`** de `app/vivo.css`, comprobadas como sobrescritas por selectores equivalentes en `app/custom-appearance.css`:
- `html[data-design="vivo"] .btn.accent`: se retiró `color:var(--vivo-sidebar)`; el texto sigue el token `--vivo-selected-text`, con fallback `--vivo-sidebar`.
- `html[data-design="vivo"] .vivo-kpis .accent`: el mismo relevo del color anterior al token configurable.
- `html[data-design="vivo"] .public-dark`: se retiró `color:#fff`; ahora el texto corresponde al token `--vivo-sidebar-text`, con fallback blanco.

Los tres **fondos originales siguen en Vivo**, y los colores dependen de la capa configurable existente. Se conservan el logotipo, el sidebar activo, los temas claro/oscuro, la variante personalizada, la accesibilidad y los estilos en público/privado.

**Auditoría de contenido real de GitHub, muestra fija de 8 hojas:** 605 declaraciones restantes; las colisiones de propiedades con distinto valor descienden **de 5 a 2**, más **1 candidato de valor repetido**. Las dos colisiones restantes son la tipografía del logotipo y el color del enlace activo del sidebar. **No se eliminan**: la primera protege la marca; la segunda depende de capas posteriores, especificidad y estados del menú. No se infiere que las demás hojas estén limpias.

**Evidencia de pruebas:** `tests/orbit-x-design-system.test.mjs` agrega una prueba de importación, fondos preservados, valores de primer plano configurables y ausencia de las tres colisiones. El cuerpo de esa prueba, con el auditor y las hojas reales obtenidos de GitHub, dio **1/1 PASS aislado**; no equivale a `node --test` de todo el repositorio.

Además, `scripts/orbit-x-browser-color-cascade-check.mjs` incorpora una prueba opcional, **sin red ni datos**, que usa Chromium y `getComputedStyle` para comparar la versión anterior recreada en un fixture con el CSS ya consolidado. Valida color de texto/fondo de 3 superficies × 3 paletas (claro, oscuro, personalizada) × 2 anchos (375/1280), con **72 aserciones previstas**. Su sintaxis y contrato estático se revisaron: **12/12 verificaciones** y **1/1 prueba de contrato aislada**, pero **el script Chromium todavía no se ha ejecutado desde un checkout completo**. No se declara ningún PASS real de Chromium, Android, Next build o QA visual.

El estado del frente se mantiene **94% estimado (+0 puntos)**, y OX-06 permanece **partial**. No se fusionó ni desplegó.


## Continuación 17 — imports falsos en plantillas TSX

- El colector CSS ahora ignora declaraciones aparentes dentro de comentarios JS/TSX y cadenas multilínea de plantillas, conservando posiciones de línea. Las importaciones CSS estáticas reales quedan intactas.
- Caso Node nuevo hermético con import real y tres rutas falsas dentro de una plantilla y comentarios. Total de contratos redactados: 42.
- Esta lectura acotada no reemplaza un parser general de TypeScript; no pretende analizar imports dinámicos ni render de JSX.
- **F1 permanece 94% (+0 pp)** hasta Node nativo, build y QA visual completo. PR DRAFT, no merge/no deploy.


## OX-06 · Reconciliación del color del enlace activo móvil

**Corte del 28/10/2026 · PR #285 DRAFT**, trabajo exclusivo de `feat/orbit-x-f1-design-system` y no fusionado.

Se detectó que `app/custom-appearance.css` (importado por `globals.css`) define `color:var(--vivo-selected-text,var(--vivo-sidebar))` para `html[data-design="vivo"] .vivo-sidebar nav a[aria-current="page"]`, pero la hoja posterior `app/executive-structure-20261022.css` volvía a forzar `color:#fff` con el mismo selector y especificidad. En el rango de escritorio (>=901 px), `garciloga-unified-experience-20261024.css` tiene una regla aún posterior que define `var(--vivo-sidebar-text,#fff)`. Por tanto, el blanco fijo de Executive afectaba especialmente el menú móvil y la personalización de texto seleccionado.

Se corrigió de manera acotada:

- La fuente configurable temprana en `custom-appearance.css` ahora usa `color:var(--vivo-selected-text,var(--vivo-sidebar-text,#fff))`. De esta forma un tema sin `--vivo-selected-text` usa el texto del menú, con fallback blanco seguro, en lugar del color oscuro del fondo lateral.
- `executive-structure-20261022.css` conserva exactamente su fondo e indicador de selección, pero **elimina solo** `color:#fff` del enlace activo. No se cambia ningún componente React, rol, permiso, menú, logo, variable de empresa o ruta.
- La regla posterior Unified de escritorio permanece intacta. El diseño de marca, SVG, tipografía y animación del logo no se modifican.

`tests/orbit-x-design-system.test.mjs` incorpora un contrato de orden, selector y valores sobre los CSS reales; se ejecutó ese cuerpo de prueba en V8 y dio **1/1 PASS aislado**. `scripts/orbit-x-browser-active-nav-check.mjs` proporciona un smoke offline de **dos anchos (375 y 1280 px) × tres modos (claro, oscuro, personalizado)**, con comparaciones de color calculado, fondo y marca lateral frente al CSS legado simulado. El test de contrato del script pasó **1/1** y su sintaxis ES module es válida, pero el **smoke Chromium no se ha ejecutado**. Comando reproducible en checkout con `@playwright/test` y Chromium disponibles:

```sh
node scripts/orbit-x-browser-active-nav-check.mjs
```

El auditor CSS ya no debería reportar colisión de `color` del enlace activo en esta muestra; la discrepancia de `font-family` del logotipo se mantiene expresamente excluida de limpieza automática. Continúan pendientes el `node --test` integral, estilo computado en la aplicación completa, Android WebView y Next build. OX-06 sigue **partial** y el avance global de elementos completos no cambia.


## Continuación 18 — borde de tarjeta seguro en colores forzados

- Corregida colisión de prioridad: `html[data-design="vivo"][data-custom-palette="true"] .card {border:... !important}` podía impedir que el borde del sistema en `orbit-x-design-system.css` prevaleciera durante `forced-colors: active`. Ahora `app/custom-appearance.css` define un `CanvasText !important` más específico, dentro de `.vivo-content` y solamente en paletas custom y colores forzados.
- Reproducción dirigida en Chromium headless usando reglas de la cascada real: antes de la corrección, un borde heredado de 3px discontinuo conserva su prioridad; después, bajo colores forzados, toma 1px sólido del sistema. La reproducción es aislada y **no** sustituye QA de la app.
- Ampliado `scripts/orbit-x-browser-focus-check.mjs` para comparar la prioridad normal frente a `forced-colors`. Añadido test de regresión estático (total de contratos F1 en este corte: **45**).
- Estado F1: **94% (+0 puntos)** hasta `node --test`, compilación Next y QA visual real. PR DRAFT; no merge, no deploy, no edición de Stripe/Supabase/producción.

### Evidencia verificada · Continuación 18 (28/10/2026)

- Corrección confirmada en commit `b6f21fedb5d59227e91236fc455272ff7d934a87`; blob actual de `app/custom-appearance.css`: `a8660b1eb0473367082d2be828264a2f2af80fd4`.
- **45/45 contratos PASS** en ejecución adaptada V8 contra 18 archivos reales recuperados de GitHub con FS virtual para fixtures. La suite nativa `node --test` del repositorio completo todavía **no** se ejecutó.
- **24/24 comprobaciones PASS en Chromium headless real** con Python Playwright, dos anchos 375/1280, modos light/dark, y una reproducción autónoma de las reglas relevantes, con una declaración importante de 3px `dashed` inyectada deliberadamente como prueba de estrés. Antes de colores forzados el borde conserva 3px `dashed`; en `forced-colors: active` pasa a 1px `solid` del sistema. Se verificó además que el estilo no afecta al enlace público fuera de `.vivo-content`.
- **Alcance del test Chromium:** fixture reducido con fragmentos exactos de CSS del repositorio; no ejecuta la app Next, WebView Android, cadena completa de CSS ni ningún servicio remoto. El script de GitHub `scripts/orbit-x-browser-focus-check.mjs` ahora contiene una comprobación equivalente para un checkout íntegro, pero no se ha ejecutado con Node/Playwright del repositorio en esta sesión.
- Reconciliación maestra sin rutas superpuestas: merge `881b994ae4a89485a300515d0b55ff31087cfb22`, snapshot master `145b190c7eaebb075ae0cd6a248a32d889c30bcd`, conservando las 14 rutas del Frente 1.
- **Progreso estimado F1 94% (+0 pp)** hasta suite nativa completa, build Next, QA PC/Android en la aplicación real. PR #285 permanece DRAFT y sin despliegue.