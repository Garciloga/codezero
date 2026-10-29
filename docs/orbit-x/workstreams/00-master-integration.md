# Garciloga · Orbit X — Integración maestra de cuatro frentes

**Fecha:** 28/10/2026 · **Repositorio:** `Garciloga/codezero` · **PR maestro:** #284 (DRAFT)
**SHA común de separación:** `22ba9176203ed9fb70023a228a993e559875f3e1`

## Ramas y propiedad de archivos

| Frente | Rama | Responsabilidad |
| --- | --- | --- |
| Maestro | `feat/orbit-x-integral-20261028` | Analytics, BI, CSV/Excel, regresiones de datos e integración |
| Diseño | `feat/orbit-x-f1-design-system` | Tokens, tipografía, CSS histórico y Design System |
| Prisma | `feat/orbit-x-f2-prisma-experience` | Árbol, inspector y experiencia Detroid/Prisma |
| Móvil | `feat/orbit-x-f3-mobile-android` | Navegación y viewport móvil, WebView, Android |

Las tres ramas secundarias deben nacer del SHA común registrado. Cada una abre un PR **DRAFT hacia la rama maestra**, no hacia `main`; ninguna debe editar directamente la rama maestra. Los cambios en estilos compartidos, shell, navegación, API de reportes o contratos de datos requieren conciliación explícita.

**No convertir campos privados del árbol de Prisma en datos certificados de Analytics.** Los informes personales continúan limitados al actor autenticado; la segmentación corporativa por equipo permanece bloqueada hasta disponer de una fuente autorizada con defensas anti-inferencia. No alterar `main`, producción, Stripe, Supabase remoto ni publicar APK.

## Preflight de integración sin GitHub Actions

En un checkout Git local que tenga acceso a las cuatro ramas:

```bash
git fetch origin
node scripts/orbit-x-workstream-preflight.mjs --base 22ba9176203ed9fb70023a228a993e559875f3e1
node scripts/orbit-x-workstream-preflight.mjs --base 22ba9176203ed9fb70023a228a993e559875f3e1 --json
```

El preflight es **solo lectura**; exige las referencias `origin/*` obtenidas por `git fetch` (sin aceptar ramas locales sin publicar), fija el SHA de cada lectura, compara cada rama por separado con la misma base, conserva nombres originales y nuevos en renombres/copias, y detecta archivos modificados por dos o más frentes. No crea commits, no fusiona, no ejecuta pipelines ni consulta servicios externos.

- **FILE_DISJOINT (exit 0):** las cuatro ramas están accesibles, descienden de la base y no modifican archivos idénticos. **No es un PASS de compilación o aceptación**; solo significa que la integración puede pasar a revisión funcional.
- **CONFLICT (exit 1):** hay al menos un archivo modificado por varios frentes; exige revisión manual antes de reconciliar.
- **BLOCKED (exit 2):** faltan ramas, hay ramas divergentes o no se dispone del SHA base. Nunca se interpreta como ausencia de conflictos.

## Orden de integración futuro (no autorizado por esta nota)

1. Leer evidencia de cada PR y capturar SHA exacto; comprobar que ningún frente tocó producción, permisos o migraciones.
2. Ejecutar el preflight y revisar también dependencias funcionales entre archivos que no se solapan.
3. Resolver conflictos en una rama temporal de integración y ejecutar pruebas dirigidas.
4. Verificar compilación Next/TypeScript, traducciones, CI, seguridad y rutas con usuarios reales autorizados; registrar PASS/FAIL/BLOCKED.
5. Integrar únicamente cuando exista autorización explícita para hacerlo. El PR #284 sigue DRAFT y **no se fusiona ni se despliega desde este frente**.

## Continuidad de Analytics y reportes

- Los archivos Excel (.xlsx) y CSV comparten ahora la misma proyección de datos; una fila propia inexistente o una fuente incompleta devuelve 503, no un archivo aparentemente válido.
- Los rótulos de ambas exportaciones se traducen mediante el idioma de la sesión (`localeContext`/`translationForLocale`). Los datos del usuario —incluidos nombres de competencias— quedan intactos.
- Las pruebas nuevas comprueban JSON de errores localizados, equivalencia CSV/Excel, encabezados y no filtración de propiedades privadas. Ver `tests/orbit-x-personal-report-i18n.test.mjs` y `tests/orbit-x-personal-xlsx.test.mjs`.

