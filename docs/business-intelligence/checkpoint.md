# Frente 9 — checkpoint técnico, 16 octubre 2026

**Rama:** `workstream/business-intelligence`  
**Base original:** `main@c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`  
**Sin merge, sin deploy, sin cambio de tablas fuente ni configuración compartida.**

## Implementado hasta este ciclo
- Nueve medidas por contrato de lectura; rollups indexados por fecha/indicador/segmento.
- Total de flujo únicamente con cobertura diaria y segmentación completa; snapshots con fecha de última observación y cobertura declarada.
- Aritmética entera segura; validación de datos multitenant y rechazo de duplicados.
- Cifras sintéticas deterministas y visualmente etiquetadas; no son datos de operación.
- Tablero por organización, selección de fechas y segmentos, tendencia gráfica, variaciones interperíodo, descarga de resumen/detalle CSV y XLSX.
- API protegida, lectura RLS con sesión del usuario, acceso limitado a owner/admin, máximo de 30,000 filas y paginación.
- Restricción del modo real mediante `GARCILOGA_BI_APPROVED_VIEW=1`, apagada hasta contar con aprobación de fuente y pruebas RLS de QA.

## Pruebas ejecutadas
- **15/15 pruebas de lógica**: ejecutadas como funciones JavaScript en entorno aislado, incluidas ventanas de 180 días, salto bisiesto, 29,160 registros, overflow, completitud, contaminación entre empresas y validación de adopción.
- Comprobación básica de generación del resumen CSV y sus 13 columnas en el mismo entorno.
- Guardadas pruebas de exportación XLSX (incluye inspección del ZIP) para ejecutar con Node real.
- *No* se corrió `npm test`, `npm run typecheck`, `npm run build`, navegador, ni QA con base de datos real. Sin test runner completo no afirmar compatibilidad verificada con Next.js 16.

## Bloqueos restantes antes del 100%
1. Ejecutar conjunto Node / TypeScript / build y validación XLSX real.
2. Vista y cargas agregadas procedentes de fuentes autorizadas, con revisión de los propietarios de cada módulo.
3. Validar RLS tenant A/B y permisos en Supabase QA; excluir metadatos personales de todos los reportes.
4. Pruebas E2E y accesibilidad en navegador con cuenta simulada y cuenta real autorizada.
5. Perfilado de SQL con EXPLAIN ANALYZE, política de retención y tratamiento de segmentos pequeños; confirmar calidad en cada fuente.

El trabajo sigue en progreso exclusivamente en este frente. La documentación se actualiza sin atribuir información simulada a empresas reales.

## Continuación del ciclo — comprobaciones nuevas

- Adicionado `transport.mjs`, declaraciones TypeScript y pruebas específicas; lectura RLS sólo desde la sesión autorizada.
- Corregida la conversión errónea `Number(null) → 0` y aceptados únicamente enteros decimales seguros no negativos.
- El lector detecta exceso sobre 30,000 filas con una página centinela; no permite informes truncados sin advertencia.
- **Pruebas reales con Node.js 22:** 5/5 casos de transporte superados; fuente y suite contrastadas contra SHA Git de los archivos remotos.
- **Prueba real de XLSX con Node.js 22:** los formatos resumen y detalle pasaron generación y `unzip -t`, se comprobaron workbook, hoja y valor numérico. Archivo `export.mjs` contrastado bit a bit con blob GitHub.
- Los campos ausentes de CSV/XLSX ejecutivos se marcan explícitamente `Sin datos`.
- Todavía faltan el `npm test` total del repo, `typecheck`, build Next y verificaciones RLS/QA autenticadas; se conservan los bloqueos ya enumerados.

## Verificación reproducible: Node.js 22 y XLSX — 16 octubre 2026

**Resultado:** `node --test tests/business-intelligence*.test.mjs` sobre copias locales fieles (SHA Git verificado archivo por archivo) de los tres módulos y sus tres suites BI: **25 pruebas aprobadas, 0 fallidas**. Esto verifica el dominio BI aislado, no la suite completa del monorepo.

