# Nara QA · Consola y botón único de revisión E2E (1 noviembre 2026)

**Ubicación:** `/internal/nara-qa` en Preview QA exclusivamente, visible solo al propietario autenticado. Nunca habilitar en producción.

## Contrato permanente de módulos
- Cada módulo ya catalogado (20) aparece de forma estable en la consola. La incorporación de nuevas páginas se detecta comparando el árbol del SHA de la Preview con la línea base de rutas; los archivos no previstos se marcan **NOT_COVERED**.
- El workflow de impacto en cada PR descubre también APIs, migraciones y cambios de código, incluso cuando no hay página nueva. Se mantiene el registro del catálogo y los contratos de módulo; un nuevo archivo no se convierte mágicamente en una prueba E2E.
- Para declarar un módulo **CERTIFIED** se requieren flujos reales con identidades QA, separación entre empresas, escenarios positivos/negativos, persistencia, limpieza, integraciones externas aplicables, SHA y deployment exactos, y revisión humana de evidencia. El ledger impide que contratos aislados se interpreten como certificación.
- Los nuevos módulos sin dueños o pruebas quedan en NOT_COVERED; no se permite prometer el 100% de la plataforma.

## Botón único
La consola también descubre páginas nuevas y APIs/migraciones agregadas desde la línea base; un resultado truncado o inaccesible debe marcarse como cobertura parcial, nunca aprobada.\n\nLa consola permite solicitar una ejecución del workflow `.github/workflows/nara-qa-master-browser.yml`. Incluye inventario de rutas, contratos de todos los módulos y Playwright autenticado en QA. El botón **solicita** la ejecución; no declara PASS ni autoriza despliegues.

**Configuración pendiente, solo rama QA Preview:** `GARCILOGA_QA_ONE_CLICK_ENABLED=1` y `GARCILOGA_QA_DISPATCH_TOKEN` (token GitHub fine-grained para el repositorio Garciloga/codezero, permisos Actions: Read and write y Contents: Read (inventario), preferiblemente identidad de automatización, con rotación y almacenamiento cifrado). Sin variables, botón deshabilitado. No compartir valores en chat, Git ni Notion. GitHub exige que el workflow despachable exista en la rama por defecto, por lo que mientras PR #385 siga en borrador su ejecución por API puede fallar. También necesita GitHub Actions operativo, secretos QA y la Preview del SHA real.

**Alcance E2E actual:** la suite autenticada automatizada cubre principalmente acceso, roles, aislamiento y cierre de sesión; el resto tiene contratos/planes y queda explícitamente sin certificación integral. No ejecutar mutaciones sobre Stripe Live, facturas reales, clientes reales ni base de producción. Las suites stateful de cada módulo deben implementarse bajo QA antes de etiquetarlo CERTIFIED.

## Puerta de salida
1. Ejecutar en QA con datos ficticios por módulo; guardar PASS/FAIL/BLOCKED, logs saneados y teardown.
2. Si falta integración, sesión, runner, dispositivo real o comprobación de seguridad: **BLOCKED**, no autorización.
3. Revisar evidencia de cada módulo en el mismo commit y aprobar explícitamente la promoción.
4. Desplegar la versión aprobada por el flujo habitual, con respaldo y rollback.
5. En producción hacer solo humo seguro y no destructivo, con SHA/version comprobados, sin ejecutar pruebas de escritura sobre cuentas reales.

El objetivo futuro es que un único clic ejecute **todos los E2E existentes** y que los faltantes queden visibles para completar la cobertura, no cambiar su estado artificialmente.
