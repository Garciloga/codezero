# Frente 2 — Recursos Humanos — checkpoint 2026-10-16

Branch única: workstream/hr-employees.
Base inicial: commit 378612cc76ad6ca82f89439678fc6d44ae19d401 de la rama HR relacionada con PR #74 (no partir nuevamente de main).
No se hicieron merges, despliegues, cambios de producción, de Supabase QA compartido, de Stripe ni de sistemas de identidad.

## Código preservado, exclusivo de RR. HH.

1. lib/hr-employees/domain.ts — modelo de expediente y validaciones; alta individual, movimientos de departamento/equipo/puesto, aislamiento por empresa y permisos, estados pendientes/activos/inactivos, bajas con motivos enumerados, reactivación, historial sin PII en auditoría, reportes, prevalidación e importación CSV atómica **en memoria**, solicitudes de invitación y eventos liberar al renovar/cancelar liberación.
2. lib/hr-employees/xlsx.ts — XLSX ZIP acotado, conversión de la primera hoja a vista previa, detección de duplicados, validación de fechas, bloqueo de fórmulas.
3. lib/hr-employees/invitations.ts — interfaz hacia Identidad con requestId idempotente y recibos queued/rejected, sin envío de correos.
4. app/api/hr-employees/[organizationId]/preview/route.ts — preview tenant-scoped CSV/XLSX con Origin, sesión y rol owner/admin, protección contra paginación incompleta y fail-closed si no hay BD. Solo sandbox con GARCILOGA_HR_EMPLOYEES=1 y sandbox seguro.
5. docs/hr-employees/20261016_hr_records.DRAFT.sql — esquema PostgreSQL HR, RLS, historial, eventos de licencias, solicitudes pendientes y RPC de alta/baja/reactivación. No está aplicado.
6. tests/hr-employees-domain.test.mjs, tests/hr-employees-xlsx.test.mjs, tests/hr-employees-invitations.test.mjs — pruebas de datos inválidos, duplicados, cross-tenant, permisos, historial, bajas y contrato simulado de Identidad.
7. .github/workflows/hr-employees-isolated-qa.yml — QA solo sobre la rama HR, sin servicios ni despliegues.

## Validación honesta

GitHub confirmó commits en la rama; el workflow de QA https://github.com/Garciloga/codezero/actions/runs/38929446482 terminó FAILED con cero pasos y sin runner asignado. No se puede afirmar que las pruebas o TypeScript pasaron. No se ejecutó SQL, ni QA con dos empresas, ni pruebas de navegación.
La clase de dominio actual usa un repositorio en memoria; todavía no es persistencia multiempresa real.

## Pendientes críticos del mismo frente

- Reejecutar y corregir pruebas y TypeScript sobre la SHA exacta cuando haya capacidad de runner/entorno local.
- Validar el borrador SQL en PostgreSQL aislado, incluidos RLS, rollback, concurrencia, aislamiento y triggers de auditoría.
- Completar persistencia transaccional de importaciones CSV/XLSX y edición laboral en PostgreSQL; conectar API a RPCs y mostrar errores sin filtrar PII.
- Añadir interfaz de carga masiva con confirmación e invitaciones preparadas, expediente editable, bajas y reportes.
- Integrar vía contratos con Identidad para invitar/verificar y Facturación para eventos de renovación, sin implementar esos módulos.
- Completar pruebas E2E reales en sandbox, roles insuficientes, duplicados, reactivaciones, historial y Android.

Regla: ante «Continúa», leer el HEAD de workstream/hr-employees y este checkpoint; no reimplementar funcionalidades existentes en PR #74 ni tocar otro frente. No escribir «terminado» hasta que todas las pruebas e integraciones estén verificadas al 100%.
