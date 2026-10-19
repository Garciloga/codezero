# Frente 6 — QA visual reproducible

Preparación de pruebas de solo lectura. No realiza merges, despliegues, autenticación ni cobros.

## Ejecución exclusiva en un worktree independiente

1. Obtener un checkout verificado de workstream/public-experience.
2. Ejecutar node --test tests/public-experience.test.mjs, npm run typecheck y npm run build.
3. Iniciar la aplicación local en un puerto de pruebas (ejemplo: 3000).
4. Instalar Playwright temporalmente sin alterar el manifiesto: npm i --no-save --no-package-lock playwright
5. Instalar navegadores de pruebas: npx playwright install chromium firefox webkit
6. Ejecutar: GARCILOGA_PREVIEW_BASE_URL=http://localhost:3000 node 'app/(public)/garciloga/qa/browser-smoke.mjs'

## Cobertura automatizada preparada, todavía NO ejecutada

- Chromium, Firefox, WebKit; resoluciones 320, 360, 375, 390, 412, 768, 1024 y 1440.
- Once rutas públicas, códigos HTTP, H1, meta noindex y overflow horizontal.
- Capturas a 375 y 1440 píxeles y reporte JSON fuera del repositorio. Cada intento HTTP de escritura bloqueado se registra como fallo en `blocked-http-write`; las peticiones GET a `/api/**` se bloquean y se reportan como `blocked-api-read`. Las excepciones JS aparecen una sola vez con su ruta de origen, sin datos de solicitudes ni información personal.
- Selector de etapa, cambio de perspectiva, pestañas, filtros y FAQ.
- Preferencia de movimiento reducido.

## Comprobaciones manuales pendientes

- Zoom 200% y 400%; navegación solo por teclado; cierre del menú móvil con Escape.
- VoiceOver/NVDA: anuncios y lectura de contenido dinámico.
- axe, Lighthouse, LCP, INP y CLS con resultados reales.
- Comprobar compatibilidad de estilos con el layout compartido cuando el usuario está autenticado.

El script es optativo; no se incorpora al pipeline ordinario y requiere una URL local o una vista previa autorizada.
**Protección de destino:** sólo localhost está permitido por defecto. Una vista previa externa HTTPS necesita GARCILOGA_ALLOW_EXTERNAL_QA=1 además de su URL expresamente autorizada. Nunca usar producción como destino de estas pruebas.

- Se incluye un estilo específico para contraste forzado de Windows; validar con la opción del sistema activada, además de los ocho tamaños y el uso con teclado.

- El script cubre 11 rutas (incluidas 4 fichas por módulo), valida exactamente un H1 por ruta y exige noindex permanente para la demo ficticia. Para las demás páginas, GARCILOGA_EXPECT_INDEXABLE=1 sólo debe activarse tras autorización de publicación.
- También ejercita deep links ?etapa=solucion y ?area=soporte, navegación de pestañas por teclado con End y cierre del menú móvil mediante Escape.

## Auditoría automática opcional y errores de JavaScript

Esta herramienta registra excepciones JavaScript no capturadas de la página. Puede analizar accesibilidad con el paquete `@axe-core/playwright` instalado temporalmente **en un worktree aislado**, sin modificar `package.json` ni las dependencias del repositorio.

- Instalar sólo en QA: `npm i --no-save --no-package-lock playwright @axe-core/playwright`.
- Ejecutar con `GARCILOGA_RUN_AXE=1` además de `GARCILOGA_PREVIEW_BASE_URL=http://localhost:3000`.
- La auditoría inspecciona once rutas con Chromium y ancho de 375 px, evaluando WCAG 2.0 y 2.1 (A y AA).
- **Todas** las violaciones que axe asigne a las reglas WCAG A y AA activadas cuentan como fallos, independientemente de que su impacto sea minor, moderate, serious o critical. El reporte separa `audits` de `visited` para no contar cada auditoría como una visita duplicada.
- El reporte guarda identificadores de reglas, impacto y número de nodos afectados, sin copiar información personal ni contenidos de las páginas.

