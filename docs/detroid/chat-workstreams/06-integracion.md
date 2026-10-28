## Cierre local sin GitHub Actions · 28/oct/2026

3231 pruebas PASS; 42 controles locales reconciliados PASS, con procedencia 0acf9b95/8344868b. Tipos, build, seguridad, SQL, dump/restore y navegadores locales ejecutados. Cero faltantes activos del auditor; capítulos inéditos y 12 cursos sin traducciones siguen pendientes. Recuperación real Auth/Storage no acreditada. Sin deploy, sin main/detroid, sin SQL remoto o Stripe. E2E autenticadas pendientes no obligatorias por decisión del propietario. Evidencia: docs/operations/LOCAL_VALIDATION_FINAL_20261028.json y QA_LOCAL_SIN_ACTIONS_20261028.md. No confundir con certificación uniforme de una SHA ni permiso de publicación.

# Resolución de bloqueos · 2026-10-28

Candidato `e06d2c6937411223061fb7659f3700cc38fde53e`: 1444/1444 tests PASS, TypeScript/build PASS, 225 páginas. Reconciliación explícita con detroid 616b58be: 40 archivos seleccionados y cierre del único conflicto conservando el editor más estricto. Destino ancestro de 06, cero archivos del destino eliminados.

APK debug compilado y Android Lint PASS (16 advertencias), sin instalar/distribuir. QA personal: cinco RPC existentes, permisos y denegaciones comprobados, tres borradores locales alineados con las funciones remotas normalizadas; no DDL remoto. CI: jobs no iniciados por pagos/límite de GitHub Actions, confirmado en anotaciones. Login real pendiente de variables QA; laboratorio remoto no instalado bajo prohibición vigente. 27% histórico, sin certificación ni merge/deploy.

Detalle y evidencias: [RESOLUTION-20261028.md](../RESOLUTION-20261028.md) y [RESOLUTION-20261028.json](../RESOLUTION-20261028.json). Los apartados siguientes son cortes históricos.

# Corte 2026-10-28 · Bloques 1–4 ejecutados localmente

Candidato `ee4065848837bc9e18d0a55ac0b3bbefaa5ec519`, integración `6ccd4be8749348eb33adabae491209099036f4b6`. Selección explícita de contribuciones, nueva ruta `/detroid/experiencia` bajo flags sandbox y sesión, 1252/1252 tests (115 archivos), TypeScript/lint y build PASS (225 páginas). Navegador de experiencia 43 comprobaciones y jugador 207; identidad simulada y PostgreSQL local. Next real comprueba denegación anónima con configuración publicable de garciloga-qa; no sesión de usuario autenticado ni instalación remota. 27% histórico, sin incremento global certificado. PR #262 DRAFT, no merge/deploy.

Informe y límites: [BLOCK-1-4-20261028.md](../BLOCK-1-4-20261028.md). Evidencias: [BLOCK-1-4-EVIDENCE-20261028.json](../BLOCK-1-4-EVIDENCE-20261028.json). Diferencias pendientes del destino y fuentes: [RECONCILIATION-BLOCK-1-4-20261028.json](../RECONCILIATION-BLOCK-1-4-20261028.json).

Los apartados siguientes son históricos; sus estados NOT RUN no sustituyen este corte.

# Detroid · Frente 6 — integración candidata y reconciliación técnica

## Undécimo bloque · proyecciones seguras, nuevas reglas de acceso y 62 suites

**Corte de integración anterior a este documento:** `11c80233f43c7435474a370d505bc338fc9c027d`. Rama exclusiva `feat/detroid-chat-06-integracion`, **350 commits** y **176 archivos** distintos respecto de `detroid`, merge-base `fd8be3ca651be71040e143ce688a525cc404cf45`. PR principal #262 permanece DRAFT sin merge; `detroid` no se modificó. Sin cambios en `app/api/`, `supabase/`, `.github/`, `package.json` o `next.config`.

### Reconciliación exacta de los cinco frentes

| Frente | SHA fuente auditado | Incorporado en la rama integradora | Seguridad/límite |
| --- | --- | --- | --- |
| 01 Motor | `ff2e2d0c050fb8b16b31b3d1ca5c097f052948db` | `causal-audit-service.ts` y suites `detroid-causal-audit-service`, `detroid-attempt-comparison-lifecycle` | Servicio de lectura privado: actor propietario activo, lectura de permiso explícito, política previa/posterior, huellas de snapshot y revisión fija. Sin endpoint de producción; requiere transacción/RLS |
| 02 Escenarios | `3a148bd33cf9dfd4bddc0c70797f968dc712a04d` | `scenarios/public-catalog.ts`, `metric-semantics.ts`, suites narrativas 10/11/12 | Catálogo de 24 capítulos con `sandbox/unreleased` y sin IDs o reglas privadas. Métricas narrativas firmadas NO son porcentajes, calificaciones, desempeño real, certificados ni dinero |
| 03 Competencias | `d9f411b461d030ecb01c8d83aa229531ef46a2a6` | `competency-coverage.ts`, `competency-twin.ts`, `competency-twin-cohort.ts`, tres suites actualizadas | Proveniencia de revisión humana y validación de snapshots; gemelos como proyecciones hipotéticas, sin asignación automática de competencias |
| 04 Corporativo | `150c804597696908725f4e31bfe4cb8de245884e` | `enterprise/read-guard.ts`, `seat-visibility.ts`, actualizaciones de `evaluation.ts`, `team-simulation.ts`, `versioning.ts`, cinco suites correlacionadas | Permisos revalidados antes/después de lectura asíncrona, restricciones por rol y revisión de versión. No reemplazan transacciones SQL/RLS |
| 05 Experiencia | `35b2879bbdb62790b54a92d77a4dc179fde740e3` | `public-experience.ts`, `competency-public.ts`, `experience-surface.tsx`, widgets y pruebas estáticas/públicas | Composición sólo servidor; clonación acotada de un recorrido autorizado y eliminación de referencias internas de evidencia antes de serializar props React. UI desacoplada de API pública |

**Conflicto controlado:** `saved-attempt-comparison.tsx` usa la versión nueva de la vista del Frente 05, pero importa los tipos de decisión/consecuencia desde `SavedComparison` del integrador en lugar de los tipos locales de la rama fuente. De este modo conserva `comparison-projection.ts` del Frente 06, que aplica el conjunto de campos permitido, revisa cambios/efectos y sigue negando comparaciones con texto libre de razones no depurado. El componente no usa `side.reason` ni `side.requestId`. Este ajuste específico no forma parte de la comparación de blobs sin diferencias.

### Verificaciones que SÍ se realizaron

- Comparación de árboles GitHub de las ramas a sus commits fuente: **36/36 archivos seleccionados con SHA Git de blob exactamente igual** al origen: 3 motor, 5 capítulos/semántica, 6 competencias, 10 corporativo y 12 interfaz. La personalización de imports del comparador se valida por revisión de contenido.
- `scripts/detroid-integration-qa.mjs`: **62 archivos de suites** registrados, **62 rutas existentes** y **0 duplicados** en el árbol GitHub `11c80233...`. Se añadieron 11 suites nuevas: 2 causal/comparación, 3 narrativa, 2 laboratorios y 4 experiencias/competencias.
- Auditoría estática de importaciones relativas: **11 módulos fuente** sin destino faltante, y **62 archivos de suite** revisados en cuatro lotes. La única coincidencia aparente se debió a la cadena literal de una aserción editorial `from './editorial-chapters/chapter-...'`, NO una importación ejecutable. En consecuencia, no hay evidencia de importaciones relativas realmente inexistentes en esa revisión.
- El catálogo del Frente 2 declara exactamente un capítulo `sandbox` y 23 `unreleased`; `lib/detroid/server.ts` no se modificó ni recibió rutas nuevas.
- Node `v22.16.0` y `tsc` están instalados en el contenedor local. Sin embargo, `/mnt/data` no contiene checkout del proyecto y `git ls-remote https://github.com/Garciloga/codezero.git HEAD` continúa fallando por DNS (`Could not resolve host: github.com`). No se usaron credenciales remotas ni se modificó producción.

### Verificaciones que NO se realizaron / blockers P0

- Las **62 suites NO se ejecutaron juntas** en el SHA integrador, aunque algunos frentes informen PASS de pruebas aisladas. No se reclaman 62 PASS; sólo 62 suites preparadas e inspeccionadas.
- `npm run typecheck`, `npm run build`, Playwright, auditoría de chunks client/server, Android y RLS/SQL multiempresa permanecen **BLOCKED** por falta de checkout completo/dependencias y adaptadores reales.
- Los servicios de auditoría causal y laboratorio corporativo están **desconectados** de cualquier API pública de esta rama. Antes de la activación es obligatorio probar revocación y cambio de propietario/tenant entre lecturas, concurrencia, CAS, journaling y permisos por usuario.
- La proyección `publicExperienceView` muestra la razón escrita del **propietario autorizado** si ya es parte de su recorrido autorizado. No utilizar esta vista para comparar intentos ajenos, agregados ni escenarios multiempresa; en el comparador la razón se redacciona.
- El nuevo catálogo y las métricas hipotéticas permiten diseñar rutas/navegación, pero los capítulos 2–24 siguen sin validaciones de liberación, contenido localizable en cuatro idiomas ni asignaciones de usuarios.

**Estado global:** 24/24 capítulos con código, 37,896 rutas narrativas estructurales de los capítulos 2–24 como evidencia anterior, 1 sandbox + 23 candidatos no activados. **Avance 27% de referencia**, sin incremento certificado. **No merge / no deploy / no modificación de `detroid`, `main`, Supabase remoto, Stripe o producción**.


## Décimo bloque · aislamiento editorial, correcciones transversales y 51 suites QA

