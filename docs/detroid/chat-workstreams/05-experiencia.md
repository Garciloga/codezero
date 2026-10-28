# Garciloga · Detroid · Frente 5 · Experiencia profesional y widgets

**Fecha:** 26 de octubre de 2026. **Repositorio:** `Garciloga/codezero`.
**Integración maestra:** PR #262, rama `detroid`, DRAFT; no se ha escrito en ella.
**Rama exclusiva:** `feat/detroid-chat-05-experiencia`.
**SHA inicial registrado:** `fd8be3ca651be71040e143ce688a525cc404cf45`, HEAD verificado de `detroid` al crear la rama.
**Progreso Detroid D1–D14:** 27% conservado. Alcance ampliado: N/D. Ningún incremento del progreso general sin integración, QA y recálculo del denominador.

## Restricciones respetadas

Solo se crearon archivos bajo `app/components/detroid/experience/` y se actualizó este documento.
No se editaron `app/detroid/page.tsx`, `app/components/detroid-player.tsx`, `app/components/detroid-journey.tsx`, API, autenticación, temas globales, soporte, `main`, `detroid`, Supabase, Stripe o producción. No se desplegó ni se construyó APK.
Los componentes NO realizan fetch, no crean sesiones, no verifican permisos por sí mismos y no asignan certificados.

## Bloque 1 · Centro de experiencia y seis widgets

Archivos incorporados:

- `contracts.ts`: contrato discriminado de estados; fuente explícita para campaña, práctica, entrega y objetivos. Sin denominador autorizado el progreso muestra estado desconocido; nunca calcula un porcentaje de capítulo usando nodos vistos.
- `professional-widgets.tsx`: trayectoria, decisión pendiente, avance de etapa, revisión humana, práctica siguiente y objetivos de aprendizaje.
- `experience-center.tsx`: panel visual y estados auténticos de carga/vacío/error/acceso denegado.
- `copy.ts`: traducciones ES/EN/PT/FR, sin alterar `lib/localization/`.
- `experience.module.css`: estilos CSS-module responsive con tokens `--user-*` existentes y verde Garciloga.
- `contracts.test.mjs`: cinco pruebas de contratos en Node.

## Bloque 2 · Árbol de decisiones (código candidato aislado)

Archivos incorporados:

- `tree-projection.ts`: proyección pura desde `Journey` **ya autorizado**. Dibuja a lo sumo 7 nodos del camino recorrido por ventana, con límite duro de 12 aunque se inyecte un tamaño diferente. Solo crea enlaces de recorrido respaldados por `journey.edges`; los enlaces causales exigen un `effect.observedSequence` real y una `causeSequence` visible. No enumera ni adivina escenas/efectos futuros.
- `tree-projection.test.mjs`: nueve pruebas, incluida una entrada sintética de 10 000 nodos y casos de enlaces ausentes, cambios de ventana, efectos observados y secuencias no contiguas.
- `tree-copy.ts`: etiquetas ES/EN/PT/FR del árbol; accesibilidad y aclaración sobre ramas ocultas.
- `decision-tree.tsx`: visor cliente puramente visual; selección, zoom 75–150%, scroll nativo táctil/trackpad, navegación con flechas/Inicio/Fin, anterior/siguiente/punto actual, conexiones SVG, panel de causa con enlace al evento histórico, alternativa textual paginada y anuncio de selección.
- `decision-tree.module.css`: aislamiento de ancho, tarjetas de alto contraste, conexiones sólidas vs. causales discontinuas, temas existentes de Garciloga, tamaños táctiles ≥44px, preferencia de movimiento reducido.

**Semántica precisa:** `Journey` expone únicamente la ruta visitada y las elecciones del nodo actual. Por tanto el visor representa un **árbol parcial del recorrido conocido**, con consecuencias observadas; NO muestra el árbol completo con alternativas ocultas y NO simula ramas inexistentes. La exploración hipotética debe permanecer en el servicio existente y en el frente 1, sin replicarse aquí.

## Contrato de integración (trabajo exclusivo del integrador)

1. Recuperar `AttemptJourney` mediante la sesión/servicio autorizados existentes, sin aceptar `Journey` reconstruido desde el navegador, JSON de usuario o escenarios completos. No hay nuevas consultas en los componentes.
2. En el contenedor ya existente y *solo después de autorización* montar, por ejemplo:

   ```tsx
   <DetroidExperienceCenter key={attempt.id + ':' + attempt.revision} view={{kind:'ready',journey:attempt}} locale={locale}/>
   <DetroidDecisionTree key={attempt.id + ':' + attempt.revision} journey={attempt} locale={locale}/>
   ```

   Importar desde `app/components/detroid/experience/experience-center` y `app/components/detroid/experience/decision-tree`. Cuando cambien id/revisión, remontar para no mantener una selección de un intento anterior.
3. Al recibir 401/403/404, revocación o cambio de identidad, retirar **inmediatamente** ambos componentes y borrar proyección/autorización en el controlador; nunca enseñar el recorrido anterior mientras se revalida. No reutilizar props tras revocación.
4. No insertar dentro del visor `DetroidJourney` actual ni recrear su lógica de escritura, navegación, soporte o autenticación. La decisión se toma y guarda exclusivamente en el reproductor actual.
5. Obtener `StageSnapshot` de la campaña legítima con cantidad terminada/total verificadas. Sin total, omitir el campo. No usar 24 capítulos como denominador inferido.
6. `delivery` proviene de `readSubmission` (con verificación de id/revisión). Estado reviewed significa revisión humana, no certificación. `nextPractice` solo de debrief autorizado; `goals` solo de plan autorizado, nunca fabricados.
7. Conservar el scheduler y control de tema ya existentes (claro 08:00–19:00, oscuro fuera), así como navegación y soporte de Garciloga. CSS local utiliza `--user-*` y no programa el reloj.
8. Pruebas del integrador: sesiones reales, revocación, acceso cruzado, lectores de pantalla, navegación únicamente con teclado, zoom del sistema 200%, 320/360/390/768/1280/1920px, temas claro/oscuro, scroll táctil Android en red lenta, prefetch/caché de rutas, y regresión del reproductor. QA web Android **no** equivale a compilación APK.

## Evidencia de pruebas y limitaciones

| Gate | Resultado | Nota |
| --- | --- | --- |
| Proyección de widgets (Node local) | PASS 5/5 | Código puro, sin UI |
| Proyección de árbol (Node local) | PASS 9/9 | Entrada sintética de 10 000 nodos incluida |
| Total focal ejecutado localmente | **PASS 14/14** | `node --experimental-strip-types --test app/components/detroid/experience/contracts.test.mjs app/components/detroid/experience/tree-projection.test.mjs`, Node 22.16 |
| Sintaxis de archivos candidatos TS/TSX | PASS (0 diagnósticos) | API `typescript.transpileModule` en copia local; no reemplaza tipado |
| GitHub (código publicado y aislamiento) | PASS | Lectura y comparación de rama |
| TypeScript del repositorio | **NOT RUN** | Sin checkout completo ni dependencias React/Next de ese repo |
| `npm run build` | **NOT RUN** | Sin checkout completo ni dependencias |
| React SSR/DOM y navegador | **NOT RUN** | Sin entorno de UI real |
| QA Android web y APK | **NOT RUN** | Sin evidencia de dispositivo ni compilación |

Para revalidar al integrar:
```bash
node --test app/components/detroid/experience/contracts.test.mjs app/components/detroid/experience/tree-projection.test.mjs
npm run typecheck
npm run build
```
Y posteriormente las pruebas de componente con React y E2E de permisos/visual. El comando Node local requirió `--experimental-strip-types` por usar Node 22.16. Los 14 PASS **no** certifican accesibilidad o disponibilidad en producto.

## Siguiente bloque cuando el usuario escriba CONTINÚA

Crear `saved-attempt-comparison` exclusivamente presentacional y tipado, consumiendo la proyección del servicio autorizador por desarrollar (del candidato puro `lib/detroid/saved-comparison.ts`). Vista responsive lado a lado/apilada con diferencias de decisiones, ayuda, razonamiento y métricas simuladas, nulos para nodos no visitados, estados vacíos/errores y mensaje de no evidencia independiente. No acceder a dos intentos directamente desde este frente; el integrador deberá conectar servicio/API seguros y revocación de ambos.


## Bloque 3 · Comparador de intentos guardados (candidato UI aislado)

Fecha: 2026-10-26. Se conserva la misma rama exclusiva con base histórica `fd8be3ca651be71040e143ce688a525cc404cf45`. Código agregado **sin conectar** `saved-comparison.ts` a ningún servicio/API real ni exponer datos personales.

Archivos nuevos bajo `app/components/detroid/experience/`:
- `comparison-projection.ts`: contrato `SavedComparison = ReturnType<typeof compareSavedAttempts>` del motor actual, discriminador explícito `source: 'authorized_personal_comparison'`, validaciones defensivas de IDs/revisiones diferentes, versión/caso, decisiones por nodo, ausencia `null`, asistencia y métricas finitas, y paginación acotada a seis filas.
- `comparison-projection.test.mjs`: nueve escenarios focales de autorización *declarada en la proyección*, nulos de bifurcaciones, secuencias independientes, corrupción de contrato, métrica inválida y paginación de 10 000 filas sintéticas. **No prueban autorización real del servidor.**
- `comparison-copy.ts`: ES/EN/PT/FR sin editar la localización compartida.
- `saved-attempt-comparison.tsx`: presentación solo lectura, con estados loading/empty/error/denied/unavailable, dos columnas para elecciones/justificaciones/confianza declarada, fila de asistencia individual, métricas finales B−A, paginación accesible y avisos sobre evidencia no independiente.
- `saved-attempt-comparison.module.css`: tarjetas de alto contraste con tokens actuales de Garciloga, verde de marca, responsive con columnas apiladas en móvil, foco de teclado y movimiento reducido.

**Límite semántico:** el candidato `lib/detroid/saved-comparison.ts` ofrece diferencias de métricas finales simuladas, no consecuencias causales por decisión ni mejora temporal calibrada. La UI no atribuye efectos que este contrato no expone. Tampoco muestra puntajes de competencias, clasificaciones de aptitud laboral, ganador, nivel, certificado o evidencia independiente. Cuando un nodo no aparece en uno de los recorridos, se muestra *no visitado*, no *elección incorrecta*. Las etiquetas A/B no son cronológicas.

### Integración pendiente para Frente 6

El futuro servicio necesita autenticar al usuario, validar propiedad personal de **ambos** intentos, comprobar revocación/permisos en cada lectura, id y revisión esperados de cada intento, ambos terminados y mismo escenario/versionado confiable del servidor, y política de comparación. Nunca aceptar comandos ni métricas producidos por el navegador. El comparador puro del frente 1 **no es un límite de autorización**.

Tras esa validación, el integrador podrá componer:

```tsx
import SavedAttemptComparison from '@/app/components/detroid/experience/saved-attempt-comparison';
// `value` ya se obtuvo con permisos vigentes de AMBOS intentos; no desde JSON libre del navegador.
<SavedAttemptComparison
  key={value.left.id + ':' + value.left.revision + ':' + value.right.id + ':' + value.right.revision}
  locale={locale}
  metricNames={detroidCopy(locale).journey.metricNames}
  view={{kind:'ready',source:'authorized_personal_comparison',comparison:value}}
/>
```

Hasta disponer de API privada con `no-store` y revisiones exactas, usar `view={{kind:'unavailable'}}`. El controlador debe retirar los dos intentos inmediatamente ante 401/403/404, cambios de identidad, revocación y conflictos 409; un estado `denied` debe recibir **cero datos de comparación**. No persistir razones personales en el cliente ni compartirlas entre empresas. Sin permiso real no debe existir ninguna pantalla accesible con la comparación.

### Validación de este corte

- **PASS 9/9** focales: `node --experimental-strip-types --test app/components/detroid/experience/comparison-projection.test.mjs`, Node v22.16.0 local.
- **PASS 23/23** acumuladas del Frente 5 (5 contratos iniciales + 9 árbol + 9 comparación), con las tres pruebas `*.test.mjs` invocadas explícitamente.
- **PASS (sintaxis)**: `typescript.transpileModule` sobre tres archivos TypeScript/TSX de este bloque, 0 errores de sintaxis; no es un typecheck completo.
- **NOT RUN**: `npm run typecheck`, `npm run build`, React SSR/hidratación, Playwright, lectores de pantalla reales, Android en dispositivo y APK.
- **NOT INTEGRATED/NOT DEPLOYED**: la UI es candidata y aislada en GitHub.
- Ningún incremento del progreso: Detroid **27% base**, ampliado **N/D**.

**Próximo bloque solicitado con CONTINÚA:** panel visual de competencias, enlazable exclusivamente a la lectura canónica de `lib/detroid/competency-view.ts` mediante props autorizadas. Mostrar cobertura suficiente/pendiente/insuficiente, evidencias y objetivos requeridos sin convertir nulos en nivel 0, sin niveles inventados ni certificaciones. No reemplazar `competency-matrix.ts` ni editar APIs.



## Bloque 4 · Panel de competencias canónicas (sin integración a producto)

**Corte:** 26 de octubre de 2026 · rama exclusiva `feat/detroid-chat-05-experiencia` · base histórica invariable `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 continúa DRAFT, sin fusionar ni desplegar este frente.

Se inspeccionó `lib/detroid/competency-view.ts`, `lib/competency-matrix.ts`, `app/competencies/page.tsx` y el consumidor existente `app/components/enterprise/competency-provenance.tsx`. **No** se reimplementó la matriz/rúbrica ni se copió autorización, navegación, almacenamiento o tema.

Archivos nuevos en `app/components/detroid/experience/`:
- `competency-projection.ts`: contrato tipado `ReturnType<typeof canonicalCompetencyView>` (import `type`), discriminador de vista autorizada, validación defensiva de alcance individual/organización, `contractVersion=1`, fecha de lectura, niveles, estados, fuentes y conteos; recuento de **categorías de cobertura**, no porcentaje de dominio. Búsqueda/filtrado y paginación máxima de 6 competencias.
- `competency-projection.test.mjs`: 10 pruebas focales, con nulos frente a ceros, registros pendientes que no deben presentarse como suficientes, ámbito organizacional válido/no válido, fechas, fuentes duplicadas, conteos, filtros y lote sintético de 10 000 filas.
- `competency-copy.ts`: textos ES/EN/PT/FR exclusivamente locales al frente.
- `competency-panel.tsx`: panel read-only, resumen de cobertura suficiente/pendiente/insuficiente, contexto y versión del perfil, búsqueda, filtro, tarjetas y detalles con nivel **validado** si existe, señal provisional claramente etiquetada, objetivo de puesto, observaciones y casos independientes; revisión humana y estados loading/empty/error/denied/unavailable.
- `competency-panel.module.css`: 3 tarjetas-resumen, tarjetas de competencias en 2/1 columnas, mínimo táctil 44 px, color/contraste con tokens de Garciloga `--user-*`, soporte claro/oscuro externo, sin scheduler de temas, soporte de movimiento reducido.

Se evita materializar `sourceRefs` como enlaces/identificadores públicos en estas tarjetas. La UI nunca transforma `validatedLevel:null` en 0/4, nunca usa un target para afirmar competencia alcanzada y nunca emite puntajes/certificaciones. No interpreta competencias sin evidencia como falla demostrada. La misma observación puede apoyar múltiples competencias; no se suman observaciones globales como si fueran pruebas independientes. Los conteos de cobertura únicamente clasifican la proyección autorizada y **no son porcentaje de maestría**.

### Contrato de integración para Frente 6

Usar el lector existente `trainingPerson`/equivalente autenticado, con comprobación actual de persona, ámbito individual/organización, membresía/rol, vigencia y autorización de cada consulta. No entregar a este componente eventos, evidencias sin procesar, IDs de otras personas, puntajes reconstruidos en cliente ni perfiles inventados. Cuando el lector no esté disponible se utiliza `kind:'unavailable'`, no un perfil ficticio. En el contenedor ya protegido, una vez hecha la autorización:

```tsx
import DetroidCompetencyPanel from '@/app/components/detroid/experience/competency-panel';
// competencySnapshot se obtuvo mediante trainingPerson(...).competencyView tras
// resolver y validar sesión/contexto de este usuario; no desde la entrada del cliente.
<DetroidCompetencyPanel
  key={[competencySnapshot.context.kind, competencySnapshot.context.id ?? 'self',
    competencySnapshot.profileVersion ?? 'none', competencySnapshot.readAt].join(':')}
  view={{kind:'ready',source:'authorized_canonical_competency_view',snapshot:competencySnapshot}}
  locale={locale}
