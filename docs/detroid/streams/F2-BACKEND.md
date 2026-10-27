# F2 · Backend, seguridad y persistencia

Fecha: 2026-10-26 UTC. Rama exclusiva: `work/detroid-262-backend`.
Cierre del bloque: 2026-10-27 UTC, sin ampliar autorización operativa sobre QA.
Base de trabajo: PR #262, `fd8be3ca651be71040e143ce688a525cc404cf45`.
Estado vigente: comparación v1, lectores aditivos y revisión humana idempotente conectados en backend sandbox y probados localmente; instalación QA y certificación Auth pendientes. No apto para activación. Los bloques posteriores actualizan los bloqueadores históricos del bloque 1.

## Reconciliación verificada

Se verificaron GitHub, el checkout y metadatos de **garciloga-qa** (`lfbviwinvgcydgcpfezp`). No se consultaron filas de personas ni se ejecutaron escrituras remotas. No se inspeccionó producción.

| Referencia | Resultado observado |
| --- | --- |
| PR #262 | OPEN/DRAFT; HEAD sigue en `fd8be3c`; 23 commits exclusivos |
| `main` | `f180d12e5f82db9bd58bc4ab7e40c28c6e1ca0a2`; ocho commits exclusivos |
| Ancestro común | `65540705506a2a143b3fb2779e53dfcddd9c86fd` |
| PR #261 | Fusionado como `6554070`; incluye las bases académicas anteriores |
| PR #263 | Fusionado como `b313c4c`; reconciliación instalada de Academia |
| PR #264 / #266 | Aceptaciones editoriales y de publicación ya en main; no repetir sus operaciones |
| PR #265 | Ajusta Pulse al contrato instalado sin correo; conservar sus firmas |

Los ocho commits de main son `750dd8d7`, `b313c4c7`, `b87c0929`, `f1861a95`, `a9147241`, `b5e8e25d`, `3c51ec86`, `f180d12e`. La comparación contiene 18 archivos: dos superficies Pulse, ocho documentos/evidencias, cinco scripts, dos migraciones y una prueba. Ninguno pertenece a los archivos backend modificados en este bloque. Las superficies Pulse eliminan `p_email`/`email_reminder`: cualquier integración debe conservar ese cambio y no recuperar la firma antigua.

`git merge-tree --write-tree origin/main origin/detroid` terminó sin conflictos textuales y produjo `c41751c322f556c0086001fa9b567d5802877bdd`. Es una simulación de los refs originales, no un merge de ramas ni una certificación semántica. No se integró main.

**B0 quedó desactualizado respecto a QA.** `docs/detroid/B0-RECONCILIATION-20261026.md` decía que no existía `detroid_attempts`. La lectura nueva de `supabase_migrations`, `pg_class`, `pg_proc`, ACL y políticas observa:

| Migración QA instalada | Alcance |
| --- | --- |
| `20261026084733` | Academia, asistencia y revocación sin correo, de #263 |
| `20261026204828` | `detroid_personal_evidence_qa_20261026` |
| `20261026212756` | `detroid_feedback_reader_qa_20261026` |
| `20261026215000` | `detroid_attempt_index_qa_20261026` |

Existen `codezero_private.detroid_attempts` y `detroid_academic_submissions`, con RLS habilitada y sin políticas cliente. Las cinco RPC de intentos, índice, entrega, recibo y feedback son SECURITY INVOKER, con `search_path=''`; ACL observada: propietario postgres y EXECUTE para service_role, sin PUBLIC/anon/authenticated. Las funciones instaladas comprueban perfil activo y propiedad personal, pero **no sesión Auth concreta**. El nuevo dispatcher todavía NO existe en QA.

No ejecutar de nuevo `detroid_attempt_store.DRAFT.sql` ni `detroid_academic_evidence.DRAFT.sql`: son fixtures/candidatos históricos, no instaladores idempotentes del estado remoto. Las migraciones de main `20261026150001` y `20261026150002` deben conciliarse con el lote ya instalado de #263; sus nombres de archivo no representan versiones pendientes instalables automáticamente.

Advisors de seguridad QA consultados en lectura: las dos tablas privadas Detroid figuran como INFO `rls_enabled_no_policy`, coherente con denegación a clientes; no constituye certificación Auth/RLS. El informe global contiene hallazgos de otros módulos que no se corrigieron en F2.

## Backend realizado