**Corte de rama antes de documentar:** `e7bf10ac3e501078f2e5d7158d57fad64984ac41`. Rama exclusiva `feat/detroid-chat-06-integracion`, **309 commits por delante**, **158 archivos modificados** frente a `detroid`; ancestro `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 **DRAFT / no fusionado** y `detroid` conserva el HEAD base. Ningún cambio al árbol de `app/api/`, `supabase/`, `.github/`, `package.json` o `next.config` respecto a `detroid`.

### Frente 2 — separación editorial obligatoria y equivalencia estructural

Fuente: `b1803ac1deeb9a00709030478045b72df72f433a`. Se migraron los **23** `lib/detroid/scenarios/chapter-02.ts` … `chapter-24.ts` a su forma sin metadatos `CHAPTER_NN_EDITORIAL`, sin guías editoriales, dictámenes de revisión humana ni anotaciones privadas de diseño. Se crearon los **23** archivos `lib/detroid/scenarios/editorial-chapters/chapter-02.ts` … `chapter-24.ts` y se reemplazó `lib/detroid/scenarios/editorial.ts` para importarlos **únicamente desde su registro privado**. Nuevo `tests/detroid-scenarios-batch-09.test.mjs`, además del parche `batch-03`.

**Comprobaciones reales efectuadas sin compilar:** los 23 objetos JSON literales `CHAPTER_NN: Scenario` fueron comparados *antes de cada reemplazo* con sus versiones originales de la rama 06 por igualdad estructural; **23/23 sin cambios** en nodos, rutas ni deltas. Una comparación independiente de árboles GitHub confirmó **48/48 SHA de blob idénticos** al Frente 2 fuente: 23 escenarios, 23 dossiers separados, registro editorial y suite 09. El registro público `scenarios/index.ts` y `lib/detroid/server.ts` no importan `editorial-chapters`; el servidor aún sirve sólo el capítulo 1. **37,896 rutas estructurales previamente auditadas permanecen iguales**. Esta equivalencia no demuestra que el bundle de Next excluya los expedientes hasta que se haga un build.

### Frente 3 — continuidad y tipos

Fuente `3e9b5538ad4ddbc570500685f4b0f93d0d4bfb59`. Reconciliados `competency-coverage.ts`, `competency-twin.ts`, `competency-twin-cohort.ts`, `learning-recommendations.ts` y las suites afectadas (`front3-competencies`, `front3-competency-twin`, `front3-adaptive-pipeline`, `front3-recommendations`). Correcciones frente a snapshots inválidos y errores de TypeScript encontrados en el frente aislado. Se verificaron **6/6 blobs de fuente seleccionados** por igualdad SHA contra la rama 06; las demás actualizaciones recibieron commit y revisión del origen. No se activa concesión automática de competencias.

### Frente 4 — integridad corporativa

Fuente `43e1390b0856f06b83f7662c352435b5c219cf6f`. Reconciliados `enterprise/evaluation.ts` y `enterprise/integrity-gate.ts`, con pruebas `detroid-enterprise-evaluation` y `detroid-enterprise-integrity-gate`. **4/4 blobs SHA** idénticos al origen. Los métodos continúan dependiendo de adapters de confianza, RLS y transacciones; ninguna lectura/actualización a Supabase remoto fue realizada.

### Frente 5 — privacidad de tasas y de diferencias

Fuente `7ce1495228c0f74b854c4f3b43ec5e49b88680c8`. Incorporados `aggregate-privacy.ts`, `comparison-differences.ts` y pruebas de cada uno. `enterprise-projection.ts` y su suite ahora comprueban supresión de grupos pequeños tanto en el numerador como en su complemento y la población excluida. **6/6 blobs seleccionados** idénticos al Frente 5. Se actualizó la suite conservada del Frente 5 `comparison-front5-wire-contract.test.mjs` sin sobreescribir las pruebas de privacidad del integrador.

`comparison-projection.ts` del Frente 6 **no** fue sustituido por un validador menos restrictivo; integra ahora `validPresentationDifferences` como control adicional de igualdad real de cambios en elección, ayuda, confianza y secuencia, sin aceptar campos extra ni razones de texto. Es una comprobación adicional previa a la serialización visual, no una autorización.

### QA, evidencia y bloqueos

- `scripts/detroid-integration-qa.mjs` registra **51 archivos de suites únicas**, añadiendo batch 09, `aggregate-privacy.test.mjs` y `comparison-differences.test.mjs`.
- Auditoría **estática** del árbol GitHub `e7bf10ac...`: **51/51 paths presentes**, 0 duplicados; importaciones relativas verificadas en **9 archivos centrales**, 0 destinos faltantes; `index.ts` y `server.ts` sin fugas obvias al material editorial. No es ejecución Node ni análisis de bundle.
- **NOT RUN** en este checkout: las 51 suites, TypeScript, Next build, browser, RLS, SQL y QA E2E. El contenedor no dispone del checkout del repositorio; conexión Git directa a GitHub todavía falla DNS (`Could not resolve host: github.com`). Los PASS locales que documentan frentes individuales **no equivalen** al PASS del integrador.
- Bloqueos **P0**: ejecutar runner en rama 06 con SHA fijo; revisar incompatibilidades TypeScript, Next server/client imports, no inclusión de dossiers en chunks client, aislamiento multiempresa/autorización real, instantáneas/revocación y sellado de cohorts; no habilitar capítulos 2–24 hasta certificar.
- **Avance global de referencia: 27%**, **sin mejora certificada** por estos commits; la autoría 24/24 es un hito específico, no porcentaje total nuevo.

**No fusionar, no desplegar, no modificar `detroid`, `main`, producción, Stripe ni Supabase remoto.**


## Noveno bloque · 24 capítulos autorados, política de comparación y nueva UI de efectos observados

**Corte ANTES de este commit de documentación:** `ab4f0790827b663d6c9d8f0b0e19d909ea05efc6`. Diferencia frente a `detroid`: **238 commits** y **130 archivos**; merge-base `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262: `draft:true`, `merged:false`, HEAD idéntico a la base. Sin cambios a `app/api/`, `supabase/`, `.github/`, `package.json` ni `next.config` desde `detroid`. Se conserva la rama aislada `feat/detroid-chat-06-integracion`.

### Avances reconciliados (fuente exacta)

| Frente | Fuente | Integración en rama 06 | Límites |
| --- | --- | --- | --- |
| 01 Motor | `675589b3b2444a2d5ee7d7c91072f82bc2bf3474` | `saved-comparison-service.ts`, `tests/detroid-comparison-policy-hardening.test.mjs` | El permiso sólo se acepta si es `true` explícito; se vuelven a comprobar huellas y dueño tras la última evaluación asíncrona de política. Sin serializable SQL/RLS real |
| 02 Escenarios | `1bfc0a17a5a33358dfba498d21d248c5982534df` | `chapter-23.ts`, `chapter-24.ts`, `index.ts`, `editorial.ts`, octava suite y expectativas armonizadas de las siete suites previas | `23` candidatos `candidate_unwired` y un único capítulo `active_sandbox`; ningún capítulo nuevo conectado a `server.ts` |
| 03 Competencias | `fd7cb27c065805791dd1416065669163853f5f63` | Academia adaptativa, pipeline y recomendaciones con política anti-starvation, más sus tres pruebas actualizadas | Revisión humana/consistencia de snapshots y catalogación real pendientes; no certificación ni inscripción automática |
| 04 Corporativo | `44eda040cab7263d403087f6dc3f9fdbb6489b2f` | `enterprise/integrity-gate.ts` con `tests/detroid-enterprise-integrity-gate.test.mjs` | Comprobación hash editorial, validación/replay de escenario y consistencia de auditorías equipo→evaluación; NO autorización RLS, ni transacción |
| 05 Experiencia | `dac0e7c3e020c548fc66404915d4028210d4c56c` | Comparador muestra sólo consecuencias diferidas efectivamente observadas, etiqueta cambios de razonamiento sin texto privado y usa traducciones ES/EN/PT/FR; UI, copia y pruebas reconciliadas | Preserva validador más restrictivo del integrador y ninguna ruta pública montada |

Se verificaron las copias exactas contra los blobs fuente salvo **diferencias deliberadas** de la rama 06: `saved-attempt-comparison.tsx` usa alias de tipos directamente desde `SavedComparison` para no reemplazar el `comparison-projection.ts` reforzado por el integrador; `comparison-projection.ts` además comprueba que `confidenceDelta` y `sequenceDelta` coincidan con las diferencias de los registros, no sólo su rango o finitez. El Front 05 añadió doce pruebas del DTO, copiadas a `app/components/detroid/experience/comparison-front5-wire-contract.test.mjs`, separadas de las doce pruebas existentes del integrador. Los tests `integration-gates.test.mjs` y `integration-real-contracts.test.mjs` se actualizaron a fixture compartida `comparison-fixture.mjs`, evitando el formato crudo que incluía justificaciones privadas.

### Capítulos y verificación estructural — NO confundirse con tests ejecutados

- **Capítulo 23:** 1,392 rutas terminales; **Capítulo 24:** 4,256. Análisis independiente de los escenarios JSON, sin nodo inalcanzable, efecto diferido pendiente o métrica no finita.
- **Cobertura de autoría de Detroid:** **24/24 capítulos** con escenario fuente definido, pero solamente el capítulo 1 se sirve en sandbox. Los capítulos 2–24 son 23 candidatos no activados.
- **37,896 rutas estructurales** acumuladas en los capítulos 2–24. **No** significa que `replay` haya superado 37,896 tests nativos ni que se hayan certificado escrituras/cobros.
- `tests/detroid-integration-contracts.test.mjs` espera ahora `37,896` rutas de `DETROID_BATCH_01_SCENARIOS` a `DETROID_BATCH_08_SCENARIOS`, inventario `1 active_sandbox / 23 candidate_unwired / 0 editorial_only` y `server.ts` sin menciones a capítulos 2–24. **NOT RUN**.

### Ejecutor y controles del corte