**Cobertura:**
- 15 pruebas de indicadores y agregación (ventanas, fechas, cobertura, cifras inválidas, inquilinos, simulados, estrés con 29,160 registros).
- 5 pruebas de transporte de PostgREST (bigint decimales, rechazo de null, paginación, límite y aislamiento).
- 5 pruebas reales de CSV/XLSX (ZIP, hoja, valores, cobertura y valores ausentes).
- Los exportadores de resumen y detalle pasaron `unzip -t`. Ambos libros fueron abiertos mediante un lector de XLSX y las celdas principales coincidieron: `Resumen` y `Indicadores`, respectivamente.
- Durante las pruebas se detectaron dos afirmaciones de pruebas inconsistentes: una validaba la métrica equivocada y otra confundía cero de cobertura con cero de negocio. Ambas corregidas en commit `f7efaab02a3b3c0e38d91f6d35440af178192fd0` antes de ejecutar 25/25 sin fallas.

**Pendiente real y no inferido:** aún NO se ha ejecutado `npm test` completo, `npm run typecheck`, `npm run build` ni browser/E2E desde un checkout completo del repositorio. Tampoco se ha aprobado/desplegado la vista SQL ni probado RLS auténtico con usuarios A/B en Supabase QA. Sin estas evidencias y fuentes reales, el frente sigue abierto; no se habilita modo live ni se despliega.

## Ciclo posterior — verificación de preflight QA (16 octubre 2026)

- Se confirmó `garciloga-qa` activo sobre PostgreSQL 17.11.
- `public.organization_memberships`, `public.organizations` y `public.profiles` existen con RLS; se revisaron sin leer datos personales.
- `public.bi_daily_metrics_v1` y `public.organization_bi_daily_v1` **no existen en QA**: el modo live continúa **bloqueado**. No se creó ningún objeto, ni se modificaron filas en Supabase.
- Se añadió una propuesta BI-only, `docs/business-intelligence/schema-review.sql`, y `qa-preflight.md`.
- Las **4 pruebas estáticas SQL** se ejecutaron en un evaluador JS aislado y aprobaron 4/4: dominios ajenos intactos, vista invoker, permisos select-only y alcance organizacional. **No equivalen** a pruebas SQL ni RLS ejecutadas en base de datos.
- Se eliminó del contrato la propuesta SQL antigua para conservar una sola fuente de revisión.
- Sin merge, PR, build completo, despliegue ni cambios globales.

**Próximo trabajo:** validar la propuesta con PostgreSQL descartable + pruebas RLS de dos organizaciones *después* de autorización de entorno; revisar con productores los feeds de cada KPI. La completitud del BI sigue pendiente.

## Continuación: privacidad de datos reales, filtrado y regresiones — 16 octubre 2026

**Hallazgos cerrados en el código BI aislado:**

- La fuente pública de la propuesta SQL v1 se limita a `segment='overall'` (un dato de organización por día/indicador); de otro modo el acceso directo por PostgREST podría evitar el ocultamiento de segmentos del frontend. Los detalles reales seguirán sujetos a un contrato diferenciado y no se encuentran aprobados.
- El reporte real sin aprobación por segmento se transforma en servidor para remover `segments`, `breakdown` y `observations` antes de llegar a RSC. El detalle CSV/XLSX se rechaza con 403 si no existe una autorización explícita. La demostración mantiene sus datos simulados.
- Se evitó la habilitación global entre organizaciones: para acceso segmentado el módulo comprueba **dos** condiciones: `GARCILOGA_BI_SEGMENTS_APPROVED=1` y que el UUID de la organización esté en `GARCILOGA_BI_SEGMENT_ORG_ALLOWLIST`. Ninguna variable de entorno fue modificada y la propuesta pública de solo totales sigue siendo una restricción independiente.
- La validación de períodos, fechas y filtros UTC se extrajo a `lib/business-intelligence/query.mjs`, con seis pruebas deterministas.
- Se agregaron pruebas que detectan regresiones de autorización en servidor, ruta de exportación y minimización del payload React.

**Verificación de este ciclo:** 35/35 pruebas puras y estáticas del motor, transporte, consultas, privacidad y SQL ejecutadas en entorno JavaScript aislado; adicionalmente 4/4 comprobaciones estáticas del acceso del servidor/API, **39/39 en total**. No se incluye en el total la suite Node de exportaciones (5/5 previamente verificada), para no confundir entornos ni repetir evidencias.

**Bloqueos de salida:** SQL propuesto y no ejecutado; faltan fuentes BI de dominio y el contrato de segmentos, QA con JWT de organizaciones A/B, consulta EXPLAIN, compilación TypeScript/Next completa y E2E/accesibilidad. No hay 100% ni se concede acceso real todavía. Esta rama no se fusionó ni desplegó.

