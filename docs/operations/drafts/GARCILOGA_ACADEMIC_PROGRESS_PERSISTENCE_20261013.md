# Garciloga · persistencia del progreso académico · desarrollo en borrador

**Fecha:** 13/oct/2026 (CDMX) · **rama:** `draft/garciloga-academic-progress-20261013` · **base:** `draft/garciloga-local-qa-windows-20261012`.

**Estado:** implementación de checkpoint de lectura en código; NO aplicada en Supabase, NO E2E certificada, NO fusionada, NO desplegada, NO activada en producción. Sin cambios a Stripe, certificados, calificaciones o aprobaciones humanas.

## Contrato de persistencia

La academia técnica ya conserva ejercicios calificados en `exercise_attempts`, finalizaciones verificadas en `lesson_progress`, evaluaciones en `exam_attempts` y proyectos en `project_submissions`. La vista académica reconstituye su progreso después de iniciar sesión con Supabase Auth. Este cambio agrega un **marcador complementario** para estudiar y retomar una lección, incluso cuando aún no se han completado ejercicios.

- `academic_lesson_checkpoints`: clave primaria `(user_id,lesson_id)`, lectura monotónica 0–99, primer acceso, último acceso y actualización; referencias con borrado en cascada de usuario/lección.
- `record_academic_lesson_checkpoint`: RPC transaccional invoker, grant exclusivamente a `service_role`, valida usuario activo y cadena de publicación curso/nivel/lección; un reintento de lectura más baja no reduce la última marca. Rechaza 100 y cualquier marca inválida.
- `POST /api/lessons/checkpoint`: usuario real obtenido de Supabase Auth, mismo origen, validaciones numéricas, control de acceso al nivel, cuota de peticiones, asignación de identidad server-side, `no-store`, respuesta positiva únicamente ante persistencia confirmada.
- La pantalla carga el marcador de la misma cuenta y permite avanzar el registro a 25/50/75/99%; un intento fallido se informa. Abrir la lección registra un acceso si la función está habilitada.
- La lectura registrada **nunca** aprueba actividades, modifica `lesson_progress`, emite diplomas, incrementa cuotas ni desbloquea niveles.
- El aprendizaje técnico es personal por `user_id`; las prácticas profesionales conservan su alcance por `user_id + organization_id` en su sistema existente. No mezclar ambas rutas ni usar datos sintéticos para certificar.

## Protección de lanzamiento

La función se ejecuta solo cuando `CODEZERO_ACADEMIC_PROGRESS_DRAFT=1` **y** `workspaceSandboxEnabled()` devuelve verdadero (entorno sandbox explícito, Supabase local/preview permitido, nunca `VERCEL_ENV=production`). La tabla SQL vive exclusivamente en `supabase/local_qa_drafts/070_academic_progress_checkpoints.sql`: NO mover a `supabase/migrations/`, NO activar migraciones ni semillas automáticas, NO ejecutar en Supabase remoto.

La futura promoción exige revisión formal de migración aditiva, test de respaldo/recuperación, verificación de RLS en entorno aislado y aprobación de despliegue. Sin tabla o con RPC ausente, la API responde fallo; no comunica éxito falso.

## QA preparado

`tests/garciloga-academic-progress-checkpoint.test.mjs` cubre las salvaguardas estáticas. El runner `scripts/qa-full-foundation-postgres-ci.sh`, que se ejecuta únicamente en CI con PostgreSQL 17 descartable sin red, añade prueba de rechazo sin guard local, privilegios, identidad, lectura monotónica, separación de usuarios y ausencia de modificaciones a `lesson_progress`. No se requiere instalar servicios ni proporcionar credenciales.

### E2E pendientes antes de declarar 100%

1. Aplicar **solo en el PostgreSQL local descartable** el SQL 070 mediante transacción con `SET LOCAL garciloga.local_qa_explicit='garciloga-codezero-workspace-sandbox'`. No reejecutar el constructor completo de 14 tablas sobre bases existentes.
2. Ejecutar CI PG17 y `npm run typecheck`, pruebas estáticas, build y la navegación real en local/Preview con un usuario sintético.
3. Probar sesión A: abrir lección → guardar 50% → cerrar sesión → iniciar sesión → recuperar 50% → escribir 25% → sigue 50% → escribir 75% → 75%.
4. Probar sesión B en otro navegador/dispositivo; comprobar usuario/empresa ajenos (sin lectura/escritura cruzada), usuario suspendido, lección no publicada, reintentos y red desconectada.
5. Verificar que lecciones, exámenes, diplomas, plan de empresa y estadísticas profesionales permanezcan sin alteraciones.
6. Auditar accesibilidad, traducciones y backup/restauración. Obtener autorización separada antes de cualquier migración productiva o despliegue.