- `scripts/detroid-integration-qa.mjs` incluye ahora **48 archivos de pruebas** únicos: lotes narrativos 01–08, privacidad/comparación, anti-starvation, laboratorios, integridad corporativa y superficies visuales. Se comprobó que los **48 paths existen**, sin duplicados, y seis importaciones de módulos fuente centrales resolvieron rutas relativas reales. Esto es **validación estructural**, no compilación.
- Node 22.16.0 está disponible en contenedor, pero se volvió a ejecutar `git ls-remote https://github.com/Garciloga/codezero.git HEAD` y falla con `Could not resolve host: github.com`. La conexión GitHub de escritura no aporta checkout local ni ejecución del proyecto. **BLOCKED**: no `node --test` integral, `npm run typecheck`, `npm run build`, Playwright, QA Android ni JWT/RLS/SQL.
- Los 48 archivos son **suites candidatas NO EJECUTADAS**. Los `6/6 PASS` históricos corresponden exclusivamente al gate local aislado de workstreams, no al repo integrado ni al nuevo SHA. El material de auditoría estructural y los snapshots de GitHub **no son pruebas runtime**.
- Los adapters reales para la superficie server-only, lectura de portafolio, analítica corporativa y comparador siguen sin habilitar; requieren permisos propios comprobados desde identidad verificada, no booleans del request.

### Pendientes P0 antes de fusionar / activar

1. Ejecutar `node scripts/detroid-integration-qa.mjs --full` en checkout aislado de rama 06 con dependencias y registrar logs por SHA. Resolver `FAIL` y `BLOCKED`, revisar exhaustividad de motor 2–24 y privacidad.
2. Certificar aislamiento de organización y lectura del propietario mediante SQL/RLS, revocación durante lecturas, journaling/serializable y repetición idempotente, cuatro usuarios QA existentes.
3. Validar React/Next browser con sesiones y capturas de pantalla móvil/PC, ES/EN/PT/FR, no fugas por serialización del DTO, teclado/a11y, árbol, tabs y widgets.
4. Revisar escenarios editorialmente (contenido, cronología, diversidad de consecuencias) y verificar permisos/catálogos reales antes de habilitar lote adicional.

**Avance Detroid:** cifra global histórica **27% de referencia**, sin incremento certificado de QA/producción pese al cierre de autoría de escenarios. **No merge / no deploy**; PR #262 DRAFT, main, prod, Stripe y Supabase remoto intactos.


## Octavo bloque — cierre de campos inesperados en el comparador

**Corte técnico auditado:** `0c4e554d09a76d238011cd93861a82e0a04572ea` (**206 commits delante del mismo HEAD `detroid`**, 122 archivos modificados). Los cinco frentes fuente mantienen las implementaciones ya reconciliadas: las diferencias detectadas después del séptimo bloque afectaban exclusivamente los informes de Frente 2 y Frente 5, no el contrato de código.

### Hallazgo P0 y código correctivo

La pantalla de comparación usaba `validComparison` para autorizar un DTO ya validado en el servidor, pero la validación sólo negaba determinadas claves de privacidad (`reason`, `requestId`, etc.). Una carga con **otra clave no reconocida** (por ejemplo, `ownerUserId` en una consecuencia, un identificador personal en `summary`, o una nota de auditoría en `metrics`) podía superar las comprobaciones anteriores. Si se transmitía el DTO completo como props React, esa carga extra podía cruzar el límite de serialización al navegador aunque no se dibujara.

Se endureció **sólo la rama 06**, sin modificar el contrato fuente del Frente 1:
- `app/components/detroid/experience/comparison-projection.ts` acepta **exactamente** los campos de la proyección depurada, desde la raíz hasta referencias, contadores, métricas, decisiones, diferencias y efectos diferidos; rechaza símbolos, propiedades propias no enumerables, métodos y getters sin acceder a su valor.
- Se comprueban rango/finitez de números, estructura de consecuencias simuladas, señales descriptivas permitidas, topes de 1024 nodos y 4096 efectos diferidos, correspondencia de presencia `both/left_only/right_only` y sumas de `summary`.
- Se conservan los comportamientos anteriores: paginado, rechazo de comparación cruda, ausencia de certificación automática y texto libre redactado.
- **Commits:** `25a959a8bddce87e71fd892e3f3e6c2bac940e0e` (validador), `f3e94ff7addb8cd6a2a6a13d0d84e6b892835892` (ajustes de tipos y comparaciones booleanas), `0c4e554d09a76d238011cd93861a82e0a04572ea` (cuatro casos adicionales de regresión).
- `app/components/detroid/experience/comparison-projection.test.mjs` contiene ahora **12 casos declarados**: se añadieron rechazo de campos privados en cualquier nivel, consecuencia válida estricta, getters/símbolos maliciosos y rechazo de señales o deltas corruptos. El test de integración real motor→presentación→UI sigue asociado al runner existente.

**Estado de certificación:** el código y tests se guardaron y verificaron por SHA de blob GitHub. **Las pruebas nuevas NO SE EJECUTARON**, y este hardening no es una prueba de ausencia de fugas en React Flight sin navegador, servidor y autorización reales. `tsconfig.json` sigue con `strict:true`; TypeScript **NOT RUN** en checkout.

### Preflight y bloqueo reproducibles

- Se cotejaron las rutas de importación de seis archivos centrales y el listado de las 44 suites declaradas en `scripts/detroid-integration-qa.mjs` contra el árbol GitHub en `0c4e554d...`: **0 imports relativos ausentes**, **44/44 rutas de suite presentes**, **0 duplicados**. Es un control estructural de metadatos, no ejecución de pruebas.
- Se consultaron los estados del commit y el inventario de workflow runs de GitHub: **sin checks de estado ni runs de PR asociados a ese SHA en esas consultas**. No asignar PASS ni FAIL a CI.
- El contenedor accesible en esta sesión tiene Node 22.16.0, pero `git ls-remote` al remoto devuelve **`Could not resolve host: github.com`**. No hay checkout del repo ni dependencias Next instaladas para ejecutar las 44 suites, `npm run typecheck` o `npm run build`. **BLOCKED** ejecución integral; no simular ni convertir revisión estática en QA.
- El preflight del editor corporativo, el informe de privacidad agregada y el guard de superficie de servidor continúan candidatos. Todos requieren pruebas JWT/RLS multiempresa y transacciones reales antes de montaje o publicación.

**PR #262:** mantener DRAFT. Sin merge, sin despliegue, sin modificación de `detroid`, `main`, Supabase remoto, Stripe ni producción. **Avance base: 27% de referencia sin cambio certificado**; alcance ampliado N/D. Próximo paso P0 es validar tipado y suites con código real, corregir cualquier FAIL y certificar la no exposición de propiedades inesperadas en serialización de React con sesión de propietario/cuenta ajena.


## Séptimo bloque — capítulos 17–22, privacidad de snapshots y superficies con leases

**Corte antes del commit documental:** `63fcc36d17103383ff2df6b63fc8d46614cdc86f` (**202 commits delante de `detroid`; 122 archivos modificados**). Merge-base de la rama integradora y `detroid`: `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262: `draft:true`, `merged:false`, HEAD del PR sin variación. Ningún archivo en `app/api/`, `supabase/`, `.github/`, `package.json` o `next.config` cambió en la rama 06. Estos totales son fotografía del corte; no son horas, pruebas completadas ni avance global.

### Origen, reconciliación y aislamiento

| Frente | SHA fuente integrado | Incorporación concreta | Gate/observación |
| --- | --- | --- | --- |
| 01 Motor | `3ffa9fde064461f713ee5c69747368d17f17ef45`; endurecimiento `9333e6b2d52d50efeaff03d5026cbe4c0cc8a460` | `comparison-snapshot.ts`, `saved-comparison-service.ts` y pruebas `comparison-snapshot*.test.mjs` | Huellas canónicas antes/después de lecturas asincrónicas; rechazar propiedades no enumerables, símbolos y getters. **Sin transacción SQL / RLS real** |
| 02 Capítulos | `93425b1293f7c016a2a2281a46485b8145541e79`; lote 07 `94e1486ad1e7d68eaec104dcf64aa11fcd70394c` | Capítulos 17–22, índices `index.ts` / `editorial.ts`, `batch-06/07` y expectativas de las demás suites | `DETROID_BATCH_07_SCENARIOS` sólo candidatos, `server.ts` no importa los lotes |
| 03 Competencias | `e1e6e7a9ffde88bed049dce15df105fbac0dce62`; continuidad `7df2b15c16f3c9080599c26767988fcad8cd4771` | Nuevas guardas para `competency-twin`/pasaporte, tests, y prioridad de actividades `started/needs_revision` incluso fuera de las 50 recomendaciones iniciales | No debe reinscribir, certificar ni escribir registros; catálogo, objetivos e historial DEBEN leerse con el mismo contexto autorizado |
| 04 Corporativo | `4405c0d7adb82799036769714c7a1a0b4f26917a`; preflight `e573a9da2eb02977e5422347a8786da765391705` | `enterprise/analytics.ts` + 13 tests y `enterprise/lineage-preflight.ts` + tests: tendencias mensuales agregadas, supresión complementaria, correspondencia editor → equipo → revisión | El preflight inspecciona referencias pero NO verifica hash canónico por sí solo ni garantiza RLS, permisos, transacciones o anonimato ante consultas repetidas |
| 05 Experiencia | `4b168aaa91d2b71784f3e1da997015b5fb3f1c19`; composición `fff9b63f940d51acd7d266c491e9b871cf2d4379` | `integration-gates.ts` + tests, `experience-surface.tsx` + CSS + tests estáticas | Vista de servidor con lease y proyecciones autorizadas; no hay llamada real de autenticación ni ruta conectada. El lease no equivale a RLS |

**Resolución de un conflicto real de integración de tests:** el Frente 05 había escrito `integration-real-contracts.test.mjs` con un comparador crudo `saved_attempt_comparison`. El Frente 06 previamente adoptó por privacidad el DTO `saved_attempt_comparison_presentation` con `reasonTextIncluded:false`; importar el test original lo habría hecho fallar incluso en el caso de autorización normal. En **`3602fadc23a02f08114a4d4287a20e8a79899dc9`** se adoptó una fixture redacted con contadores y `nodes/differences`, y el caso negativo prueba una discrepancia `choiceChanged` del DTO real; NO se debilitó la validación ni se reintrodujeron justificaciones. Test actualizado: **NOT RUN**, debe ejecutar en checkout completo.

### Evidencia diferenciada

- **Capítulos 17–19:** 1,128 / 2,928 / 1,464 = **5,520 rutas** evaluadas mediante inspección del grafo; ningún nodo faltante, diferido pendiente o métrica no finita.
- **Capítulos 20–22:** 2,640 / 1,284 / 8,544 = **12,468 rutas** evaluadas con el mismo inspector, sin errores estructurales.
- **Acumulado capítulos 02–22:** **32,248 rutas estructurales**. Inventario **1 sandbox** + **21 candidatos `candidate_unwired`** (02–22) + **2 editoriales** (23–24). Los lotes NO están servidos al cliente. El título 'PASS estructural' no autoriza declarar 32,248 tests Node PASS.
- `tests/detroid-integration-contracts.test.mjs` se actualizó para exigir los siete lotes, **32,248 rutas nativas esperadas** y conservar el guard de `server.ts`. La suite **NO SE EJECUTÓ**: la auditoría estructural no sustituye `replay`.
- `scripts/detroid-integration-qa.mjs` incluye ahora **44 archivos de pruebas** únicos. El árbol GitHub en `63fcc36d...` demostró **44/44 rutas existentes y 0 duplicados**, más las 21 rutas de archivo de escenario presentes. Se verificaron importaciones relativas de ocho módulos clave sin destinos inexistentes. Estos son controles de metadatos/estructura, NO ejecución TypeScript/Node/Next.
- **BLOCKED**: no existe checkout materializado en el contenedor de esta ejecución. Node 22.16.0 disponible, pero `git ls-remote https://github.com/Garciloga/codezero.git HEAD` falla con `Could not resolve host: github.com`. No atribuir PASS a los 44 tests ni a `npm run typecheck`, `npm run build`, CI, Android, Playwright o QA remota. El paquete declara los scripts `typecheck` y `build`; el runner sólo podrá usarlos cuando haya checkout completo y dependencias locales.