## Ciclo BI posterior al commit 8aad128 — 16 octubre 2026

### Cambios realizados y guardados en la rama
- Evitar duplicación al mezclar el total certificado `overall` con segmentos aditivos: `MIXED_OVERALL_SEGMENTS` detiene el reporte.
- Rechazar datos de fechas externas a la ventana vigente y a la ventana anterior: `OUT_OF_RANGE_ROW` detiene el reporte.
- Preservar enteros monetarios de **16 dígitos** en Excel como texto exacto (Excel solo garantiza 15 dígitos en celdas numéricas). El detalle de CSV evita la reinterpretación automática que podría redondear grandes cantidades.
- Distinguir valores negativos numéricos de cadenas potencialmente ejecutables como fórmulas; la exportación CSV conserva porcentajes negativos numéricos y sigue neutralizando expresiones de texto.
- Extraer la serialización de celda `xlsxCell` como función determinista con declaración TypeScript y pruebas.
- Mostrar importes MXN desde centavos exactos con `BigInt` en una función independiente `formatMXNCents`; se evita la pérdida de centavos al dividir flotantes de grandes valores.

### Evidencia reproducible de este ciclo
- **45/45 pruebas aisladas** ejecutadas en evaluador JavaScript para núcleo, transporte, parser, privacidad, formato, esquema SQL, seguridad de rutas y serialización de celdas. Los módulos y pruebas se leyeron del head exacto de la rama al ejecutarse.
- Las pruebas exhaustivas de ZIP/XLSX a nivel `node:test` y ZIP real necesitan **revalidarse** después de los últimos cambios de exportación. No atribuirles resultado reciente por analogía. El resultado Node 25/25 documentado corresponde a un commit anterior.
- Sigue sin ejecutarse el `npm run typecheck`/`npm run build` del repositorio entero ni E2E de navegador. El aislamiento del entorno impide usar el checkout privado completo con dependencias.
- La propuesta SQL está guardada, **no aplicada** a QA o producción; faltan identidades QA A/B, RLS autenticado, productores reales, datos de conciliación y plan de privacidad para cohortes.

**Estado:** trabajo de Frente 9 en curso, no 100%. Sin fusiones, despliegues, modificaciones de otras ramas o cambios en Supabase.


## Ciclo de validación de exportaciones y fechas — 16 octubre 2026

- La validación de fechas impide `0000-...` y ventanas de comparación anteriores a `0001-01-01`. El motor añadió pruebas de esa frontera.
- La simulación usa módulo euclidiano para que fechas anteriores a 1970 no produzcan conteos negativos; los casos comparados entre ventanas mantienen resultados deterministas.
- `tests/business-intelligence-export-load.test.mjs` reproduce exactamente el límite de **30,000 filas** en CSV y XLSX, recorre el directorio ZIP, descomprime la hoja y verifica **30,001 filas incluyendo encabezados**, sin truncamiento. También comprueba que el resumen no incluya segmentación de detalle.
- **Prueba Node.js 22 ejecutada sobre archivos GitHub reproducidos bit a bit:** la fuente de `export.mjs` coincide con el SHA Git `6e572bf7f7665b4c199743cbe19885155b829b10`, y la prueba de carga coincide con `5f035821f6ac02ccd9affe93c083e259c47995ea`. Se ejecutó `node --test tests/business-intelligence-export-load.test.mjs`: **2/2 pruebas aprobadas**; **no** representa la suite global del repositorio.
- Pruebas separadas con Node generaron XLSX de resumen y detalle; ambos pasaron inspección ZIP/XML y fueron importados por un lector real de hojas de cálculo. Los valores de 16 dígitos se recuperaron como texto exacto, preservando todos sus centavos.
- La hoja Excel ahora fija su encabezado, añade filtro automático y anchos de columna apropiados. El XML generado verificó `state=frozen`, `autoFilter` y los anchos para ambos formatos.
- En una medición local **no representativa de producción** con 30,000 observaciones, la generación CSV tomó ~54 ms y XLSX ~744 ms antes del ajuste visual de columnas; tras el ajuste, el test de generación y validación XLSX a capacidad máxima completó en ~0.9 s. Estas cifras no sustituyen pruebas de carga bajo concurrencia ni métricas de Vercel.
- Las pruebas puras del motor se reejecutaron después de la corrección histórica: **19/19** en evaluador JavaScript aislado. No se confunden con ejecución de `node --test` ni con la compilación de Next.js.

