# F2 · Backend, seguridad y persistencia

Fecha: 2026-10-26 UTC. Rama exclusiva: `work/detroid-262-backend`.
Cierre del bloque: 2026-10-27 UTC, sin ampliar autorización operativa sobre QA.
Base de trabajo: PR #262, `fd8be3ca651be71040e143ce688a525cc404cf45`.
Estado: implementación revisable; instalación QA, certificación Auth y conexión del comparador pendientes. No apto para activación.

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

### Comparación privada · preparada, sin endpoint

`private-comparison.ts` entrega `ComparisonSelection`, decoder estricto y servicio por inyección. Entrada exacta:

```json
{"left":{"id":"intento-a","revision":3},"right":{"id":"intento-b","revision":4}}
```

`supabaseComparisonPair()` solicita dos filas propias mediante el dispatcher en una sola lectura SQL, ordenada y bloqueada. El servicio exige sesión/actor activo, dos IDs distintos, propiedad de ambos, ambos personales, revisiones exactas, mismo escenario/versión, política confiable y escenario disponible. Delega reconstrucción y estado terminal exclusivamente a `compareSavedAttempts` de F1. No existe un segundo comparador.

Salida de F1 preservada: `kind:'saved_attempt_comparison'`, scenario/version, left/right con revisiones, basis, decisiones alineadas, diferencias de métricas simuladas y ayuda declarada. `requiresReview:true`, `grantsIndependentEvidence:false`. No hay ganador ni nivel de competencia. Errores preparados: INVALID_COMPARISON, NOT_FOUND, REVISION_CONFLICT, COMPARISON_VERSION_MISMATCH, ATTEMPT_NOT_FINISHED, FORBIDDEN, SCENARIO_UNAVAILABLE/COMPARISON_UNAVAILABLE.

**Dependencia F1:** sus pruebas locales pasan, pero no se recibió aceptación del frente propietario. No se conecta API/UI ni se suministra un comparador por defecto. F3 podrá consumir una extensión aditiva una vez acordadas validación, política y presentación/localización. Los errores nuevos deberán mapearse explícitamente en HTTP cuando se conecte; hoy no se publica esa lectura.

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
