# Nara QA Master — Auth + soporte transaccional (2026-10-31)

## Evidencia de ejecución real

- Proyecto: **Supabase QA exclusivamente** `lfbviwinvgcydgcpfezp` (no producción).
- Despliegue de Preview aislada: **`dpl_Fwzuu2Rge9xqtNfriwcSkrFvBEeh`**, SHA probado **`1f6233555aab88926ca6ab41433da89545106711`**.
- Origen del código: rama `feat/nara-qa-master-modular-certification-20261031`, PR #385 DRAFT.
- Orquestador de backend: `scripts/qa-master-auth-smoke.mjs` (activado solo en la rama QA mediante `GARCILOGA_QA_MASTER_AUTH_SMOKE=1`).
- Ticket de soporte: `lib/qa-master/support-journey.mjs` (activado solo en la rama QA mediante `GARCILOGA_QA_SUPPORT_SMOKE=1`).

## Resultados comprobados en los logs de la compilación

| Prueba real | Resultado |
|---|---|
| Cuatro usuarios nuevos y distintos (learner, manager, owner, outsider) | PASS |
| Dos organizaciones QA A y B, con distintos roles | PASS |
| Login real Supabase Auth, lectura RLS restringida y sesiones independientes | PASS |
| Logout del learner sin invalidar el owner | PASS |
| Auditoría de ausencia de Auth, perfiles, organizaciones y membresías tras borrado | PASS |
| Creación de ticket de soporte ficticio mediante la RPC de la aplicación | PASS |
| Lectura del ticket por su propietario | PASS |
| Lectura cruzada por un usuario externo de otra empresa denegada | PASS |
| Persistencia de mensaje inicial del ticket | PASS |
| Borrado del ticket y mensaje y verificación posterior | PASS |

Salida segura observada:
- `NARA_QA_AUTH_SMOKE PASS · FOUR_REAL_AUTH_USERS_TWO_ORGS_RLS_AND_LOGOUT · cleanup=PASS · source=1f6233555a`
- `NARA_QA_SUPPORT_SMOKE PASS · TICKET_CREATED_READ_ISOLATED_AND_MESSAGE_PERSISTED · cleanup=PASS`

## Comprobación externa posterior en la base QA

Consulta agregada de conteos, sin recuperar datos de clientes ni credenciales:

| Registro con marcador Nara QA | Restantes |
|---|---:|
| `auth.users` | 0 |
| `public.profiles` | 0 |
| `public.organizations` | 0 |
| `public.organization_memberships` dentro de esas organizaciones | 0 |
| `public.support_tickets` con asunto temporal exclusivo | 0 |
| `public.support_ticket_messages` con descripción temporal exclusiva | 0 |

El código ahora rechaza el estado PASS si Supabase confirma una llamada de eliminación pero persisten filas, o si el rollback de una provisión parcial no puede verificarse. Incluye pruebas negativas para eliminación simuladamente exitosa de Auth, perfiles y organizaciones, y para visibilidad cruzada de tickets.

## Alcance y deuda pendiente

**Esto no certifica aún la interfaz ni los 20 módulos**. Los datos se ejercitaron mediante Supabase Auth y RPC/REST del backend desde un Preview QA con secretos QA administrados en Vercel. No se comprobó todavía el formulario real web de crear tickets desde una sesión de Chromium autenticada, ni la carga de imágenes de evidencia ni la notificación al propietario. El recorrido de navegadores autenticados para los cuatro roles sigue pendiente de resolver el acceso protegido del runner remoto. Los checks de rutas anónimas de Chromium tienen su reporte separado.

El flag `GARCILOGA_QA_BROWSER_E2E` y la creación autónoma desde broker `GARCILOGA_QA_AUTONOMOUS_FIXTURES` siguen en **0**; se mantienen la protección de Preview y el PR en estado DRAFT.

Nunca activar Stripe Live ni mezclar Supabase QA con el proyecto productivo. No utilizar este resultado como autorización para fusionar o desplegar producción.