**Faltan antes del 100%:** checkout íntegro con dependencias para `npm test`/TypeScript/Next; ejecución de RLS A/B en QA con datos BI e identidades autorizadas; productores de indicadores reales; E2E accesibles; pruebas SQL EXPLAIN, concurrencia y observabilidad. Continúa bloqueada la activación `live`. Sin merges, despliegues ni modificaciones de bases de datos.

## Ciclo de pruebas HTTP y accesibilidad — 16 de octubre de 2026

**Archivos y propiedad:** `app/bi/[organizationId]/bi-dashboard.tsx`, hoja CSS del tablero, `app/api/bi/[organizationId]/export/route.ts`, `lib/business-intelligence/http-export.mjs` y su declaración TypeScript, además de suites en `tests/business-intelligence-*.test.mjs`. Todos pertenecen exclusivamente al dominio BI.

### Mejoras
- La gráfica del tablero ofrece tabla diaria accesible según el indicador seleccionado, con fechas UTC, valores y adopción; títulos y encabezados semánticos, desplazamiento horizontal y preferencia por movimiento reducido. El componente visual recibe exclusivamente el resumen ya filtrado, nunca las observaciones crudas.
- La ruta Next.js delega el manejo HTTP al adaptador BI propio, que sigue invocando `loadBIReport` para verificar membresía y perfil antes de devolver el archivo. No usa `service_role`.
- El adaptador maneja parámetros duplicados e inválidos, protección por organización del detalle real, errores genéricos sin datos sensibles, `private, no-store`, `Vary: Cookie` y CSV/XLSX.
- Se ajustaron las pruebas estáticas para comprobar el nuevo límite de seguridad en el adaptador. En pruebas de `Response`, el BOM CSV se verifica sobre los bytes `EF BB BF`, porque `Response.text()` elimina la marca BOM al decodificar.

### Verificación y alcance exacto
- **Node.js 22:** `node --test tests/business-intelligence-http.test.mjs` pasó **5/5** con `http-export.mjs`, `query.mjs`, `privacy.mjs` copiados idénticos a los blobs GitHub (`43654fa34ea19749d69a58e42c0aa6b92b58cb36`, `25162c7c71103a4a2a850874b0638e0b2a4b6c25`, `fc72da43e9e4c2e188edac38c33741a7901f6fb3`) y la suite SHA `1e286f9168f97f7f22658a7211e11898d9995898`. **Importante:** el motor de reportes fue sustituido por un doble de prueba exclusivamente en esta ejecución, de modo que es una prueba real del adaptador HTTP y los formatos, no una prueba integrada del repositorio completo.
- **Evaluación JavaScript aislada:** 10/10 casos de respuesta HTTP sobre el código exacto GitHub, con `Response/URL` simuladas y generadores de exportación sustituidos; 4/4 comprobaciones estáticas de fronteras de autorización; 3/3 comprobaciones estáticas de accesibilidad.
- **GitHub checks:** el commit de la rama no tiene estados de CI reportados. No afirmar que `npm run typecheck`, `npm run build`, ni un E2E autenticado se hayan realizado.
- **QA y producción:** no se modificó Supabase, no se activó el modo `live`, no hubo merge ni despliegue.

### Pendiente antes de cerrar el Frente 9
Un checkout completo para el `tsc` del proyecto y build Next.js; RLS verificada mediante tokens de dos organizaciones en Supabase QA; feeds agregados autorizados; accesibilidad E2E real y rendimiento bajo concurrencia; aprobación de privacidad específica para segmentación real.

## Ciclo: calidad de datos y seguridad BI v1 — 16 octubre 2026