/>
```

**Transiciones seguras:** al perder acceso o cambiar ámbito/usuario, desmontar este panel, retirar el snapshot de memoria del contenedor y entregar `{kind:'denied'}` sin datos sensibles. Al cambiar snapshot autorizado, remontar para limpiar búsqueda/paginación. Los `sourceRefs` solo podrán enlazarse usando las rutas privadas/roles/permiso ya existentes, si el integrador lo decide, y nunca aquí.

**QA focal local:** Node 22.16.0 con `--experimental-strip-types`: **PASS 10/10** nuevas. Suite focal acumulada de los cuatro bloques: **PASS 33/33** (5 contratos, 9 árbol, 9 comparación, 10 competencias). Análisis de sintaxis TypeScript (`transpileModule`) del panel, copia y proyección: **PASS, 0 diagnósticos**. Estas ejecuciones fueron con copia aislada de los archivos y fixtures sintéticos, no con checkout completo de GitHub.

**Pendientes / NOT RUN:** `npm run typecheck`, `npm run build`, SSR/hidratación con React, pruebas en navegadores reales, teclado y lectores de pantalla asistidos, permisos reales (Auth/RLS), dark/light visual QA y Android web/APK. UI **no conectada, no desplegada**. Mantener Detroid **27% base, ampliado N/D**.

**Siguiente bloque al recibir CONTINÚA:** panel empresarial agregado de campañas, escenarios y participación, con estados de datos insuficientes, privacidad por organización y ausencia de inferencias individuales. Reutilizar los contratos y permisos corporativos del Frente 4, sin crear endpoints nuevos ni fabricar números. Agregar contratos y pruebas en esta misma carpeta, y dejar instrucciones al integrador.


## Bloque 5 · Vista empresarial agregada (implementación visual aislada)

Fecha del corte: 2026-10-27. Rama: `feat/detroid-chat-05-experiencia`, iniciada desde SHA `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 continúa DRAFT; no se ha modificado `detroid`, `main`, API, RLS, Stripe, despliegues ni datos reales.

### Revisión previa y dependencias

Se revisó la rama `feat/detroid-chat-04-corporativo`: `lib/detroid/enterprise/contracts.ts`, `team-simulation.ts` y `docs/detroid/chat-workstreams/04-corporativo.md`. Frente 4 define `LaboratoryPermission` (read/edit/review/publish/assign), estados de asignación `pending/active/closed`, estados editoriales `draft/validated/in_review/published/archived`, `AggregateMetric` y exige suprimir cohortes con `n<5` más supresión complementaria. **No existe aún** `lib/detroid/enterprise/analytics.ts` ni consulta segura de métricas agregadas instalada en el corte inspeccionado. Por aislamiento, este frente no importa físicamente la ruta `lib/detroid/enterprise/` que no existe en la base `detroid`: la reconcilia Frente 6.

### Archivos nuevos

- `app/components/detroid/experience/enterprise-projection.ts`: contrato visual estricto `EnterpriseAnalyticsView` con estados `loading`, `empty`, `error`, `denied`, `unavailable`, `insufficient` y `ready`. Snapshot de organización, campañas y escenarios **sin identidades de participantes**. Solo celdas `withheld` sin valores numéricos o `published` con fuente que declara comprobaciones de privacidad, `population>=5`, denominador comprobado y numerador no mayor que denominador. Límite de 100 filas recibidas por colección, máximo cinco renderizadas por página. Claves/estados alineados a Frente 4.
- `enterprise-projection.test.mjs`: once pruebas contra fixtures explícitamente sintéticos: supresión de grupos pequeños, ausencia total de números en celdas ocultas, supresión complementaria declarada, ámbito, valores finitos, prohibición de `participantIds` y campos inesperados, conteos plausibles, listas vacías y paginación.
- `enterprise-copy.ts`: textos ES/EN/PT/FR locales.
- `enterprise-dashboard.tsx`: componente React read-only. Dos métricas agregadas (participación y cobertura), listas de campañas/escenarios con sus estados y paginación independiente, mensajes de insuficiencia y privacidad. No gestiona permisos, fetch, navegación, sesiones, temática ni soporte.
- `enterprise-dashboard.module.css`: diseño responsive en columnas escritorio/tablet/móvil, controles táctiles de 44px, alto contraste, verde existente `--user-accent`, tema gobernado por Garciloga y `prefers-reduced-motion`.

**No se implementó** la analítica del motor, rankings ni extrapolaciones de aptitud/competencia. Por diseño, no se aceptan listados de miembros, justificaciones individuales, identificadores de otros tenants o métricas ocultas acompañadas de numeradores. El contador de escenarios/asignaciones corresponde al catálogo del snapshot que el futuro servidor apruebe; nunca se interpretará como recuento de personas.

### Integración precisa para Frente 6 (no realizar aquí)

1. Reconciliar los contratos del Frente 4 antes de definir un adaptador empresarial: `AggregateMetric`, `LaboratoryAccessSnapshot`, `LaboratoryAssignment`, flujo editorial y permisos `read` de laboratorio. No vincular `can_view` genérico ni `can_brand` a los permisos de Detroid.
2. Crear **en otro frente** un servicio de consultas agregadas autenticado. Resolver organización activa, perfil, membresía, equipo, grants y RLS para cada lectura; filtrar SQL siempre por organización y equipo. Revalidar en contexto de la transacción. Nunca confiar en `organizationId` enviado por navegador.
3. Aplicar en el **servidor** la política de celdas pequeñas `n<5` y supresión complementaria a totales, subtotales, agrupaciones de campaña/escenario, filtros y periodos; prevenir diferenciación entre consultas. Crear `{kind:'withheld',metric:'participation',reason:'small_group'}` o `'complementary'` sin ningún otro campo numérico para métricas suprimidas.
4. Solo entonces proyectar datos agregados estables a `EnterpriseAggregateSnapshot`, con `privacy:{threshold:5,complementarySuppressionChecked:true}`. Este flag **no demuestra** por sí solo protección: debe producirse exclusivamente después de que se cumpla y audite la política del servidor. No existe tal servicio ahora, por lo que mostrar `{kind:'unavailable'}` hasta la integración.
5. Dentro de la composición empresarial ya autenticada:

```tsx
import DetroidEnterpriseDashboard from '@/app/components/detroid/experience/enterprise-dashboard';
// `snapshot` es una respuesta procesada por el futuro servicio agregado autorizado,
// no una entrada arbitraria del navegador o datos de muestra en producción.
<DetroidEnterpriseDashboard
  key={snapshot.organizationId + ':' + snapshot.readAt}
  view={{kind:'ready',source:'authorized_enterprise_aggregate_v1',snapshot}}
  locale={locale}
/>
```

6. Ante revocación, cambio de usuario/equipo/empresa, 401/403/404 o revisión incompatible, desmontar y borrar inmediatamente los datos del componente. No mantener datos corporativos previos durante revalidación o cambio de tenant.
7. Ejecutar QA de tenant A/B, permiso revocado, cohesión entre métricas globales/campañas/escenarios, ataques de diferencia y grupos de cuatro/cinco, numeradores y denominadores, SSR, teclado, lectores de pantalla, tamaños móviles 320/360/390px, tablet y PC en ambos temas y Android web. No confundir QA web Android con generar APK.

### Evidencia verificable de este bloque

- **PASS 11/11** nuevas pruebas del contrato (Node v22.16.0, `--experimental-strip-types`).
- **PASS 44/44** pruebas locales conjuntas del Frente 5: archivos `contracts.test.mjs`, `tree-projection.test.mjs`, `comparison-projection.test.mjs`, `competency-projection.test.mjs` y `enterprise-projection.test.mjs`.
- Los hashes `git hash-object` del contrato y prueba locales coinciden con blobs Github **dcb8b8f7deb3bfe5ecd25a92cbf57c9312973a55** y **df448f2ab8605c9558a0d7dc883fcde2442c05a1**.
- **PASS** `tsc --noEmit --target ES2022 --module esnext --moduleResolution bundler --skipLibCheck app/components/detroid/experience/enterprise-projection.ts` sobre la copia local exacta del contrato.
- **NOT RUN** `npm run typecheck` en todo el repositorio, `npm run build`, React SSR/hidratación, navegador, RLS, multiempresa remoto, permisos y APK. Los componentes son candidatos **sin integración ni despliegue**.

### Cierre de componentes visuales prioritarios

El Frente 5 dispone ahora de código candidato para los seis conjuntos previstos: (1) centro de experiencia, (2) árbol parcial, (3) comparador, (4) competencias, (5) widgets profesionales, (6) panel empresarial. Esto **no equivale** a que estén disponibles en el SaaS/app. Revisión de compatibilidad, typecheck, tests de componentes, contrato API segura y QA de extremo a extremo se delegan al integrador. **Avance global Detroid: 27% base conservado; ampliado N/D.**

**Siguiente continuación recomendada:** reforzar pruebas y contratos de integración del Frente 5 (React/SSR/a11y cuando el entorno tenga dependencias y coordinación con Frente 6). No crear rutas/endpoints paralelos.

 
## Bloque 6 — Endurecimiento de límites de presentación, revisiones y scopes

Corte: 27/10/2026. La rama `feat/detroid-chat-05-experiencia` sigue separada de `detroid` (base original `fd8be3ca651be71040e143ce688a525cc404cf45`) y de `main`. PR #262 DRAFT, sin escrituras. Este bloque **no conecta** ninguna UI pública, servicio nuevo, Supabase, Stripe o despliegue.

### Código nuevo y necesidad

- `app/components/detroid/experience/integration-gates.ts`: composición pura que recibe los cuatro canales de lectura visual (experiencia/árbol, competencias, comparador, analítica corporativa) y una **RenderLease suministrada por el servidor autenticado**. Ante lease `loading` o `denied`, devuelve solo estados sin payloads de intentos, empresa ni competencias. Nunca transforma un error de autorización en un estado listo.
- Para lease individual: bloquea analítica corporativa y cualquier proyección canónica de competencias que se declare de organización; requiere coincidencia exacta de `attempt.id` y `attempt.revision` contra el intento seleccionado y, en comparaciones, coincidencia de AMBOS IDs y revisiones de los intentos guardados. Si no hay selección autorizada, el panel ready correspondiente se bloquea.
- Para lease corporativa: bloquea todos los intentos personales/comparaciones de parejas y exige que `enterprise.snapshot.organizationId` y `competency.snapshot.context.id` coincidan literalmente con la organización del lease. Los validadores de proyecciones existentes se vuelven a consultar antes de permitir un estado `ready`. No admite listas crudas de usuarios.
- `integration-gates.test.mjs`: 12 pruebas nuevas de lease bloqueado/pendiente, cambio de tenant, competencias corporativas vs individuales, payload inválido, no mutación, revisiones obsoletas y pareja de intentos sin selección o con revision diferente.

### Contrato obligatorio para el Frente 6

1. El `RenderLease` es una **pista de presentación**, no una identidad/autorización verificable. **Nunca construirlo desde input JSON del navegador**. Se emite solamente tras comprobar usuario, organización/membresía y permisos vigentes en el servidor, y la correspondencia de los intentos; repetir esa comprobación en la capa de base de datos/RLS y en cada lectura, transacción o cambio de scope.
2. El actor del usuario no viaja en el snapshot canónico `competency-view.ts`. Por tanto, aunque pase este control de contexto, el servidor **todavía debe certificar identidad exacta y pertenencia**; dos empleados de la misma empresa pueden tener el mismo `organizationId` y no deben compartir su información.
3. Usar el gate antes de pasar props a cualquiera de las seis vistas. Crear una nueva generación de componentes por sesión, lease y cambio de intento/revisión; tras revocación retirar snapshots de memoria, no conservar `ready` en ningún render intermedio.
4. Formato:
```tsx
// `lease` fue construido de una respuesta autenticada, no desde el cliente.
// scope individual: {kind:'individual', attempt:{id,revision}|null,
//                    comparisonPair:{left:{id,revision},right:{id,revision}}|null}
// scope corporativo: {kind:'organization',organizationId}
const safe = gateExperienceViews(lease, {
  experience: attemptView,
  competencies: competencyView,
  comparison: comparisonView,
  enterprise: enterpriseView,
});
// Usar safe.experience / safe.competencies / safe.comparison / safe.enterprise
// en los componentes existentes; el árbol consume solo el Journey autorizado
// de safe.experience.kind === 'ready'. Nunca leer views.* directamente.
```
5. La composición no inserta navegación/soporte nuevos y conserva el temporizador de tema existente. No se permiten efectos de cliente (fetch, caché, acceso directo a DB) en el gate.

### Resultados de este corte

- **PASS 12/12** pruebas focales en Node 22.16 (`node --experimental-strip-types --test integration-gates.test.mjs`) sobre una copia exacta del nuevo gate con **dobles locales** de tres validadores que son dependencias. Se probó la lógica de scope/revisiones, no los validadores reales ni una sesión real.
- **PASS** verificación sintáctica `typescript.transpileModule` sobre el gate (0 diagnósticos).
- **PASS** typecheck focal TypeScript 5.8.3 para el gate en un proyecto aislado con tipos mínimos de sus dependencias. **No representa `npm run typecheck` sobre todo `Garciloga/codezero`.**
- **NO RUN** suite completa del frente contra los módulos reales en el checkout, SSR React, build Next.js, navegador Android/PC, Auth/RLS multiempresa y red lenta. Los 44 PASS históricos de los cinco bloques anteriores no se reejecutaron en esta sesión.
- El código y el test fueron publicados en GitHub, pero la integración y certificación faltan. Mantener avance global Detroid **27% base; ampliado N/D**.

