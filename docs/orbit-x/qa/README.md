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