- Motor y tipos: `quality` resume KPI disponibles, ausencia de datos, flujos incompletos, cortes desactualizados y adopción no calculable, exclusivamente desde datos agregados. El tablero muestra ese diagnóstico sin observaciones individuales.
- Se declara `runtime='nodejs'` para exportar XLSX con `node:zlib`.
- La lectura real valida **todas** las filas contra el contrato público v1: sólo `segment='overall'`. Una vista mal configurada devuelve error seguro, incluso si hay aprobación para detalle.
- Pruebas aisladas ejecutadas desde GitHub: **21/21** motor; **5/5** privacidad; **5/5** seguridad HTTP/servidor; **3/3** verificación estática de calidad de UI y runtime. No equivalen a build, E2E o suite global.
- Intento de ejecutar suites combinadas bloqueado por límites del entorno; no se computa como éxito.
- Continúan pendientes `npm test`, `typecheck`, build Next.js, QA con RLS y usuarios A/B, fuentes autorizadas y pruebas de accesibilidad con navegador. Sin cambios a QA/producción, merge ni despliegue.

## Comparaciones alineadas y cobertura anterior — 16 octubre 2026

- Las variaciones porcentuales de métricas `snapshot` sólo se calculan cuando el último dato del período actual y del anterior coincide exactamente con la fecha de cierre respectiva. Se rechazan porcentajes engañosos si uno de los cortes está desactualizado, con estados `stale_current` o `stale_previous`.
- Cada indicador ahora expone `previousCoveredDays`, `previousExpectedDays`, `previousAsOfDay` y `comparisonStatus`. También se diferencian valores faltantes y base histórica cero.
- El tablero muestra la razón de que un cambio no sea comparable y la cobertura anterior; los ingresos del tablero se etiquetan **MXN (pesos)** mientras que la exportación numérica conserva enteros originales de **centavos MXN**.
- El resumen ejecutivo pasa de 13 a **17 columnas** con las cuatro columnas anteriores; se ampliaron anchos Excel y filtros para cubrir `A:Q`.
- **Pruebas aisladas ejecutadas:** 23/23 pruebas del motor desde el código del commit que implementó el cambio, más 8/8 verificaciones independientes de estructura del resumen, centavos y estados. Revisión del contrato de exportación pendiente de la siguiente ejecución Node de XLSX; no declarar `npm test`, `npm run typecheck` ni `npm run build` como aprobados.
- Los cambios están limitados a BI y no activan la vista SQL real. Sin merge ni despliegue.

## Comparaciones interperíodo y preflight QA — 16 octubre 2026

**Nuevo código en este checkpoint**
- Las variaciones `snapshot` requieren que la observación del corte actual esté fechada exactamente en el cierre actual, y la observación anterior en el cierre previo. Si alguna no coincide, `changePct=null`, con estado explicativo. Se preservan los conteos observados; no se inventa una actualización.
- Las medidas devuelven `previousCoveredDays`, `previousExpectedDays`, `previousAsOfDay` y `comparisonStatus`. Estados: `valid`, `missing_current`, `missing_previous`, `stale_current`, `stale_previous`, `zero_baseline`.
- La exportación de resumen amplía su esquema de 13 a **17 columnas** y el filtro Excel ahora llega a la columna Q. Se conserva `MXN_cents` en archivos y pesos MXN solo en el tablero.
- Se añadieron pruebas especializadas de motor, exportación y contrato de UI.

**Pruebas comprobadas:** 23/23 casos del motor ejecutados en entorno JavaScript aislado, 8/8 comprobaciones de resumen/comparabilidad, y 3/3 comprobaciones estáticas de UI/exportación. No equivalen a Node completo, build Next.js, TypeScript ni E2E con sesión. La suite integral sigue pendiente de infraestructura de ejecución.

**Preflight read-only Supabase QA:** PostgreSQL **17.11**; `public.bi_daily_metrics_v1` y `public.organization_bi_daily_v1` **siguen ausentes** en `garciloga-qa` al consultar `to_regclass`. No se ejecutó DDL. El modo real **no** está listo ni habilitado; no puede probarse RLS de esos objetos hasta que exista la vista aprobada y datos de test.

Sin modificaciones a otros dominios, merges, activación de producción ni cambios de base de datos.

## Ciclo de precisión porcentual y comparabilidad — 16 octubre 2026