### Pendientes para certificación y decisión de producto

1. **P0**: ejecutar el runner en rama 06 con SHA registrado y `--full`; revisar suites 44, resolver FAIL y revisar fugas de privacidad, integridad de snapshots y efectos por todas las rutas.
2. **P0**: probar SQL/RLS con 4 usuarios QA, lecturas/forks concurrentes de equipo y editor, autorizaciones y revocaciones con snapshots coherentes. Los contratos puramente en memoria no acreditan estos controles.
3. **P0**: diseñar adaptador de lectura autenticada que genere `RenderLease` **server-side** desde sesión confiable. No aceptar lease ni `ExperienceCandidates` desde el request ni usar cachés entre usuarios.
4. **P0 privacidad**: `corporateAnalyticsProjection` entrega tasas mensuales redondeadas/suprimidas; `EnterpriseAggregateSnapshot` exige métricas de participación y cobertura con otro contrato. **No se deben mapear automáticamente** como porcentajes inventados o identidades de equipos; falta una proyección de servidor explícita, verificación de presupuesto de consultas y supresión complementaria a nivel de base.
5. **P1**: ejecutar Playwright a11y/responsive (PC/Android), revisar ES y traducciones faltantes, completar capítulos 23/24 en su frente y revisión narrativa humana.

**Detroid global:** avance base **27%** de referencia, sin incremento certificado; alcance ampliado **N/D**. **No fusionar ni desplegar**, no tocar Stripe, Supabase remoto, `detroid`, `main` o PR #262. La rama 06 es sólo una candidata no activada.


## Sexto bloque — reconciliación del lote 05, Academia D→E y evaluación corporativa

**Corte fuente al iniciar:**
- Integrador `a474a08caf1174d3e5a071248c2769899aeecb25`.
- Frente 1 `cca534eb1f4988ec569775de453fda6f0057896f`.
- Frente 2 `cc7e80da5a1375c7fc6b0bc7861e87ba9ef9a3b5`.
- Frente 3 `1c932c31ce2c023f7a24457065e035dfd6ff1110`.
- Frente 4 `4ff26e8e0e614f4287444ef45f28d40091b57075`.
- Frente 5 `52243034dada81a6efe25f4d4b8023be9cf3b3cd`.

**Corte final anterior a esta nota:** `7d5f043d2e093b25e10d5d57c97e07d727047eb6`: **150 commits por delante** del original de `detroid`, **100 archivos modificados**, merge-base `fd8be3ca651be71040e143ce688a525cc404cf45`; PR #262 DRAFT, SHA de `detroid` intacto. Ninguna modificación a `app/api/`, `supabase/`, `.github/`, package o next.config.

### Integraciones candidatas, no publicadas

- **Narrativa, Frente 2:** se copiaron los capítulos **14, 15 y 16** con `index.ts` y `editorial.ts` actualizados y la suite `tests/detroid-scenarios-batch-05.test.mjs`; se reconciliaron las expectativas de los cuatro lotes anteriores. Copias exactas por comparación de blob SHA a la rama fuente. Inventario candidato: 1 capítulo sandbox, **15 capítulos no conectados (02–16)**, **8 editoriales pendientes (17–24)**.
- **Academia y Skills Intelligence, Frente 3:** se cotejaron y actualizaron conjuntamente `learning-recommendations.ts`, `adaptive-academy.ts`, `adaptive-learning-pipeline.ts` y sus pruebas (recomendaciones, siguiente acción, pipeline y cohorte). El límite común pasó coherentemente a **50 recomendaciones candidatas por iteración**, de las que se conservan las próximas acciones autorizadas en el resultado; una sugerencia no inscribe ni certifica. Se añadió `tests/detroid-front3-adaptive-pipeline.test.mjs`. Los snapshots actuales deben provenir de lectores vivos y autorizados; no basta un booleano del cliente.
- **Motor, Frente 1:** existía un conflicto por nombre en `tests/detroid-integration-contracts.test.mjs`. En lugar de sobrescribir la suite general del Frente 6, se añadió la misma suite del Frente 1 como `tests/detroid-front1-crossmodule-contracts.test.mjs` (12 tests escritos), preservando sus imports relativos desde `tests/`.
- **Corporativo, Frente 4:** se incorporó `lib/detroid/enterprise/evaluation.ts` y `tests/detroid-enterprise-evaluation.test.mjs`. Trabajan con participantes y revisión humana sobre una simulación cerrada; contienen contratos de repo SERIALIZABLE/RLS y referencias publicadas, pero **no** implementan ni certifican un adaptador SQL remoto. No crean calificaciones automáticas ni certificados.
- **Experiencia, Frente 5:** se incorporaron `enterprise-projection.ts`, `enterprise-copy.ts`, `enterprise-dashboard.tsx`, `enterprise-dashboard.module.css` y `enterprise-projection.test.mjs`. Es vista agregada no montada; su validación de forma no demuestra que el servidor haya aplicado privacidad y supresión complementaria de grupos pequeños.

### Auditoría propia del contenido

Auditoría independiente de los datos `Scenario` (lectura del literal de GitHub, recorrido completo de ramas y aplicación de métricas y efectos): capítulo 14 = **1416** rutas, capítulo 15 = **2136**, capítulo 16 = **3024**, lote = **6576**. Sin nodos no alcanzables, ciclos en rutas recorridas, fin no válido, métricas no finitas ni efectos diferidos pendientes. Acumulado capítulos 02–16 = **14260 rutas estructurales**. **NO son tests Node, prueba de motor completo, CI ni QA E2E**. Las traducciones reales y aprobación editorial siguen pendientes.

### Nuevos gates codificados (NOT RUN)

- `tests/detroid-integration-contracts.test.mjs` actualizado para importar cinco lotes y recorrer **14260** rutas con replay nativo, validar inventario 1/15/8 y garantizar que `server.ts` no sirva capítulos 02–16.
- `scripts/detroid-integration-qa.mjs` ahora enumera **34 archivos de pruebas**: lotes 01–05, Academia D→E, pasaporte/gemelos, autorización, editor/versionado/evaluación/team, UI y suites cruzadas. Comprobación estática en GitHub: **34/34 rutas de tests existentes y ninguna duplicada**. Sigue siendo runner local de QA, **NO EJECUTADO** en checkout completo. `--full` requiere que primero pasen tests; añade `npm run typecheck` y build **local sin despliegue**.
- Verificación estática de importaciones relativas en **10 archivos clave** del nuevo corte contra árbol GitHub (`3288` entradas), con **0 importaciones faltantes**. No equivale a TypeScript, resolución efectiva de paquetes ni runtime.
- Intento de acceso de repositorio desde contenedor: `git ls-remote https://github.com/Garciloga/codezero.git HEAD` → `Could not resolve host: github.com`. El conector de GitHub sí ha permitido leer y comitear blobs, pero no ejecutar el checkout completo en este entorno.

### Condiciones de certificación que siguen bloqueadas

**P0:** pasar 34 archivos de suite reales, build y typecheck; resolver fallos observados, no asumir PASS por pruebas escritas. **P0:** autorización JWT y RLS de dos empresas reales QA, revocación de permisos entre pasos, transacciones serializables e idempotencia contra una base QA; controles de privacidad para agregaciones (incluidas consultas superpuestas y celdas complementarias). **P1:** accesibilidad/teclado/móvil del dashboard, árbol y comparador; serialización segura de la proyección, localización editorial completa EN/PT/FR y aprobación humana de capítulos. No activar APIs, nuevos capítulos ni certificaciones antes de esos gates.