**Estado:** script ampliado; auditoría axe y navegación real todavía no ejecutadas. La ejecución sigue bloqueada hasta contar con un entorno local o preview autorizado.

## Medición opcional de rendimiento (no sustituye datos de campo)

Con `GARCILOGA_RUN_VITALS=1`, el script instala observadores PerformanceObserver antes de navegar y recoge una muestra ilustrativa de LCP, CLS y duración máxima de eventos observados en Chromium a 375 px. Los valores se guardan en `results.json` junto con ruta, motor y viewport. Si un navegador no soporta una métrica, el campo será `null`. **La duración máxima de eventos NO es INP real**; el informe marca `inpFieldData: not-measured`. Para validar INP, LCP y CLS reales de usuarios hacen falta RUM/Core Web Vitals y tráfico suficiente; nunca presentar estas muestras de laboratorio como valores de campo. Sin la variable, no se instala el observador ni se introduce la espera adicional.

La muestra de CLS sigue el cálculo por **ventanas de sesión**: máximo cinco segundos de duración y un máximo de un segundo entre desplazamientos elegibles; se excluyen movimientos inmediatamente posteriores a entradas del usuario. De todas maneras es una muestra de laboratorio y no un valor de campo certificado.

- Los service workers quedan deshabilitados mediante `serviceWorkers: "block"`; Playwright no intercepta de forma fiable los requests procesados por service workers, lo que invalidaría la prohibición de métodos HTTP de escritura.
- La prueba de interacción ahora verifica la decisión ficticia del módulo de soporte y la activación con teclado del enlace "Saltar al contenido". El filtro anuncia el resultado con un único `role="status"` en lugar de duplicar anuncios al marcar toda la lista como live region.

## Destino remoto seguro

Las pruebas locales usan `localhost` por defecto. Para una previsualización externa de Vercel deben cumplirse **las tres condiciones**: `GARCILOGA_ALLOW_EXTERNAL_QA=1`, URL `https://<nombre>.vercel.app` y `GARCILOGA_QA_APPROVED_HOST=<nombre>.vercel.app` idéntico al dominio de la URL. No se permiten dominios de producción personalizados ni destinos remotos arbitrarios. Usa únicamente una URL de preview que haya sido expresamente autorizada y verificada para la rama. El mecanismo no garantiza por sí mismo que una URL `.vercel.app` no apunte a producción; confirma entorno y commit antes de usarla.

## Ejecución en Windows PowerShell (worktree QA independiente)

En una terminal PowerShell situada en un checkout independiente **verificado** de esta rama:

```powershell
npm ci
node --test tests/public-experience.test.mjs
npm run typecheck
npm run build
# Inicia la aplicación local en otra terminal: npm run dev
$env:GARCILOGA_PREVIEW_BASE_URL = "http://localhost:3000"
$env:GARCILOGA_RUN_AXE = "1"
$env:GARCILOGA_RUN_VITALS = "1"
node 'app/(public)/garciloga/qa/browser-smoke.mjs'
```

Instala `playwright` y `@axe-core/playwright` sólo en el worktree QA, según las instrucciones anteriores; estos comandos no ejecutan despliegues. La auditoría incluye también reglas identificadas con `wcag22aa` (WCAG 2.2 AA) cuando el paquete axe instalado las implemente. El guion comprueba tanto una respuesta incorrecta como la correcta, además del reinicio del mensaje al cambiar de respuesta. El comando `npm run build` puede necesitar variables de entorno de QA que correspondan a ese entorno, nunca credenciales de producción.

## Comprobar compartir enlaces de demostración

En la demo y el recorrido aparece `Copiar enlace de esta vista`. El enlace se construye únicamente con el origen actual, la ruta pública correspondiente y `area`/`etapa` conocidos; no arrastra otros parámetros de la URL. Validar manualmente que el portapapeles funciona cuando el navegador permite escritura y que, al denegarse el permiso, aparece el enlace seleccionable como alternativa. La funcionalidad no transmite ni almacena información personal.