**Cambios reales en la rama BI:**
- El cálculo de `changePct` utiliza ahora `preciseChangePercent(value,previous)` con `BigInt` para conservar la precisión de enteros seguros. La salida se redondea a décimas con empates hacia +∞ (equivalente al redondeo `Math.round` anterior). Los valores originales de origen no se modifican.
- Si la variación excede el rango seguro, `changePct=null` y el nuevo estado `comparisonStatus='unsafe_ratio'` explica por qué no debe mostrarse un porcentaje numérico. La interfaz muestra la causa.
- La sección de calidad distingue `availableMeasures` de `comparableMeasures` y expone `notComparableMeasures`; evita confundir un dato existente con una comparación histórica válida.
- Suite BI ampliada con condiciones de redondeo exacto, cocientes extremos, variaciones imposibles de representar y calidad de comparabilidad. El exportador ejecutivo ya transporta `unsafe_ratio` y `Sin datos` sin perder los montos de entrada.

**Evidencia de este ciclo:** 26/26 pruebas del motor y cálculos ejecutadas en evaluador JS aislado desde el código de la rama; 5/5 comprobaciones de exportación para un caso extremo realista de regresión numérica (valores sintéticos); 4/4 pruebas estáticas de calidad de UI/tipos. **No** equivalen a `node --test` de toda la rama, `npm test` del repo, `tsc`, build Next.js o E2E. No se tocó Supabase.

**Bloqueos de entrega inalterados:** aún no existe el modelo de lectura BI v1 en Supabase QA, no hay fuentes de producción certificadas, falta probar RLS A/B autenticado, build, E2E y carga. Ningún merge ni despliegue.

## Paginación real por PostgREST con conteo exacto — 16 octubre 2026

**Corrección:** el lector BI comprueba que cada página pertenece a la misma organización, que sus filas contienen claves de orden válidas, que no se repiten tuplas `(day,segment,metric)` y que la fecha no retrocede. La validación no presupone que la colación textual PostgreSQL sea igual al orden lexicográfico de JavaScript.

Para el modo real `source.ts` pide `count:'exact'` en **cada página** de la vista RLS y obliga `requireCount:true`; el transporte compara los totales autorizados entre páginas. Una página corta ya no equivale automáticamente al final: se continúa hasta recuperar todas las filas que indica el conteo. Cambios de conteo, páginas vacías prematuras, orden defectuoso o registros duplicados detienen el reporte; valores mayores de 30,000 se rechazan. Se limitan también las solicitudes consecutivas a 96 para contener el coste de un proveedor mal configurado.

**Pruebas aisladas del lector:** **12/12 aprobadas** tras incluir conteo incompleto, totales variables, rechazos sin conteo, solapamientos y presupuesto de solicitudes. El cambio no utiliza claves privilegiadas ni crea tablas. **Límite de esta garantía:** un conteo constante no detecta necesariamente cambios concurrentes que alteren filas sin cambiar el número total; hasta contar con snapshot/materialización inmutable, no afirmar consistencia transaccional.

**Pendiente:** validar esta lectura contra la vista BI v1 cuando esté aprobada y creada en Supabase QA, con RLS A/B, límites reales del proveedor, planes EXPLAIN y mediciones de latencia. La vista aún no ha sido desplegada.

## Ciclo de consistencia de cohortes y autorización — 16 octubre 2026

**Protección cruzada de organización:**
- `canReadBIOrganization(context,organizationId)` exige administrador de la organización, una coincidencia exacta del UUID de organización (normalizando mayúsculas), membresía owner/admin y un cliente `supabase.from` utilizable. Es defensa adicional sobre `companyContext`; no sustituye la sesión ni RLS.
- `source.ts` ejecuta la comprobación y rechaza el contexto como 404. El control incluye `!context` para preservar el estrechamiento de tipo de TypeScript antes de referenciar sus propiedades.

**Calidad de adopción:**
- El indicador de adopción global sólo se calcula si los segmentos diarios presentes para usuarios activos y registrados coinciden exactamente. Si no coinciden, el resultado es `null` (desconocido), no cero.
- Se valida que ningún segmento informado tenga más usuarios activos que registrados, incluso si el total global no excede 100%.
- El cociente porcentual se calcula a décimas con enteros `BigInt`, evitando errores de precisión en poblaciones grandes.

**Pruebas ejecutadas:** 29/29 del motor con escenarios adicionales de cohortes diferentes, fracciones exactas y anomalías por cohorte; 6/6 de privacidad y autorización; 5/5 de seguridad estática antes del último ajuste de estrechamiento de TypeScript. Tras ese ajuste, las 5/5 comprobaciones de seguridad volvieron a aprobarse. La suite combinada de motor+privacidad+seguridad aprobó 40/40 antes del pequeño ajuste de nulos. Todas estas ejecuciones fueron aisladas sobre el código GitHub; no son `tsc`, un build Next, ni E2E autenticado.