- `session-client.ts` vincula sujeto, rol authenticated, caducidad y `session_id` procedentes de `auth.getClaims()` verificado, junto con el usuario de `workspaceUser()`. Ningún dato de identidad proviene del JSON del cliente.
- Todas las operaciones del servicio personal, incluido índice/feedback/entregables, pasan por `detroid_session_dispatch`; no hay fallback a las RPC antiguas si falta la instalación.
- SQL nuevo exclusivamente DRAFT: guarda privada con privilegio definidor limitado a consultar/bloquear sesión, usuario y perfil; dispatcher invocador con lista cerrada de operaciones. Rechaza sesión revocada/caducada, usuario eliminado/bloqueado, perfil inactivo y actor sustituido. No crea tablas ni concede acceso cliente.
- La guarda y la operación comparten transacción. Bloqueos SHARE duran hasta commit. La revocación completada impide operaciones posteriores; una operación ya autorizada puede finalizar antes de que la revocación se confirme. No se promete cancelar respuestas ya emitidas.
- Inicio repetido tras perder respuesta recupera únicamente el mismo registro inicial con idéntico propietario, contexto, escenario/versión y nombre; nunca sobrescribe un intento avanzado.
- Reintento idéntico de entregable conserva su revisión fuente después de un rename posterior. La RPC académica sigue comprobando el cuerpo persistido; cambiar texto/asistencia/requestId no crea una entrega adicional.
- Revisión humana: las cuatro lecturas de `/role-training/review` se limitan a `organization_id IS NULL` en contexto personal, o a la empresa seleccionada. Administración deja de recibir accidentalmente todas las empresas en la vista personal. El flujo académico y sus controles de escritura existentes se conservan.
- JSON privado incorpora `Vary: Cookie, Authorization` y `nosniff`, junto con `private, no-store` y noindex. No se añaden cachés compartidas, logs de payloads, claves, JWT, borradores ni comentarios humanos.

## Contratos entregados a los cuatro frentes

### Identidad y permisos

La identidad interna es `{actorId, sessionId}` verificada en servidor. Nunca devolver `sessionId`, tokens, claves ni el grafo íntegro del escenario. Contexto activo actual: **personal**, `organizationId:null`, propietario individual. Pasar una organización no habilita funciones corporativas; el adaptador las deniega. El rol de perfil no convierte un intento personal de otra persona en visible para admin/manager/supervisor.

Para el futuro laboratorio, el contexto resuelto en servidor deberá contener `{kind:'organization', organizationId, actorId, membershipRevision, scopeRevision}`. Sus revisiones son tokens de concurrencia/invalidación, nunca autorización suficiente. En cada operación deben releerse organización activa, membresía vigente, baja programada y alcance del equipo/persona. Cambiar contexto invalida las lecturas cliente anteriores; no reutilizar datos de otro contexto durante la carga.

| Rol | Personal actual | Contrato corporativo propuesto, aún deshabilitado |
| --- | --- | --- |
| Empleado | Leer/configurar/decidir su intento y enviar entregable | Leer versiones asignadas; decidir exclusivamente intentos propios dentro de asignación vigente |
| Supervisor | Su práctica personal | Leer/revisar personas de su alcance explícito; sin publicar ni decidir por ellas |
| Manager | Su práctica personal | Supervisión y asignación solo a su alcance; edición editorial solo con permiso explícito |
| Admin/owner | Su práctica; revisión académica bajo política existente | Administración dentro de organización activa; publicación exige permiso editorial y separación de revisor |

### Transporte existente y revisiones

`decodeWrite()` mantiene su contrato cerrado: start `{action,id,company}`; submit `{action,id,revision,command}`; rename `{action,id,revision,company}`; submit_evidence `{action,id,revision,submission:{requestId,draft,assistance}}`; explore conserva su formato existente. No aceptar ownerId, tenant, métricas, eventos, niveles, políticas, resultados ni rúbricas suministrados por el cliente.

`revision` es entero seguro no negativo del agregado; append o rename confirmado incrementa exactamente uno mediante CAS. No es el número de decisiones. Nunca modificar prefijos de comandos ni `scenarioId/scenarioVersion`. Un conflicto requiere releer y decidir; no sustituir la revisión silenciosamente ni reenviar otra decisión con nuevo requestId. Repetir exactamente un comando confirmado devuelve la proyección actual. Para entrega perdida conservar requestId, cuerpo y sourceRevision originales; consultar receipt antes de proponer otra entrega. Rename no tiene requestId: ante respuesta perdida releer, sin aplicar automáticamente otro rename.

Errores existentes: 400 para entrada inválida; 401 sin sesión; 403 denegación; 404 intento inexistente/no visible; 409 revisión obsoleta, requestId/cuerpo incompatible o entrega ya existente; 429 límite; 503 dependencia no disponible. No devolver mensajes de PostgreSQL, nombres de host ni secretos. La ausencia del dispatcher produce indisponibilidad cerrada. Un fallo de sesión detectado después del login puede devolver 403; el cliente debe limpiar sus datos privados y pedir nueva autenticación.

Estados cliente mínimos: loading sin datos del contexto anterior; ready; empty; unauthenticated; forbidden/not_found; revision_conflict con recarga; unavailable con reintento de la misma operación. Separar permiso de lectura, decisión, configuración y revisión humana. Un 503 no autoriza fallback local con persistencia fingida.

### Comparación privada · contrato inicial (actualizado en bloque 2)

`private-comparison.ts` entrega `ComparisonSelection`, decoder estricto y servicio por inyección. Entrada exacta:

```json
{"left":{"id":"intento-a","revision":3},"right":{"id":"intento-b","revision":4}}
```

`supabaseComparisonPair()` solicita dos filas propias mediante el dispatcher en una sola lectura SQL, ordenada y bloqueada. El servicio exige sesión/actor activo, dos IDs distintos, propiedad de ambos, ambos personales, revisiones exactas, mismo escenario/versión, política confiable y escenario disponible. Delega reconstrucción y estado terminal exclusivamente a `compareSavedAttempts` de F1. No existe un segundo comparador.

Salida de F1 preservada: `kind:'saved_attempt_comparison'`, scenario/version, left/right con revisiones, basis, decisiones alineadas, diferencias de métricas simuladas y ayuda declarada. `requiresReview:true`, `grantsIndependentEvidence:false`. No hay ganador ni nivel de competencia. Errores preparados: INVALID_COMPARISON, NOT_FOUND, REVISION_CONFLICT, COMPARISON_VERSION_MISMATCH, ATTEMPT_NOT_FINISHED, FORBIDDEN, SCENARIO_UNAVAILABLE/COMPARISON_UNAVAILABLE.

**Dependencia F1 al cierre del bloque 1:** entonces no se había recibido su aceptación. El bloque 2 verifica su documento publicado y conecta únicamente la comparación v1 existente; la UI sigue siendo propiedad de F3. No se incorporan unilateralmente los cambios nuevos de F1.

### Evidencia y revisión humana

| Hecho | Fuente autorizada | Interpretación |
| --- | --- | --- |
| Práctica | Comandos guardados y replay del motor | Simulación, sin concesión de nivel |
| Entregable enviado | Recibo académico y enlace de procedencia | Envío duradero, no aprobación |
| Pendiente de revisión | receipt.pending_human_review | Ninguna revisión humana registrada |
| Revisión completada | Historial manager/admin asociado al submission | receipt.reviewed no significa evidencia validada |
| Corrección registrada | Nueva fila con cadena `reevaluation_of`, preservando anterior | No sustituir historial; CAS académico existente |
| Evidencia validada | Lector canónico y política/rúbrica revisada del F4 | No derivarla de finalizar, repetir o de un simple reviewed |

Los DTO existentes de feedback no exponen `reevaluation_of` ni el resultado canónico de validación. Hasta una extensión aditiva reconciliada, el consumidor debe mostrar esas dos condiciones como desconocidas; no inferir correcciones contando filas ni validación por la presencia de feedback. Se conserva la actividad y el enlace académico único por intento. No se crean asignaciones al repetir, comparar o reenviar una respuesta perdida.

Evento provisional compartido propuesto (sin escribirlo automáticamente): `{type:'detroid.evidence.proposed', schemaVersion:1, attemptId, sourceRevision, scenarioId, scenarioVersion, mappingVersion, context:{kind:'personal',organizationId:null}, requiresHumanReview:true, grantsIndependentEvidence:false}`. Se emite solo después de commit/lectura autorizada; no contiene JWT, nombre de persona/empresa, borrador, feedback ni puntuaciones. El consumidor deduplica por tipo+intento+revisión+mappingVersion y no concede competencias. F4 conserva propiedad de sus reglas canónicas.

### Escenarios corporativos y laboratorio · contrato de diseño

Se comprobaron contratos equivalentes antes de proponer tablas. QA tiene `eco_items`, `eco_item_versions`, `eco_assignments`, `course_draft_versions` y `learning_assignments`, con RLS. Existen RPC service-only `eco_transition_item` y `eco_assign`. El repositorio ya define escenarios Language y casos AI Readiness. **No se crean tablas de laboratorio paralelas.**

La capa editorial existente sirve como candidata a reutilización, no como autorización lista: permite publicar directamente fuera de Knowledge, sus firmas no incluyen expectedRevision/requestId y las asignaciones apuntan al ítem, sin fijar versión publicada. Estas diferencias impiden conectarla sin ajustes para Detroid.

Contrato propuesto: createDraft/editDraft(expectedRevision,requestId), requestReview(expectedRevision,requestId), review(expectedRevision,decision,requestId), publish(expectedRevision,approvedSnapshotHash,requestId), assign(publishedVersion,target,requestId). Todos reciben el contexto resuelto en servidor. El escenario publicado fija `{organizationId,scenarioId,scenarioVersion,contentHash,engineContractVersion,rubricVersion,mappingVersion}`; sus snapshots son inmutables. Editar crea borrador nuevo. El intento y la asignación fijan esa versión/hash, no «la última». El revisor no aprueba su propia publicación. Unicidad de asignación por tenant+destinatario+versión; requestId reutilizado con cuerpo distinto es conflicto. La respuesta perdida devuelve el mismo resultado persistido. Transacción única para publicación+snapshot y asignación+outbox, sin avisos duplicados.