**Política inalterada:** avance Detroid referencia **27%** (ampliado N/D), PR #262 DRAFT, sin merge, deploy, edición en producción, Stripe, Supabase remoto ni `main`.



## Quinto bloque · escenarios 11–13 y reconciliación de privacidad entre frentes

**Corte anterior a la actualización de este reporte:** `100d1b6cac6db61336041b340d1a0ac7cdc09a6b`, **122 commits por delante** de `detroid`, **87 archivos con cambios** y mismo ancestro `fd8be3ca651be71040e143ce688a525cc404cf45`. El PR #262 se verificó `draft=true`, `merged=false`, `head=fd8be3ca...`. Ningún archivo de `app/api/`, `supabase/`, `.github/`, `package.json` o `next.config` cambió en esta rama integradora.

### Reconciliación exacta por frente (nuevo lote)

| Frente | SHA de origen fijado | Archivos candidatos incorporados |
| --- | --- | --- |
| 01 Motor | `8afc474a356699e000870479cccf798fc7a09115` | `lib/detroid/causal-audit.ts`, `comparison-presentation.ts`, `comparison-presentation-service.ts` y tres pruebas de causalidad y presentación privada |
| 02 Capítulos | `16842abd520cbb486c0c3ec3e7ae2469a9c77d61` | `chapter-11.ts`, `chapter-12.ts`, `chapter-13.ts`, registro + editorial revisados, nueva suite `tests/detroid-scenarios-batch-04.test.mjs` y expectativas actualizadas de suites 01/02/03 |
| 03 Competencias | `0fbf7579f0e084b418585dd41272945b4df9f196` | `passport-projection.ts`, `competency-twin.ts`, `competency-twin-cohort.ts` y sus tres suites; `adaptive-academy.ts` reconciliado a blob SHA `67f010f0903c859e22a810723175483b4af7d7b0` |
| 04 Corporativo | `4a50babe309c099cdb032a524972a1e8485cbfd3` | `enterprise/team-simulation.ts` y `tests/detroid-enterprise-team-simulation.test.mjs`. Es contrato sin repositorio SQL transaccional real |
| 05 Experiencia | `2f271a6bc0c10f94961612cd1daeb85730bad468` | `competency-projection.ts`, `competency-copy.ts`, `competency-panel.tsx`, CSS y test de proyección. Sigue sin montar en la app |

Las copias desde cada origen se cotejaron por **igualdad de blob SHA**. Hay diferencias **deliberadas y trazadas** en archivos del integrador con cambios entre frentes, como `enterprise/editor.ts`, la vista de comparación y sus pruebas; no son copias idénticas.

### Inventario editorial y análisis independiente

- **Capítulos 11–13:** 960, 848 y 1872 rutas terminales respectivamente: **3680 rutas** inspeccionadas a partir de la estructura literal `Scenario`. Sin nodos inalcanzables, finales con efectos pendientes o métricas no finitas.
- **Acumulado capítulos 02–13:** **7684 rutas** examinadas, sólo mediante análisis independiente de datos y reglas. **Esto NO significa 7684 tests Node PASS ni certifica el replay nativo.**
- Inventario del repositorio candidato: **1 capítulo sandbox existente**, **12 candidatos no conectados (02–13)**, **11 capítulos restantes sólo editoriales (14–24)**.
- `tests/detroid-integration-contracts.test.mjs` actualizado para ejecutar `replay` y causalidad sobre los 4 lotes y exigir **7684 rutas** y el inventario 1/12/11. **NOT RUN**.

### Riesgo detectado y corregido: DTO del comparador privado

Se comprobó una incompatibilidad entre módulos candidatos: `comparison-presentation-service.ts` del Frente 1 envía `ComparisonPresentation` con `reasonTextIncluded:false` y **omite** las razones textuales, mientras que `saved-attempt-comparison.tsx` del Frente 5 esperaba la proyección cruda con `side.reason`.

**Corrección SOLO en rama 06**, no en frentes fuente:
1. `app/components/detroid/experience/comparison-projection.ts` ahora acepta exclusivamente `saved_attempt_comparison_presentation`, versión 1, valores simulados y sin certificación, distinguiendo presencia y cambios por nodo; una comparación cruda recibe rechazo.
2. `saved-attempt-comparison.tsx` ahora renderiza `nodes`/ `differences` del DTO privado, usa `confidenceDeclared` y **no renderiza justificaciones de texto libre**.
3. `comparison-copy.ts` en ES/EN/PT/FR indica que las razones escritas siguen privadas y muestra sólo si cambiaron.
4. `comparison-projection.test.mjs` se reescribió con **8 casos** para el DTO redacted, rechazo de razones/IDs ocultos, banderas, referencias, sumas e inventario; `tests/detroid-comparison-wire-integration.test.mjs` contiene **3 casos** motor → presentación → proyección UI, con marcador de texto privado que no debe aparecer serializado.

**Estado de la corrección de compatibilidad:** revisada estáticamente y blobs verificados; las **11 pruebas nuevas/reconciliadas están NOT RUN**. No montar UI ni habilitar API hasta ejecutarlas y probar en navegador con sesión autorizada. Persisten dos barreras externas: el adaptador HTTP real debe revalidar permisos sobre ambas revisiones, y la UI debe desmontarse al revocar sesión o perder cualquiera de las revisiones. La comprobación de forma del DTO NO sustituye autorización.

### QA y cobertura

- **PASS 6/6 ejecutadas nuevamente aquí**: `node --test tests/detroid-workstreams-gate.test.mjs` en carpeta local `/mnt/data/detroid-integration`, Node 22.16.0, 0 fallos; prueba del control puro de reconciliación, NO checkout GitHub completo.
- **PASS estático de rutas**: 9 módulos nuevos verificaron imports relativos contra árbol GitHub del integrador, 0 referencias inexistentes; No es compilación TypeScript.
- **BLOCKED checkout completo**: `git ls-remote https://github.com/Garciloga/codezero.git HEAD` sigue sin DNS (mensaje `Could not resolve host: github.com`); no `npm ci`, ejecución integral, build, CI ni pruebas de Supabase remoto realizadas.
- `scripts/detroid-integration-qa.mjs` incorpora ahora **29 archivos de suites**, incluidos los módulos nuevos, revisión corporativa, privacidad en UI, Academy, pasaporte y cohortes; su ejecución en un checkout real sigue **NOT RUN**.
- **Gates pendientes P0**: suite nativa completa, TypeScript, Next build, RLS/JWT multiempresa, revisión de datos compartidos/revocación, concurrencia de diario de equipos, y suprimir consultas de cohortes superpuestas que puedan desanonimizar (el simulador sólo ofrece mínimos 10/5, no controles de consultas repetidas). **P1** browser accesibilidad responsive y QA móvil, editoriales, traducciones.
- No se realizaron fusiones, despliegues, migraciones, activación de registros o pagos. **Avance base Detroid: 27%**; alcance expandido N/D y validación integral BLOQUEADA.



## Cuarto bloque · motor de exploración, capítulos 08–10 y comparador visual

**Corte verificado antes del commit documental:** `f6c1a6c386f07b59a38243e1fd168ef47e1a6d01`; `85 commits` y `63 archivos modificados` sobre `detroid`, con merge-base original `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 **DRAFT**, sin merge; rama principal y producción intactas. Los recuentos 26/42/50 en secciones anteriores documentan cortes históricos, no la cifra actual.

### Orígenes integrados y límites

| Frente | SHA fuente | Reconciliación en rama 06 | Estatus |
| --- | --- | --- | --- |
| Motor (1) | `3d099c593add10f3cd129e93c0089207bcf490c4` | `retrospective.ts` con validación más robusta, `exploration-presentation.ts`, diez pruebas de exploración escritas | Blobs SHA iguales al fuente; no conectado a ruta/API |
| Capítulos (2) | `da23bf41c1801f9cfb715812fad045c7fdcf31d1` | Capítulos 08/09/10, registro/dossiers revisados y suite `detroid-scenarios-batch-03.test.mjs`, expectativas batch01/02 actualizadas | Candidatos `candidate_unwired`, sin activación |
| Competencias (3) | `c66cea0e7d6340d8981e49dc45c5d8dd1c7ac2d0` | Sin nuevo cambio funcional pendiente en este corte después de `adaptive-academy.ts` / pipeline integrados | Adaptador puro sin acceso académico vivo |
| Corporativo (4) | `d61a78d7b89ac086599852b1a4df55b3dc6621a0` | Editor + versionado ya incorporados, con diferencias deliberadas solo en editor (reconciliación de anclas) | Sin SQL, RLS, transacción real ni publicación |
| Experiencia (5) | `0f7743e3e19cba8360b5d24d9a0cfd0e5ec95a40` | `comparison-projection.ts`, `comparison-copy.ts`, `saved-attempt-comparison.tsx`, CSS y test de proyección | Sin montar en producto; necesita API autorizada y navegador |

- **PASS estructural independiente de escenarios:** capítulos 08–10: 396 + 1008 + 896 = **2300 rutas**. En total, capítulos 02–10: **4004 rutas** (frentes previos: 1704). Recorrido del grafo leyendo el literal JSON del escenario y aplicando deltas y efectos declarados; no se detectaron nodos inaccesibles, métricas no finitas o diferidos pendientes al cierre. **No es el motor nativo ni un PASS de los tests escritos.** El capítulo 1 sigue siendo el único sandbox del servicio.
- **Inventario real candidato:** un capítulo inicial sandbox + nueve capítulos `candidate_unwired` (2–10) + catorce capítulos sólo editoriales (11–24). No cambiar disponibilidad pública ni otorgar competencias.
- **Nueva prueba cruzada:** `tests/detroid-integration-contracts.test.mjs`, commit `70f283b6e170cebe1386c27eb52bcf0e103a12dd`, actualizada a 4004 rutas, 3 lotes y a exigir que `server.ts` no cite capítulos 02–10 ni sus registros de lotes. **NOT RUN**.
- **Control estático adicional:** 24 archivos de motor, editor, recomendaciones, UI y tests tuvieron referencias de imports relativas verificadas contra el árbol GitHub candidato; **0 rutas faltantes**. No sustituye resolución TypeScript ni bundle.
- **Runner focalizado de QA:** `scripts/detroid-integration-qa.mjs`, commits `735eb41a72efd8271bfd34413a26975f15940182` y `f6c1a6c386f07b59a38243e1fd168ef47e1a6d01`. Sólo admite branch 06 en checkout Git verdadero; ejecuta `node --experimental-strip-types --test` sobre **19 archivos** de pruebas canónicas candidatas, incluyendo los tres lotes, motor/comparador, habilidades, Academia, laboratorio/editor/versionado, UI y suite propia; guarda `summary.json`, SHA, logs y clasificación PASS/FAIL/BLOCKED en `os.tmpdir()`. `--full` agrega `npm run typecheck` y build **local** si los tests pasaron. No hace merge, deploy, migración ni cambios remotos. **Runner escrito, NO EJECUTADO en checkout de repositorio.**
- Se repitió verificación directa de `git ls-remote https://github.com/Garciloga/codezero.git HEAD` en contenedor; resultado `Could not resolve host: github.com`. El conector GitHub sí permitió las escrituras exactas, pero no puede ejecutar Node/Vercel CI a partir de ellas. No atribuir CI PASS/FAIL a este SHA sin ejecución.
- Las pruebas aisladas 6/6 del gate del primer bloque y las 4004 rutas estructurales son **categorías distintas**. No usar el número 4004 como cantidad de tests automatizados ni como usuarios atendidos.