**Pendientes para entrega:** entorno con dependencias para `typecheck` y `next build`; vista BI aprobada en Supabase QA y pruebas de tokens RLS entre organizaciones; autorización de productores agregados reales; E2E de navegador y pruebas de observabilidad/concurrencia. No se ejecutó SQL, no se habilitó `live`, no hubo merge ni despliegue.

## Ciclo de validación numérica y serialización segura — 16 octubre 2026

**Cambios de código y regresiones reproducibles:**
- Adopción: si hay DAU positivo y `registered_users=0`, el motor devuelve `INCONSISTENT_ADOPTION_COUNTS` en lugar de ocultar la incoherencia con `null`. Cero/cero sigue siendo `Sin datos`; se rechazan las cifras imposibles de cohortes individuales incluso cuando el agregado parece válido.
- CSV/XLSX: funciones de celdas rechazan valores numéricos no finitos (`NaN`, `±Infinity`) y números enteros fuera de `Number.MAX_SAFE_INTEGER`, antes de producir archivos que podrían redondear o corromper valores.
- XLSX: el serializador XML reemplaza controles XML 1.0 prohibidos y sustitutos UTF-16 aislados por `U+FFFD`, preservando las parejas Unicode válidas (por ejemplo emojis) y el escape HTML/XML normal.
- Transporte: compara UUID válidos de organización de forma insensible a mayúsculas, conservando la validación estricta de UUID y el aislamiento del tenant. Los IDs de otros tenants siguen prohibidos. No cambia la autorización del servidor ni la consulta RLS.
- Nuevas pruebas en el motor, transporte y exportador cubren específicamente los anteriores casos.

**Verificación real de alcance de esta conversación:** motor, transporte, parser de filtros, privacidad y formato: **60/60** pruebas de fuente ejecutadas con un evaluador JavaScript aislado sobre blobs GitHub vigentes. Las funciones CSV/XLSX de celda recibieron **12/12** comprobaciones aisladas para numéricos inválidos y exactitud; XML 1.0 se comprobó para controles, carácter aislado, emoji y escapes. Estos números pertenecen a subconjuntos distintos y **no equivalen** a una suite `node --test` completa, una compilación de TypeScript, build Next.js ni E2E.

**Sin autorización de despliegue ni modificaciones de QA/prod:** no se habilita `GARCILOGA_BI_APPROVED_VIEW`. Continúan pendientes el checkout ejecutable completo, test end-to-end autenticado, vista BI v1 revisada/aprobada con RLS A/B, productores de datos y pruebas de concurrencia/snapshot.

## Ciclo de tendencias agregadas exportables — 16 octubre 2026

- Se añadió **`scope=trend`** a exportaciones CSV y Excel y dos enlaces en el tablero. El nuevo archivo contiene un registro por fecha UTC con nueve KPI, unidad de cada uno, adopción diaria, fuente explícita y huecos marcados `Sin datos`.
- La implementación depende exclusivamente de `report.trend`, sin leer `report.observations`, nombres de cohortes o IDs de organización. Continúa la autenticación y control del tenant en `loadBIReport` antes del transporte HTTP; las restricciones SQL v1 `overall` y la puerta de habilitación de datos reales se conservan.
- Se conservaron los scopes `summary` (17 columnas) y `detail` (restringido para live). Excel ofrece hoja `Tendencia`, encabezado congelado, anchos de columna y filtro dinámico.
- **Verificación aislada:** 35/35 pruebas del motor antes del cambio de exportación y 12/12 comprobaciones de contrato/CSV de tendencias después del cambio; 12/12 comprobaciones estructurales de vínculos, endpoint y libro. Se añadieron suites Node para XLSX, permisos, ausencia de filas detalladas y límites de precisión; **no** se ha ejecutado aún `node --test` de esas suites nuevas ni un `next build`, por falta de checkout completo accesible en este entorno.
- No se tocó QA ni producción; queda pendiente la revisión real de RLS, calidad de productores y E2E de navegador.

## Integridad del reporte exportado y unidades — 16 octubre 2026

