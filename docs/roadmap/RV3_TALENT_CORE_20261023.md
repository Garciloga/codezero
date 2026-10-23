# RV-3 · Núcleo empresarial y desarrollo del talento interno

**Corte:** 2026-10-23. **Rama:** `ccr-72b1c6b9-92b151`. **Estado:** código en rama, **sin desplegar** y sin migración aplicada. Despliegue solo cuando el propietario diga «despliega todo».
**Fuente:** Notion, «Roadmap visual RV-1 a RV-6 · avance real y guía Codex» (bloque RV-3, EXP-ENT-01…10).

## Matriz de reconciliación

| EXP | Iniciativa | Situación antes de esta rama | En esta rama |
|---|---|---|---|
| ENT-01 | Skills 360° | Matrices, Team Radar, competencias validadas (`/teams/[org]/skills`, `/radar`, `/evidence`) | Sin cambio; enlaces nuevos desde Skills |
| ENT-02 | Growth Planner | Planes de formación B3.2 y Career GPS (#196) | Sin cambio |
| ENT-03 | Training Scheduler | **No existía** | **Nuevo**: `/teams/[org]/schedule` |
| ENT-04 | Compliance Center | Solo credenciales internas B3.5 | **Nuevo**: `/teams/[org]/compliance` sobre credenciales |
| ENT-05 | Internal Projects | **No existía** | **Nuevo**: `/teams/[org]/projects` |
| ENT-06 | Partner Academy | Miembros partner y academias B3.3/B3.7 | Sin cambio; partners excluidos de requisitos y proyectos |
| ENT-07 | Learning Impact | Estudios de impacto B3.8 | Sin cambio |
| ENT-08 | Garciloga Connect | API de empresa 5.4 (flag) | Pendiente (RV-6 / EXP-GRW-01) |
| ENT-09 | Skill Passport | Pasaporte profesional / portafolio | Pendiente de credenciales verificables exportables |
| ENT-10 | Diferenciación por perfil | Roles y RLS existentes | Aplicado en las tres vistas nuevas |

## Qué hace el código nuevo

- **Training Scheduler (ENT-03):** sesiones con actividad opcional, facilitador, lugar, cupo y duración ≤ 12 h. Inscripción por gestor con `can_manage`; bloqueo en SQL por cupo y por choque con otra sesión o con indisponibilidad declarada por la persona. Reprogramar o cancelar avisa a las personas inscritas. Asistencia la registra otra persona tras el inicio; retirarse solo antes del inicio. No lee calendarios.
- **Compliance Center (ENT-04):** requisitos por rol y/o puesto ligados a una credencial interna de la misma empresa, con días de plazo. Estado: Cumple, Por vencer, En plazo, Vencido. Aviso mensual idempotente a quien está vencido (tarea `compliance.reminders`, creada **apagada**). Texto explícito: no equivale a cumplimiento legal.
- **Internal Projects (ENT-05):** proyectos voluntarios con lugares, horas y habilidades. Solo empleados se postulan a sí mismos; decide y evalúa una persona distinta (responsable, gestor o owner/admin); evaluación exige evidencia previa. Separado de vacantes externas; no cambia puesto ni sueldo.
- Todo detrás de `GARCILOGA_TALENT_CORE_ENABLED=1` (fail-closed: 404 sin el flag). `authenticated` solo lee por RLS; escrituras solo vía funciones `service_role` con auditoría.

## Pruebas

- `node --test tests/talent-core.test.mjs`: lógica pura, parsers, cableado y garantías SQL.
- `node scripts/talent-core-db-check.mjs`: ejecuta la migración real en PGlite con **dos empresas** y roles owner/manager/learner/partner: permisos, denegación cross-tenant, cupo, conflictos, autoevaluación prohibida y lecturas RLS.
- No certificado: E2E autenticado en preview, Android físico, aplicación de la migración en Supabase QA.

## Para activar (tras «despliega todo»)

1. Aplicar `20261026090000_rv3_talent_core.sql` en QA y luego producción.
2. Encender `GARCILOGA_TALENT_CORE_ENABLED=1` en preview, validar recorridos por rol y luego producción.
3. `update public.ops_schedules set enabled=true where kind='compliance.reminders';`