Antes de activar: reconciliar permisos editoriales, inmutabilidad real, CAS/idempotencia, scopes, hashes y retención con el propietario de eco/Academia. F1 debe mantener semántica inmutable por versión, cambiando versión ante modificación de motor/escenario que altere replay. No modificar su motor desde F2. No se activa funcionalidad corporativa con este diseño.

## CI, pruebas y límites

Se inspeccionaron las anotaciones reales de checks `121862194180` (build), `121862194346` (Security checks), `121862193828` (Release evidence), correspondientes a runs `40405531958`, `40405531976`, `40405531959`. Los tres dicen: “The job was not started because recent account payments have failed or your spending limit needs to be increased”. También aparece el aviso informativo de migración de ubuntu-latest. La causa observada es bloqueo de facturación/ejecución, no un fallo demostrado de código. No se alteraron workflows ni facturación.

Validación local de este bloque: ver resultados finales al pie. `npm ci --ignore-scripts --cache /tmp/codezero-npm-cache` instaló el lockfile sin cambiarlo; primer intento falló por caché de npm fuera del sandbox y se corrigió su ubicación. Se consultaron changelog/docs de Supabase, sesiones/getClaims y guías instaladas de Next 16.4.2. No se activó ignoreBuildErrors.

Las pruebas PGlite verifican comportamiento SQL con identidades simuladas, persistencia y rollback académico; no certifican Auth/JWT/RLS Supabase. La prueba optativa `detroid-f2-postgres-concurrency.test.mjs` usa un PostgreSQL 17 desechable y conexiones independientes, sin red externa ni puertos publicados. También sus tablas Auth son fixtures: observar bloqueos PostgreSQL no certifica la política Auth remota. El test se omite si falta `DETROID_F2_POSTGRES_CONTAINER` y solo acepta nombres locales `detroid-f2-*`.

## Dependencias, conflictos y orden de integración

1. F1 fija y acepta la semántica de comparación y las versiones inmutables del motor/escenario; publica su evidencia de pruebas.
2. F2 vuelve a fijar HEADs y catálogo/definiciones de QA, concilia #263 y las migraciones instaladas, revisa el DRAFT nuevo y su compatibilidad con Auth. Instalación únicamente con autorización operativa explícita, fuera de este bloque.
3. Validación con dos sesiones Auth reales, dos perfiles, dos empresas, baja de membresía y perfil, JWT firmado todavía vigente tras logout, RLS con anon/authenticated y transacciones independientes. No sustituir por pruebas de administrador.
4. Integrar servicios F2 en una rama de consolidación después de estabilizar entregables; conectar comparación solo con aceptación F1, mapper HTTP y política explícita. Mantener versiones anteriores del transporte.
5. F3 conecta estados/permisos y UX localizada. F4 consume evidencia provisional/procedencia con sus reglas canónicas, sin aceptar niveles del simulador.
6. Consolidar main y los cuatro frentes con revisión conjunta; ejecutar typecheck/build y flujos autorizados. Solo entonces actualizar PROGRESS, README, VALIDATION y roadmap global. No fusionar #262 ni desplegar desde F2.

No se integraron entregables de otros agentes ni se modificaron motor/UI Detroid/vistas canónicas/workflows. Conflictos semánticos abiertos: snapshot de versiones y asignaciones eco; lifecycle académico más rico que receipt; protocolo de validación F1; divergencia de documentación B0 y esquema instalado. El cambio de revisión humana requiere revisar el uso administrativo del contexto personal antes de consolidar.

## Informe de bloque y condiciones de aceptación

Estimación técnica de F2: **55%**, orientativa sobre su alcance completo; no es porcentaje de producto ni de D1–D14. Backend personal reforzado y contratos preparados; laboratorio corporativo permanece en diseño, comparación sin activar y certificación Auth remota pendiente.

Bloqueadores: autorización operativa para cualquier instalación QA; validación F1; matriz Auth/RLS real; política editorial/tenant completa del laboratorio; consolidación con main y frentes. La rama que usa el dispatcher **no debe activarse en QA sin instalarlo antes**: su ausencia devuelve 503 deliberadamente, sin degradar seguridad. No hay operación autorizada de producción, flags, db push, Stripe, APK, despliegue o merge.

Resultados finales de pruebas:

- `node --test --test-isolation=none --test-reporter=tap tests/detroid-*.test.mjs`: **140 PASS, 0 FAIL, 1 SKIP**; el omitido es PostgreSQL externo optativo. Incluye el candidato de comparación y seguridad/entregables/feedback.
- Prueba optativa contra contenedor PostgreSQL 17 aislado: **1 PASS** con conexiones independientes; observación de `pg_stat_activity.wait_event_type='Lock'` antes de liberar lectura/revocación y CAS competidor. Verifica además rechazo de ambos contextos corporativos, perfil ajeno y rol authenticated. Auth sigue siendo fixture.
- Prueba adicional `detroid-f2-dispatch-evidence.test.mjs`: **1 PASS**; recorre dispatcher → servicio → entrega/recibo/feedback/índice académicos y deniega el reintento tras eliminar la sesión simulada. No duplica la entrega. Total ejecutado: **142 casos distintos aprobados**, contando la prueba optativa ejecutada por separado; la pasada general conservó su SKIP explícito.
- `npm run typecheck`: PASS, código de salida 0.
- `GARCILOGA_BUILD_CPUS=2 npm run build`: PASS; primera compilación 16,8 s/TypeScript 44 s y repetición final 1,5 s/TypeScript 28,2 s, ambas **225/225** páginas estáticas. Ninguna opción de omisión de tipos.
- `git diff --check`: PASS. Workflows intactos; no se ejecutó npm test global ni navegador/QA Auth remoto.

Reproducción de la prueba PostgreSQL: usar un contenedor desechable **vacío**, sin datos existentes, sin puertos publicados, sin volúmenes persistentes y con `--network none`. Ejecutar `DETROID_F2_POSTGRES_CONTAINER=detroid-f2-<nombre> node --test --test-isolation=none tests/detroid-f2-postgres-concurrency.test.mjs`. El test crea fixtures/roles y no es reejecutable sobre un contenedor ya utilizado. El contenedor debe eliminarse con su volumen al terminar. Imagen utilizada `postgres:17`, digest `sha256:b8faeff7712663c2773a190181e1246e37e364b887611c04658c28b44e2408fe`.

## Bloque 2 · comparación y lecturas académicas · 27 octubre

### Reconciliación y coordinación

Se refrescaron refs sin merge. Main permanece en `f180d12e`; #262/detroid sigue en `fd8be3c`. Se leyeron los documentos publicados de los otros frentes, sin incorporar archivos de sus ramas:

| Frente | HEAD observado | Handoff recibido y límite |
| --- | --- | --- |
| F1 | `fa68d7e7378ee688a58cc0b1f813828888665de4` | Comparador puro validado: ocho pruebas originales, suite ampliada, typecheck/build. El adaptador profesional y v2/v3 necesitan persistir F1Action; no se registran ni publican desde F2. |
| F3 | `51e0453e59f7dc2a5d42658c2800c6097f0c0995` | Pide comparación privada y proyecciones autorizadas. No se modifica su UI, client.ts ni scripts/capturas. |
| F4 | `3ca7f09bc93c31ca54ab464791aba12742091dbd` | Pide lector autorizado de experiencias Detroid, controles durables y datos de equipo. Se entrega aquí el lector personal; los otros contratos siguen pendientes. |

F1 valida la API pura que ya existía en el corte base y mantiene su firma. Se conecta **esa implementación v1 existente**, sin cherry-pick de su rama ni importación de sus dimensiones nuevas, recursos, F1Action o escenarios candidatos. La consolidación futura deberá validar su extensión aditiva contra la misma presentación; no se afirma que esté integrada hoy.

### Lectura privada de comparación para F3

Ruta existente, extensión aditiva del GET sandbox:

```text
/api/detroid?view=comparison&left=intento-a&right=intento-b&leftRevision=3&rightRevision=4&locale=es
```

Todos los parámetros tienen cardinalidad máxima uno; IDs y revisiones son obligatorios, las revisiones usan representación decimal canónica no negativa dentro de entero seguro y los intentos deben ser distintos. `locale` es opcional, ES por defecto; acepta EN/PT/FR. Se rechazan métricas, eventos, políticas, actor, organización y cualquier parámetro adicional. Las revisiones pueden diferir por rename; no representan cronología ni cantidad de decisiones.

Sesión verificada y activa en SQL, propiedad personal de ambos y par consistente mediante dispatcher; revisiones exactas; escenario/versión idénticos; política del servidor limitada al capítulo v1; finalización comprobada por el comparador F1. No se recibe definición/rúbrica del cliente ni se implementa otro comparador. Límite privado de 30 consultas/600 s por actor. Narrativa y opciones se localizan en servidor; las justificaciones humanas conservan su texto original. La respuesta mantiene el formato de F1 v1 y `requiresReview:true`, `grantsIndependentEvidence:false`.

Errores nuevos mapeados: INVALID_COMPARISON→400; COMPARISON_VERSION_MISMATCH→409; revisión obsoleta/no finalizado→409; par ajeno/inexistente→404; revocación→403; dependencia ausente→503 saneado. Todas las respuestas usan los encabezados privados. No se modifica ninguna bandera ni se despliega/activa el endpoint: el gate sandbox existente y la instalación autorizada del dispatcher siguen siendo requisitos operativos.

### Lifecycle académico sin concesiones implícitas

`GET /api/detroid?view=lifecycle&id=intento-a` añade una lectura de hechos, también privada. Devuelve `{id,revision,practice:'in_progress'|'finished',lifecycle}`. `AcademicLifecycle` separa:

- delivery: `not_submitted | submitted`;
- review: `not_requested | pending | completed`;
- correction: `none | recorded | unknown`;
- validation: siempre `canonical_read_required`; no concede nivel ni confirma evidencia validada.

Incluye identidad de entrega y revisión fuente; último registro humano con fecha, rúbrica y `reevaluationOf`, sin identidad del revisor, puntuaciones, borrador o feedback. `read_detroid_academic_lifecycle` resume revisión e historial en una sola sentencia/snapshot; la revisión del intento debe coincidir con la cargada por el servicio o falla con REVISION_CONFLICT. El enlace de entrega se lee sin solicitar privilegio UPDATE: es append-only para service_role y el intento ya está bloqueado.

**Hallazgo confirmado en QA por lectura de definición:** `review_training_practice_direct` valida `p_expected` contra el último registro, pero inserta `reevaluation_of = s.reevaluation_of`, no `p_expected`. Por tanto, la columna no conserva por sí sola la cadena de correcciones humanas dentro de la misma entrega. Este bloque no reescribe historia ni cambia esa RPC instalada. La lectura nueva solo marca `recorded` ante un vínculo explícito entre revisiones humanas de la misma entrega/usuario/actividad/contexto; múltiples filas sin ese vínculo devuelven `unknown`. Una nueva revisión aislada no significa competencia validada.

SQL nuevo exclusivamente revisable: `detroid_academic_lifecycle.DRAFT.sql`. El dispatcher DRAFT añade una operación de lista cerrada para llamarlo. Antes de cualquier instalación autorizada, conciliar ambos archivos con las funciones instaladas y crear el lector antes de habilitar su llamada. No ejecutar los DRAFT históricos ni usar db push. Queda pendiente acordar una extensión transaccional e idempotente de revisión que registre el vínculo de corrección sin reinterpretar datos históricos.

### Lector solicitado por F4

`personalDetroidEvidencePage(before?: string|null)` en `personal-evidence-reader.ts` resuelve exclusivamente la sesión/contexto personal actual. No acepta usuario destino ni organización. Devuelve contrato v1 `{context,entries:[{proposal,receipt}],nextCursor,grantsValidatedCompetency:false,grantsCertificate:false}` o null sin sesión/gate. Usa el índice privado paginado existente, selecciona solo intentos terminados y disponibles, exige la revisión seleccionada y excluye los entregables ya revisados, que pertenecen al lector canónico.

Las propuestas conservan el `independentKey` editorial del caso: repetir no añade diversidad. Conservan `observedAt:null` y niveles null. Revalida acceso al terminar; una revocación o fallo intermedio invalida la página completa, no se disfraza como ausencia de evidencia. Una página sin propuestas conserva su nextCursor para que no se pierdan intentos terminados anteriores. Lectura acotada a una página; **no es snapshot transaccional de todos los intentos/revisiones** ni una métrica de toda la campaña. F4 debe paginar/deduplicar sus familias con su función canónica y no presentar una página como inventario total.

No se conecta `/pasaporte`, `/competencies`, la cobertura de equipo ni las recomendaciones desde F2. El módulo es server-only; no introduce endpoint de exportación ni persistencia paralela.

### Validación, riesgos y condiciones de integración del bloque 2

Las pruebas nuevas cubren HTTP→servicio→dispatcher→PostgreSQL simulado para comparación localizada, revisiones obsoletas, propiedad, parámetros cerrados y revocación; lifecycle antes/después de envío/revisión/corrección no enlazada; ACL del lector; lector F4 con repetición de familia, revisión humana, revocación antes de retorno, página vacía con cursor y conflicto concurrente. Un primer ensayo de lifecycle falló porque FOR SHARE sobre el enlace requería UPDATE; se retiró ese bloqueo innecesario y el ensayo pasó sin ampliar grants. No se tocó QA.

Resultados finales del bloque 2:

- Suite Detroid completa: **145 PASS, 0 FAIL, 1 SKIP**, 146 casos descubiertos; el SKIP es PostgreSQL independiente optativo. Comando: `node --test --test-isolation=none --test-reporter=tap tests/detroid-*.test.mjs`. No sumar repeticiones de pruebas focales como casos nuevos.
- `npm run typecheck`: PASS, salida 0.
- `GARCILOGA_BUILD_CPUS=2 npm run build`: PASS, incluido prebuild, TypeScript y **225/225** páginas estáticas.
- `git diff --check`: PASS.
- PostgreSQL independiente: conserva evidencia del bloque 1; no se repitió en bloque 2. Nuevos lectores SQL probados con PGlite/identidad simulada, no con Auth/JWT/RLS reales. Sin navegador, migración QA, activación ni despliegue.

Avance técnico vigente estimado F2: **65%**. Comparación v1 conectada localmente, lifecycle y lector de procedencia entregados. Permanecen: instalación QA explícitamente autorizada, Auth/JWT/RLS reales, cadena durable/idempotente de correcciones, contrato de acciones F1, controles durables de recomendaciones, laboratorio y permisos corporativos completos. La disponibilidad del comparador ya no depende de una prueba NOT RUN, pero su activación sigue bloqueada por el gate operativo. Sin integración unilateral, merge, despliegue, flags, Stripe o APK.