- Se incorporó una tabla detallada compartida `detailTable(report)` para exportaciones CSV y XLSX. Las seis columnas son: `Dia UTC`, `Indicador`, `Segmento`, `Valor`, **`Unidad`** y `Fuente`. La columna de ingresos mantiene `MXN_cents`, nunca pesos; el motor financiero no se recalcula en BI.
- El mapeo de unidades se deriva de los nueve indicadores tipados del reporte. Una observación con métrica no reconocida aborta la exportación con `INVALID_EXPORT_METRIC` y no produce celdas de unidad vacías. El filtro XLSX detallado cubre ahora `A:F`.
- El adaptador HTTP revalida las propiedades de respuesta del loader antes de serializar: `organizationId` canónico, `source`, `bounds.from`, `bounds.to` y `selectedSegment` deben coincidir con los filtros solicitados. Ante cualquier discrepancia devuelve `503 REPORT_UNAVAILABLE` y evita descargar datos de un tenant o fuente distintos. Este control se suma a la autorización ya implementada por `loadBIReport`, no la sustituye.
- Pruebas nuevas de regresión en `tests/business-intelligence-export.test.mjs` y `tests/business-intelligence-http.test.mjs` cubren unidades, libros detallados y rechazo de respuestas cruzadas de tenant/filtros.
- **Verificación ejecutada en esta conversación:** 5/5 comprobaciones funcionales aisladas de metadatos de exportación; 6/6 comprobaciones de contrato HTTP; **9/9 escenarios de petición-respuesta** ejecutados con el código fuente del adaptador y del motor en un runtime JS aislado con reemplazos mínimos de objetos web (no `node --test` real). No sumar estos subconjuntos como sustituto de suite end-to-end.
- Intento de obtener checkout por `git ls-remote` bloqueado por DNS privado del entorno; hay Node 22 local, pero no están materializados todos los archivos y dependencias del repositorio. No declarar `npm test`, `npm run typecheck`, `next build` ni E2E como ejecutados. El checkout/CI sigue pendiente de acceso y de cuota.
- Mantener la vista BI real inhabilitada hasta aprobación y verificación RLS de QA. Sin merges ni despliegues.

## Ciclo de cobertura de flujos actual/anterior — 17 octubre 2026

**Hecho:** `assessBIQuality` diferencia los cuatro indicadores diarios de tipo *flow* de los cinco *snapshots*. Los datos de flujo exigen cobertura completa de cada día UTC. La calidad calcula `totalFlows`, `completeCurrentFlows`, `completePreviousFlows` e `incompletePreviousFlows`, conservando el campo existente `incompleteFlows` para el período actual.

**Visualización:** el panel muestra cobertura de ambos períodos de forma separada, nombra los indicadores de flujo con días faltantes y explica que incluso la cobertura completa no equivale a exactitud certificada de origen. Las métricas *snapshot* no se cuentan como si necesitaran todos los días del período para proporcionar su último valor válido.

**Verificación:** 36/36 pruebas aisladas del motor y 5/5 controles estáticos de calidad de la interfaz. Se incorporaron pruebas que distinguen cobertura parcial en el período actual y completo en el anterior, además de datos simulados totalmente cubiertos. No se ha ejecutado `node --test`, `tsc`, `next build` ni E2E autenticado desde un checkout real, por ausencia del checkout completo; no atribuir esas certificaciones al ciclo.

**Aislamiento:** sin DDL en Supabase QA, sin acceso Stripe Live, sin merge ni despliegue. Sigue pendiente la vista BI v1 bajo RLS comprobado y su productor con fuentes certificadas.

## Cierre productivo — 21 octubre 2026

Integrada la rama en `ccr-5347f004-ajtr4q` sobre `main` actual. Entregados: migración `20261021180000_business_intelligence_v1.sql`, productor diario idempotente y serializado, worker `/api/cron/bi-refresh` con `CRON_SECRET`, cron de Vercel 00:20 UTC, conectores RR. HH., uso, soporte, finanzas (ledger Stripe) y CRM (registrado, apagado hasta que existan sus tablas), traducciones del tablero y acceso desde el panel de empresa. Verificado con la suite completa, typecheck, build Next 16, PGlite (RLS multiempresa) y PostgreSQL 16 real (concurrencia). Pendiente solo lo que requiere aprobación: aplicar la migración en QA/producción, definir `CRON_SECRET` y activar `GARCILOGA_BI_APPROVED_VIEW`. Ver `production-runbook.md`.