**Criterio de cierre:** backend + frontend + DB aislada + RLS multiusuario + recuperación entre sesiones + QA de regresión en verde, sin falsos positivos de certificación. Hasta entonces, no marcar `ready for production` ni inventar porcentajes de pruebas aprobadas.

## Robustecimiento de lecturas y automatización (13/oct/2026)
- `lib/learning.ts`, `app/dashboard/page.tsx`, `app/learn/[level]/page.tsx` y `app/learn/[level]/[lesson]/page.tsx` fallan explícitamente ante errores de lectura de notas, lecciones, actividades o progreso, en lugar de mostrar un falso 0 % o perder la evidencia del alumno.
- CI limitada a la rama `draft/garciloga-academic-progress-20261013`: workflow `.github/workflows/garciloga-academic-progress-draft-qa.yml` con regresiones offline, chequeo TypeScript/build y aislamiento PostgreSQL17. Que el workflow esté definido no implica que los jobs hayan terminado o pasado.
- La prueba PostgreSQL17 comprueba negativa a cliente directo, estado suspendido, lección no publicada, marcador 100 % no permitido, usuario ajeno sin visibilidad, escritura monotónica y ausencia de cambios a `lesson_progress`.
- Al consultar un commit durante este trabajo, GitHub mostró el estado externo `Vercel – codezero-practice-engine: failure` asociado a `build-rate-limit`. Esto NO certifica compilación ni es autorización para reintentar despliegues. No se verificó ejecución exitosa de CI.

## Endurecimiento autónomo de entradas y respuestas · 13/oct/2026

- Parser aislado del formulario: exactamente una pareja `lesson_id` y `reading_percent`; solo enteros decimales canónicos, sin coerción de espacios, hexadecimales, exponentes, campos repetidos, campos ajenos, archivos ni valores fuera de límites seguros de JavaScript.
- La API valida además que la respuesta de la RPC sea un entero persistido entre la marca solicitada y 99; respuestas inesperadas no se notifican como guardadas.
- Regresiones Node con casos positivos, negativos y ataques sintéticos; su mera inclusión en GitHub no implica que CI o E2E estén aprobados. Mantener separado desarrollo/QA, no activar en producción.

## Paquete de promoción reversible · BORRADOR, 13/oct/2026

- `docs/operations/drafts/academic-checkpoint-promotion-20261013.DRAFT.sql`: plan SQL DDL revisable con el mismo esquema que la fundación local; exige **dos banderas transaccionales** exclusivas del ensayo PostgreSQL 17 sin red. Nunca ejecutar como migración de producción.
- `docs/operations/drafts/academic-checkpoint-rollback-20261013.DRAFT.sql`: reversión deliberadamente limitada a un checkpoint **sin registros**; si existe aunque sea una posición de lectura, aborta sin eliminarla. Solo retira la tabla y su RPC propias y utiliza `RESTRICT`, jamás `CASCADE`.
- `tests/garciloga-academic-progress-promotion.test.mjs`: controla paridad DDL, guardias, rutas no productivas y contratos de reversión.
- `scripts/qa-full-foundation-postgres-ci.sh` ejecuta dentro del contenedor descartable: rollback sin guardia denegado; rollback con datos rechazado sin pérdida; limpieza exclusiva de un dato ficticio; rollback vacío aprobado; promoción sin guardia denegada; promoción controlada aprobada; repetición bloqueada; invariantes de RLS y progreso verificado.
- Procedimiento para una futura promoción real: **NO usar estos SQL tal cual**. Revisión de esquema y firmas en Supabase QA separado, creación de migración productiva nueva tras decisión explícita, captura de backup con restauración comprobada, estrategia de rollback sin pérdida de datos, E2E multisesión, revisión de seguridad/idiomas, aprobación del propietario. El feature flag continúa OFF.
- La construcción del artefacto de migración/rollback cierra el **quinto entregable de desarrollo** del submódulo, sujeto a su CI exacta; no acredita controles E2E reales ni autoriza Zona de abordaje.

## Checkpoint académico · bloqueo por prerrequisitos (Frente 2, 13/oct/2026)

