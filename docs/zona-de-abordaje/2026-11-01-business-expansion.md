# Garciloga — Zona de abordaje · Expansión Business (1 nov 2026)

> Registro de candidatos **sin aprobación de integración, fusión ni despliegue**. El trabajo continúa en ramas independientes. Esta zona documenta el alcance para futura revisión, no equivale a READY FOR RELEASE.

## Entradas registradas

| ID | Frente | PR fuente | Rama | Estado | Código ya disponible | Bloqueos para integrar |
| --- | --- | --- | --- | --- | --- | --- |
| ZA-BIZ-01 | Business Operations | [#394](https://github.com/Garciloga/codezero/pull/394) | `feat/business-operations-parallel-20261101` | IN DEVELOPMENT · DRAFT | Núcleo de transiciones Handoff y pruebas de contrato | Persistencia, autorización real, RLS, API, UI, E2E, cinco módulos restantes |
| ZA-BIZ-02 | Business Intelligence & Services | [#395](https://github.com/Garciloga/codezero/pull/395) | `feat/business-intelligence-parallel-20261101` | IN DEVELOPMENT · DRAFT | Cotizador provisional MXN, validación y pruebas de contrato | Persistencia, autorización, UI, integración comercial, seis módulos y E2E |

## Alcance previsto de los dos frentes

**ZA-BIZ-01:** Handoff, Operations, Knowledge, Team Pulse, Onboarding y Coverage.

**ZA-BIZ-02:** Quality, Customer Health, Talent Match, Process Intelligence, Voice y Business Services, más modelado de precios por módulo y licencia.

## Regla de abordaje

1. Los PRs fuente #394 y #395 permanecen en **DRAFT**, sin fusionarlos a esta rama ni a `main`.
2. No se incorporarán componentes de un módulo declarado incompleto como si estuvieran certificados.
3. Cuando cada frente alcance QA PASSED, revisar migraciones, conflictos, permisos y compatibilidad con el otro frente.
4. La importación de código se realizará selectivamente en un candidato de integración actualizado, nunca mediante merges ciegos sobre ramas históricas.
5. Antes de autorización para producción se requieren build y E2E del SHA exacto, pruebas de aislamiento multiempresa, regresión y aprobación del propietario.
6. No tocar Stripe Live, precios de clientes existentes, Supabase producción, PR #385 Nara QA E2E ni PR #262 Detroid.
7. Si GitHub Actions o previews se ejecutan, no equivalen automáticamente a autorización de publicación.
8. Todos los precios Business siguen siendo hipótesis de producto; **no son precios comerciales activos**.

## Evidencia inicial

- PR #394 HEAD: `f7112ad5959b7038aae615b8f596d41b7446296d`.
- PR #395 HEAD: `d9f13962408ef4071736e052ce48518c33d5d539`.
- Origen común: `main` @ `b6011eba2736d3699d6b7d4acc7a89fca2a393ee`.
- Las suites aisladas se han incorporado a los PRs, pero **no hay constancia aquí de CI remota ni certificación E2E completas**.

## Puerta de salida

Permanecer en Zona de abordaje con estado `PENDIENTE DE DESARROLLO Y CERTIFICACIÓN`. No mover a Zona de despegue ni fusionar hasta orden del propietario y cumplimiento de los gates de QA.

## Candidato de integración compilado (actualización 1 nov 2026)

| ID | Rama | SHA compilado | Contenido |
| --- | --- | --- | --- |
| ZA-BIZ-03 | `ccr-ff417e4b-6p6e53` | `c903329d` | Seis módulos de Frente 2 (backend, RLS, API, UI) + Frente 1 #394 (handoff) + cotizador #395, integración selectiva sin merge a `main` |

Evidencia sobre `c903329d`:
- `next build`: PASS (rutas `/business/intelligence/*`, `/business/services/*`, `/api/business-intel/*`).
- `tsc --noEmit`: PASS.
- Suites Node (Frente 2 seis módulos + contrato, pricing #395, handoff #394): 37/37 PASS.
- RLS / aislamiento multiempresa en PGlite: 6/6 PASS.
- Migración `20261104100000_business_intel_foundation.sql` en Supabase **QA** (`garciloga-qa`): **PENDIENTE** (la aplicación requiere confirmación). Producción: no tocada.
- E2E Playwright autenticado: BLOCKED hasta aplicar la migración en QA.
- Nota: Frente 1 sólo contiene el núcleo de Handoff; sus otros cinco módulos no existen todavía en la rama fuente.

Estado: **EN ZONA DE ABORDAJE · PENDIENTE DE CERTIFICACIÓN**. Sin merge a `main`, sin deploy, sin Stripe.