- El QA de interacciones utiliza un portapapeles **simulado exclusivamente dentro del navegador de pruebas** para comprobar el enlace `/garciloga/demo?area=soporte` y el campo manual cuando se deniega permiso. No escribe en el portapapeles real ni transmite datos fuera de la página.

- Con teclado, comprobar que los elementos nativos `<summary>` del menú móvil y las preguntas frecuentes tengan un indicador visible de foco, también con colores forzados de Windows.

## Compatibilidad con el historial del navegador

Cambiar el módulo de la demo o la etapa del recorrido añade un estado navegable a la URL local, sin solicitudes ni almacenamiento persistente. Los botones Atrás/Adelante restauran la vista ficticia elegida, restableciendo filtros, decisiones pendientes o perspectiva al estado inicial de esa vista. La herramienta Playwright verifica ambos sentidos de navegación para demo y recorrido, en una instancia QA real cuando esté disponible.

**Compatibilidad con Next.js App Router:** utilizar `window.history.pushState(null, "", url)` para que el router de Next.js incorpore y conserve su propio estado de navegación. No pasar manualmente `window.history.state` completo, que puede contener indicadores internos y omitir su mecanismo de sincronización. Validar con Playwright que Atrás/Adelante actualice tanto los parámetros de URL como la vista.

## Normalización de parámetros de enlaces profundos

Los parámetros `area` y `etapa` se validan contra los IDs ficticios previstos antes de asignarse a la clave de React. Los enlaces repetidos, desconocidos o malformados usan la primera vista ilustrativa; no dan acceso a recursos. Al cambiar de módulo/etapa, la URL se reconstruye sólo con el parámetro permitido y se descartan otros parámetros y fragmentos para impedir su propagación accidental en el historial. No se ejecutan solicitudes ni guardados por esta acción.

- El QA comprueba también que cambiar de módulo desde una URL con parámetros desconocidos y fragmentos extraños produzca una dirección canónica sin esos datos. Esta verificación evita conservar accidentalmente información ajena en enlaces profundos.

## Errores de recursos y de hidratación

El QA distingue excepciones de JavaScript (`pageerror`), errores de consola —incluida hidratación React/Next— y respuestas HTTP 4xx/5xx de recursos esenciales del mismo origen (scripts, hojas de estilo y fuentes). Los errores de consola se guardan como categorías `hydration` u `other`; **no** se archivan sus mensajes, URL completas, cuerpos de peticiones, credenciales ni datos personales. Los problemas de recursos se registran con `asset-http`, tipo y código de estado, sin URL. Estas señales sólo se corroborarán ejecutando realmente la prueba en QA.

## Continuidad del informe ante fallas de navegador

Si falla la creación del contexto o la configuración de un navegador, el error se añade al reporte con fase `browser-context` y el resto de motores todavía puede evaluarse. Un fallo durante el cierre se marca `browser-close`. Siempre se intenta escribir `results.json` al concluir el ciclo; estos errores no cuentan como aprobados. No se afirma que esta recuperación se haya probado contra un navegador real todavía.

## Redacción de errores en resultados de QA

Los errores de inicio de navegador, contexto, cierre, comprobaciones de ruta e interacciones se clasifican únicamente como `assertion`, `timeout`, `browser-closed` o `unexpected`. No se guardan mensajes, trazas, nombres arbitrarios de errores, cuerpos de respuesta ni credenciales. Los errores JS de `pageerror` también se categorizan, y los GET bloqueados a `/api/**` no registran la ruta específica (puede contener identificadores privados). El reporte sigue indicando fase, navegador, ancho y ruta **pública de prueba**. No tratar estas comprobaciones como pruebas reales ejecutadas hasta correr el script con el sitio QA.
