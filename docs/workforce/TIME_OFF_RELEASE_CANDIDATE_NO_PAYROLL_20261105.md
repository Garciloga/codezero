# Time Off — candidata limpia sin nómina

Creada sobre main, sin reemplazar sus avances. Contiene solicitudes, saldos append-only, devengos, políticas, festivos regionales, aprobación por supervisor, reasignaciones y delegados, avisos internos, conciliación de asistencia y revisión documental de RR. HH.

## Separación de la nómina
Se excluyeron todas las rutas de `app/api/v1/leave/payroll/**`, componentes `payroll-*.tsx`, documentación salarial y migraciones originales 928–939 de nómina. El antiguo archivo combinado 928 se sustituyó por `supabase/migrations/20261109092800_leave_pto_hr_review_only.sql`, que registra revisiones HR de asistencia sin crear `leave_payroll_handoff_drafts` ni exportaciones.

El código anterior de nómina sigue exclusivamente en el PR #584, no en esta candidata. Los diez endpoints deshabilitados en esa rama ni siquiera se incorporan aquí.

## Evidencia y límites
Las pruebas SQL del PR anterior se ejecutaron en el proyecto Supabase QA, que tiene las antiguas tablas de nómina. Por lo tanto esos PASS no prueban la cadena migratoria limpia desde cero. Faltan ensayo en base aislada sin nómina, compilación Next.js, typecheck, tests Node y sesiones autenticadas entre empresas.

El PR de esta candidata deberá permanecer DRAFT, sin fusión ni deploy hasta certificar las dependencias. E2E no serán un bloqueo automático.

## Reconciliación del código
Las ocho rutas o archivos de Time Tracking compartidos con main se contrastaron con el ancestro común: sus contenidos en main permanecen idénticos a los que usó PR #584 como base. Por ello se transfirieron sus cambios de Time Off sin eliminar modificaciones posteriores de main en esos archivos.

Las funcionalidades de nómina no forman parte del alcance comercial de Garciloga.