## Bloque 3 · revisión humana e idempotencia · 27 octubre

### Reconciliación y propiedad

#262 sigue OPEN/DRAFT con HEAD `fd8be3c`; main sigue en `f180d12e`. El conector GitHub observa F1 `6de0e3cce05849a9d6511e3bab4f4b0cf5df78f2`, F3 `51e0453e59f7dc2a5d42658c2800c6097f0c0995` y F4 `b4fea7a8edf61ed17ebc6fd08de505677afa09d7`. F1 amplía campañas/efectos heredados; F4 amplía laboratorio/transferibilidad. Se leyeron sus handoffs sin integrar sus archivos ni cambiar sus estimaciones. F1 advierte que los capítulos con estado heredado NO son intentos aislados comparables con v1; F2 mantiene su política de comparación limitada al capítulo v1.

`git fetch` dejó de disponer de autenticación en shell (no pudo leer usuario). Se mantiene la lectura/publicación mediante el conector GitHub autorizado, sin buscar ni imprimir credenciales. Esto no modifica el estado de CI ni justifica cambios de workflows.

QA, consulta de catálogo únicamente: existen `learning_project_review_votes`, `detroid_attempts` y `detroid_academic_submissions`; no existe ledger equivalente de solicitudes de revisión directa Detroid. Los votos de proyectos tienen otro contrato/alcance y no se duplican ni reemplazan. La nueva tabla privada se justifica exclusivamente por idempotencia y trazabilidad de las revisiones directas personales. Ningún objeto remoto se creó o modificó.

### Extensión transaccional de revisión

`detroid_human_review.DRAFT.sql` prepara `codezero_private.detroid_review_requests`: request UUID, actor, entrega, revisión anterior, resultado, hash SHA-256 del comando y fecha. RLS habilitada; sin políticas ni grants cliente; service_role recibe SELECT/INSERT, sin UPDATE/DELETE. No se duplica feedback, puntuaciones, borrador, nombres ni credenciales en el ledger. Son referencias privadas mínimas para demostrar quién emitió qué transición y recuperar su recibo.

`review_detroid_case_evidence` delega la calificación y escritura canónica en la RPC **existente** `review_training_practice`. No hay motor de evaluación nuevo, modificación de rúbrica ni asignación de nivel. Limita su alcance a entregas personales Detroid enlazadas, sin flujo de proyecto. Reautoriza admin/owner y titular activo antes de consultar un recibo idempotente, impide autoevaluación y usa la sesión concreta del dispatcher. Supervisor/manager corporativos conservan su flujo académico existente; este bloque no les concede acceso a prácticas personales.

La transacción bloquea la entrega, serializa la request, verifica cuerpo/actor/entrega/revisión esperada y escribe revisión+ledger juntos. Misma request y mismo cuerpo devuelven el mismo reviewId, incluso después de correcciones posteriores; mismo request con cuerpo distinto produce REQUEST_CONFLICT. Otra request con una cabeza obsoleta produce REVIEW_CONFLICT. Si falla la inserción del ledger se revierte también la revisión, sin evidencia huérfana. Revocación de sesión, retirada de rol o desactivación de titular deniegan los reintentos antes de exponer el recibo.

### Historial y empate temporal

Se conserva el significado de `reevaluation_of` como referencia académica de reevaluación; **no se sobrescriben registros previos** para simular una cadena de correcciones. El predecessor explícito nuevo se guarda como `expected_review_id` en el ledger.

Un trigger invocador, acotado a NUEVAS revisiones humanas personales con enlace Detroid real, asigna `observed_at = greatest(clock_timestamp(), último observed_at + 1 microsegundo)` bajo bloqueo de entrega. Así, varias revisiones dentro de una misma transacción no comparten el `now()` inicial ni dependen del orden aleatorio de UUID para determinar la vigente. No cambia marcas históricas ni eventos de otros módulos. El orden de bloqueo coincide con la revisión académica (entrega antes de insertar historial).

El lifecycle detecta el ledger si está instalado; valida que revisión y predecessor pertenecen a la misma entrega/persona/actividad/contexto antes de marcar `correction:'recorded'`. Añade opcionalmente `latestReview.supersedesReviewId`. Sin ledger o para correcciones históricas no enlazadas conserva `unknown`; no inventa procedencia ni reinterpreta `reevaluationOf`. El contrato conserva `validation:'canonical_read_required'`.

### Integración compatible con el formulario existente

Se ajusta únicamente el backend de `app/api/role-training/review/route.ts`, como parte de la propiedad de integración de revisión humana de F2. El formulario, destino, campos, revisión humana y ruta académica existentes se conservan; no se crea otra pantalla ni endpoint. Solo las entregas personales de la actividad Detroid, con su gate sandbox activo, se dirigen al nuevo servicio. No hay fallback a la RPC sin sesión si falla el dispatcher o la instalación.

