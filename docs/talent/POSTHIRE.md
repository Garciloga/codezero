# Talent 10 · Desarrollo posterior y movilidad

Issue #452. Base: PR #455, contrato 1.0.0, commit `7cded714d9df9e1c1fc1682ddff297ede9ee14ae`.
Rama: `feature/talent-10-posthire`. Entrega en borrador, sin producción.

## Flujo implementado

`/talent/desarrollo?organization_id=<uuid>` ofrece cuatro módulos con datos persistentes:

- **Talent Bridge Academy:** el owner de Talent, también owner/admin de la Academia del mismo tenant, prepara una invitación desde un placement activo. SQL valida aplicación `hired`, oferta aceptada, vínculo de candidato verificado y membresía activa. La persona acepta por sí misma la política `talent-development-v1`. La invitación no crea membresías ni importa evaluaciones.
- **Career Evolution Engine:** adapta el mapa canónico de competencias y el Pasaporte; propone actividades existentes para las brechas del perfil de puesto versionado. Los objetivos y actividades se acuerdan en el plan de desarrollo existente, enlazado desde el módulo. No crea otro motor de aprendizaje ni equipara cursos con habilidades demostradas.
- **Internal Mobility Hub:** el owner elige una vacante abierta y un perfil de puesto profesional existente. Solo consulta resúmenes de colaboradores que autorizaron habilidades **y** movilidad, y para quienes el lector educativo canónico permite acceso. Muestra criterios explicables, sin ranking ni promoción automática. Cambio y promoción son confirmaciones humanas con vacante del mismo tenant; actualizan el puesto canónico y conservan eventos y versión del perfil anteriores.
- **Talent Outcomes Lab:** revisiones 30/60/90, adaptación, próxima revisión, retención y faltantes. Las revisiones requieren la fecha efectiva y la fase anterior; el calendario nunca acredita cumplimiento. La observación del responsable y la autodeclaración tienen registros separados: la segunda no impide una revisión observada posterior. Las observaciones de retención se integran en `talent_outcomes`; si ya existe un valor incompatible, toda la operación se revierte. No sobrescribe otro frente.

La unidad de los indicadores es la **colocación**, no una persona deduplicada ni una estimación causal de retención. Los porcentajes usan solo observaciones; sin observaciones se muestra «Sin datos». Autodeclaraciones y colocaciones sin revisión permanecen visibles por separado.

## Adaptadores reutilizados

| Recurso existente | Integración |
| --- | --- |
| `lib/people-development.ts` | Hitos 30/60/90 y evaluación canónica; enlaces al onboarding existente, sin replicar confirmaciones. |
| `lib/role-training-reader.ts`, `lib/role-training-server.ts` | Lector educativo con sesión, membresía y RLS independientes. No usa admin para leer aprendizaje. |
| `lib/competency-matrix.ts` | Competencias, perfiles versionados y criterios de evidencia. |
| `lib/professional-passport.ts` | Estado de evidencias y enlace a Pasaporte. |
| `lib/role-training-content.ts` | Actividades existentes recomendadas para las brechas. |
| `lib/development-plan.ts`, `/api/development-plan` | Plan y acuerdo existentes, accesibles desde el perfil de equipo o dashboard propio. |
| `/teams/[organizationId]/academy`, `/decisions` | Academia y árbol de decisiones existentes. |
| `lib/position-curricula/published.json` | Los nueve programas públicos; no presenta posiciones experimentales como catálogo comercial. |
| `lib/talent/core`, `lib/talent/server/authz.ts` | Identidad verificada, roles, errores, flags y contrato base sin modificaciones. |

## Privacidad y autorización

Consentimientos separados: participación, compartir resumen de competencias, participar en movilidad. Por defecto no se comparte nada. Desmarcar participación revoca ambos permisos. La persona puede guardar o retirar sus propios permisos; el owner no puede consentir por ella.

El adaptador educativo comprueba consentimiento antes de consultar y vuelve a comprobar la versión después de leer; descarta el resultado si hubo revocación o cambio concurrente. Proyecta niveles, cantidades y actividades: nunca notas privadas, feedback, archivos, respuestas ni evaluaciones de selección. No lee aprendizaje personal ni de otra organización.

RLS permite expedientes postcontratación propios y owner autorizado del mismo tenant; otros reclutadores, managers, colaboradores y empresas quedan excluidos. Este frente limita deliberadamente la administración inicial al owner: no amplía permisos del contrato 1.0.0. La exportación JSON requiere sesión y entrega la misma vista mínima del dashboard; no añade el expediente educativo. Las notas de revisión son visibles para persona y owner, con advertencia en el formulario. Los registros históricos de consentimiento se conservan para auditoría; retirar el permiso detiene nuevas consultas, no borra observaciones ya registradas ni archivos exportados anteriormente.

