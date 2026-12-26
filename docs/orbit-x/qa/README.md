# Comprobación aislada del cliente Orbit X

`stages-dom.cjs` ejecuta componentes reales con ReactDOM y un DOM LinkeDOM. Comprueba selección, foco programático, Home/End, cambio de presentación, cambio de alcance del menú, almacenamiento bloqueado e hidratación SSR → cliente. Next Link y los iconos se sustituyen en `source-runtime.cjs`; no se invocan lectores, acciones ni servicios remotos.

No acredita layout, contraste, scroll medido, comportamiento nativo Enter/Espacio de summary, navegación Next, sesiones, RLS ni Android. `matchMedia`, `ResizeObserver`, almacenamiento y foco son simulados. Los eventos son sintéticos. La hidratación se prueba en este DOM, no en un navegador.

No añade dependencias al producto. Para repetir esta evidencia, disponer fuera del repositorio de los archivos externos indicados en `vendors.json` y del transformador Babel que exporta `babelParse`/`babelTransform` en Playwright (`lib/transform/babelBundle.js`). Configurar rutas absolutas:

```sh
ORBIT_QA_VENDOR_DIR=/ruta/a/vendors ORBIT_QA_BABEL=/ruta/a/playwright/lib/transform/babelBundle.js node docs/orbit-x/qa/stages-dom.cjs
```

Fuentes de prueba, fijadas para este aislamiento:

- `https://raw.githubusercontent.com/vercel/next.js/v16.1.0/packages/next/src/compiled/react/cjs/react.production.js` → `react.cjs`
- Mismo prefijo, `react/cjs/react-jsx-runtime.production.js` → `jsx.cjs`
- Mismo prefijo, `react-dom/cjs/react-dom.production.js` → `dom.cjs`
- Mismo prefijo, `react-dom/cjs/react-dom-server-legacy.node.production.js` → `server.cjs`
- Mismo prefijo, `react-dom/cjs/react-dom-client.production.js` → `client.cjs`
- Mismo prefijo, `scheduler/cjs/scheduler.production.js` → `scheduler.cjs`
- `https://raw.githubusercontent.com/WebReflection/linkedom/v0.18.12/worker.js` → `linkedom.mjs`

Conservar sus licencias. `vendors.json` registra hashes de los archivos utilizados. El aislamiento emplea el React compilado de Next v16.1.0; **no sustituye el build con las versiones del lockfile del producto** (package.json declara Next 16.4.2). El resultado se escribe en `docs/orbit-x/stages-dom.json`.

## Analítica empresarial

Con las mismas variables de entorno, `node docs/orbit-x/qa/bi-qa.cjs` repite las comprobaciones aisladas del panel BI, las exportaciones y el selector de indicadores. Utiliza el motor BI real con filas sintéticas de `tests/fixtures/orbit-bi-fixture.mjs`; las sesiones y el servicio que accede a Supabase están sustituidos. No hace peticiones de datos ni exportaciones remotas. Registra sus resultados en `bi-qa.json`. El test del servidor incluye rechazo de otro tenant, origen simulado, fechas distintas de las consultadas, perfil inactivo y rol no autorizado. No verifica RLS ni el servicio real de exportación.

## Panel de Equipos

`node docs/orbit-x/qa/team-hub-qa.cjs`, con las mismas variables de entorno, comprueba el panel de Equipos, el acceso móvil, el progreso propio, los controles existentes y su renovación al cambiar empresa/opciones. Los lectores de organización y tarjetas, el guard de sesión y fetch están sustituidos: ninguna activación de prueba llega al endpoint remoto. Incluye una respuesta tardía del contexto anterior y la revocación de opciones. Los resultados se guardan en `team-hub-qa.json`. No acredita el comportamiento nativo, RLS ni la APK.

## Inspector contextual Prisma

`node docs/orbit-x/qa/inspector-qa.cjs`, con las mismas variables, renderiza el inspector real y comprueba selección, navegación causal y limpieza al retirar la proyección. Usa DTO de recorrido sintéticos ya autorizados; no carga escenarios ni invoca servicios. Registra `inspector-qa.json`. Las métricas antes/después, la comparación visual por indicador y los efectos son ficticios de QA. No acredita sesiones, RLS, hidratación Next, layout nativo ni Android. La asociación canónica por decisión permanece sin fuente en el contrato actual y no se inventa.