### Riesgos de salida

**P0** Ejecutar las 19 suites de tests con Node en checkout, resolver errores y luego `--full`. **P0** comprobar aislamiento empresarial con JWT/RLS real y transacciones de versionado bajo concurrencia (no basta repo en memoria). **P1** browser E2E y accesibilidad de árbol y comparador; revisión Android real; revisión editorial humana y traducciones EN/PT/FR. **P1** confirmar política de reautorización en cada lectura de intentos guardados y no filtrar nodos futuros. Hasta superar estos gates: 27% del alcance base preservado; alcance ampliado N/D; NO modificar PR #262, `detroid`, `main`, Stripe, producción ni datos remotos.

### Cómo ejecutar el gate cuando haya checkout

```bash
git switch feat/detroid-chat-06-integracion
node scripts/detroid-integration-qa.mjs
node scripts/detroid-integration-qa.mjs --full
```

Los comandos se documentan para una ejecución posterior explícita, **no se declaran ejecutados aquí**. Los logs del sistema temporal deben adjuntarse con SHA al reporte antes de reconsiderar la certificación.


## Addendum de revisión estática — aislamiento de fallos en tests del editor

El nuevo caso negativo de desvío de una elección aprobada no podía atribuir de forma inequívoca el rechazo a la protección de anclas, ya que dejaba un nodo sin acceso y `validateScenario` fallaba antes. Se corrigió el fixture de `tests/detroid-enterprise-anchor-integration.test.mjs` en `925768f2f3ac45f2e20599427236604434344ec2`: conserva una vía separada hacia el nodo original y prueba específicamente que una elección aprobada no puede desviarse a otra ancla, aunque el grafo sea alcanzable. **Estado de esta suite: NOT RUN** hasta ejecutar el checkout completo; esta corrección es revisión estática, no prueba PASS.

**Próximo control P0:** correr conjuntamente `tests/detroid-enterprise-editor.test.mjs` y `tests/detroid-enterprise-anchor-integration.test.mjs`; resolver cualquier aserción contradictoria antes de permitir acceso corporativo, servicio de versionado, migraciones o ruta UI. Conservar SHA de ejecución y evidencia de CI. El porcentaje base sigue **27%**.



## Tercer bloque de reconciliación — editor, academia, árbol y control de cambios concurrentes

**Corte verificado antes de este commit documental:** `851577b5653cfddf90cebdc680dc008262e1686c`. Respecto al HEAD original de `detroid` (`fd8be3ca651be71040e143ce688a525cc404cf45`), la rama 06 contiene **63 commits y 50 archivos modificados**; el ancestro común sigue siendo dicho HEAD. No hay rutas modificadas de `app/api`, `supabase`, `.github`, `package.json` ni `next.config` entre las diferencias de esta rama.

### Cambios con trazabilidad

- **Frente 3:** se incorporaron `lib/detroid/adaptive-academy.ts`, `lib/detroid/adaptive-learning-pipeline.ts` y `tests/detroid-front3-adaptive-academy.test.mjs`. Las copias se verificaron por igualdad de SHA de blob GitHub con la rama de origen; son módulos puros, **sin conexión a un catálogo/membresía/autorización viva de Academia ni UI**, y no realizan inscripciones, evaluaciones o premios.
- **Frente 4:** se incorporó la suite `tests/detroid-enterprise-editor.test.mjs` y después `lib/detroid/enterprise/versioning.ts` y `tests/detroid-enterprise-versioning.test.mjs`, desde el corte `d61a78d7b89ac086599852b1a4df55b3dc6621a0`. El versionado define estados, revisión humana separada, hash canónico, idempotencia y auditoría sobre un **contrato** de repositorio transaccional; NO hay implementado adaptador SQL/RLS real. Sin rutas ni publicación conectadas.
- **Frente 5:** se añadieron `app/components/detroid/experience/decision-tree.tsx` y `decision-tree.module.css`, desde `6b4cb99ebb5877b6b9ec4a1eb947f1061d1f63b3`, además de la proyección y textos incorporados anteriormente. Es una vista presentacional no montada y sin validación de navegador o accesibilidad real.
- **Arbitraje de conflicto del editor (Frente 4 vs. integración):** la primera protección adicional del integrador bloqueaba extensiones que los tests legítimos de origen esperaban admitir. Se reconciliaron ambas reglas en `0c7921bed5dde3c59644c3b5fba9dcfaf78d6e52`: los nodos originales y las consecuencias/deltas de cada elección existente se conservan; un destino puede desviarse exclusivamente a nodos **nuevos** si **todos** sus caminos regresan al destino originalmente aprobado; los efectos diferidos existentes se preservan como prefijo, permitiendo añadidos nuevos solo cuando el grafo los hace alcanzables. `d9c9cc7d726ce688e9b38f9d799b283434c5bfde` adelantó `validateScenario` a esta protección para conservar los errores nativos `SCENARIO_CYCLE` e `INVALID_CHOICE`.
- **Regresión del conflicto:** `tests/detroid-enterprise-anchor-integration.test.mjs` contiene **9 escenarios escritos**, seis originales y tres adicionales para extensión mediante un nodo intermedio, rechazo de un desvío evasivo y efecto diferido nuevo. **NOT RUN** en el repositorio real, como la suite original del Frente 4. La regla corregida NO se proclama certificada.

### Pruebas y bloqueos actualizados

| Verificación | Estado | Evidencia y límites |
| --- | --- | --- |
| Pruebas de control puro `detroid-workstreams-gate` en copia local | **PASS 6/6** | Ejecutadas en Node.js 22.16.0, 0 fallos. NO es checkout integrado |
| Rutas de los seis escenarios 02–07 mediante auditoría estructural propia | **PASS estructural 1,704 rutas** | No usa importación/ejecución nativa de motor TypeScript; no atribuir PASS a replay/test de autoría |
| Integridad SHA de blobs copiados y diferencia del editor documentada | **PASS** | Verificada en GitHub para los archivos incorporados |
| `tests/detroid-enterprise-editor.test.mjs` más nueve tests propios del editor | **NOT RUN** | Bloquea afirmar que la reconciliación cumple suites nativas |
| `tests/detroid-enterprise-versioning.test.mjs` | **NOT RUN** | Sólo fixtures; no transacción SQL real |
| Pruebas del árbol, Academia adaptativa, motor/comparador y suites de integración | **NOT RUN** | Checkout/dependencias completos no disponibles |
| TypeScript/Next.js build y regresión global | **BLOCKED** | Sin clon ni `node_modules` accesibles; `git ls-remote` falló por DNS en el entorno local |
| Browser, móvil, a11y, sesiones reales Supabase QA/JWT/RLS y concurrencia en conexiones independientes | **NOT RUN** | No son reemplazables con tests de memoria o estructura |

**Riesgos explícitos:** el contrato del editor/versioning hace presunciones sobre atomicidad del futuro repositorio; no instalar SQL ni exponer flujo corporativo. El resultado del Front 3 consume snapshots que solo serán confiables tras lectura y autorización server-side del catálogo publicado, entitlements y progreso. El árbol necesita remount/limpieza de estado cuando cambien identidad, acceso o intento; no montar sobre proyecciones sin comprobación de sesión vigente.

### Cambios más recientes todavía NO reconciliados

Las conversaciones fuente avanzan concurrentemente. Se revisó el delta después de los cortes incorporados: Frente 1 añadió `lib/detroid/exploration-presentation.ts` y modificó `retrospective.ts` (requiere ejecutar regresión de exploración antes de sustituir módulo activo); Frente 2 inició el capítulo 08 sin una suite validada para ese bloque. Se reservaron para el próximo ciclo: **no se importaron silenciosamente**. El Frente 3 publicó revisiones adicionales después del primer corte, y requieren cotejo del SHA y pruebas nuevas antes de llamarlas integradas.