Siguiente gate técnico: integrador con checkout completo instala dependencias existentes y ejecuta
```bash
node --test app/components/detroid/experience/*.test.mjs
npm run typecheck
npm run build
```
Después probar pruebas de componente, revocación HTTP/RLS, cambio entre dos empresas y distintos usuarios de una empresa, accesibilidad real y QA Android web; el APK requiere compilación aparte. Resolver cualquier fallo antes de aumentar el progreso.



## Bloque 7 · Composición server-first y pruebas de contrato cruzado

Fecha: 27 de octubre de 2026. Continuación del Frente 5 sin modificar `main`, `detroid`, PR #262 DRAFT, Supabase remoto, Stripe ni producción. La rama sigue siendo `feat/detroid-chat-05-experiencia`, a partir del SHA base documentado `fd8be3ca651be71040e143ce688a525cc404cf45`.

### Implementación publicada

1. `app/components/detroid/experience/experience-surface.tsx` (**Server Component**, con `import 'server-only'`, sin `'use client'`): recibe una `RenderLease` y vistas autorizadas ya resueltas por el servidor, ejecuta `gateExperienceViews` ANTES de renderizar y serializar props a componentes cliente; para `loading/denied` no renderiza ningún componente con datos. Vía personal: centro, árbol solo si intento validado `ready`, comparador únicamente si existe selección de ambos intentos, panel canónico de competencias; vía empresarial: panel agregado y competencias corporativas válidas. Reutiliza componentes existentes sin agregar API, segunda navegación, soporte, scheduler, rutas o base de datos.
2. `experience-surface.module.css`: contenedor de una sola columna con `min-width:0` y `max-width:100%` para prevenir desbordamientos de subpaneles. Tokens de tema existentes; sin colores codificados para el modo.
3. `integration-real-contracts.test.mjs`: 11 casos de Node que **importan los validadores verdaderos**, no mocks, de `competency-projection.ts`, `comparison-projection.ts`, `enterprise-projection.ts` y `integration-gates.ts`: scopes, revocación, cambios de revisiones, datos inválidos de ambos intentos, celdas con n menor a 5, competencias con nivel falsamente validado, no mutación y payloads sin permisos.
4. `surface-contract.test.mjs`: 8 verificaciones estáticas reproducibles de `server-only`, gate antes del primer JSX, rechazo temprano, representación solo con `safe.*`, selección explícita de pares, ausencia de vistas personales en la composición corporativa, reutilización de componentes y ninguna API/almacenamiento/browser router.

### Resultado real de esta sesión

- **PASS 8/8** de `surface-contract.test.mjs` ejecutadas en Node v22.16.0 sobre copia local exacta de `experience-surface.tsx`; los SHA de blob locales `git hash-object` coinciden con GitHub: `c932e433552b2b71ffa3aeb1e9fb485c1eb15973` (TSX) y `1aa741e0381decbf3b892678846de80d621a1d61` (prueba).
- **PASS, 0 diagnostics** de `typescript.transpileModule` con JSX React y ES2022 de `experience-surface.tsx` copiado y verificado por hash.
- **PASS** en `tsc --noEmit` local TS 5.8.3 para **`experience-surface.tsx` exclusivamente**, usando declaraciones mínimas de las dependencias y JSX. **Este tipo de aislamiento no certifica los tipos reales ni compatibilidad Next.js.**
- `integration-real-contracts.test.mjs`: **CREATED/NOT RUN**. La fuente fue publicada en GitHub pero no se ejecutó contra las dependencias reales; ésa es una puerta pendiente para el integrador.
- Bloques históricos: las 44 pruebas locales previas y las 12 del bloque 6 **no se reejecutaron en esta sesión**. No sumarlas a un resultado nuevo para afirmar un total global.
- **NOT RUN**: `npm run typecheck`, `npm run build`, React SSR/RSC e hidratación, Playwright, acceso real a Supabase y RLS, sesiones revocadas reales, usuarios y organizaciones simultáneas, contraste en navegadores, Android web y APK.

### Instrucciones seguras para Frente 6

El componente `DetroidExperienceSurface` es un **compositor de servidor**. Se importa en una página/layout autenticada existente; NO desde un componente marcado `'use client'`. No convertirlo en client component. `server-only` protege esta restricción en Next.

```tsx
import DetroidExperienceSurface from '@/app/components/detroid/experience/experience-surface';
// Lectores autenticados existentes o nuevos lectores privados (de otros frentes)
// construyen lease y views EXCLUSIVAMENTE en el servidor.
// El lector debe validar identidad, tenant, permisos y revisiones en cada llamada.
return <DetroidExperienceSurface lease={serverLease}
  views={authorizedViews} locale={locale} metricNames={metricNames}/>;
```

Requisitos del integrador:
- Si no existe autorización `lease.kind='ready'`, nunca construir/adjuntar `views` con datos secretos. Descartar snapshots y usar `{kind:'denied'}` en todos los canales.
- `RenderLease` solo comprueba coherencia **de presentación**. **No** incluye identidad completa ni RLS. Asegurar en los lectores servidor que el usuario actual es el propietario del intento individual, pertenece a la empresa/equipo y posee permiso vigente para cada operación y consulta. Revalidar también ante cambio de usuario con mismo organizationId y tras revocación.
- Propagar selección exacta de `attempt.id/revision` y `comparisonPair.left/right.id/revision` desde el servidor. Sin selección no se debe construir el snapshot privado.
- Las métricas empresariales se suprimen en la capa de agregación confiable ANTES de llegar a `views.enterprise`; los flags de `privacyChecked` no son prueba de supresión real. Evitar inferencia con filtros, subtotales y consultas repetidas.
- Asegurar `no-store` o particionado de caché por usuario/organización y revisión en todos los lectores; aislar RSC/prefetch/SSR para que una respuesta de otro usuario no se rehidrate en el cliente equivocado. No modificar permisos genéricos de Academia o equipo para habilitar Detroid.
- Ejecutar gates del checkout combinado:

```bash
node --test app/components/detroid/experience/*.test.mjs
npm run typecheck
npm run build
```

Luego certificar pruebas Playwright de sesión privada, permisos/revocación en ambas rutas, empresa A/B y usuarios A/B dentro de la misma empresa, revisión stale, 320/360/390/768/1280/1920px, claro/oscuro, teclado y lector de pantalla. Registrar PASS/FAIL/BLOCKED con SHAs exactos y capturas sin datos sensibles.

**Criterio de cierre:** la nueva composición es código real en su rama aislada pero **no está integrada ni certificada**. No se altera el avance Detroid: **27% base**, ampliado N/D, hasta evidencia de integración validada.


## Bloque 8 — Reconciliación visual con frentes 1, 3 y 4 · **Cambio de contrato de comparación**