**Validación realizada aquí:** las funciones de detección de archivos y colisiones pasaron 10/10 escenarios JS aislados; las filas reales del reporte superaron una revisión funcional con los tres idiomas y ausencia de evidencia. **No equivale** a ejecutar las suites Node de checkout, CI, seguridad, Next, Android o una integración de las cuatro ramas.

**Métrica conservadora:** 29 implementados, 6 parciales y 3 pendientes: **76,3%, +0,0 puntos**. OX-33 sigue parcial por informes autorizados de equipos.

## Corte de ramas verificadas (SHA fijados)

Al corte del 28/10/2026, GitHub devolvió los siguientes PR abiertos como borradores y comparables con el SHA común anterior:

| Frente | PR | SHA observado | Commits adicionales respecto a la base | Archivos distintos |
| --- | --- | --- | ---: | ---: |
| Maestro | #284 | `ac39270b6a4b81420ecfc5f4af5afd8ad6d119e8` | 17 | 14 |
| Diseño | #285 | `7ae1f7ed78a8ff9b8080d69455cf36c4d1ce0f27` | 4 | 5 |
| Prisma | #286 | `b517ac51256af4231dfc345dad9154968e10c916` | 5 | 10 |
| Móvil | #287 | `bf04f2147476e7efcba043e9f59642c12b4fcc42` | 21 | 12 |

Resultado para **exactamente esos cuatro SHA**: cero archivos en común cambiados desde el SHA base y ninguna divergencia ancestral. **No se realizaron fusiones.** Los agentes pueden continuar haciendo commits; ese resultado caduca al cambiar cualquier SHA y debe volver a comprobarse inmediatamente antes de una integración. No acredita pruebas de regresión, compilación, permisos, traducciones, Android ni funcionamiento visual conjunto.

## Alertas semánticas entre archivos (sin bloqueo automático)

`scripts/orbit-x-workstream-preflight.mjs` devuelve `FILE_DISJOINT` cuando no hay archivos compartidos y, por separado, incluye `warnings` sobre integraciones funcionales que **no pueden deducirse de nombres de archivo**.

- `CSS_CASCADE_REVIEW`: Design System y CSS de viewport/áreas seguras en móvil deben revisarse juntos en claro y oscuro.
- `ANALYTICS_NAVIGATION_SMOKE`: sidebar, pestañas, filtros y descargas CSV/Excel deben comprobarse en el nuevo shell móvil.
- `PRISMA_MOBILE_INTERACTION`: probar minimapa, zoom, inspector, teclado y áreas seguras en navegador móvil y WebView Android.

Estos tres avisos fueron identificados en la comparación de las ramas disponibles; **son escenarios de prueba pendientes, no errores constatados**. Los SHA exactos, archivos y resultado sin conflictos directos se guardaron en `docs/orbit-x/workstreams/integration-snapshot-20261028.json`.

La prueba `tests/orbit-x-workstream-preflight.test.mjs` contiene un repositorio Git temporal totalmente local: verifica selección del `origin/` actualizado frente a rama local vieja, detección de solapamientos, rechazo de ramas ausentes y que la lectura no modifique refs. Estas pruebas están escritas, pero **no se han ejecutado aquí como suite Node**.

## Comprobación de dependencias (sin fusionar ramas)

El verificador de archivos compartidos no detecta una importación rota si una rama usa un componente o un módulo que otra rama todavía no aporta. El comando nuevo recorre las referencias Git fijadas, construye la **unión virtual de rutas de archivos**, abre los archivos TypeScript/JavaScript modificados con `git show SHA:ruta` y extrae importaciones literales mediante el parser AST de TypeScript.

```bash
git fetch origin
node scripts/orbit-x-workstream-preflight.mjs --base 22ba9176203ed9fb70023a228a993e559875f3e1 --json
node scripts/orbit-x-crossfront-imports.mjs --base 22ba9176203ed9fb70023a228a993e559875f3e1 --json
node --test tests/orbit-x-workstream-preflight.test.mjs tests/orbit-x-crossfront-imports.test.mjs
```

- `IMPORTS_RESOLVED` (exit 0): todas las importaciones **relativas y literales de TypeScript/JavaScript y @import de CSS** inspeccionadas apuntan a una ruta presente en la unión virtual; no certifica módulos dinámicos calculados, dependencias externas, compilación, CSS, RLS ni funcionamiento visual.
- `MISSING_IMPORTS` (exit 1): hay al menos una dependencia relativa inexistente y se informa el archivo/importación.
- `BLOCKED` (exit 2): existe conflicto, faltan ramas, las ramas divergen o no puede leerse la base.
- No ejecuta GitHub Actions, no altera refs ni directorio de trabajo, no realiza merges ni despliegues. Es necesario un checkout Git que contenga las cuatro referencias remotas y dependencias locales instaladas.
- Las cuatro ramas tienen PR DRAFT independientes; el maestro no debe extraer conclusiones de los SHA anteriores cuando cualquiera de ellas avance.

