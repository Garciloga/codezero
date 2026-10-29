# Garciloga Evolution · Corte 21 · Preparación futura de activación y rutas

**Repositorio** Garciloga/codezero · **PR** #293 (DRAFT) · **Estado** Implementación aislada. QA, PostgreSQL, E2E, RLS, builds y validación real de dispositivos **reservados para la etapa final** por instrucción del propietario.

## Desarrollo realizado

Se añade un diagnóstico **de solo lectura** después de la segunda aprobación administrativa de la incorporación. Su objetivo es evaluar qué condiciones se cumplen, qué condiciones faltan y cuáles deberán volver a verificarse **en una futura transacción de activación separada**.

### SQL privado de evaluación

`docs/garciloga-evolution/sql/import_activation_preview_staging.sql` es un **borrador**, NO una migración aplicada. Añade una función `public.evolution_import_activation_preview(p_org,p_actor,p_batch)` de lectura privada, con DDL atómico, `SECURITY DEFINER`, búsqueda SQL vacía y EXECUTE exclusivamente `service_role`. No expone el RPC a `anon` ni `authenticated` directamente.

La función verifica en cada consulta:
- Sesión de actor owner/admin activo y pertenencia exacta a organización activa; el servidor deriva el actor de su sesión verificada.
- Segunda aprobación `approved_for_future_activation` con revisión 2; si fue rechazada/anulada o modificada no cuenta.
- Lote `staged`, filas aún `pending`, sin invitaciones, igualdad de `canonical_batch_id`, total de filas y digest SHA256 de sus vínculos de equipo, fila canónica, clave externa y posición profesional. Si hubo rollback, queue o alteración del staging, la vista queda inválida.
- Contrato empresarial activo y vigente, con cupos disponibles calculados a partir de `public.company_seat_usage` (membresías activas + invitaciones aún vigentes). Esto es un **snapshot**, no una reserva: cualquier futuro escritor debe recalcularlo con bloqueos y controles de cuotas al confirmar.
- Agregados de posición profesional con mínimo **5 personas**; los grupos menores se omiten y jamás se devuelven emails, claves externas, filas CSV o identificadores individuales.

La salida puede señalar que el plan está `readyForFutureWorkflow` **solo a nivel de requisitos preliminares**. Incluso cuando es verdadero, las constantes `activationEnabled:false`, `accountsCreated:0`, `invitationsSent:0`, `positionsAssigned:0` y `seatsReserved:0` son obligatorias.

Las siguientes dependencias nunca desaparecen en esta versión: `ACCOUNT_ACCEPTANCE_REQUIRED`, `POSITION_ASSIGNMENT_PENDING` y `ACTIVATION_WORKER_DISABLED`. Si falla una revisión, se añaden `HANDOFF_NOT_APPROVED`, `STAGING_CHANGED`, `CONTRACT_UNAVAILABLE` o `CAPACITY_CHANGED`.

### API y presentación

- `lib/future-modules/activation-readiness-contract.ts`: valida estrictamente el resultado, rechaza inconsistencias entre aprobación, snapshot, cupos, bloqueadores y grupos pequeños/duplicados. No es un sistema de permisos.
- `GET /api/evolution/import-activation-preview`: lectura autorizada por sesión real, verificación owner/admin por organización, rate limit y RPC server-only. **No implementa POST, no escribe personas, no invita ni asigna posiciones**.
- **Quinta bandera independiente y apagada por defecto:** `GARCILOGA_EVOLUTION_IMPORT_ACTIVATION_PREVIEW=1`. Solo se puede leer si además están activas F4 sandbox, aprobación durable, staging y segunda revisión de incorporación. Ninguna bandera se activó.
- `import-activation-preview-client.tsx`: vista Orbit X que muestra el plan, vigencia, cupos estimados, grupos profesionales de 5+ y pendientes. No existe botón para activar usuarios.
- Se añadió la tarjeta dentro de `ImportHandoffClient` únicamente cuando la segunda autorización está aprobada y vigente. Page SSR y componentes transmiten el quinto gate.

### Reconciliación del catálogo publicado

Al inspeccionar `supabase/migrations/20261009051500_position_programs.sql` se confirmó que su catálogo publicado en ese archivo incluye `customer_success` y `onboarding`, **no `account_manager`**. Los scripts descartables de F4 ahora usan esos dos programas, para evitar un falso PASS basado en una ruta que la migración histórica no publica.

Esto **no modifica** la aspiración de construir rutas de Account Manager en Prisma/Detroid: esa posición tendrá que publicarse explícitamente en el catálogo correspondiente antes de habilitarla en importaciones. No se inventan certificaciones ni se asignan puestos por coincidencias de texto.

### Entregables de QA FINAL (NO ejecutados)

- `tests/evolution-import-activation-preview.test.mjs`: ocho casos de parser, grupos pequeños, duplicados, permisos lógicos, cuotas y estado bloqueado.
- `tests/evolution-import-activation-preview-contract.test.mjs`: ocho contratos estructurales de SQL/API/gates/privacidad/entorno.
- `scripts/evolution-import-real-canonical-check.mjs` incorpora la nueva función y casos previstos: lectura owner/admin, denegación de manager/otra empresa, cupos suficientes/insuficientes, aprobación anulada, rollback y ausencia de invitaciones, altas y asignaciones.
- `scripts/evolution-import-batch-docker.ps1` incorpora ambas suites al futuro gate global y sigue usando Docker PostgreSQL temporal.
- El rollback del esquema de handoff en laboratorio retira también la nueva función dependiente, solo cuando no se borran históricos de auditoría.

**No se ejecutaron** tests, SQL PostgreSQL, builds, E2E ni QA en este corte. Los scripts y archivos están preparados para la certificación final, pero **no se afirma PASS operativo**.

## Límites explícitos y próximos pasos

**No existe un ejecutor de activación** en esta entrega. La transición desde `approved_for_future_activation` hacia invitaciones, cuentas aceptadas y asignaciones efectivas debe definirse después como flujo independiente con controles de identidad, aceptación, cuota, roles, idempotencia, auditoría y separación de permisos. Ningún archivo de este corte llama a `queue_company_import`, `set_training_position`, `inviteUserByEmail` ni escritores Auth.

### Avance

**11/25 hitos completos = 44% (+0 pp)**, 8 hitos parciales; F4-03, F4-04 y F4-05 continúan en desarrollo. PR #293 y Sala de espera #235 permanecen DRAFT, sin merge, despliegue, migraciones remotas, Stripe, usuarios o invitaciones.