**Decisión para #262:** NO está listo para convertirse en candidato certificado. Avance base D1–D14 **27%** sin cambio; ampliado **N/D**. El PR principal y producción no se modificaron. Siguientes gates obligatorios: recuperar checkout completo, correr primero `node --test tests/detroid-enterprise-editor.test.mjs tests/detroid-enterprise-anchor-integration.test.mjs tests/detroid-enterprise-versioning.test.mjs`; después todas las suites Detroid, competencias, TypeScript, build, contratos de acceso con JWT/RLS y navegador. Cualquier FAIL detiene conexión de servicio, API, UI o migración.


## Segundo bloque de integración · lotes concurrentes reconciliados

**Corte candidato anterior a esta nota:** `8f05f0ce13d9be06922accd0e6b6a96bb4849d55`. Respecto al SHA base `fd8be3c`, **51 commits y 42 archivos modificados** en rama 06. Los números de archivos/commits descritos más abajo pertenecen al primer corte, no al total vigente.

| Frente | SHA fuente de segundo lote | Diferencia incorporada como candidato, sin activar |
| --- | --- | --- |
| 1 | `af75a1b54f0dcd4976ac3333180791af39363cba` | Servicio privado puro `saved-comparison-service.ts`, extensión aditiva del comparador base `saved-comparison.ts`, dos pruebas nuevas |
| 2 | `31eaf6db0bb71e61e56f63732d3afa9247d132c9` | Capítulos 05–07, registro y dossiers actualizados, pruebas lote 02, revisión de lote 01 |
| 3 | `ff85968f6c125029f749e4dba198dbabe7e41142` | `learning-recommendations.ts` y sus pruebas; catálogo publicado/autorizado como dependencia externa todavía inexistente |
| 4 | `b24cf0f28be2cab02b81b669916082228745dbf4` | Nuevo editor corporativo `enterprise/editor.ts`, sin adaptador real ni publicación |
| 5 | `4de4fca5cd39f1249257c6e0daa8255a959d4c05` | Proyección acotada de árbol de recorrido, traducciones y pruebas de proyección, sin montar en React |

**Hashes:** copias verificadas por igualdad de blob contra su SHA fuente. Excepción deliberada y trazada: `lib/detroid/enterprise/editor.ts` se **endureció después** de copiarlo y ahora difiere del blob del Frente 4. No es copia idéntica, sino corrección propia del Frente 6.

### QA adicional y corrección de seguridad funcional

- **PASS estructural independiente (no ejecutar motor nativo):** capítulos 05–07: 396 + 408 + 360 = **1,164** rutas; junto con 02–04 suman **1,704 rutas**. Recorridos sin nodos inaccesibles, ciclos detectables en rutas terminales, valores no finitos o efectos diferidos aún pendientes. Todos son casos simulados, no QA empresarial.
- **Prueba cruzada ampliada:** `tests/detroid-integration-contracts.test.mjs` ahora exige 1,704 rutas y mantiene exactamente un capítulo activo sandbox, seis candidatos sin conexión y diecisiete entradas puramente editoriales. **NOT RUN** sobre checkout completo.
- **Riesgo comprobado por lectura estática del editor:** la versión de origen garantizaba presencia de nodos aprobados, pero no conservaba íntegramente los destinos, deltas y efectos diferidos de elecciones aprobadas. Un borrador podía cambiar la semántica de una elección preaprobada sin abandonar sus identificadores.
- **Corrección aplicada SOLO en la rama integradora:** commit `ef0e168e29d06fe5390b30ff067ea8a98dcfbb90`. Se obliga a preservar toda elección aprobada en destino, impacto inmediato y reglas diferidas; se permiten nuevas elecciones que satisfagan el validador existente. Es una restricción a reconciliar con la intención editorial del Frente 4, no un permiso para activar plantillas.
- **Seis pruebas nuevas en `tests/detroid-enterprise-anchor-integration.test.mjs`**, commit `8f05f0ce13d9be06922accd0e6b6a96bb4849d55`: plantilla inmutable, cambios rechazados en delta/destino/diferidos, elección eliminada rechazada y extensión compatible aceptada. **NOT RUN** (falta checkout ejecutable). No declarar PASS a esta corrección hasta su ejecución.
- Las pruebas `.mjs` bajo `app/components/detroid/experience/` (contracts y tree-projection) **no** están incluidas en el glob estándar `tests/*.test.mjs`. Ejecutarlas explícitamente, además de las suites Detroid.

### Comandos nuevos pendientes de ejecutar en checkout operativo

```bash
node --test tests/detroid-integration-contracts.test.mjs tests/detroid-enterprise-anchor-integration.test.mjs
node --test tests/detroid-saved-comparison.test.mjs tests/detroid-comparison-signals.test.mjs tests/detroid-saved-comparison-service.test.mjs
node --test tests/detroid-scenarios-batch-01.test.mjs tests/detroid-scenarios-batch-02.test.mjs
node --test tests/detroid-front3-competencies.test.mjs tests/detroid-front3-recommendations.test.mjs tests/detroid-enterprise-contracts.test.mjs
node --test app/components/detroid/experience/contracts.test.mjs app/components/detroid/experience/tree-projection.test.mjs
npm run typecheck
npm run build
```

**Estado invariable de entrega:** `PASS` solo para los seis tests realmente ejecutados del gate local y las auditorías estructurales independientes descritas; `NOT RUN` para suites Detroid de candidato nuevo, `BLOCKED` para compilación real sin checkout/dependencias, `NOT RUN` para browser/Supabase Auth real. **27% base conservado; ampliado N/D**. PR #262 conserva HEAD `fd8be3ca651be71040e143ce688a525cc404cf45` y sigue DRAFT. Sin main, deploy, migración remota, Stripe ni producción.


## Continuación · reconciliación del frente 3 y QA independiente (mismo corte de base)

- **Rama integradora conservada**; `detroid`/PR #262 no modificados. El origen 3 avanzó a `356d04feb56982f5be431a0f913e099c25af72fe`. Se cotejaron los cuatro blobs de implementación/pruebas contra rama 06. Dos ya eran idénticos; los otros dos se reconciliaron sin sobrescribir cambios divergentes:
  - `lib/detroid/reviewed-competency-links.ts` blob `de81e5c09d6a491e58cf0e6dc0b57e94f8e718c6`; nueva aceptación controlada de timestamps académicos UTC con hasta seis fracciones decimales, sin convertirlos a precisión de milisegundos.
  - `tests/detroid-front3-competencies.test.mjs` blob `9cb4a78e460e5523c9a61b516f15dd8d91c0b916`; casos de microsegundos, evidencia académica pendiente y evidencia humana todavía insuficiente.
  - Commits de reconciliación: `066fedc906c28265d18909a14b549de687b84301`, `712b00ccfec973aa61890385ec8cddbca23f876b`.
- **PASS 6/6, comprobación ejecutada realmente:** `node --test tests/detroid-workstreams-gate.test.mjs` sobre los dos archivos del control en carpeta local aislada `/mnt/data/detroid-integration`, Node 22.16.0. Es prueba de lógica de reconciliación, no suite Detroid del checkout GitHub.
- **BLOCKED checkout completo:** `git ls-remote https://github.com/Garciloga/codezero.git ...` terminó en `Could not resolve host: github.com` en el entorno local. La conexión GitHub sí permite leer/commitear archivos; no hay clone/dependencias completas para compilar o ejecutar suites TypeScript/Next/Supabase.
- **PASS auditoría estructural independiente de escenarios (NO replay nativo):** se analizaron como JSON estricto los objetos `Scenario` de capítulos 2–4 publicados en rama 06. Recorrido independiente por grafo y aplicación de delta/efectos diferidos: capítulo 2 **132 rutas**, capítulo 3 **192 rutas**, capítulo 4 **216 rutas**, total **540 rutas terminales**. Sin nodos inaccesibles, finitos no válidos, finales inválidos ni efectos diferidos sin resolver. Cardinalidad de finales: 2 por capítulo. Estas comprobaciones independientes confirman el inventario editorial, pero **no reemplazan** `validateScenario`, `replay`, TypeScript ni los tests de autoría en checkout nativo.
- **PASS inspección editorial estática:** los tres dossiers tienen número de capítulo correcto, notas para cada decisión y final, empresas declaradas ficticias, mínimo cuatro actores, y claves de competencias pertenecientes a las diez canónicas. Las tres traducciones `en/pt/fr` siguen declaradas pendientes; no se crea disponibilidad ficticia.
- **Test de integración cruzada NUEVO (NOT RUN):** `tests/detroid-integration-contracts.test.mjs`, commit `ea6b611d753cccb5b7ea09f6cea3f7d16fdad8df`. Ejercita de manera nativa 540 rutas con motor+causalidad, el registro no publicado, autorización corporativa aislada, ausencia de evidencia, porcentaje de etapa y que `server.ts` permanece solo con `FIRST_CHAPTER`. No adjudicar PASS a este test hasta correrlo en un checkout real.

**Estado:** siguen pendientes CI, build, typecheck, navegadores, Auth/RLS, SQL QA y conexión autorizada de componentes. El 27% del alcance base se conserva; ampliado N/D. No hay cambio a DRAFT, merges, migraciones ni despliegue.


**Corte:** 2026-10-26 · **Repositorio:** Garciloga/codezero · **PR principal:** #262 (OPEN/DRAFT, no modificado).
**Rama exclusiva:** `feat/detroid-chat-06-integracion`.
**HEAD de base inmutable:** `fd8be3ca651be71040e143ce688a525cc404cf45` (`detroid`).
**Integración anterior a este reporte:** `cf443f22bd5bd037ff7cf9b6a1991f14ea8c8406`.

## 1. Código incorporado REALMENTE a la rama 06

Los cinco frentes se incorporaron por **copias explícitas de blobs GitHub** (no merge de ramas de origen ni reescritura de sus historias). Cada archivo integrado se volvió a leer desde la rama 06 y su blob SHA coincidió con el de la fuente. Quedan como **candidatos aislados y no conectados**; la presencia del código no equivale a funcionamiento integrado o certificado.