Los chequeos de código y la compilación real con las cuatro ramas reunidas siguen pendientes: la prueba de importaciones es una **barrera previa**, no el certificado final.

## Protección de exportaciones BI

`lib/business-intelligence/http-export.mjs` ahora acepta únicamente `from`, `to`, `mode`, `segment`, `scope` y `format`. Se rechazan `user_id`, `organization_id`, `team`, `lang` y cualquier parámetro extraño **antes de llamar al lector** con HTTP 400 `INVALID_QUERY`. Se mantiene HTTP 400 `AMBIGUOUS_QUERY` para filtros admitidos repetidos. La identidad y pertenencia organizacional siguen derivándose exclusivamente de `companyContext`, nunca de parámetros del cliente.

Se añadieron casos a `tests/business-intelligence-http.test.mjs`. Diez escenarios de esa lógica de entrada, evaluados de forma aislada directamente desde el código remoto, produjeron el resultado esperado. **No equivale a ejecutar la suite Node completa**, el build ni las comprobaciones de permisos RLS.

## Endurecimiento del gate y fallos previos al runner

- El gate de cuatro ramas **no admite una rama local como sustituto de la referencia remota**. Debe existir `refs/remotes/origin/<rama>`; si falta, responde `BLOCKED`. Un conflicto detectado no oculta la ausencia de otra rama. Prueba añadida para ambas condiciones.
- La unión virtual elimina la **ruta anterior de los renombres**, pero la conserva para las copias. Esto evita dar por válidas importaciones de archivos que desaparecieron al combinar los frentes. La prueba crea un repositorio Git temporal con cuatro ramas, renombra un módulo en Diseño y exige que el import del maestro quede marcado `MISSING_IMPORTS`.
- Los archivos CSS modificados se inspeccionan para detectar `@import` relativos locales; se omiten los enlaces externos y los ejemplos en comentarios. Esta validación de rutas **no sustituye** una revisión visual de la cascada CSS entre Diseño y Móvil.
- Los seis trabajos de GitHub CI, Security y certificación analizados en el corte `24ffba12d8f7174d33372ec84371568f925e4834` terminaron sin runner asignado y con cero pasos. El check independiente de GitGuardian fue satisfactorio. Evidencia, implicaciones y comprobaciones de solo lectura en `docs/orbit-x/qa/ACTIONS-NO-RUNNER-20261028.md`. **No es un PASS de CI/Security/Release ni autoriza despliegues.**


## Escaneo de consumidores heredados

Una revisión adicional detectó que examinar solo archivos cambiados **no descubre un import roto en un archivo del SHA base que nadie editó**. Por ejemplo, si Diseño renombra `src/original.ts` y el maestro conserva `src/consumer.ts` sin cambios, el consumidor puede fallar al construir la aplicación aunque la comparación de archivos siga indicando `FILE_DISJOINT`.

El gate `scripts/orbit-x-crossfront-imports.mjs` ahora:

1. Registra las rutas eliminadas o antiguas de renombres entre los cuatro frentes (y excluye las que siguen existiendo en la unión virtual).
2. Forma una búsqueda conservadora de nombres de módulos eliminados, incluida la convención `index.ts` → nombre del directorio.
3. Consulta con `git grep -l -F` los **consumidores candidatos de la base** que no figuran entre los archivos modificados.
4. Analiza también sus importaciones con AST/CSS y bloquea las referencias rotas. Distingue `git grep` sin coincidencias de un error real de Git; no interpreta errores de lectura como éxito.
5. Reporta por separado `baselineImportersChecked` y `deletedPathsChecked` para evitar confundir el alcance de la prueba con una compilación.

La prueba `tests/orbit-x-crossfront-imports.test.mjs` contiene un repositorio temporal de **cuatro ramas**, donde un consumidor original permanece sin cambios y otro frente renombra su dependencia; exige `MISSING_IMPORTS` con `front: baseline`.