Los formularios directos antiguos no tienen requestId. Para mantener compatibilidad, el servidor deriva un UUID estable de versión de protocolo+actor verificado+entrega+revisión esperada; esto identifica una transición CAS. El cliente también puede aportar `request_id` explícito. Duplicados, puntuaciones no canónicas, campos de actor/tenant, cuerpo malformado y valores no previstos se rechazan. Un envío perdido se repite con el mismo formulario sin crear otra revisión; cambiar su cuerpo tras confirmar produce conflicto.

Tras éxito se mantiene la redirección al contexto personal con no-store y Vary privado. El productor de avisos existente conserva su clave de deduplicación y no se añaden productores ni canales; en las pruebas está sustituido por un mock, sin envíos reales. La ruta de otras actividades académicas permanece en su RPC original, verificada mediante regresión HTTP.

### Contratos y dependencias para consolidación

- F3: no necesita cambiar el formulario. Puede mantener el cuerpo exacto al reintentar; 409 exige recuperar la revisión vigente antes de una corrección nueva. Nunca tratar 503 como ausencia de revisión: la escritura pudo confirmarse y el recibo debe recuperarse con la misma request.
- F4: `supersedesReviewId` es procedencia de corrección, no una reevaluación de desempeño ni una concesión de nivel. Sus lectores canónicos siguen siendo autoridad. No se cambian sus vistas ni fórmulas.
- Instalación autorizada futura: comprobar catálogo/ACL/definiciones actuales; preparar ledger/RPC/trigger de revisión; lector lifecycle actualizado; dispatcher actualizado. Los DRAFT no son instaladores reejecutables. No ejecutar migraciones históricas existentes ni habilitar el gate antes de conciliar todos los prerrequisitos.
- Los escritores legacy que no pasen por el ledger todavía pueden producir historial sin predecessor explícito. La ruta Detroid sandbox aquí conectada ya no hace ese bypass; no se declara migrado todo escritor académico de otros módulos ni producción.

### Pruebas del bloque 3

Pruebas nuevas: decoder cerrado y clave legacy por actor/cabeza; primer envío/corrección/reintento después de correcciones; cuerpo cambiado; revisión obsoleta; tres revisiones en una transacción con tiempos estrictamente crecientes; carreras CAS; retirada de rol, logout, autoevaluación y denegación ACL; rollback al fallar ledger; POST académico antiguo sin requestId; privacidad y regresión de otras actividades. No se silencian fallos ni se confunde el ledger con validación de competencias.

Prueba PostgreSQL 17 con **conexiones independientes** y migración académica original completa: observó `pg_stat_activity.wait_event_type='Lock'` en dos revisiones competidoras y en revocación de sesión; exactamente una cabeza se confirma, reintentos recuperan el mismo reviewId y la segunda sesión válida puede recuperar el recibo cuando la primera ya está revocada. PASS (1 caso). Auth son tablas fixture: no certifica JWT/Auth/RLS Supabase remoto.

Reproducción independiente: contenedor local VACÍO `detroid-f2-*`, sin red/puertos/volúmenes persistentes; `DETROID_F2_REVIEW_POSTGRES_CONTAINER=<nombre> node --test --test-isolation=none tests/detroid-f2-review-postgres.test.mjs`. Usa `tests/helpers/detroid-f2-review-foundation.sql` y la migración académica existente sin modificar. No apuntar a una base compartida ni reutilizar un contenedor ya inicializado. Eliminarlo con su volumen al acabar.

Resultados finales del bloque 3:

- `node --test --test-isolation=none --test-reporter=tap tests/detroid-*.test.mjs tests/notification-email-pipeline.test.mjs`: **164 PASS, 0 FAIL, 2 SKIP**, 166 casos descubiertos. Los dos omitidos son PostgreSQL independiente optativo.
- La prueba optativa nueva de revisión PostgreSQL se ejecutó por separado: **1 PASS**, con bloqueo observado y migración académica original. La prueba independiente antigua de intentos conserva su evidencia del bloque 1; no se repitió aquí.
- `npm run typecheck`: PASS.
- `GARCILOGA_BUILD_CPUS=2 npm run build`: PASS; TypeScript y **225/225** páginas estáticas.
- `git diff --check`: PASS. Sin npm test global, navegador ni Auth/JWT/RLS remoto. No se modificaron workflows.

Estimación técnica vigente F2: **70%**. La cadena de correcciones nuevas y sus reintentos quedan implementados localmente. Pendientes: aprobación operativa e instalación QA, Auth/JWT/RLS reales, permisos y publicación corporativa completos, persistencia versionada de acciones/campañas F1, controles durables de recomendaciones y consolidación conjunta. Los datos históricos sin vínculo siguen sin certificarse. Sin merge, despliegue, flags, SQL remoto, Stripe ni APK.