| Frente | SHA fuente fijado para copiar | Código nuevo en rama 06 | Pruebas copiadas |
| --- | --- | --- | --- |
| 1 Motor | `fe3bd9331281a840fcdcc308e28b943e6c0ba069` | `lib/detroid/causal-analysis.ts` | `tests/detroid-causal-analysis.test.mjs` |
| 2 Capítulos | `348bb6edd928e073f93b2cd418a83d51281c60b1` | `lib/detroid/scenarios/{types,chapter-02,chapter-03,chapter-04,index,editorial}.ts` | `tests/detroid-scenarios-batch-01.test.mjs` |
| 3 Competencias | `e0001cae6cbf7e650142b39f3e918279210da962` | `lib/detroid/{decision-signals,reviewed-competency-links,competency-coverage}.ts` | `tests/detroid-front3-competencies.test.mjs` |
| 4 Corporativo | `4243c85372a51ad6e65b9e8dd28cd76d900fd62e` | `lib/detroid/enterprise/{contracts,access,synthetic-company}.ts` | `tests/detroid-enterprise-contracts.test.mjs` |
| 5 Experiencia | `183e5053218878dd60c8683eac687d2b52c2ccd8` | `app/components/detroid/experience/{contracts.ts,copy.ts,professional-widgets.tsx,experience-center.tsx,experience.module.css}` | `app/components/detroid/experience/contracts.test.mjs` |

Se añadieron exclusivamente para el Frente 6: `scripts/detroid-workstreams-gate.mjs` y `tests/detroid-workstreams-gate.test.mjs`. Se preservaron `detroid`, `main`, fuente de competencias, pasaporte, API, SQL, migraciones, producción, Stripe y Supabase remoto. Los informes de los frentes siguen perteneciendo a sus ramas originales; este es el informe central de la candidata.

La comparación `lib/detroid/saved-comparison.ts` ya existía en el HEAD base: **no** se duplicó ni se sustituyó. El motor `engine.ts` y el registro activo `server.ts` tampoco se modificaron.

## 2. Inspección y compatibilidad preliminar

Los cinco SHA fuente descienden del mismo corte `fd8be3ca...`; se compararon con `detroid`. En los cambios observados, los archivos de implementación de distintos frentes no se pisan entre sí. No se encontraron conflictos de ruta en los blobs **copiados**. Esto NO demuestra ausencia de conflictos semánticos ni compilación Next/TypeScript.

- **Motor:** nuevo análisis causal puro, solo tras replay de intento terminado, sin inferencia causal empírica.
- **Capítulos:** capítulos 2–4, registro editorial de 24 con 20 solo conceptuales; **no** están registrados como jugables en el servicio actual. Dossiers editoriales deben quedar fuera del bundle de participante.
- **Competencias:** proyecciones de señales y revisión humana, conservando `competency-matrix` y `canonicalCompetencyView`. El booleano `canRead` en un objeto de entrada NO sustituye autenticación real.
- **Corporativo:** contratos y política de permisos de laboratorio; sin adaptador SQL ni RLS. El adaptador de intentos personales actual no soporta organizaciones y NO se conectó a estos contratos.
- **Experiencia:** seis widgets presentacionales, cuatro idiomas y CSS responsive; sin montaje en `app/detroid/page.tsx`, sin llamadas a API y sin interacción de usuario real.

## 3. Evidencias PASS / FAIL / BLOCKED / NOT RUN

| Verificación | Resultado en esta integración | Límite |
| --- | --- | --- |
| Cinco ramas, ancestro base y diferencias reales | **PASS** | Consultas de GitHub por refs; pueden avanzar después del corte fijado |
| Copia exacta de 23 archivos de los frentes (código y pruebas) | **PASS** | Comparación de blob SHA original/candidata; no demuestra ejecución |
| Pruebas locales del nuevo gate `tests/detroid-workstreams-gate.test.mjs` | **PASS 6/6** | Ejecutadas en Node 22.16.0 sobre copia local de los dos archivos del gate; no en checkout completo |
| Pruebas propias de escenarios, motor, competencias, corporativo y widgets sobre rama 06 | **NOT RUN** | Sin checkout del repositorio y dependencias; no atribuir resultados aislados de otros frentes |
| `npm run typecheck`, `npm run build`, regresión `competency-matrix` | **BLOCKED** | Sin clon/dependencias operativas para ejecutar proyecto |
| Browser / Android / accesibilidad / responsive real | **NOT RUN** | CSS estático no certifica tamaños ni interacción |
| Auth/JWT/RLS Supabase QA, tenant cruzado, revocación y transacciones concurrentes | **NOT RUN** | Sin instalación QA ni sesiones verificadas; prohibido tocar remoto |
| Servicio/API real, persistencia y conexiones de integración | **NOT RUN** | Los componentes nuevos no están conectados deliberadamente |
| Workflows base del SHA `fd8be3c` | **FAIL** | CodeZero CI 40405531958, Security 40405531976, Release certification evidence 40405531959; causa técnica no confirmada, sin pruebas ejecutadas de rama 06 |

Resultados aislados declarados por autores de origen: frente 1 **7/7** y TypeScript focal PASS; frente 4 **8/8** y TypeScript focal PASS; frente 5 **5/5** en Node aislado. Frente 2 declara 17 pruebas **NOT RUN**, frente 3 declara 10 pruebas **NOT RUN**. No se suman resultados de autoría para fingir la ejecución conjunta de la candidata.

## 4. Riesgos y conflictos pendientes

1. **Principal riesgo funcional:** todavía falta conectar, bajo una sola política de acceso, motor → registro de escenarios → intento → revisión/candidatos → widgets. Evitar añadir rutas o motores paralelos.
2. **Seguridad corporativa:** `mayUseLaboratory` es política pura, no autorización SQL. Requiere actor de sesión, pertenencia activa, permisos explícitos, RLS y revalidación transaccional; no habilitar multiempresa usando `supabase-attempt-repository.ts` personal.
3. **Competencias:** no insertar señales en `learning_evidence_history` sin revisión humana y correspondencia académica canónica. Repeticiones del mismo caso no cuentan como independencia.
4. **Contenido:** capítulos 2–4 están solamente en español y sin QA completa; cualquier `editorial.ts` tiene notas privadas y nunca debe importarse desde la API/cliente del participante.
5. **UI:** componentes CSS/React todavía sin montaje, build, interacción de teclado, lector de pantalla, sesión revocada o prueba responsive. El test de contrato del frente 5 vive fuera de `tests/*.test.mjs` y requiere ejecución explícita.
6. **B0 y migraciones:** falta reconciliación completa con `main` y esquema de QA real. SQL Detroid continúa DRAFT local; no instalar sin aprobación explícita.
7. **Control de ramas concurrentes:** revisar si los HEAD de origen avanzan después de los SHA fijados; comparar diferencias nuevas antes de importar más cambios. No sobreescribir código ya incorporado sin inspección.

**Defectos de código comprobados en rama 06:** no se ejecutó compilación para demostrar defectos de runtime; ninguno debe etiquetarse PASS. **Bloqueos comprobados:** falta entorno completo de ejecución y evidencias de Auth/RLS/browser; CI base reporta FAIL de causa no confirmada.

## 5. Gate reproducible y orden de integración

`node --test tests/detroid-workstreams-gate.test.mjs` verifica por fixtures faltantes, divergencia, colisiones y revisión de archivos sensibles.

Tras obtener checkout completo y **actualizar únicamente las referencias remotas de lectura** a las cinco ramas, ejecutar:

```bash
node scripts/detroid-workstreams-gate.mjs
node --experimental-strip-types --test tests/detroid-causal-analysis.test.mjs tests/detroid-scenarios-batch-01.test.mjs tests/detroid-front3-competencies.test.mjs tests/detroid-enterprise-contracts.test.mjs
node --experimental-strip-types --test app/components/detroid/experience/contracts.test.mjs tests/detroid-workstreams-gate.test.mjs
node --experimental-strip-types --test tests/detroid-saved-comparison.test.mjs tests/detroid-competency-view.test.mjs tests/competency-matrix.test.mjs
npm run typecheck
npm run build
```

El gate es **read-only/offline**, marca `BLOCKED` ante un frente sin commits/informe o archivos compartidos y aun con resultados limpios devuelve `REVIEW_REQUIRED`, **jamás certificado**. No sustituye TypeScript, build, Auth o browser. La validación E2E debe cubrir dos tenants/roles, pérdida de permisos durante solicitudes, errores/estados vacíos, historiales/revisiones, la ausencia de narrativa futura y los breakpoints reales.

Orden para siguiente ciclo: (1) cotejar origen frente a candidata; (2) pruebas de módulos puros y esquema; (3) revisar contratos y adaptadores reales; (4) conectar escenarios y API **solo tras autorizaciones**; (5) conectar widgets privados; (6) QA completa; (7) revisión humana de seguridad/editorial; (8) plantear incorporación a PR #262 preservando DRAFT hasta el gate.

## 6. Porcentaje y decisión de PR

**Alcance base D1–D14: 27% conservado.** No aumentar por cantidad de capítulos, archivos, commits o cobertura escrita. Alcance ampliado: **N/D**, ya que todavía no hay denominador integral verificable de épicas nuevas. Ningún D/epic completo. La candidata 06 tiene código real y trazabilidad, pero **NO está lista para incorporar al PR #262 como candidato certificado**.

Para pasar de DRAFT a candidato certificado hacen falta: todas las pruebas focales/regresión PASS sobre SHA exacto de 06; `typecheck` y `build` PASS; inventario/CI sin bloqueos críticos; seguridad Auth/RLS/aislamiento multiempresa y revocación reales; escenarios completos y revisiones; UI responsive/accesibilidad/browser; API/persistencia/evidencia canónica sin concesiones automáticas; coherencia con `main` y aprobación explícita antes de cualquier instalación/migración. No hacer merge ni deploy en este estado.