Escrituras mediante RPC server-only `SECURITY INVOKER`, con actor de `auth.getUser()`, comprobaciones SQL frescas y bloqueo de fila/versionado optimista. Sin `SECURITY DEFINER` adicional. Solo esta operación validada usa cliente admin; lecturas de usuario y educación usan RLS. Los eventos no tienen permisos de mutación para usuarios. POST valida origen, bloquea sesiones de soporte, limita bytes y frecuencia; GET exporta con `private, no-store`.

## Dependencia de esquema y límites de activación

**El contrato 1.0.0 no permite representar estos consentimientos ni el historial de puestos.** `FOUNDATION.md` reserva `lib/talent/core/**`, `server/authz.ts` y `supabase/migrations/*_talent_*.sql` al frente 01. Este PR no los modifica. La extensión ejecutable vive en `docs/talent/sql/posthire-proposal.sql`, fuera de migraciones automáticas, para revisión y adopción por el frente 01 con bump de contrato. Incluye tres tablas con RLS y FKs compuestas, helpers invoker y la RPC transaccional.

**No activar hasta incorporar esa extensión en la migración del contrato y validar contra el esquema QA real.** No ejecutar `supabase db push/reset` contra proyecto enlazado. La prueba incluida aplica SQL solo en PGlite desechable con baseline mínimo. El rollback propuesto destruye únicamente datos de la extensión; no revierte puestos canónicos ni outcomes, cuya recuperación necesitaría un plan de datos independiente.

La empresa educativa debe ser el mismo tenant del placement. Contrataciones gestionadas por una agencia para un tenant empresarial distinto quedan pendientes del vínculo de empleador aprobado por el frente 01: no se infiere a partir de nombre, email o `client_id`, ni se transfieren datos entre empresas. La membresía empresarial se crea/invita mediante las herramientas existentes; no se habilita automáticamente al contratar.

Flags apagados por defecto. El servidor exige simultáneamente:

- `CODEZERO_WORKSPACE_SANDBOX=1`, `CODEZERO_ENVIRONMENT=sandbox` y `workspaceSandboxEnabled()` con proyecto QA/local exacto; rechaza el proyecto de producción.
- `TALENT_ENABLED=1`, `TALENT_POSTHIRE_ENABLED=1`.
- Flags de organización `talent.core` y `talent.outcomes` activos; respeta ambos kill switches en `TALENT_FLAGS_DISABLED`.
- Para las rutas educativas existentes, sus flags/entitlements actuales, incluida Formación por puesto, continúan siendo obligatorios.

No hay configuración, datos, precios ni despliegue de producción modificados. PR apilado contra la rama de #455; después de integrar la base, retarget a main. Revisión QA/contrato y E2E autenticado son dependencias de integración, no se declaran completados.

## Evidencia de verificación

| Prueba | Estado y alcance |
| --- | --- |
| `node --experimental-strip-types tests/talent-development.test.mjs` | PASS: 7 pruebas de fechas, progresión, competencias, historial, denominadores, aislamiento, consentimiento y revocación concurrente. |
| `node scripts/talent-development-db-check.mjs` | PASS: 8 escenarios de incorporación, rechazo sin contratación, consentimiento, fechas y secuencia 30/60/90, CAS, autodeclaración/observación, outcomes, cambios de puesto, promoción, RLS, revocación, flags, desactivación, rollback/reaplicación. |
| `node --experimental-strip-types tests/talent-core-contract.test.mjs` | PASS: 9 pruebas del contrato consumido sin modificaciones. |
| `npm run test:talent:db` | PASS: 13 controles de base, incluyendo rollback/reaplicación. |
| `npm run typecheck` | PASS: proyecto completo. |
| HTTP GET `/api/talent/development` con flags off | PASS: 404, `TALENT_DISABLED`, sin acceso a BD. |
| HTTP POST con origen ajeno | PASS: 403. |
| Página y recorrido browser → sesión → API → BD QA | BLOCKED: layout compartido requiere `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, ausentes en este entorno; no hay sesiones ni baseline real QA disponibles. La ruta se compiló antes de fallar el layout. No se sustituyeron credenciales ni datos privados. |

Preparación local de Next: `npm ci --cache /tmp/talent-npm-cache --ignore-scripts` y generador existente `node --experimental-strip-types scripts/localization-sections.mjs` (diccionarios ignorados por Git). No se versionan archivos generados ajenos a este frente.

QA de integración pendiente: aplicar baseline validado + contrato extendido en un entorno desechable, habilitar flags solo allí y recorrer owner invita → persona acepta → prácticas/plan existentes → revisiones 30/60/90 → vacante interna → cambio/promoción → retirada de permiso. Repetir con otra empresa y con usuario sin permiso; probar exportación, viewport móvil y dos sesiones concurrentes reales. PGlite cubre CAS pero no certifica carreras de dos conexiones reales.