**Desarrollo añadido en `feature/garciloga-academico` (apilada sobre PR #77):** `POST /api/lessons/checkpoint` reutiliza `lessonGate` ya usado para completar lecciones y enviar ejercicios. El acceso al nivel por plan/rol no basta: si la lección publicada permanece bloqueada por lecciones previas sin completar, responde `403 LESSON_LOCKED` **antes** de invocar `record_academic_lesson_checkpoint`.

**Criterios de aceptación y evidencias de regresión:**
- Primera lección abierta; segunda bloqueada si la primera está incompleta; desbloqueo al certificar todas las anteriores.
- Lección completada continúa abierta para repaso; identificador ausente en el orden de la lección siempre se rechaza.
- No hay campos de usuario de cliente que otorguen privilegios; no se emiten calificaciones, diplomas ni desbloqueos, ni se edita SQL productivo.
- `tests/garciloga-academic-progress-checkpoint.test.mjs` añade contratos de ruta y escenarios deterministas con `isLessonUnlocked`. Su ejecución local o remota debe verificarse para el HEAD exacto; los tests estáticos no sustituyen pruebas HTTP con sesiones y SQL reales.

**Alcance de QA y dependencias:** desarrollo en DRAFT; workflow académico configurado para la rama especializada. Quedan pendientes integración/QA de dos sesiones y lecciones previas, Supabase QA separado, navegadores/Android, seguridad integrada y revisión final del Frente 1. No se ha movido a Zona #76, no hay merge ni despliegue.

## Frente académico · integridad de la evidencia, orden editorial y repaso histórico · 13/oct/2026

**Objetivo:** que no exista avance por deducción cuando falla una lectura y que la definición de prerrequisitos sea verificable incluso ante contenido editorial incoherente. Cambios en el mismo [PR #83](https://github.com/Garciloga/codezero/pull/83) (base PR #77).

### Contrato técnico consolidado

1. `lib/lesson-gate.ts`: resultados de `lessons`, `lesson_progress`, `exercises` y `exercise_attempts` son obligatorios y deben carecer de errores; cualquier lectura fallida aborta con `ACADEMIC_PROGRESS_UNAVAILABLE` sin fabricar un estado 0 %. Todas las rutas que usan este control quedan protegidas contra evidencia parcial.
2. Posiciones duplicadas de `sort_order` entre lecciones publicadas de un mismo nivel son **error editorial bloqueante** (`ACADEMIC_LESSON_ORDER_INVALID`); la consulta añade orden `id` secundario para reproducibilidad, sin convertir colisiones en prerrequisitos arbitrarios.
3. `POST /api/lessons/checkpoint`: si falla el lector de evidencia, devuelve `503 ACADEMIC_PROGRESS_UNAVAILABLE` antes de invocar la RPC; si la lección está bloqueada devuelve `403 LESSON_LOCKED`.
4. RPC `record_academic_lesson_checkpoint` en SQL local/paquete de ensayo: rechaza colisiones de posiciones publicadas (`AMBIGUOUS_LESSON_ORDER`); en lecciones sin completar exige todas las anteriores aprobadas; respeta el repaso de lecciones **ya completadas** aun con lagunas heredadas de progresión. Se preserva la lectura monotónica 0–99 y no se alteran aprobaciones ni diplomas.
5. La suite `tests/garciloga-academic-progress-checkpoint.test.mjs` verifica los contratos, mientras `scripts/qa-full-foundation-postgres-ci.sh` prueba rechazo por posiciones duplicadas y repaso histórico con datos sintéticos en PostgreSQL17 descartable.
6. El workflow académico cubre PR apiladas contra la rama Draft, prueba Node focal y suite completa, TypeScript, Next build y PG17. **Resultados de CI se acreditan solo con el run y SHA final**.

### Fronteras y riesgos

- **Frente 1:** revisión de permiso del RPC, multiusuario Auth/RLS con Supabase QA separado y compatibilidad con migraciones reales; no mover SQL de esta rama a `supabase/migrations` ni activar flags.
- **Frente 3:** si una edición introduce `sort_order` duplicado en lecciones publicadas, mostrar un error editorial y no representar un nivel como completado. Confirmar UX en tres navegadores/Android y traducciones.
- **Frente 2:** calificación en actividades/exámenes, revisión pedagógica de rutas y criterio humano de certificación siguen independientes del marcador de lectura.
- **QA:** los controles offline y el build de GitHub Actions no sustituyen el recorrido HTTP+SQL real de dos usuarios con reingreso en entorno separado ni la autorización de release.

**Estatus:** cambios de código en borrador. Sin merge a main, activación, migración remota, cambios a Zona de abordaje #76 o despliegue.
