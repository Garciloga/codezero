# Continuación de rendimiento — 11 de noviembre de 2026

Continuación posterior y avance vigente: [PERFORMANCE-20261111-SERVER-PAGES.md](PERFORMANCE-20261111-SERVER-PAGES.md).

Rama: `perf/navigation-search-index`; PR de entrega: [#686](https://github.com/Garciloga/codezero/pull/686). Base vigente comprobada: `main` `08ea763`. La rama sigue siendo independiente de las migraciones de #677. Esta continuación no cambia estilos, planes, pagos, RLS ni permisos; tampoco agrega dependencias o servicios.

## Bloque 5 — Saldos de Time Off

Commit: `dc10972`. Archivo funcional: `app/api/v1/leave/balance/route.ts`. Pruebas: `tests/leave-balance-query-performance.test.mjs` y `tests/helpers/leave-balance-fixture.mjs`.

La consulta de `leave_bucket_balances` excluye en Postgres las bolsas cuya fecha de vencimiento es anterior al día de la empresa. Se conserva el filtro defensivo anterior en JavaScript, la proyección de columnas, el contrato de respuesta, la suma/redondeo, la fecha local, los filtros tenant/empleado/política y el límite contractual para usuarios no administradores. No hay migración ni índice nuevo.

Validación local: handler real, constructor de consultas real de Supabase y vista SQL real extraída de la migración del repositorio, ejecutada en PGlite sobre tablas mínimas. Transporte HTTP, autenticación y contexto del empleado simulados. Tres casos comprueban bolsas sin vencimiento, vencimiento hoy/futuro, vencidas, anteriores al contrato y aún no efectivas; exclusión de otra empresa/persona; consulta administrativa; acceso denegado; fallo de empleo; resultado vacío y error de base de datos. Estas pruebas no certifican RLS productivo.

Medición reproducible: `node tests/leave-balance-query-performance.test.mjs`. Fixture de 240 bolsas vencidas y 12 vigentes del empleado: filas transferidas Supabase→servidor **252→12**; JSON de esas filas **54.093→2.493 bytes**. Saldo final **14,814** en ambos casos. No es el payload servidor→navegador, que ya excluía las vencidas, ni una medición de latencia SQL/INP/LCP. No se midió un plan de consulta productivo.

Estado: implementado, con pruebas locales y build conjunto PASS; preparado para actualizar #686. Riesgos pendientes: comportamiento sobre volumen real y plan del optimizador en producción. Rollback: revertir el commit; no hay datos ni SQL que restaurar.

## Bloque 6 — Ayuda y Nara desactivada

Commit: `2e88691`. Archivo funcional: `app/help/page.tsx`. Prueba: `tests/help-page-performance.test.mjs`. El helper local `tests/helpers/load-typescript.mjs` ahora transpila TSX con el runtime JSX de React y el nombre de archivo real; no cambia la aplicación ni instala librerías de prueba.

Con la bandera existente de Nara desactivada se evita la consulta privada de estados de tickets y la preparación de FAQ aprobadas que no se renderizan. Con búsqueda vacía se evita traducir/normalizar cada FAQ solo para evaluar un filtro que siempre devuelve todos los elementos. Se conserva el catálogo, su orden, enlaces, formularios, idiomas y búsqueda traducida. Cuando Nara está habilitada, la consulta conserva exactamente `id,status`, `user_id`, orden y máximo de tres; no se usa cliente administrativo.

Tres pruebas de render de la página real con módulos/contexto simulados: Nara desactivada; Nara habilitada con respuesta y fallo de tickets; usuario anónimo y búsqueda por traducción. PASS. Fixture de 100 FAQ: consultas de tickets no utilizadas **1→0**; llamadas de traducción de la fase de filtrado con búsqueda vacía **300→0**. Esta cuenta excluye la traducción posterior del árbol renderizado y no afirma cero trabajo de traducción en toda la página.

Reproducción: `node tests/help-page-performance.test.mjs`. Estado: implementado/verificado localmente y preparado para #686. Riesgos: no se midió latencia de la página ni Web Vitals. Rollback: revertir el commit; no afecta datos ni flags de producción.

## Bloque 7 — Acciones críticas de Nara

Commit: `01c13ee`. Archivo funcional: `app/components/nara-publications-desk.tsx`. Prueba: `tests/nara-publications-first-action.test.mjs`.

El estado `working` se confirma en el siguiente render: dos invocaciones del mismo handler antes de ese render podían enviar dos POST. Se añade una referencia booleana por componente que se reclama después de las validaciones/confirmaciones y antes de iniciar la petición. Se libera en `finally`, incluyendo errores. Se conservan la confirmación del usuario, huella, revisión, estado, fecha, cuenta, proveedor y canal esperados, además del refresco y feedback existente. No se modifica la API de publicación ni se ejecuta una publicación externa.

La prueba de regresión ejecuta el componente y sus cierres de eventos reales con hooks/HTTP simulados: antes del arreglo fallaron los tres casos, incluido **2 POST** para doble activación; después pasan con **1 POST**. También pasan reintento tras 409 y rechazo/aceptación de confirmación. El test no usa navegador, hidratación real, Android físico ni E2E.

Reproducción: `node tests/nara-publications-first-action.test.mjs`. Estado: implementado/verificado localmente y preparado para #686. Riesgos: el guard es por instancia; la autorización e integridad entre pestañas siguen siendo responsabilidad del servidor y se conservan. No se afirma entrega exactamente una vez frente a fallos de red. Rollback: revertir el commit, sin restauración de datos.

## Bloque 8 — N+1 en las preferencias móviles de Perfil

Commit: `50903da`. Archivos: `app/profile/page.tsx`, `lib/company-mobile-experience.ts`, `tests/company-mobile-experience-batch.test.mjs` y actualización de la regresión estática `tests/company-mobile-experience.test.mjs`.

Perfil ejecutaba una lectura por cada empresa administrada. Ahora agrupa únicamente los IDs derivados del mismo listado autorizado, usando el mismo cliente de sesión y su RLS. Proyecta solo ID y modo. Un único ID conserva la función anterior. IDs duplicados se deduplican e inválidos conservan Classic sin consulta. No se cambian formularios, valores persistidos, derechos ni preferencias.

Los lotes tienen hasta 100 IDs. Se solicita conteo exacto y se pagina por filas realmente recibidas, evitando omisiones si el Data API tiene un máximo inferior. El conteo añade trabajo interno de base de datos; no se afirma menor latencia SQL. Se conserva Classic ante ausencia/error y no hay caché entre solicitudes; un fallo de página descarta el resultado parcial del lote para mantener el fallback conservador.

Cuatro casos con Supabase real y transporte simulado: paridad con el lector anterior, IDs duplicados/inválidos/vacíos, caso de un solo ID, filas ausentes, fallo parcial, ausencia de caché y 205 empresas con cap simulado de dos filas. PASS; también pasan las regresiones de modo móvil y Workforce. Fixture de 20 empresas: **20→1 peticiones HTTP**, resultados idénticos por empresa. No es una medición de tiempo de navegación ni de RLS real.

Reproducción: `node tests/company-mobile-experience-batch.test.mjs`. Estado: pruebas locales y build final PASS; preparado para actualizar #686. Riesgos: comportamiento en red real y coste del conteo exacto; las listas masivas se procesan por lotes acotados. Rollback: revertir el commit; no afecta datos ni esquema.

## Dependencias existentes de #677, comprobadas sin datos de negocio

Se revisaron el PR y su árbol completo sin copiar ni repetir su implementación. La lectura del historial/catálogos de producción confirmó:

- Instaladas las dos migraciones de permisos Workforce `20261109230214` y `20261109230226`.
- Ausentes las cuatro migraciones Harkat `20261111101237`, `20261111101245`, `20261111101252` y `20261111101301`.
- Ausentes las cinco funciones Harkat que estas crean: `crm_search_fold`, `crm_account_page`, `crm_workspace_overview`, `crm_company_deals`, `crm_company_page`.

En QA se confirmaron las cuatro migraciones y las cinco funciones, todas invoker, sin EXECUTE para anon/authenticated y con EXECUTE para service_role. Esto verifica presencia y metadatos, no identidad de todos los cuerpos SQL ni comportamiento funcional productivo.

Las migraciones incluyen índices ordinarios que requieren revisar bloqueo/espacio antes de aplicarlos. La aplicación de #677 depende de las RPC; no debe publicarse ese código antes del esquema. La reversión debe retirar primero el código dependiente y solo después considerar retirar funciones/índices. No se ejecutó DDL, escritura, función de negocio ni lectura de filas personales. No se aplicaron migraciones ni se fusionó #677.

La protección de Clock In/Out de #677 está acoplada a identificación del actor, cola offline y rutas de captura. No se extrae parcialmente de ese conjunto sin comprobar el contrato de clientes pendientes; su revisión/integración continúa pendiente. Los tres bloques nuevos no dependen de ese conjunto.

## Validación conjunta y entrega

- PASS: 14 archivos de pruebas focalizadas con concurrencia dos: saldos, render de Ayuda, acciones de Nara, estados/consentimiento/cancelación, permisos de Workforce, contratos y regresiones de búsqueda/contexto. Se ejecutaron directamente con Node; no se disparó un script agregado con navegador.
- PASS: prueba de saldos repetida después de añadir explícitamente el caso vacío.
- PASS: Semgrep 1.179.0 con las mismas seis reglas, `--strict --error`, sobre los tres archivos funcionales nuevos: cero hallazgos/errores.
- PASS: Semgrep estricto final completo sobre app/lib: 2.281 archivos, cero hallazgos y cero errores, salida 0; incluye los cambios de Perfil.
- PASS: escaneo focalizado final de los 32 archivos del PR, con exclusión de placeholders y allowlist existentes sin modificarlas: cero alertas pendientes.
- PASS: `git diff --check`. No se cambiaron package.json, lockfile, workflow de seguridad ni scanner.
- PASS: build completo de los bloques 5–7 y segundo build final incluyendo Perfil; ambos completaron compilación, tipos y 315/315 páginas estáticas, salida 0. Usan heap local 6 GB, dos workers y los placeholders ya usados por CI, con `npm exec --ignore-scripts -- next build`. No se modificaron archivos funcionales durante el build final. La duración de estos builds en el ejecutor compartido no mide rendimiento del producto.
- Scanner original de `main` terminado en copia aislada: FAIL con 4.277 alertas. Scanner global actual de la rama: FAIL con 4.280. La comparación por archivo y detector identifica únicamente tres alertas añadidas en artefactos generados e ignorados por Git: `lib/localization/sections/en-public.json`, `fr-public.json` y `pt-public.json`, tipo Secret Keyword. No hay alertas añadidas en los archivos fuente del PR ni alertas retiradas por esa comparación. No son credenciales confirmadas y el conjunto global sigue sin clasificarse; no se convierte en PASS, no se modifica la allowlist y no se excluyen los catálogos del scanner.
- CI remoto anterior de #686 sigue FAIL sin pasos; el log de seguridad continúa devolviendo `404 BlobNotFound`. No se atribuye una causa sin evidencia y no se relanzan jobs ni se modifica facturación.
- E2E y Playwright: NO EJECUTADOS; fuera del alcance. No hay cuentas nuevas, secretos solicitados, publicaciones externas ni servicios contratados.

No se integra ni despliega una validación crítica pendiente como si estuviera aprobada. La compilación y validación local focalizada pasan; el CI remoto y el scanner global conservan los límites descritos. La rama se publica en #686 como borrador; no está integrada en main ni desplegada en producción.

## Avance trazable

Se conserva el inventario anterior de 20 unidades. Se añaden cuatro defectos concretos encontrados en esta auditoría: unidad 21 (filtro de bolsas vencidas), 22 (trabajo no utilizado de Ayuda), 23 (doble activación de Nara) y 24 (N+1 de preferencias de Perfil). El denominador pasa de 20 a 24 explícitamente; no se cuentan E2E.

Las cuatro unidades iniciales están terminadas localmente. La unidad 5, revisión de dependencias de #677, queda terminada mediante la comprobación anterior; su integración permanece bloqueada por el esquema y corresponde a la unidad 20. Las unidades 21–24 tienen código, pruebas y build final PASS; quedan terminadas localmente. Las auditorías generales de empleados/contratos, Time Off y Nara siguen en curso: estos arreglos no equivalen a completar esos módulos.

**Avance de desarrollo confirmado: 9/24 = 37,5%.** No es un porcentaje de madurez ni de despliegue productivo. INP, LCP y CLS no se midieron en esta continuación; los objetivos no se dan por alcanzados.