**Fecha:** 27/10/2026. Rama exclusiva `feat/detroid-chat-05-experiencia` fundada en `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 continúa DRAFT sin escritura ni despliegue. Este bloque corrige una incompatibilidad descubierta en los contratos actuales de ramas paralelas; **reemplaza la instrucción de montaje de comparación del Bloque 3 y su supuesto de justificaciones visibles**.

### Auditoría de compatibilidad

- **Frente 1, motor:** en `feat/detroid-chat-01-motor` existe `lib/detroid/comparison-presentation.ts`: `presentSavedComparison` convierte el resultado sensible de `compareSavedAttempts` al contrato seguro `ComparisonPresentation` con `kind:'saved_attempt_comparison_presentation'`, `schemaVersion:1`, `reasonTextIncluded:false`, confianza autodeclarada, diferencias booleanas de justificación, consecuencias observadas y métricas simuladas. El resultado CRUDO incluye texto `reason`, de uso privado. **Nunca enviar el resultado crudo al navegador.** Se inspeccionó el código real, no solo documentación.
- **Frente 3, competencias:** el contrato actual `canonicalCompetencyView` conserva `contractVersion:1`, ámbito personal/organizacional, `validatedLevel:null` sin evidencia y cobertura diferenciada. El panel del Bloque 4 permanece como consumidor de ese contrato; ningún nuevo nivel, rúbrica ni recomendación se crea aquí. Los módulos nuevos del Frente 3 todavía requieren integración y QA.
- **Frente 4, corporativo:** contratos de `LaboratoryPermission`, campañas, asignaciones, revisión y `AggregateMetric` existen en su rama separada. Ningún servicio de estadísticas publicables/seguras fue asumido; el panel corporativo debe permanecer `unavailable` hasta existir autorización real, supresión `n<5`, supresión complementaria y protección contra consultas solapadas.

### Corrección aplicada a archivos exclusivos del Frente 5

1. **`comparison-projection.ts` actualizado:** `SavedComparison` pasa de `ReturnType<typeof compareSavedAttempts>` (sensible) a un tipo estructural **estrictamente equivalente** al wire DTO `ComparisonPresentation` del Frente 1. Evita import físico de esa ruta porque el Frente 1 aún no ha sido reconciliado a `detroid`: de otro modo rompería el typecheck aislado de esta rama. El validador `validComparison` exige `reasonTextIncluded:false`, `schemaVersion:1`, causalidad/simulación etiquetadas, cotas, recuentos y flags consistentes; rechaza campos inesperados `reason`, incluidos objetos anidados con datos no previstos. No realiza autorización/RLS.
2. **`saved-attempt-comparison.tsx` actualizado:** usa `result.nodes` y `confidenceDeclared`, diferencia `reasonChanged` sin serializar justificaciones escritas, y presenta exclusivamente `observedDeferred` con deltas de métricas de la proyección autorizada. No induce idoneidad, causalidad no observada ni certificación. Conservar énfasis en simulación.
3. **`comparison-copy.ts` actualizado:** avisos de ocultación y efectos diferidos en ES, EN, PT, FR.
4. **`comparison-fixture.mjs` nuevo:** DTO de prueba completamente sintético, sin justificaciones privadas.
5. **`comparison-projection.test.mjs` reemplazado:** 12 casos escritos de aceptación de DTO redactado, denegación del formato crudo, privacidad de campos anidados, nulos por ramas no visitadas, recuentos, cambios falsos, consecuencias diferidas, métricas y paginación.
6. **`integration-gates.test.mjs` e `integration-real-contracts.test.mjs` actualizados:** los fixtures de comparador se alinean a la respuesta protegida y a los IDs/revisiones `attempt_a:3` / `attempt_b:8`. Conservan la semántica de bloqueo de scopes y permisos de presentación.
7. La composición de servidor `experience-surface.tsx` y el gate `integration-gates.ts` no cambian interfaces públicas: ya invocan `validComparison` antes de serializar; ahora ese mismo punto rechaza correctamente la respuesta cruda. No se agrega fetch ni servicio nuevo. La importación obsoleta del tipo `SavedComparison` fue limpiada del componente.

### Integración: contrato obligatorio actualizado

**Después** de autorizar al actor y AMBOS intentos desde el servidor, validar revisiones y política, consultar el escenario vigente, ejecutar el servicio privado de Frente 1 y **transformar el resultado con** `presentSavedComparison`. Solo este DTO redactado se pasa a `views.comparison`. Proteger `no-store`, sesión/tenant y revocaciones; la salida `reasonChanged` informa si la justificación cambió pero jamás expone su contenido. No ejecutar `presentSavedComparison` sobre input JSON proporcionado por el cliente. El servicio actual todavía exige adaptadores seguros de repositorio, autorizador y política; no se certifica producción.

```ts
// Ejemplo de orquestación exclusivamente de SERVIDOR, para el integrador:
// const raw = await authorizedSavedComparisonService.compare(actor, input);
// const safe = presentSavedComparison(raw); // elimina texto libre
// views.comparison = {kind:'ready',source:'authorized_personal_comparison',comparison:safe};
// NO usar views.comparison.comparison = raw;
// NO usar compareSavedAttempts(...) como productor de props React.
```

**Atención:** no conectar rutas/API privadas por cuenta del Frente 5, ni importar `comparison-presentation.ts` de un frente todavía no fusionado. Es función del Frente 6 reconciliar ambos contratos, mantener su semántica y ejecutar typecheck + pruebas de flujo real con ambos intentos.

### QA y estado

- **PASS 15/15 comprobaciones estáticas directas sobre los archivos publicados en GitHub**, verificando código del DTO, rechazo de texto privado, composición protegida, esquema de tests y avisos de idiomas. Son inspecciones de fuentes, **NO equivalen a ejecutar las pruebas Node/React**.
- **CREATED/UPDATED, NOT RUN** en este corte: pruebas de `comparison-projection.test.mjs`, `integration-gates.test.mjs` y `integration-real-contracts.test.mjs` revisadas. Los 44 PASS de contratos de bloques anteriores y 12 PASS del bloque 6 son históricos, **no reejecutados** aquí. El total de casos del frente aumentó y no debe reportarse como PASS acumulado sin un nuevo ciclo real.
- **NOT RUN:** `npm run typecheck`, Next `npm run build`, Node con fuentes actuales exactas de las ramas fusionadas, React SSR/DOM y Playwright, QA de revocación/RLS tenant/usuario y Android.
- Código nuevo/modificado únicamente en `app/components/detroid/experience/` y este documento. Progreso Detroid: **27% base; ampliado N/D**. Sin PR fusionado, sin APK, sin despliegue.

**Siguiente paso real y bloqueador para Frente 6:** reconciliar los módulos verdaderos de `feat/detroid-chat-01-motor` + `feat/detroid-chat-03-competencias` + `feat/detroid-chat-04-corporativo` + este frente, correr:
```bash
node --experimental-strip-types --test app/components/detroid/experience/*.test.mjs
npm run typecheck
npm run build
```
Después probar que la respuesta JSON entregada al cliente nunca contiene `reason` privado en comparaciones, revocaciones, parejas cruzadas, scope multiempresa, métricas suprimidas, cambios de versión y pruebas visuales/a11y reales. El Frente 5 permanece **candidato técnico, no certificado**.


## Bloque 9 · Regresión real de esquema en comparación redactada (27/10/2026)

**Rama exclusiva:** `feat/detroid-chat-05-experiencia`. Base original `fd8be3ca651be71040e143ce688a525cc404cf45`, PR #262 DRAFT. **No** se modificaron `detroid`, `main`, producción, Stripe, Supabase ni archivos de otros frentes.

### Defecto detectado y corrección

El validador previo de `comparison-projection.ts` requería que las cinco diferencias (`choiceChanged`, `reasonChanged`, `confidenceDelta`, `sequenceDelta`, `assistanceChanged`) fueran nulas al comparar un nodo visitado solo por un intento, pero **no exigía que esas cinco claves existieran**. Por ello un objeto de diferencias `{}` o sin alguna de las cinco claves podía superar la validación al observar un único lado. Ese DTO malformado podía producir `undefined` en la UI y violaba el esquema redactado del Frente 1.

Se realizaron cambios acotados:
- `comparison-differences.ts` (**nuevo**): helper puro `validPresentationDifferences` que exige exactamente cinco claves. Con ambos lados presentes coteja los cambios descriptivos, confianza declarada y secuencia; con un solo lado exige cinco `null` explícitos. Rechaza texto privado, identidades inyectadas, arreglos y registros incompletos. No calcula puntuaciones ni causalidad.
- `comparison-differences.test.mjs` (**nuevo**): ocho pruebas de regresión con casos válidos de ambos lados y un solo lado, cinco claves faltantes, objeto vacío, inyección de `reason`, tipos/flags incorrectos y entradas malformadas.
- `comparison-projection.ts` (**refactorizado**): consume el nuevo helper y mantiene validación de DTO `saved_attempt_comparison_presentation`, revisiones, privacidad, métricas, límites y paginación. No importa motores de ramas aún no reconciliadas.
- `comparison-projection.test.mjs` (**ampliado**): dos escenarios adicionales que faltaban para diferencias parciales y campos no permitidos, sin cambios en fixtures reales del usuario.

### Evidencia ejecutada, sin extrapolar

En Node **v22.16.0** se ejecutaron las pruebas focales de:
```bash
node --experimental-strip-types --test \
  surface-contract.test.mjs \
  validation/app/components/detroid/experience/comparison-differences.test.mjs
```
**Resultado PASS 16/16, FAIL 0.** Son ocho del helper nuevo y ocho del contrato estático del `experience-surface.tsx`. Se ejecutaron en copias locales exactas, con los siguientes `git hash-object` coincidentes con GitHub:

| Archivo | Blob Git exacto |
|---|---|
| `comparison-differences.ts` | `ca0c2039ea77609e936605e267eb6605e9fa7b09` |
| `comparison-differences.test.mjs` | `e9f6f165e9249707b57b5caccd96ba1110202a38` |
| `experience-surface.tsx` | `c932e433552b2b71ffa3aeb1e9fb485c1eb15973` |
| `surface-contract.test.mjs` | `1aa741e0381decbf3b892678846de80d621a1d61` |

El helper nuevo pasó además **`tsc --noEmit --strict --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions`** en aislamiento. La rama GitHub conserva el refactor aplicado al validador de DTO original; el **typecheck global de ese módulo** y la suite `comparison-projection.test.mjs` completa con su integración real **NO se ejecutaron** en este corte.

**NO RUN:** `node --test app/components/detroid/experience/*.test.mjs` sobre un checkout completo, `npm run typecheck`, `npm run build`, React SSR/hidratación, tests de autorización reales, RLS, Playwright y Android. No aumentar el porcentaje Detroid por pruebas aisladas: **27% base**, alcance ampliado **N/D**.

### Entrega a Frente 6

Tras reconciliar los seis frentes, verificar que `presentSavedComparison` del Frente 1 produzca el mismo esquema que consume `validComparison` (incluyendo todas las claves de `differences` en nodos no compartidos). Nunca entregar `compareSavedAttempts` directamente a componentes del navegador: contiene texto personal `reason`. Conservar `reasonTextIncluded:false`, un servidor privado con autorización de **ambos** intentos y validación de identidad/tenancy/revisiones, así como revalidación RLS y `no-store`.

Ejecutar todos los `*.test.mjs` de `experience/` (y los de Frente 1) contra los **archivos verdaderos** reconciliados, después el typecheck/build de la aplicación, QA de dos empresas y usuarios, auditoría de serialización de texto privado y accesibilidad en PC/Android. El Frente 5 permanece **candidato técnico aislado, NO CERTIFICADO ni desplegado**.


## Bloque 10 · Supresión defensiva real de subgrupos empresariales (2026-10-27)

**Rama:** `feat/detroid-chat-05-experiencia`. **Base:** `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 permanece DRAFT y no se escribieron archivos de otros frentes, `detroid`, `main`, SQL, Supabase remoto, Stripe ni producción.

### Hallazgo verificable

El validador previo de `enterprise-projection.ts` solo requería `population>=5` y `denominator>=5` en una celda marcada como `published`. Una métrica `1/10` o `9/10` resultaba aceptable aun cuando revelaba un subgrupo de una persona, contradiciendo la política empresarial del Frente 4 de supresión para `n<5` y supresión complementaria.

Este bloque añade una comprobación **defensiva, conservadora y puramente visual**, previa al renderizado, que exige:
- numerador entero seguro y **mayor o igual a 5**;
- complemento `denominator - numerator` **mayor o igual a 5**;
- si `population - denominator` es distinto de cero, que sea **mayor o igual a 5**;
- `0 <= numerator <= denominator <= population`; todos los valores enteros seguros;
- en `enterpriseMetricRate`, `kind:'published'` y `privacyChecked:true` explícitos.
- Cualquier fallo rechaza el snapshot o devuelve `null` como tasa para impedir mostrar el número. Celdas `withheld` no deben transportar numeradores o denominadores.

**Nota semántica:** este límite conservador puede ocultar tasas 0%/100% o cohortes con menos de diez miembros aun cuando cierta publicación fuera defendible con políticas agregadas adicionales. La UI no debe decidir liberar una cifra porque el servidor la haya marcado sin comprobaciones; el servidor debe emitir `withheld` o declarar `unavailable` si no hay una cifra segura.

### Código y tests

- **Nuevo** `aggregate-privacy.ts`: función pura `publishableAggregateCounts` con umbral de 5 y protección de tres subgrupos.
- **Nuevo** `aggregate-privacy.test.mjs`: doce pruebas para numeradores 0–4, complemento 0–4, grupos de menos de diez, excluidos 1–4, valores corruptos/no finitos, ejemplos autorizables y límite de inferencias entre consultas.
- **Modificado** `enterprise-projection.ts`: usa el helper en cada celda publicada de resumen, campaña y escenario, así como en `enterpriseMetricRate`.
- **Modificado** `enterprise-projection.test.mjs`: pasa a fixtures seguros `6/12`, corrige las tasas esperadas, añade seis pruebas de supresión y el requisito explícito `privacyChecked:true`.

### Evidencia de ejecución exacta

Se reconstruyeron los **cuatro archivos completos**, se ejecutaron conjuntamente desde `/mnt/data/detroid-front5-hardening/validation/app/components/detroid/experience/` con Node v22.16.0 y `--experimental-strip-types`:

```bash
node --experimental-strip-types --test aggregate-privacy.test.mjs enterprise-projection.test.mjs
tsc --noEmit --strict --target es2022 --module nodenext \
  --moduleResolution nodenext --allowImportingTsExtensions \
  --skipLibCheck enterprise-projection.ts
```

**Resultado actual: PASS 29/29, FAIL 0**, typecheck focal del módulo y helper **PASS**. Los hashes `git hash-object` locales coincidieron con blobs GitHub después de las escrituras:

| Archivo | Blob Git verificado |
|---|---|
| `aggregate-privacy.ts` | `5214875556562c73af2a3d47dcaef1b6becf438e` |
| `aggregate-privacy.test.mjs` | `0b0d820a31a8c01631d5be7297d002a74be98259` |
| `enterprise-projection.ts` | `3a67a06a09e7b758566911b621af7f0bb8144147` |
| `enterprise-projection.test.mjs` | `1e037864f555738875ad97ba74f026b7afdd3769` |

### Gate pendiente del Frente 6

**Esta regla NO certifica privacidad estadística ni autorización RLS.** Frente 4/6 debe implementar supresión primaria y complementaria global por cohortes, filtros, periodos y consultas sucesivas, evitar ataques de diferencia, limitar accesos y aplicar sesión/tenant/grants vigentes en consultas. Ni `privacyChecked` ni `complementarySuppressionChecked` se toman como evidencia autónoma de seguridad: son campos recibidos de un servicio confiable por integrar. `scenarioCount` y `assignmentCount` también requieren clasificación de riesgo de privacidad por la fuente, y deben quedar `null` si representan grupos identificables.

**No ejecutado:** `npm run typecheck` del repositorio completo, `npm run build`, React SSR/hidratación, Auth/RLS SQL reales, navegador, Playwright, QA Android y APK. Las 29 pruebas son acotadas, no se atribuyen a la suite general. Mantener avance Detroid **27% base** y alcance ampliado **N/D** hasta reconciliación, pruebas integradas y certificación.


## Bloque 11 · Redacción de evidencias antes de hidratar competencias (27/10/2026)

**Rama:** \`feat/detroid-chat-05-experiencia\`; **base histórica:** \`fd8be3ca651be71040e143ce688a525cc404cf45\`; PR #262 permanece **DRAFT**. No se modificó \`detroid\`, \`main\`, Stripe, Supabase remoto, APIs ni producción.

### Hallazgo y corrección

El componente de competencias ocultaba visualmente \`sourceRefs\` (IDs de evidencias), pero recibía directamente \`CanonicalCompetencySnapshot\`, que **sí** incluía esos IDs. En Next.js, un componente cliente recibe props serializadas, por lo que no renderizar las referencias no garantiza que estén ausentes de los datos enviados al navegador.

Se corrigió exclusivamente en \`app/components/detroid/experience/\`:

- **Nuevo \`competency-public.ts\`**: \`redactCompetencyView\` valida la lectura canónica previamente autorizada y construye **por lista blanca** un \`PublicCompetencyView\` sin \`sourceRefs\`, emails, IDs de personas, otras propiedades recibidas ni objetos originales. No modifica la fuente. \`validPublicCompetencySnapshot\` rechaza metadatos/campos adicionales, niveles inválidos, estados inconsistentes, fuentes de prototipos inesperados, fechas futuras y duplicados. Este DTO no concede permiso ni recalcula niveles.
- **Nuevo \`competency-public.test.mjs\`**: 9 pruebas para ausencia real de identificadores en \`JSON.stringify\`, inmutabilidad del original, campos extra, estados revocados, corrupción, contexto empresarial y validación estricta del DTO público.
- **\`competency-projection.ts\`**: \`competencyPage\` ahora acepta tipos que tienen \`key/name/coverageState\`, para paginar tanto el canónico como el DTO depurado. El cálculo de competencias y el validador canónico no cambian.
- **\`competency-panel.tsx\`**: recibe \`PublicCompetencyView\` y valida exclusivamente \`authorized_public_competency_view\`. No tiene acceso por tipo ni props a \`sourceRefs\`.
- **\`experience-surface.tsx\`**: en el **Server Component** \`server-only\`, aplica \`gateExperienceViews\` y luego \`redactCompetencyView(safe.competencies)\` antes del JSX. Entrega a los dos puntos de montaje (individual/corporativo) \`view={publicCompetencies}\`, jamás \`view={safe.competencies}\`. No añade rutas, cookies ni fetch.
- **Nuevo \`competency-surface.test.mjs\`**: 4 regresiones estáticas del límite servidor, orden gate→redacción, props sanitizadas y continuidad del resto de controles.

### Evidencia ejecutada

**PASS 50/50, FAIL 0** pruebas Node locales sobre la colección reconstruida de este frente: 37 focales existentes de privacidad empresarial y diferencias del comparador + 9 de \`competency-public.test.mjs\` + 4 de \`competency-surface.test.mjs\`. Se utilizó Node **v22.16.0** con \`--experimental-strip-types\`. **No son las pruebas completas del repositorio**: el checkout privado no está disponible íntegro en el entorno de esta conversación.

**PASS** \`tsc --noEmit --strict --skipLibCheck --target es2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions competency-public.ts competency-projection.ts\` en la copia local reconstruida con **declaración mínima** del tipo canónico \`canonicalCompetencyView\`. **No acredita el tipado de React/Next global ni de la integración con el módulo canónico real**.

Blobs Git de archivos ejecutados o cotejados con GitHub:

| Archivo | SHA Git |
|---|---|
| \`competency-public.ts\` | \`1bfbfa7957d208f0838d2052e3cd693c23e35f4d\` |
| \`competency-public.test.mjs\` | \`40de6a00955569c3bed02d003a29622596e6f788\` |
| \`competency-projection.ts\` | \`bcece698c798e6ab8e24f3c0af2264977c155a60\` |
| \`experience-surface.tsx\` | \`88a2b4be0c49d35ae7673846cedaa57a5a10a183\` |
| \`competency-surface.test.mjs\` | \`02065a5fb70a2f524d7c2cc7710f0cb672760172\` |
| \`competency-panel.tsx\` | \`7fc2c10ad0ad35f9fb7ac14c2d1879dfbd5430a7\` |

### Cambio de contrato para el Frente 6

No montar directamente \`<DetroidCompetencyPanel view={{kind:'ready',source:'authorized_canonical_competency_view',...}}/>\`: ese contrato anterior se **sustituye**. Usar \`DetroidExperienceSurface\` desde un Server Component autenticado, con \`CompetencyView\` canónico solamente **dentro del servidor**; la superficie proyecta \`PublicCompetencyView\` antes del componente cliente. Si se crea otra ruta cliente para el panel, también debe ejecutar la redacción en un límite servidor, sin importar la lectura canónica a un componente cliente.

El origen canónico **no contiene userId en el DTO**; por ello, en ámbito organizacional el lector servidor tiene obligación de verificar **identidad exacta de cada sujeto**, membresía activa, rol/grant y RLS, incluso cuando dos empleados pertenecen a la misma organización. Este control de presentación por sí solo no prueba autorización, no habilita paneles a supervisores y no expone listas de empleados.

**Pendiente — NOT RUN:** \`npm run typecheck\` del repositorio reconciliado, \`npm run build\`, React SSR/RSC/hidratación real, Playwright, auditoría del payload de red, permisos y revocaciones Supabase/RLS, diferencias entre empresas y dos trabajadores del mismo tenant, QA web Android/APK.

**Progreso Detroid: 27% de referencia sin incremento**; alcance ampliado N/D. Este bloque es un avance concreto en minimización de datos, no una certificación de producción.

 
## Bloque 12 — Minimización del recorrido individual y marca pública Prisma (27/10/2026)

**Rama de trabajo:** `feat/detroid-chat-05-experiencia`; base original `fd8be3ca651be71040e143ce688a525cc404cf45`; **PR #262 permanece DRAFT**. Ningún despliegue, fusión, edición de `main`, `detroid`, Supabase remoto, Stripe ni rutas backend. Todos los cambios bajo `app/components/detroid/experience/` más esta bitácora.

### Defecto corregido: límite de datos de Journey

Antes, el componente RSC `experience-surface.tsx` aplicaba el lease de presentación y pasaba `safe.experience` y su objeto `journey` **sin reconstruirlo** a componentes cliente. Aunque la vista estaba restringida a un intento propio, el objeto en tiempo de ejecución podía arrastrar propiedades adicionales de un repositorio/adaptador: IDs de propietarios, IDs internos de requests, opciones no autorizadas o campos extra en nodos, efectos, metas y snapshots.

- **Nuevo `public-experience.ts`** (`publicExperienceView`): recibe la vista ya filtrada por `gateExperienceViews` en servidor, reconstruye por lista blanca la proyección `AttemptJourney` de camino recorrido (identificador, revisión, empresa simulada, escenario, versión, nodo actual, estado de terminación, nodos/decisiones visitadas, efectos observados, aristas efectivas y elecciones vigentes). Valida límites de tamaño, IDs, números finitos y aristas referidas a nodos visitados. No crea rutas futuras, calificaciones ni certificaciones. Conserva `reason` de la decisión del **usuario autorizado** para su reflexión personal; este texto sigue sujeto a autorización de propietario y no debe entregarse a terceros.
- También clona por lista blanca los opcionales `stage`, `delivery`, `nextPractice` y `goals`; rechaza estados falsificados, conteos mal formados, métricas no finitas, duplicados y contexto incoherente. Ante fallo regresa únicamente `{kind:'denied'}`, sin datos anteriores. No escribe ni hace fetch.
- **Modificado `experience-surface.tsx`**: ejecuta `publicExperienceView(safe.experience)` **después** de `gateExperienceViews` y **antes del primer JSX**. El centro profesional y el árbol reciben exclusivamente `publicExperience` y `publicExperience.journey` de la nueva proyección. Conserva la redacción anterior de competencias (`publicCompetencies`) y comparación protegida.
- **Nuevo `public-experience.test.mjs`**: doce pruebas de limpieza de metadatos anidados, camino visitado, justificación propia, inmutabilidad de objetos de origen, revocación, IDs malformados, aristas no observadas, nodos duplicados, efectos imposibles, métricas no finitas, ausencia de elecciones tras finalizar y fuentes falsas.
- **Nuevo `public-experience-surface.test.mjs`**: cuatro pruebas estáticas de importación `server-only`, orden de control de acceso → proyección, props sanitizadas y árbol sin recorrido crudo.
- **Actualizado `surface-contract.test.mjs`**: verifica que el árbol recibe la ruta depurada, no `safe.experience.journey` directamente.
- Los tipos `AttemptJourney` y `ExperienceView` no cambian. `public-experience.ts` es un módulo **puro** sin React ni APIs cliente, para importar únicamente desde el límite de servidor.

### Marca visible

El nombre **comercial público** en este módulo es **Prisma** dentro de **Garciloga**; **Detroid** se conserva únicamente como nombre interno de la implementación, rama, rutas, nombres de funciones y documentación técnica. Se sustituyeron los encabezados visibles `GARCILOGA · DETROID` / `DETROID · GARCILOGA` por `GARCILOGA · PRISMA` en cinco componentes JSX: `experience-center.tsx`, `decision-tree.tsx`, `saved-attempt-comparison.tsx`, `competency-panel.tsx` y `enterprise-dashboard.tsx`. También se sustituyeron cuatro avisos de `competency-copy.ts` en ES/EN/PT/FR. Se inspeccionaron 12 archivos TSX y de traducción del frente en GitHub: no quedaron esos encabezados visibles con el nombre interno. No se alteraron assets o marketing fuera de este frente.

### Pruebas verificadas y límites

- **PASS 74/74, FAIL 0** con Node v22.16.0 y `--experimental-strip-types` en un checkout **parcial reconstruido** bajo `/mnt/data/detroid-front5-hardening`: 58 pruebas focales existentes de privacidad/agregación, competencias/diferencias/composición; 12 del nuevo `public-experience.test.mjs`, 4 del nuevo `public-experience-surface.test.mjs`. Se corrigió una discrepancia temporal de ruta en el harness local y se reejecutó la suite completa del corte sin fallos.
- **PASS** de `tsc --noEmit --strict --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions app/components/detroid/experience/public-experience.ts` en el proyecto local reconstruido con **tipos mínimos de `lib/detroid/client` y `contracts`**. Esto verifica la forma del código focal, **NO** sustituye el typecheck real del repositorio.
- Comparación de blobs GitHub con `git hash-object` local:
  - `public-experience.ts` **`d9150beb9e2cee1c2e125e743c199e22ba5b1246`** — idéntico.
  - `public-experience.test.mjs` **`b2a403f9e730bc5eb45145dc41ac763f9d9e0f17`** — idéntico.
  - `experience-surface.tsx` **`7a98c3e1b9d8e3931b8e23fb2d92fe2f369a6556`** — idéntico.
  - `surface-contract.test.mjs` **`b8f950d5e61b1e311497992a6e43bba58348541c`** — idéntico.
  - `public-experience-surface.test.mjs` **`aca4d00927de1ddb0f3bccbbd86ecdf7f7a4547e`** — idéntico.
- Los cambios de marca ocurrieron **después** de los 74 tests de lógica; auditados por lectura directa de GitHub, pero **no** se ejecutó un test visual/browser de los nuevos textos.
- **NO RUN** en este corte: suite completa de todos los 41+ archivos del frente contra checkout privado íntegro, `npm run typecheck` global, `npm run build`, React SSR/RSC/hidratación, prueba real de propiedad de intento o RLS, Playwright, Android, APK, navegación y accesibilidad con lector de pantalla.

### Entrega para Frente 6

Conservar montaje a través de `DetroidExperienceSurface` **solo en servidor**, para aplicar `gateExperienceViews` → `publicExperienceView` y `redactCompetencyView` antes de pasar props a React. No entregar respuestas brutas `readJourney`, intentos persistidos ni `Journey` con propiedades privadas directamente a clientes. Las decisiones contienen `reason` del propio actor: **el servidor debe comprobar propiedad exacta, permisos vigentes, sesión y RLS en cada lectura**, además de no reutilizar cachés entre sujetos. `publicExperienceView` minimiza, pero no autentica ni reemplaza RLS.

Conservación de la marca: usar **Prisma** exclusivamente en la UI/marketing públicos de este módulo; `Detroid` en carpetas, contratos internos y workstreams técnicos. En el checkout reconciliado ejecutar `node --experimental-strip-types --test app/components/detroid/experience/*.test.mjs`, `npm run typecheck`, `npm run build`, pruebas de API/tenancy, redacción de payloads, E2E PC/Android y QA claro/oscuro con capturas. No atribuir a pruebas focales la certificación del SaaS: **avance base Detroid 27%**, ampliado N/D.


## Bloque 13 · Corrección de efectos causales y continuidad del recorrido (27/10/2026)

**Ámbito:** `feat/detroid-chat-05-experiencia`, basada en `fd8be3ca651be71040e143ce688a525cc404cf45`. Solo `app/components/detroid/experience/` y esta bitácora; sin modificación directa de `detroid`, `main`, PR #262, Supabase remoto, Stripe ni producción. Nombre público de módulo: **Prisma**; identificadores técnicos: **Detroid**.

### Defecto reproducible confirmado en el motor existente

La combinación de `lib/detroid/engine.ts` y `lib/detroid/retrospective.ts` admite que la acción escogida programe una consecuencia `later` cuyo nodo de activación sea el destino de la **misma decisión**. El motor registra el evento y el efecto con `causeSequence === observedSequence`. En cambio, el sanitizador `publicExperienceView` introducido en el bloque 12 había exigido `causeSequence < observedSequence`, por lo cual descartaba como `denied` una respuesta válida autorizada. Hallazgo verificado contra las fuentes de `detroid` en GitHub, no una hipótesis.

### Código corregido

1. **`public-experience.ts`**: permite `causeSequence === observedSequence` para consecuencias efectivamente observadas en la misma decisión; continúa rechazando secuencias del futuro y ahora exige que cada causa referida exista en la secuencia ya registrada. La proyección sigue siendo de solo lectura y el límite RSC conserva la lista blanca de propiedades y datos personales.
2. El sanitizador verifica la **estructura histórica exacta** producida por `retrospective.journey`: la decisión número `n` está en el nodo observado `n`, los eventos intermedios son `visited`, el último nodo es el `current` o `completed` correcto y carece de decisión, las `edges` se corresponden exactamente con cada transición observada y su ordinal, y no faltan enlaces. Datos falsos o incompletos fallan como `{kind:'denied'}`. No infiere destinos alternativos ni modifica el motor.
3. **`public-experience.test.mjs`**: tres regresiones añadidas, incluido efecto simultáneo permitido, causa anterior inexistente y causa futura rechazada.
4. **Nuevo `public-experience-causality.test.mjs`**: 11 pruebas focales reproducibles con objeto de recorrido sintético: experiencia válida, efecto simultáneo permitido, causas futuras/ausentes, secuencia observada equivocada, eliminación de campos privados, ordinals saltados, arista con dirección inventada, arista ausente, posición incorrecta del nodo actual y finalización válida sin opciones.

### Verificación efectivamente ejecutada

- **PASS 11/11, FAIL 0**, mediante `node --experimental-strip-types --test causality.test.mjs` en Node v22.16.0 con copia local del archivo exacto de la rama.
- Los hashes obtenidos mediante `git hash-object` **coinciden bit a bit** con GitHub: `public-experience.ts` = `734192fc34c7a0b22a0923485e4afb6e2cd5103d`; la suite, copiada como `causality.test.mjs` para ejecutar = `5064d34dcd876fdc7dae8e8b635642f76f7e4e51` (GitHub: `public-experience-causality.test.mjs`).
- **PASS** en `tsc --noEmit --strict --skipLibCheck --target es2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions` para el `public-experience.ts` exacto, **con declaraciones locales mínimas** de `AttemptJourney` y `ExperienceView` compatibles en estructura con el contrato inspeccionado. No se debe equiparar a typecheck del repositorio con dependencias reales.
- **NOT RUN**: la suite completa del Frente 5 en un checkout íntegro; la ejecución de los 15 casos del archivo histórico `public-experience.test.mjs` en este corte; `npm run typecheck` global, `npm run build`, React SSR, Playwright, pruebas de sesión, RLS multiempresa o QA de Android.
- La inspección de `engine.ts` y `retrospective.ts` confirma la compatibilidad semántica del efecto simultáneo; queda pendiente una prueba E2E desde la ejecución real del motor hasta React.

### Entrega y criterio de integración

En la rama de integración del **Frente 6**, reconciliar las fuentes exactas y validar que todo `Journey` emitido por el motor tenga decisiones enumeradas desde 1, nodo final actual y aristas coherentes. Ejecutar `public-experience-causality.test.mjs` y `public-experience.test.mjs` junto a los E2E de decisiones con efectos inmediatos y diferidos. No enviar `Scenario` ni el objeto persistido bruto al cliente. La razón textual del intento propio sigue disponible solo al actor explícitamente autorizado, con lectura servidor `no-store`, identidad, permisos, RLS y aislamiento de caché. No usar `RenderLease` como sustituto de autenticación.

**Avance global Detroid:** 27% de referencia, no incrementado por pruebas focales. Candidato de código, **NO integrado, certificado ni desplegado**.


## Bloque 14 · Supresión de asignaciones pequeñas antes de RSC (27/10/2026)

**Alcance:** exclusivamente `feat/detroid-chat-05-experiencia` (base `fd8be3ca651be71040e143ce688a525cc404cf45`), archivos `app/components/detroid/experience/**` y esta bitácora. PR principal #262 **DRAFT**, sin merge ni deploy. **Comercial: Prisma; implementación: Detroid.**

### Hallazgo

En el panel empresarial de Prisma, `ScenarioSummary.assignmentCount` podía contener `1`, `2`, `3` o `4` y `enterprise-dashboard.tsx` lo mostraba sin supresión. Aunque el validador existente protegía la tasa agregada, no se había aplicado la misma minimización a este recuento de asignaciones potencialmente identificable. El Frente 4 especifica supresión para grupos `n<5` y complementaria. **No confundir** `CampaignSummary.scenarioCount`, un recuento de contenido, con número de personas.

### Código escrito

- **Nuevo** `enterprise-public.ts`: `publicEnterpriseView` recibe el agregado *ya autorizado* y validado, clona por lista blanca su contenido y lo valida nuevamente antes de ser serializado a un componente cliente. `publicAssignmentCount` sustituye por `null` los valores 1–4 y los valores no válidos; preserva cero y valores >=5 que provengan de una fuente permitida. No altera snapshots originales, ni genera métricas, ni consulta remotamente.
- **Nuevo** `enterprise-public.test.mjs` con diez pruebas: supresión 1–4, preservación de 0/5/10, invalidaciones, recuento de escenarios distinto del de personas, inmutabilidad, copia independiente, rechazo de metadatos privados no previstos, estados revocados, privacidad/supresión y validez de salida.
- **Modificado** `experience-surface.tsx`: al salir de `gateExperienceViews`, ejecuta `publicEnterpriseView(safe.enterprise)` antes de JSX; pasa a `DetroidEnterpriseDashboard` únicamente `view={publicEnterprise}` y usa su estado en la key.
- **Nuevo** `enterprise-surface.test.mjs`: cuatro comprobaciones de límites de servidor y origen de props.
- **Corregido** `surface-contract.test.mjs`: la expectativa antigua `view={safe.enterprise}` es ahora inválida y se actualizó para exigir `view={publicEnterprise}` y prohibir el objeto bruto.

### Pruebas realmente ejecutadas (fuentes exactas)

Se recuperaron los archivos desde GitHub, se reconstruyeron localmente en `/mnt/data/detroid_front5_block14/`, se confirmó `git hash-object` de cada archivo y se ejecutó:

```bash
node --experimental-strip-types --test \
  enterprise-public.test.mjs enterprise-surface.test.mjs surface-contract.test.mjs

tsc --noEmit --strict --skipLibCheck --target es2022 \
  --module nodenext --moduleResolution nodenext \
  --allowImportingTsExtensions enterprise-public.ts
```

**Resultado:** `PASS 22/22; FAIL 0`; typecheck focal `PASS`, Node `v22.16.0`, TypeScript `5.8.3`. Pruebas actuales cubren la proyección junto al validador real de agregados, además de inspección estática del Server Component. Todos los hashes locales de los archivos ejecutados coinciden con los archivos de GitHub:

| Archivo | Blob SHA |
|---|---|
| `aggregate-privacy.ts` | `5214875556562c73af2a3d47dcaef1b6becf438e` |
| `enterprise-projection.ts` | `3a67a06a09e7b758566911b621af7f0bb8144147` |
| `enterprise-public.ts` | `a4bae77baf9f4249b5717493547c00daa2fa6254` |
| `enterprise-public.test.mjs` | `bf5dd3861702a9938fb6283045c30c51343b58f7` |
| `experience-surface.tsx` | `69d111c93f98a8f47813d2508d5823fe6a7de382` |
| `enterprise-surface.test.mjs` | `88b7629dcc06d96400eaedaa49870a08df8ece35` |
| `surface-contract.test.mjs` | `d1ca2752c19727a70be26530c71518223fab2908` |

### Condiciones de integración para Frente 4 y Frente 6

- La supresión de 1–4 asignaciones se efectúa antes de la serialización RSC y no debe omitirse al implementar nuevas rutas, GraphQL, APIs o widgets que devuelvan el agregado bruto.
- La política de servidor debe decidir correctamente si `assignmentCount` representa personas únicas o eventos, y aplicar supresión en todas las celdas superpuestas, cohortes, periodos, tablas, comparaciones y consultas sucesivas. El frontend no puede impedir ataques por diferencias entre consultas.
- El servidor debe garantizar actor, membresía, autorización, tenant, grants, snapshot, auditoría, RLS y `no-store`; los flags `privacyChecked` y `complementarySuppressionChecked` no prueban por sí mismos ninguna protección.
- El campo `null` no distingue `desconocido` de `suprimido`, y la UI actual usa la traducción `unknown`; definir semántica explícita desde Frente 4/6 si se desea una etiqueta específica para privacidad.
- **NOT RUN:** typecheck/build completo de Next/React en checkout íntegro, tests navegador, API, permisos reales, QA Android y reconciliación de las seis ramas. Los 22 PASS son focales, **no** certificación global. Avance Detroid de referencia **27%**, sin aumento no validado.

 
## Bloque 15 — Prueba motor real → proyección + filtro de metadatos del comparador (27/10/2026)

**Rama exclusiva:** `feat/detroid-chat-05-experiencia`. **Base:** `fd8be3ca651be71040e143ce688a525cc404cf45`. PR #262 permanece DRAFT; sin editar `detroid`, `main`, archivos de otro frente, Stripe, Supabase remoto ni producción. Público **Garciloga · Prisma**; implementación interna **Detroid**.

### Contrato entre motor y UI: diez casos añadidos (todavía sin ejecutar)

- **Nuevo `engine-to-ui.test.mjs`**, ubicado dentro del Frente 5 y SIN copiar ni modificar el motor. Importa `replay` desde `lib/detroid/engine.ts`, `journey` desde `lib/detroid/retrospective.ts` y `publicExperienceView` del Frente 5; contiene un escenario y decisiones sintéticos autorreferidos.
- Ejercita: intento inicial, decisión con efecto causal observado en su propia secuencia, consecuencia diferida desde una decisión anterior y efecto simultáneo de otra, finalización real, ordinales, camino observado, eliminación de propiedades privadas inesperadas, rechazo de causas y aristas falsificadas, no revelación de opciones alternativas no escogidas e inmutabilidad.
- **Estado: CREATED, NOT RUN** en checkout integrado. La inspección de código del motor original confirma que la forma de efecto simultáneo `causeSequence === observedSequence` es real. Es indispensable ejecutar este archivo contra las dependencias reales de la rama integrada, en lugar de adjudicarle PASS prematuramente.
- La prueba no realiza llamadas a Supabase, autenticación, repositorio persistente, Stripe ni servicios externos. Tampoco demuestra que `RenderLease` sea autorización: el llamador servidor debe comprobar identidad, propiedad exacta, tenant y RLS.

### Hallazgo: el diccionario completo de metricNames podía serializar metadatos no usados

En `experience-surface.tsx`, `metricNames` era un `Record<string,string>` arbitrario enviado directamente al componente cliente `SavedAttemptComparison` aun cuando la comparación no usaba todas sus claves. Esta vía quedaba fuera del filtrado estricto de `publicExperience`, `publicCompetencies` y `publicEnterprise`.

Se aplicó:

1. **Nuevo `metric-names-public.ts`**: `publicMetricNames(metrics,names)` limita el objeto a las claves `metric` presentes en la comparación **ya autorizada**. Descarta otras claves, entradas duplicadas/reservadas, nombres vacíos o demasiado largos, controles y caracteres de direccionalidad, marcadores HTML; evita propiedades heredadas y getters para no ejecutar código accidentalmente. Produce una copia plana sin mutar inputs o `undefined` si no existe una lista permitida. No introduce nueva métrica ni calcula puntajes.
2. **`experience-surface.tsx`**: ahora ejecuta `publicMetricNames(safe.comparison.comparison.metrics,metricNames)` SOLO si `safe.comparison.kind==='ready'`; entrega `metricNames={publicNames}` al cliente. El gate, el filtro de recorridos, la proyección de competencias y los agregados empresariales conservan su orden previo.
3. **Nuevo `metric-names-public.test.mjs`**, nueve pruebas: solo métricas autorizadas, ausencia de datos sobrantes, denegación, objetos con prototipo no plano, getter hostil, etiquetas con caracteres ocultos/HTML, claves reservadas, inmutabilidad y copia serializable.
4. **Nuevo `metric-names-surface.test.mjs`**, cuatro pruebas estáticas del límite `server-only`, orden gate→allowlist, props del comparador y coherencia del resto de proyecciones.

### QA ejecutado y evidencia exacta

En Node **v22.16.0** se ejecutó `node --experimental-strip-types --test metric-names-public.test.mjs metric-names-surface.test.mjs` sobre archivos locales idénticos a GitHub. **PASS 13/13, FAIL 0**. `tsc --noEmit --strict --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions metric-names-public.ts` **PASS aislado**, sin declaraciones falsas de React/Next.

Blobs GitHub que coincidieron exactamente con `git hash-object` de los archivos ejecutados:
- `metric-names-public.ts`: `e3e1f72cecaf796459f106b580bc693b94b7af7b`
- `metric-names-public.test.mjs`: `7e8b37d8b9e9122af3fccf7d94853abbd6967471`
- `metric-names-surface.test.mjs`: `e20adb09015a4aa90d5834e59de4788af7fc3f7b`
- `experience-surface.tsx`: `d06c469d46168a63b062023d456a8a5f7912bcc8`.

El test de integración real con motor existe en la rama: `engine-to-ui.test.mjs` blob `dddd92d3ee889754e1fae0b968f9781a8b6b7918`, **NO ejecutado** en esta sesión debido a que el checkout completo privado no se puede clonar desde el contenedor (GitHub DNS inaccesible). No confundir los 13 PASS con una suite general de Garciloga.

### Gate del Frente 6 / próximos pasos

En un checkout integrado reconciliado con las ramas de los demás frentes, ejecutar:

```bash
node --experimental-strip-types --test \
  app/components/detroid/experience/engine-to-ui.test.mjs \
  app/components/detroid/experience/metric-names-public.test.mjs \
  app/components/detroid/experience/metric-names-surface.test.mjs
node --experimental-strip-types --test app/components/detroid/experience/*.test.mjs
npm run typecheck
npm run build
```

Investigar cualquier FAIL antes de integrar; verificar payload RSC real sin `sourceRefs`, campos personales, metadata empresarial extra o diccionarios de métricas no utilizados. Ejecutar E2E Android/desktop y RLS multiempresa. PR #262 aún DRAFT, sin certificación ni despliegue. **Porcentaje global Detroid: 27% referencia sin incremento hasta pruebas integradas.**


## Bloque 16 — Identidad canónica de efectos observados (2026-10-27)

**Base/aislamiento:** rama exclusiva `feat/detroid-chat-05-experiencia`, descendiente de `fd8be3ca651be71040e143ce688a525cc404cf45`, cambios solo en `app/components/detroid/experience/**` y este documento. PR principal #262 continúa DRAFT, sin merge a `detroid` o `main`, sin producción/Stripe/Supabase remoto. Nombre comercial público **Prisma** y nombre de implementación **Detroid**.

### Hallazgo y solución

La fuente real `lib/detroid/engine.ts` genera cada efecto observado con una clave `<causeSequence>-<effectIndex>` (ordinal de decisión positiva, índice base cero no negativo, ambos enteros seguros). `lib/detroid/retrospective.ts` conserva esa clave junto con `causeSequence` y `observedSequence`. Tras la protección causal del bloque 13, `publicExperienceView` todavía aceptaba un texto arbitrario para `e.key` siempre que fuese no vacío y estuviese dentro del límite. Por ejemplo, una clave `SECRET_REQUEST` o `2-0` junto a `causeSequence:1` podría llegar a las props cliente si el resto de la proyección pasaba la verificación.

Se implementó lo siguiente:
- **Nuevo `causal-effect-id.ts`**: helper puro `validCausalEffectId(value,causeSequence,seen)`, que exige `<ordinal>-<index>` canónico sin ceros de relleno, origen positivo igual al ordinal declarado, índice entero seguro, longitud máxima 100 y ausencia de identidades repetidas. No extrae datos privados, no asigna scores ni infiere causalidad.
- **`public-experience.ts`**: importa ese helper en el límite de servidor; preserva un `Set` de identidades ya observadas y devuelve exclusivamente `{kind:'denied'}` si encuentra claves imposibles o duplicadas. Mantiene el soporte para causas observadas en la misma decisión y los efectos diferidos reales del motor.
- **Nuevo `causal-effect-id.test.mjs`**: 12 regresiones focales de formato, causa equivocada, duplicados, índices válidos y fuera de rango, texto arbitrario, prototipos/otros tipos, inmutabilidad y límites.
- **`public-experience-causality.test.mjs`**: 4 regresiones adicionales al sanitizador completo para identidad privada inyectada, causa/clave inconsistente, clave repetida y dos efectos legítimos diferentes de una misma decisión. El archivo ahora contiene 15 tests.

### Pruebas ejecutadas y evidencia

En una copia local dentro de `/mnt/data/detroid_front5_block16/app/components/detroid/experience/`, reconstruida de los archivos publicados en GitHub, se ejecutó:

```bash
node --experimental-strip-types --test causal-effect-id.test.mjs
tsc --noEmit --strict --skipLibCheck --target ES2022 \
  --module nodenext --moduleResolution nodenext \
  --allowImportingTsExtensions causal-effect-id.ts
```

**PASS 12/12, FAIL 0** para el helper; typecheck aislado **PASS** con TypeScript 5.8.3 y Node 22.16.0. `git hash-object` confirmó igualdad exacta de los dos archivos ejecutados con GitHub:

| Archivo | Blob SHA |
|---|---|
| `causal-effect-id.ts` | `632d57fc0301d8b0f6d415f624bf5fe5ee1d90ae` |
| `causal-effect-id.test.mjs` | `2f15aa130810aa7978c4d4e49354e5901564b5a0` |

Se reejecutaron además **13/13 PASS** del filtro de métricas del bloque 15 sobre archivos locales conservados cuyos hashes Git coincidieron con los previamente publicados: verificación focal histórica, no una nueva prueba integral de este cambio.

**NOT RUN / pendiente:** los 15 casos de `public-experience-causality.test.mjs` y los 10 de `engine-to-ui.test.mjs` con fuentes reales del motor y proyección actualizada, suite completa del Frente 5, Next.js full typecheck/build, React SSR/hidratación, E2E permisos/RLS multiempresa y Android. La prueba del helper aislado NO demuestra por sí misma que el montaje React cumpla autorización o que el motor llegue íntegro a la UI.

### Acción para Frente 6

En checkout integrado, ejecutar primero la prueba del motor verdadero y el sanitizador protegido:

```bash
node --experimental-strip-types --test \
 app/components/detroid/experience/causal-effect-id.test.mjs \
 app/components/detroid/experience/public-experience-causality.test.mjs \
 app/components/detroid/experience/engine-to-ui.test.mjs
node --experimental-strip-types --test app/components/detroid/experience/*.test.mjs
npm run typecheck
npm run build
```

El servidor debe seguir verificando propietario del intento, revisión exacta, membresía, RLS y cache privado. Los identificadores causales no prueban autorización por sí mismos; solo reducen el riesgo de serializar datos incoherentes. El progreso **Detroid 27%** sigue siendo cifra base conservada, no cambia sin integración/certificación.


## Bloque 17 — Validación de nombres y métricas acorde al motor; cierre de entradas a la UI (27/10/2026)

**Rama exclusiva:** \`feat/detroid-chat-05-experiencia\` sobre la base histórica \`fd8be3ca651be71040e143ce688a525cc404cf45\`. Mantener PR #262 DRAFT y \`detroid\`/\`main\` sin modificar. Todos los cambios de este bloque en \`app/components/detroid/experience/**\` y esta bitácora. Sin despliegue, migraciones, Stripe o Supabase remoto. Marca pública **Garciloga · Prisma**; implementación interna **Detroid**.

### Hallazgos verificables

1. **Claves reservadas en métricas:** el \`metricMap\` del motor (\`lib/detroid/engine.ts\`) rechaza \`__proto__\`, \`constructor\` y \`prototype\`. La anterior función \`metrics\` del sanitizador visual permitía esas claves (\`id(key)\`) y las copiaba a \`{}\`. Esto podía eliminar silenciosamente \`__proto__\` o transportar estructuras inconsistentes; la UI debe rechazar el conjunto entero antes de serializar.
2. **Nombre de empresa simulada:** \`companyName()\` del motor normaliza NFC, recorta espacios, prohíbe controles y caracteres de formato, prohíbe \`<>\`, y limita a 80 puntos de código Unicode. El validador visual usaba únicamente \`label(j.company,160)\`, más laxo que el contrato canónico.
3. **Progreso de etapa:** en un \`StageSnapshot\` previo podían viajar \`completedSteps > totalSteps\` o \`0/0\` a las props del widget, aunque el cálculo de porcentaje de \`verifiedStageProgress\` no iba a usar esos valores. El contrato público debe fallar cerrado ante un par numérico imposible, sin inventar porcentajes si uno de los números es \`null\`.

### Código implementado

- **Nuevo \`journey-input-guards.ts\`**: funciones puras \`validSimulatedCompanyName\`, \`sanitizedJourneyMetrics\` y \`validStageCounts\`, sin dependencias de servidor ni escrituras remotas. Copia por lista blanca las métricas válidas, exige objetos planos, nombres autorizados, finitud y máximo de 128 claves; descarta por completo claves reservadas o métricas inválidas. El nombre simulado debe ser una forma canónica ya normalizada por el motor. Los contadores parciales nulos son indeterminados y se conservan sin porcentaje.
- **\`public-experience.ts\` modificado**: utiliza esas tres funciones dentro de \`publicExperienceView\`. Aplica el mismo validador de métricas a \`decision.before\`, \`decision.after\` y \`observedEffect.delta\`. Continúa pasando a React exclusivamente la proyección sanitizada después de \`gateExperienceViews\`, sin afectar motores, Supabase o APIs.
- **Nuevo \`journey-input-guards.test.mjs\`**: doce pruebas focales sobre nombres Unicode, normalización NFC, caracteres invisibles/bidireccionales, límites de longitud, clones, claves reservadas, tipos numéricos, prototipos y contadores de etapa coherentes o imposibles.
- **Nuevo \`journey-input-surface.test.mjs\`**: cinco regresiones estructurales de uso del guard en el sanitizador y del límite \`server-only\`.
- **\`public-experience.test.mjs\` ampliado**: cuatro regresiones dinámicas del sanitizador completo contra métricas reservadas, empresa simulada malformada, etapas imposibles y etapas coherentes. **Estas cuatro aún no se ejecutaron** junto al archivo completo por faltar checkout integrado.

### Evidencia de QA realizada de verdad

Entorno local Node v22.16.0 / TypeScript 5.8.3, directorio \`/mnt/data/detroid_front5_block17/app/components/detroid/experience\`. Se reconstruyeron los dos archivos puros exactos desde el contenido de GitHub y se ejecutó:

\`\`\`bash
node --experimental-strip-types --test journey-input-guards.test.mjs
tsc --noEmit --strict --skipLibCheck --target es2022 \
  --module nodenext --moduleResolution nodenext \
  --allowImportingTsExtensions journey-input-guards.ts
\`\`\`

**PASS 12/12, FAIL 0; typecheck focal PASS.** Blobs calculados por \`git hash-object\` coinciden con GitHub:
- \`journey-input-guards.ts\` → \`41b4c292d4c5abe7ec1a08568017dda9c6fc6bbd\`
- \`journey-input-guards.test.mjs\` → \`809113ef66fad8a0be8e41b55b33e99227a2fa82\`

Además, lectura directa del código publicado en GitHub y verificación de diez condiciones estáticas: import y uso en las tres rutas de métricas, nombre canónico, conteos de etapa, server-only, puerta de permisos antes de la proyección, exclusión de props brutas, y veto a claves/protocolos de nombre riesgosos. **10/10 verificaciones de texto PASS**, *distintas de los 12 tests ejecutados en Node*. No contar las cinco pruebas del archivo \`journey-input-surface.test.mjs\` ni las cuatro regresiones del sanitizador como ejecutadas.

### Entrega al Frente 6

Ejecutar en un checkout reconciliado (con motores, contratos y dependencias reales) primero \`engine-to-ui.test.mjs\`, \`public-experience.test.mjs\`, \`public-experience-causality.test.mjs\`, \`journey-input-surface.test.mjs\`, y a continuación la suite completa \`app/components/detroid/experience/*.test.mjs\`, \`npm run typecheck\` y \`npm run build\`. Probar efectos con \`causeSequence === observedSequence\`, intento terminado, companyName con caracteres no ASCII, metrics con claves maliciosas, etapa sin denominador y revocación de sesión. Verificar los permisos RLS, aislamiento empresa/usuario, caché privada \`no-store\` y que nunca se serialicen objetos de servidor completos.

**NOT RUN:** build global de Next.js, pruebas React SSR, Playwright, integración del verdadero motor a RSC, QA Android, sesiones autenticadas, RLS o despliegue. Mantener la referencia global **Detroid 27%** y alcance ampliado N/D hasta que el Frente 6 certifique la integración.


## Bloque 18 · Comparador con claves de métricas seguras y typecheck real (2026-10-27)

**Alcance:** rama exclusiva \`feat/detroid-chat-05-experiencia\`, base histórica \`fd8be3ca651be71040e143ce688a525cc404cf45\`, PR principal #262 DRAFT. No se editaron archivos fuera de \`app/components/detroid/experience/**\` y este documento; sin merge a \`detroid\`/\`main\`, sin despliegue ni cambios en Stripe/Supabase remoto. La marca pública continúa **Garciloga · Prisma**; la ingeniería interna usa **Detroid**.

### Hallazgos y correcciones confirmadas

1. \`comparison-projection.ts\` validaba \`finiteMetrics\` mediante un \`id(key)\` que admitía las claves reservadas \`__proto__\`, \`constructor\` y \`prototype\`, aunque el motor de decisiones prohíbe esas claves. El riesgo alcanzaba los mapas de consecuencias inmediatas, diferencias diferidas observadas y acumulados. Las filas de métricas del resumen también validaban esas claves solo como \`id\` genérico.
2. \`journey-input-guards.ts\` ahora exporta \`validJourneyMetricId\` y reutiliza esa función dentro de \`sanitizedJourneyMetrics\`. \`comparison-projection.ts\` usa ambas para validar **todos los mapas y filas de métricas** del comparador sin cambiar sus resultados, autorizar lecturas ni recalcular scores.
3. Al realizar un typecheck estricto del \`comparison-projection.ts\` real se detectó un **TS18046** preexistente: la referencia \`value.summary\` de tipo \`unknown\` era usada dentro de una callback de \`Object.keys(counts).some()\` tras validar el objeto. Se corrigió guardando el \`summary\` ya comprobado como \`Record<string,unknown>\`, preservando el comportamiento y la estructura de la presentación.
4. \`comparison-projection.test.mjs\` añade tres regresiones ejecutables para las tres claves reservadas en todos los mapas de efectos, nombres de métricas de primer nivel malformados y conservación de la presentación pública válida.
5. \`journey-input-guards.test.mjs\` añade cuatro regresiones ejecutables del validador de identificadores compartido entre recorrido individual y comparaciones de intentos.

### Evidencia de ejecución en archivos idénticos a GitHub

Contenedor: \`/mnt/data/detroid_front5_block18/app/components/detroid/experience/\`, Node v22.16.0, TypeScript 5.8.3. Se reconstruyeron los archivos completos de este contrato y se verificó igualdad exacta con \`git hash-object\`, sin stub ni fuente sintetizada para el comparador. La suite ejecutada:

\`\`\`bash
node --experimental-strip-types --test \
  comparison-projection.test.mjs journey-input-guards.test.mjs

tsc --noEmit --strict --skipLibCheck --target es2022 \
  --module nodenext --moduleResolution nodenext \
  --allowImportingTsExtensions \
  comparison-projection.ts comparison-differences.ts journey-input-guards.ts
\`\`\`

**Resultado verificado: 33/33 PASS, 0 FAIL**; typecheck estricto de comparador + dependencias **PASS**. Antes de corregir TS18046, el mismo \`tsc\` generaba exactamente \`comparison-projection.ts(...): error TS18046: 'value.summary' is of type 'unknown'\`; tras corregir se ejecutó sin errores.

| Archivo local = blob GitHub | SHA |
|---|---|
| \`journey-input-guards.ts\` | \`c4d7257c232de0428ff90840440ec38776a04b5d\` |
| \`journey-input-guards.test.mjs\` | \`c9f5a363162c4d422cf4438e7a8d6f2ccb2e70f5\` |
| \`comparison-projection.ts\` | \`e11401c8b84378be917f52261ce5e7e57b062744\` |
| \`comparison-projection.test.mjs\` | \`7707e822ae7ac6051aa2533f3956fb92f6b9ad9e\` |
| \`comparison-differences.ts\` | \`ca0c2039ea77609e936605e267eb6605e9fa7b09\` |
| \`comparison-fixture.mjs\` | \`ebd3b81ea7243cd60d352893019cbe744888cdfd\` |

### Pendientes y entrega al Frente 6

Estos 33 tests verifican **el contrato del comparador del Frente 5**, no el servicio de comparaciones del Frente 1 ni su autorización. El \`presentSavedComparison\` auténtico se revisó en \`feat/detroid-chat-01-motor\` y declara la misma política de no enviar texto libre de razones; debe reconciliarse y probarse **con una comparación real desde dos intentos autorizados**, no solo un fixture.

**NO RUN en este bloque:** \`engine-to-ui.test.mjs\` con motor real integrado (sigue pendiente), suite completa del frente, \`npm run typecheck\` y \`npm run build\` del repositorio Next.js, pruebas de React SSR/RSC/hidratación, QA Android, sesiones/RLS reales o tests de aislamiento por tenant. El checkout GitHub completo privado no es clonable desde este contenedor (error de DNS \`github.com\`); el typecheck referido es **estricto, focal y con archivos verdaderos**.

**Siguiente secuencia para Frente 6:** ejecutar \`engine-to-ui.test.mjs\` con motores reales; ejecutar las 33 regresiones del comparador, compilar la aplicación, certificar la frontera de privacidad y autorización por usuario/empresa; solo después reconciliar una integración DRAFT. Progreso global de Detroid: **27% de referencia, sin incremento no acreditado**.


## Bloque 19 · Comparador: copia pública profunda antes de RSC (27/10/2026)

**Rama:** \`feat/detroid-chat-05-experiencia\`, base \`fd8be3ca651be71040e143ce688a525cc404cf45\`. El PR #262 se mantiene **DRAFT**, sin fusiones a \`detroid\`/\`main\`, sin despliegue ni edición de Stripe/Supabase remoto. Solo se modificaron \`app/components/detroid/experience/**\` y este documento. **Prisma** sigue siendo el nombre comercial visible; **Detroid** permanece como identificador técnico.

### Hallazgo y código integrado

Hasta este bloque, \`gateExperienceViews\` verificaba el alcance y \`validComparison\` comprobaba el contrato de presentación, pero el Server Component entregaba la **misma referencia a \`safe.comparison\`** al componente cliente. Un DTO validado por claves enumerables no garantiza ausencia de propiedades **no enumerables**, símbolos ni metadatos añadidos en tiempo de ejecución. Tampoco impide que el cliente reciba objetos internos compartidos como props.

1. **Nuevo \`public-comparison.ts\`**: \`publicComparisonView\` valida el origen \`authorized_personal_comparison\` y \`validComparison\`, y crea una copia nueva y explícita de TODOS los campos de la presentación pública: referencias a dos intentos, señales de política descriptivas sin razones libres, resumen, decisiones, diferencias, consecuencias observadas con mapas de métricas clonados, filas comparadas y asistencia. Después revalida la copia. Propiedades privadas inesperadas no se copian; fallos de getter/estructura regresan \`{kind:'denied'}\`.
2. **Corrección en la primera corrida:** un objeto sin \`kind\` permitía retornar \`{kind:undefined}\` en el primer borrador. Se corrigió con lista cerrada de estados (\`loading\`, \`empty\`, \`error\`, \`denied\`, \`unavailable\`) y \`try/catch\` desde el primer acceso. Así un valor fuera de contrato jamás se presenta como estado válido.
3. **\`experience-surface.tsx\`**: se ejecuta \`publicComparisonView(safe.comparison)\` DESPUÉS de \`gateExperienceViews\` y ANTES del primer JSX. \`SavedAttemptComparison\` recibe \`view={publicComparison}\`, nunca \`safe.comparison\`. El diccionario permitido de etiquetas de métricas se proyecta ahora desde \`publicComparison.comparison.metrics\`, y no desde el objeto bruto. El panel corporativo no monta el comparador personal.
4. **Nuevo \`public-comparison.test.mjs\`**: 13 regresiones dinámicas del filtrado de razones y símbolos/no enumerables, independencia de referencias, mapas de consecuencias diferidas, ramas de un solo lado, rechazos por claves reservadas, flags, getters hostiles, revocaciones, falta de estados válidos y ausencia de mutaciones.
5. **Nuevo \`public-comparison-surface.test.mjs\`**: cinco pruebas estructurales de RSC servidor, secuencia de validación→redacción, props públicas, etiquetas ligadas al DTO y exclusión del comparador en ámbito empresarial.
6. **Actualizados \`surface-contract.test.mjs\` y \`metric-names-surface.test.mjs\`**: los contratos de protección existentes prohíben de nuevo las props brutas; se conservaron sus expectativas de bloqueo de acceso y falta de fetch en el cliente.

### Pruebas ejecutadas

En \`/mnt/data/detroid_front5_block19/app/components/detroid/experience\` se reconstruyeron a partir de código GitHub los archivos completos. Se comprobó el hash Git de cada archivo ejecutado contra su blob exacto en GitHub, incluidos el comparador y sus dependencias reales. No se emplearon stubs de contratos de comparación.

\`\`\`bash
node --experimental-strip-types --test \
  public-comparison.test.mjs public-comparison-surface.test.mjs \
  comparison-projection.test.mjs surface-contract.test.mjs \
  metric-names-surface.test.mjs

tsc --noEmit --strict --skipLibCheck --target es2022 \
  --module nodenext --moduleResolution nodenext \
  --allowImportingTsExtensions public-comparison.ts
\`\`\`

**Resultado final: PASS 47/47, FAIL 0; typecheck estricto focal PASS** (Node v22.16.0, TypeScript 5.8.3). En la **primera** corrida de \`public-comparison.test.mjs\`, 12/13 pasaron y uno detectó \`{kind:undefined}\`; tras el arreglo y la reconstrucción de la versión publicada se repitieron **47/47 PASS**. No ocultar ni confundir ese fallo inicial con el resultado final.

Blobs GitHub verificados contra \`git hash-object\` local:

| Archivo | SHA |
|---|---|
| \`public-comparison.ts\` | \`25a4434bc39aeb100c01974ba3a55b40186ec146\` |
| \`public-comparison.test.mjs\` | \`0ed02db6660c4108ac6ece9fce8c1fabf6dd4dce\` |
| \`public-comparison-surface.test.mjs\` | \`d8637b85724506d18a85df88c64d5e4693f111cc\` |
| \`experience-surface.tsx\` | \`f91427445667e2b84a49ca5e6bc0cc7c7a03c0c4\` |
| \`surface-contract.test.mjs\` | \`06ce486257c38e1832fe7ba59cfcc57eb360a9de\` |
| \`metric-names-surface.test.mjs\` | \`62534116c05cb59bb23b7c6336d10184e694e46b\` |
| \`comparison-projection.ts\` | \`e11401c8b84378be917f52261ce5e7e57b062744\` |
| \`comparison-differences.ts\` | \`ca0c2039ea77609e936605e267eb6605e9fa7b09\` |
| \`comparison-fixture.mjs\` | \`ebd3b81ea7243cd60d352893019cbe744888cdfd\` |
| \`journey-input-guards.ts\` | \`c4d7257c232de0428ff90840440ec38776a04b5d\` |

### Requisito para Frente 6

Conservar la secuencia exacta \`gateExperienceViews\` → \`publicComparisonView\` → \`publicMetricNames\` → \`SavedAttemptComparison\` y el contrato \`source:'authorized_personal_comparison'\`. No exponer \`SavedComparisonResult\`, razones completas, IDs de requests o consecuencias futuras al navegador. El servicio debe autenticar sesión, comprobar propiedad **de ambos intentos y ambas revisiones**, permisos vigentes, RLS y caché privada **antes** de crear el \`RenderLease\` y los candidatos.

**NOT RUN:** \`engine-to-ui.test.mjs\` con motor y retrospectiva auténticos; los demás bloques del Frente 5 y los otros cinco frentes integrados; \`npm run typecheck\` global, \`npm run build\`, SSR/RSC real, Playwright, revocación de permisos/RLS por tenant, accesibilidad PC/Android/APK. Los 47 PASS son pruebas focales de protección del comparador, **no** certificación SaaS completa. Progreso global Detroid se mantiene como **27% de referencia** hasta reconciliación y QA integral.


## Bloque 20 · Estados visuales seguros para revocación y lectura malformada (27/10/2026)

**Alcance y separación:** rama exclusiva \`feat/detroid-chat-05-experiencia\`, base \`fd8be3ca651be71040e143ce688a525cc404cf45\`. Se editaron exclusivamente \`app/components/detroid/experience/**\` y esta bitácora. PR #262 sigue DRAFT; sin merge a \`detroid\` o \`main\`, sin producción, Stripe ni Supabase remoto. **Prisma** es el nombre público; **Detroid**, interno.

### Problema reproducible por inspección

Las tres proyecciones independientes \`publicExperienceView\`, \`redactCompetencyView\` y \`publicEnterpriseView\` antes retornaban \`{kind:view.kind}\` siempre que el estado no fuera \`ready\`. La validación estática de TypeScript no garantiza que un valor leído de adaptador externo cumpla esa unión en tiempo de ejecución: \`kind:'stale'\`, \`undefined\`, un objeto sin estado o un getter que lance error podían atravesar el contrato visual o interrumpir el Server Component. \`publicComparisonView\` ya había corregido el problema en el bloque 19; se aplicó una regla uniforme a los demás paneles.

### Desarrollo incorporado

1. **Nuevo \`public-view-kind.ts\`**: proyección pura de estados conocidos, según lista explícita de cada vista. No conserva datos originales ni pretende autenticar: \`'ready'\` sigue sujeto a la validación posterior de payload, mientras cualquier estado desconocido o getter problemático se convierte en \`'denied'\`.
2. **Modificado \`public-experience.ts\`**: usa estados permitidos \`loading/empty/error/denied\`; la validación y la copia de un \`ready\` quedan protegidas por \`try/catch\`, para que los datos de recorrido malformados no arrojen errores al RSC.
3. **Modificado \`competency-public.ts\`**: usa estados permitidos \`loading/empty/error/denied/unavailable\`, conserva validación de la vista canónica y redacción de \`sourceRefs\`, y captura fallos en lectura/copia del snapshot.
4. **Modificado \`enterprise-public.ts\`**: agrega estado \`insufficient\` a sus estados permitidos, preserva la supresión de asignaciones 1–4 y las métricas agregadas autorizadas; rechaza estados ajenos y getters malformados sin datos anteriores.
5. **Nuevo \`public-view-kind.test.mjs\`** con ocho pruebas del contrato de estados, payloads descartados, getter hostil, nulos, estados fuera de dominio e inmutabilidad.
6. **Nuevo \`enterprise-public-status.test.mjs\`** con cinco pruebas de revocación empresarial, estados malformados, getters que lanzan, denegación sin fugas y no mutación.
7. **Nuevo \`public-view-projections.test.mjs\`** con ocho pruebas para los tres proyectores juntos: estados falsificados, estados transitorios por contexto, getters, candidatos inválidos y aislamiento de payload. El archivo existe en la rama, pero **no fue ejecutado en este corte** y requiere completar la reconstrucción integrada local.

### Evidencia ejecutada

Node v22.16.0, TypeScript 5.8.3. Directorio local de validación: \`/mnt/data/detroid_front5_block20/app/components/detroid/experience/\`. Archivos exactos de GitHub, incluidos \`enterprise-projection.ts\` y \`aggregate-privacy.ts\`; se comprobó \`git hash-object\` local contra el SHA remoto.

\`\`\`bash
node --experimental-strip-types --test \
 public-view-kind.test.mjs enterprise-public.test.mjs \
 enterprise-public-status.test.mjs

tsc --noEmit --strict --skipLibCheck --target es2022 \
 --module nodenext --moduleResolution nodenext \
 --allowImportingTsExtensions enterprise-public.ts public-view-kind.ts
\`\`\`

**PASS 23/23, FAIL 0. Typecheck aislado PASS.** El total incluye ocho pruebas del helper, diez regresiones empresariales preexistentes y cinco nuevas pruebas de revocación empresarial.

| Archivo ejecutado | SHA confirmado |
|---|---|
| \`public-view-kind.ts\` | \`460931c05bcd27ec86aafd99953269701aa4bb41\` |
| \`public-view-kind.test.mjs\` | \`043c9ec9f39e0ccb55d47524c62e6c3088265a6c\` |
| \`enterprise-public.ts\` | \`f335f35263dba974218475bfa6c3d287a59d727b\` |
| \`enterprise-public-status.test.mjs\` | \`064fae5f02c11921b32caf578ea0c6f4ea23d196\` |
| \`enterprise-projection.ts\` | \`3a67a06a09e7b758566911b621af7f0bb8144147\` |
| \`aggregate-privacy.ts\` | \`5214875556562c73af2a3d47dcaef1b6becf438e\` |

El archivo \`enterprise-public.test.mjs\` histórico de bloque 14 fue ejecutado de nuevo junto a los cinco test nuevos; su contenido local conserva el blob original verificado en ese bloque.

### Limitaciones y seguimiento para el Frente 6

**NO RUN** en este bloque: matriz \`public-view-projections.test.mjs\` para recorrer simultáneamente las tres proyecciones; typecheck estricto completo de \`public-experience.ts\` y \`competency-public.ts\` con tipos reales de \`lib/detroid/client\` y \`canonicalCompetencyView\`; \`engine-to-ui.test.mjs\` con motor verdadero, suite completa del Frente 5, Next \`npm run typecheck\`/\`npm run build\`, SSR/RSC navegador, Auth/RLS y QA Android/PC.

El adaptador autenticado debe invalidar cachés y permisos por persona/organización antes de construir la vista. La lista de estados solo mantiene coherencia de presentación, **no sustituye autenticación, autorización ni supresión empresarial en el servidor**.

Para integración: ejecutar \`node --experimental-strip-types --test app/components/detroid/experience/public-view-projections.test.mjs app/components/detroid/experience/public-view-kind.test.mjs\` junto con las pruebas completas y el build. Revisar \`unknown\`/getter hostil y cambios de ámbito durante carga de comparaciones, competencias y agregados. **Progreso global Detroid: 27% de referencia**, sin incremento sin QA integral.


## Bloque 21 · Matriz conjunta ejecutada, revocación por estados propios y rutas ready válidas (27/10/2026)

**Rama y alcance:** `feat/detroid-chat-05-experiencia`, originada en `fd8be3ca651be71040e143ce688a525cc404cf45`; exclusivamente `app/components/detroid/experience/**` y esta bitácora. El PR principal #262 en `detroid` permanece DRAFT y no fue editado ni fusionado. No hay despliegue, cambios en `main`, Stripe ni Supabase remoto. **Nombre público Prisma, interno Detroid**.

### Desarrollo y hallazgo

- **Ejecutada por primera vez la matriz pendiente `public-view-projections.test.mjs`** de los tres proyectores `publicExperienceView`, `redactCompetencyView` y `publicEnterpriseView`: 8 PASS, 0 FAIL. Las ocho regresiones cubren lectura malformada, estado desconocido, revocación, errores de getter, descarte de datos históricos y ausencia de mutaciones.
- Se detectó un detalle en `public-view-kind.ts`: un objeto con `kind` **heredado** desde su cadena de prototipos se consideraba estado permitido, aunque una lectura de presentación autorizada debe contener su propio campo explícito. **Corregido** con `Object.getPrototypeOf(view)===Object.prototype` y `Object.hasOwn(view,'kind')`. Se mantienen objetos ordinarios inmutables; valores heredados, instancias inesperadas, prototipos nulos y `Proxy` que lanzan al inspeccionar el prototipo dan `denied`.
- **`public-view-kind.test.mjs` ampliado** de 8 a 11 pruebas: no admite estados heredados `loading/ready/denied`, tampoco instancias de clase, objetos de prototipo nulo ni trampas de prototipo, y sí conserva estados ordinarios congelados. Todas las 11 pruebas se ejecutaron.
- **Nuevo `public-view-ready.test.mjs`** con **10 regresiones de éxito y denegación realistas**: lectura de recorrido autorizado sin decisiones todavía, minimización de campos privados extra, rechazo de ruta alterada, lectura canónica individual de competencias con redacción de `sourceRefs`, contexto corporativo de competencias, evidencia corrupta, un agregado empresarial autorizado con recuento de asignaciones 1–4 suprimido, no-mutación y rechazo por umbral de privacidad inválido. Son fixtures sintéticos y **NO se atribuye a ellos autorización real ni RLS**.

### Evidencia ejecutada desde fuentes idénticas a GitHub

Se reconstruyeron los archivos exactos en `/mnt/data/detroid_front5_block21/app/components/detroid/experience/`; se verificaron por `git hash-object`. Node v22.16.0, TypeScript v5.8.3:

```bash
node --experimental-strip-types --test \
  app/components/detroid/experience/*.test.mjs
# Ejecutado en el directorio local de bloque 21,
# donde *.test.mjs comprende siete archivos de pruebas focales.

tsc --noEmit --strict --skipLibCheck --target es2022 \
  --module nodenext --moduleResolution nodenext \
  --allowImportingTsExtensions \
  public-view-kind.ts enterprise-public.ts journey-input-guards.ts causal-effect-id.ts
```

**Resultado: 68/68 PASS; 0 FAIL; typecheck focal PASS.** El desglose: `public-view-projections.test.mjs` (8); `public-view-kind.test.mjs` (11); `public-view-ready.test.mjs` (10); `enterprise-public.test.mjs` (10); `enterprise-public-status.test.mjs` (5); `causal-effect-id.test.mjs` (12); `journey-input-guards.test.mjs` (12). No se preparó un checkout completo del repositorio ni se ejecutaron todos los `*.test.mjs` del Frente 5.

Hashes locales **iguales** a GitHub:
- `public-view-kind.ts`: `6f687bbcf58e65e4ff74c8f79b1588d3e1a76860`.
- `public-view-kind.test.mjs`: `2a66ff587a3bd8d975d9cd1c920cc0bcdbfa8e12`.
- `public-view-projections.test.mjs`: `86a8ea8ca9edaf656f354f2c13174bc17b194f65`.
- `public-view-ready.test.mjs`: `93966ce633bf0da01e7c3776b192693430cdaea1`.
- `public-experience.ts`: `8c98f3c637fd4376241e6846194d2a130f3f8a0c`.
- `competency-public.ts`: `6c1b170e04d38bf2165304468e5db1e035a8ce7e`.
- `competency-projection.ts`: `bcece698c798e6ab8e24f3c0af2264977c155a60`.
- `enterprise-public.ts`: `f335f35263dba974218475bfa6c3d287a59d727b`.
- `journey-input-guards.ts`: `c4d7257c232de0428ff90840440ec38776a04b5d`.
- Las pruebas empresariales y de validación de entrada conservan sus SHA documentados en los bloques 14, 16 y 20.

### Estado y límites para el Frente 6

La protección `publicViewKind` es **defensa visual**, no autorización. Requiere que los adaptadores de servidor entreguen objetos planos con un estado propio; cualquier instancia de clase o retorno con prototipo personalizado debe convertirse a DTO ordinario **en la capa de servidor autenticada** antes de usar la proyección.

**Pendientes, NO RUN:** `engine-to-ui.test.mjs` sobre el motor real; QA SSR/RSC con Next, `npm run typecheck`/`npm run build` completos; políticas de propiedad de intentos, Supabase Auth/RLS multiempresa, permisos por rol, Playwright PC/Android, APK y suite completa de las seis ramas reconciliadas. No afirmar certificación global. El porcentaje Detroid continúa **27% referencia**, sin incremento justificado por pruebas focales.

**Entrega al Frente 6:** incluir este bloque con los anteriores; ejecutar las suites de motor, composición, privacidad y acceso sobre el checkout íntegro antes de considerar cualquier fusión del PR #262.


## Bloque 22 · E2E focal con motor real: replay → journey → DTO público (27/10/2026)

**Aislamiento inalterado:** `feat/detroid-chat-05-experiencia`; base histórica `fd8be3ca651be71040e143ce688a525cc404cf45`; únicamente `app/components/detroid/experience/**` y esta bitácora. No se modificó `detroid` ni `main`, no se fusionó el PR #262 (DRAFT), no hubo cambios en Supabase remoto, Stripe o producción. Público: **Prisma**; interno: **Detroid**.

### Bloqueo resuelto: ejecutar el motor real contra la proyección visual

Hasta el bloque 21, el test `engine-to-ui.test.mjs` llevaba meses/cortes marcado `NOT RUN` aunque estaba creado. En este bloque **sí se ejecutó**, primero con 10 casos originales y después con 6 casos nuevos incorporados a la rama.

La reconstrucción local `/mnt/data/detroid_front5_block22/` contiene copias **idénticas por SHA Git** de los archivos verdaderos de GitHub:
- `lib/detroid/engine.ts`: `c39e8338ec4011bb26877fd21563c11308b58c10`.
- `lib/detroid/retrospective.ts`: `6556b8689b1e92f5e344ffbec9ea339ccd8a4de5`.
- `lib/detroid/practice-actions.ts`: `751fe406cc8e259a86dc26f88eddc6e0684c8ae6`.
- `app/components/detroid/experience/public-experience.ts`: `8c98f3c637fd4376241e6846194d2a130f3f8a0c`.
- `app/components/detroid/experience/causal-effect-id.ts`: `632d57fc0301d8b0f6d415f624bf5fe5ee1d90ae`.
- `app/components/detroid/experience/journey-input-guards.ts`: `c4d7257c232de0428ff90840440ec38776a04b5d`.
- `app/components/detroid/experience/public-view-kind.ts`: `6f687bbcf58e65e4ff74c8f79b1588d3e1a76860`.
- **Test ampliado** `app/components/detroid/experience/engine-to-ui.test.mjs`: `a49044b0d04bb2b994ab377502bcb9534f48fa54`.

Se usaron únicamente fixtures inventados y no se consultaron datos personales, bases remotas ni APIs. La primera ejecución ya verificó 10 PASS con motor y retrospectiva original, pero con un módulo auxiliar de `practiceActions` temporal no invocado. **Se eliminó ese sustituto** y se repitieron las pruebas con el `practice-actions.ts` verdadero cuyo hash se verificó: los resultados finales de este bloque se refieren a los originales.

### Seis casos de integración añadidos y publicados

1. Una consecuencia programada para un nodo que el intento **ya abandonó** permanece pendiente y **nunca** cruza al recorrido público: ni su delta, ni metadatos de pending.
2. Un escenario que **empieza terminado**, con un nodo terminal y cero decisiones, muestra un recorrido válido sin opciones ficticias.
3. Un segundo comando idéntico con el mismo `requestId` respeta la **idempotencia** del motor: una sola decisión y una arista.
4. La interfaz preserva exactamente los valores numéricos de métricas **observadas por el motor**, sin volver a calcular un diagnóstico ni competencia.
5. Un nombre de empresa simulada con Unicode válido pasa de forma canónica.
6. Un nombre con control bidireccional Unicode se **deniega** antes de llegar a React.

La suite preexistente conserva los diez casos de ruta inicial, consecuencias inmediatas y diferidas, intento terminado, ordinales y aristas, eliminación de metadatos privados y alternativas no elegidas, rechazo de origen y arista causales falsificados e inmutabilidad. Total propio `engine-to-ui.test.mjs`: **16/16 PASS, 0 FAIL**.

### Comando y resultados finales reproducibles

Desde `/mnt/data/detroid_front5_block22`:

```bash
node --experimental-strip-types --test \
 app/components/detroid/experience/{engine-to-ui,causal-effect-id,journey-input-guards,public-view-kind,public-view-ready}.test.mjs

tsc --noEmit --strict --skipLibCheck --target es2022 \
 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions \
 lib/detroid/engine.ts \
 app/components/detroid/experience/{causal-effect-id,journey-input-guards,public-view-kind}.ts
```

**Resultado final: PASS 61/61, FAIL 0, typecheck estricto focal PASS**, Node v22.16.0, TypeScript 5.8.3. Total = motor–UI 16 + identificadores causales 12 + validación de entradas 12 + estados de visualización 11 + vistas válidas 10. El archivo TAP local `block22-all.tap` posee SHA-256 `2f2a9183a9c2b1d389175d5b427a361b03189b8972af746796a4876b61b82120`.

**Verificación Git:** el hash `a49044b0d04bb2b994ab377502bcb9534f48fa54` del test modificado local coincide con el blob que devolvió GitHub en el commit de actualización. Los hashes de motor, retrospectiva, acciones de práctica, sanitizador y utilidades compararon con GitHub bit a bit.

### Lo que todavía NO demuestra

Este test ejecuta el **motor determinista y la proyección pura**, no un endpoint auténtico autenticado, RLS, acceso a base de datos, un Browser/React SSR ni el proceso completo de Next. No se ejecutó el script completo `npm run build`, `npm run typecheck` global, la suite completa de 6 frentes, Playwright ni QA Android; el nombre `E2E` aquí es **integración de funciones locales**, no E2E de red. La copia local usa TypeScript Node `--experimental-strip-types` y datos sintéticos; no prueba tiempos, sesiones, caching ni autorización multiempresa.

**Siguiente acción recomendada al Frente 6:** incorporar el test ampliado en checkout reconciliado, ejecutar allí la suite unificada, compilar Next y verificar lecturas reales con usuario, permiso de intento y revisión exactos, revocación de acceso, `no-store`, aislamiento empresarial y efectos pendientes. No fusionar el PR #262 sin esos gates.

**Progreso global Detroid: 27% de referencia**, sin modificar por este éxito focal.