**Validaciones realizadas en esta conversación:** 6/6 escenarios aislados de la función real `removedImportNeedles`; tres comportamientos de `baselineImporters` verificados con un `spawnSync` simulado (coincidencias, sin coincidencias y error de Git). También se verificó con Git local el formato de salida SHA:ruta y el estado `R100` de un renombre. La prueba completa del repositorio de Garciloga, la prueba Node del fixture y el build Next **aún no se ejecutaron**.

**Límites vigentes:** solo rutas literales relativas (TypeScript/JavaScript/CSS) y búsqueda de consumidores base por nombre. Los aliases, imports dinámicos calculados, imports no relativos, contratos de tipos, CSS real y RLS requieren validaciones adicionales. Los PR #285–#287 siguen independientes y en borrador.


## Ramas sincronizadas después de la base inicial

**Problema identificado en el corte del 28/10/2026:** Diseño (PR #285) incorporó parte de los commits del maestro #284. El comparador anterior inspeccionaba todas las ramas desde el SHA de lanzamiento `22ba9176203ed9fb70023a228a993e559875f3e1`, contando archivos heredados de Diseño como si fueran cambios independientes, y generaba falsos conflictos.

**Corrección aplicada:**

- `scripts/orbit-x-workstream-preflight.mjs` calcula con `git merge-base --all` el **ancestro común más reciente de cada pareja de ramas**, fijadas a SHA, y compara únicamente los cambios independientes desde ese ancestro. Un merge-base ausente o ambiguo bloquea; si otra rama falta, el estado continúa `BLOCKED` aunque también se puedan mostrar los conflictos de las ramas disponibles.
- `scripts/orbit-x-crossfront-imports.mjs` sigue el mismo principio al calcular los cambios propios de cada frente respecto del maestro, evitando inspeccionar como propios archivos ya heredados. Mantiene el examen de consumidores de la base que dependan de archivos eliminados.
- `tests/orbit-x-workstream-preflight.test.mjs` incluye un repositorio Git temporal donde Diseño hereda un archivo del maestro y luego añade CSS propio, mientras el maestro sigue avanzando. Se exige `FILE_DISJOINT` y se comprueba el SHA real del ancestro más reciente.
- El corte congelado con seis comparaciones por parejas es `docs/orbit-x/workstreams/integration-pairwise-20261028.json`: **cero nombres de archivo modificados independientemente por ambos lados en las seis parejas**. Incluye las referencias SHA de ese instante. Cualquier commit posterior exige nueva comparación.

**Límites:** el estado `FILE_DISJOINT` solo elimina conflictos de rutas conocidos; no certifica semántica, compilación, RLS, CSS, Android, ni ejecución de pruebas. Ningún PR se ha fusionado en este análisis. La integración debe continuar en una rama de revisión aislada solo con autorización y pruebas suficientes.

## Entrega de Analytics de esta continuación

Se añadió la comparativa de organización completa en `Analytics → Tendencias` basada en `OrbitBusinessView` (cuatro indicadores agregados y dos ventanas UTC comparables). Evidencia en `docs/orbit-x/ORG-COMPARISON-20261028.md`. OX-44 cambia de `missing` a `partial`; falta autorización anti-inferencia para equipos. Conteo: **29 implementados, 7 parciales y 2 pendientes (76,3%)**.


## Analytics empresarial: tarjetas móviles y mapa diario agregado

Se amplió la sección `Analytics → Tendencias` del maestro, **sin cambiar los permisos**, para ofrecer:

- **Comparativa en tarjetas móviles:** la misma proyección `organizationComparisonRows(data)` alimenta una tabla de seis columnas en PC y cuatro tarjetas equivalentes en móvil (hasta 640 px). Ambas contienen las mismas medidas, estados y cobertura; la tabla se conserva al imprimir. Archivos: `app/components/orbit-business-comparison.tsx`, `app/components/orbit-surface.module.css`, `tests/orbit-x-business-comparison.test.mjs`.
- **Mapa de calor diario de toda la organización:** `organizationActivityHeatmap(data)` transforma la serie `activity_events` ya disponible en el BI en vivo y autorizada al nivel de la organización en celdas de cinco niveles (0–4) o `null` si falta observación. No publica valores absolutos, identidades ni segmentación. Componente, estilos y cinco pruebas nuevas en `lib/orbit-business-heatmap.ts`, `app/components/orbit-business-heatmap.tsx`, `app/components/orbit-surface.module.css`, `tests/orbit-x-business-heatmap.test.mjs`. Traducciones EN/PT/FR completas.
- La regla de privacidad es innegociable: **NO** extender el mapa a equipos, grupos pequeños, usuarios, posiciones o decisiones sin una fuente agregada con comprobaciones RLS y protección frente a inferencias/diferencias. Esta nueva superficie es únicamente el agregado organizacional que ya estaba habilitado para el trend chart. No afirma anonimato.

**Pruebas de revisión:** 11/11 contratos estáticos de vista móvil; 10/10 controles aislados del mapa; 11/11 del cableado/CSS/idiomas; 9/9 comprobaciones de integración aislada `generateReport → orbitBusinessView → organizationActivityHeatmap` usando las funciones obtenidas de GitHub. **No** se ha ejecutado el build Next, la batería de Node, los escenarios E2E reales ni Android WebView.

**Catálogo actualizado:** OX-30 pasa de `missing` a `partial`; quedan pendientes la visualización segura por grupos y certificación. Total **29 implementados, 8 parciales, 1 faltante** = **76,3% de entregables completos (+0,0 pp)**.


## OX-06 · Primer cierre parcial del CSS histórico en Frente 1

Frente Diseño (PR #285, rama `feat/orbit-x-f1-design-system`) realizó una consolidación **real, conservadora y no fusionada**:

- Eliminó dos declaraciones antiguas de `border-radius` en `app/executive-structure-20261022.css` para los mismos selectores `.gx-kpi` y `.gx-mission`, previamente sobrescritos en `executive-refinement.css` y capas posteriores.
- Actualizó `scripts/orbit-x-style-audit.mjs` para mostrar `repeatedValueCandidates` y `repeatedValueHotspots` de idéntico selector, propiedad, contexto, valor e importancia en archivos distintos; no elimina CSS automáticamente.
- Agregó dos tests de regresión a `tests/orbit-x-design-system.test.mjs`: orden de cascada, efectos posteriores preservados, logotipo intacto, clasificación de repetidos y prioridad `!important`.
- Evidencia aislada: **8 hojas CSS reales / 608 declaraciones**, **5 colisiones diferentes pendientes** y **1 repetición de valor**; validación de funciones/hojas: **9/9 verificaciones**, y ejecución aislada de las dos nuevas pruebas con las funciones reales: **2/2 PASS**. Los demás CSS no se declararon limpios.
- Las colisiones restantes incluyen identidad del logotipo y colores de selección/acento; son dependientes de tema y no se tocan sin revisar estilos calculados reales en claro, oscuro, paletas personalizadas y WebView.

Por eso el catálogo `docs/orbit-x/implementation-progress.json` modifica **OX-06: missing → partial**, referenciando explícitamente el PR #285 y sus archivos en **otra rama**, sin afirmar que sus commits se hayan incorporado al PR maestro. El total es **29 completos, 9 parciales y 0 completamente ausentes**, con **76,3 % (+0,0 puntos)** de implementación completa. Esta métrica sigue sin certificar un merge, build, navegador, Android o GitHub Actions; no se autoriza producción.


## OX-06 · F1 active nav token and CSS partial reconciliation

F1 PR #285 continúa su consolidación de estilos históricos, **sin fusionarse ni desplegarse**. El CSS del enlace activo de navegación lateral tenía un `color:#fff` en `executive-structure-20261022.css`, cargado después de `custom-appearance.css`, con idéntico selector y prioridad. En pantallas móviles podía anular `--vivo-selected-text`. Se quitó **solo** el color fijo tardío; fondo y marcador lateral permanecen. `custom-appearance.css` conserva el valor semántico `var(--vivo-selected-text,var(--vivo-sidebar-text,#fff))`; escritorio mantiene su regla posterior Unified. Logotipo intacto.

Un smoke reproducible `scripts/orbit-x-browser-active-nav-check.mjs` compara CSS computado en **375/1280 px y claro/oscuro/paleta personalizada**, sin backend ni red. El smoke **no ha sido ejecutado**; su contrato fue verificado aisladamente junto con la prueba de cascada **2/2 PASS**. El auditor del frente Diseño inspeccionó **ocho hojas con 604 declaraciones**: de dos colisiones de valores anteriores quedó **una**, relativa a la fuente histórica del logotipo protegida, más una coincidencia exacta entre hojas. Es una muestra, no auditoría total.

La fuente de estos cambios es PR #285: **no** se han copiado CSS o tests al maestro #284. OX-06 **continúa partial**, como el resto de entregables incompletos, hasta ejecutar CI/build y QA calculado sobre el checkout íntegro. El catálogo maestro conserva **29 implementados, 9 parciales, 0 missing = 76,3% (+0,0 pp completos)**.
