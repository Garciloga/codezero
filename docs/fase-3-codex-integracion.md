# Fase 3 Codex: Equipos, empresas y CRM

Esta rama reúne el trabajo de Codex para las pantallas de Equipos, empresas y CRM. Parte de `main` y conserva los cambios de las ramas indicadas abajo. No incluye el trabajo asignado a Claude ni los bloques de Aprendizaje, Desempeño, Administración o Analítica.

**Rama de integración:** `codex/fase-3-equipos-empresas-crm-integrado-20261127`

**Base inicial:** `c6e9a85c8` (`main`, 27 de noviembre de 2026)

**Último `main` incorporado:** `e4dcaf791` (PR #846, 27 de noviembre de 2026)
**Avance de diseño:** 57 de 84 pantallas únicas (68 %). Una ruta cuenta una sola vez aunque varios PRs la hayan mejorado.

## Cambios incorporados

| PR | Rama | Área |
| --- | --- | --- |
| [#784](https://github.com/Garciloga/codezero/pull/784) | `codex/teams-redesign-20261126` | Equipos: entrada, importación, licencias, módulos, ajustes y bajas |
| [#785](https://github.com/Garciloga/codezero/pull/785) | `codex/free-organizations-redesign-20261126` | Organizaciones gratuitas |
| [#786](https://github.com/Garciloga/codezero/pull/786) | `codex/crm-leads-redesign-20261126` | Prospectos y solicitudes CRM |
| [#795](https://github.com/Garciloga/codezero/pull/795) | `codex/admin-companies-redesign-20261126` | Compañías y contratos |
| [#796](https://github.com/Garciloga/codezero/pull/796) | `codex/client-core-redesign-20261126` | Expediente de cliente y continuidad |
| [#808](https://github.com/Garciloga/codezero/pull/808) | `codex/team-development-reports-redesign-20261126` | Informes de desarrollo de equipos |
| [#810](https://github.com/Garciloga/codezero/pull/810) | `codex/company-messages-redesign-20261126` | Mensajes empresariales |
| [#812](https://github.com/Garciloga/codezero/pull/812) | `codex/company-capabilities-redesign-20261127` | Capacidades empresariales |
| [#818](https://github.com/Garciloga/codezero/pull/818) | `codex/team-monthly-insights-redesign-20261127` | Reporte mensual e insights |
| [#819](https://github.com/Garciloga/codezero/pull/819) | `codex/team-training-plans-redesign-20261127` | Planes de formación empresariales |
| [#820](https://github.com/Garciloga/codezero/pull/820) | `codex/crm-consent-geography-redesign-20261127` | Consentimiento y geografía de comunicaciones |
| [#821](https://github.com/Garciloga/codezero/pull/821) | `codex/team-playbooks-flow-redesign-20261127` | Playbooks de equipos |
| [#822](https://github.com/Garciloga/codezero/pull/822) | `codex/team-licensing-flow-redesign-20261127` | Licencias y ampliaciones |
| [#824](https://github.com/Garciloga/codezero/pull/824) | `codex/crm-headhunting-operations-redesign-20261127` | Cartera y costos de headhunting |
| [#825](https://github.com/Garciloga/codezero/pull/825) | `codex/team-onboarding-settings-redesign-20261127` | Incorporación y ajustes empresariales |
| [#827](https://github.com/Garciloga/codezero/pull/827) | `codex/crm-communications-redesign-20261127` | Comunicaciones CRM |
| [#828](https://github.com/Garciloga/codezero/pull/828) | `codex/company-console-redesign-20261127` | Consola de empresa |
| [#831](https://github.com/Garciloga/codezero/pull/831) | `codex/crm-lead-inbox-redesign-20261127` | Bandeja de solicitudes |
| [#832](https://github.com/Garciloga/codezero/pull/832) | `codex/team-sections-redesign-20261127` | Secciones dinámicas de Equipos |
| [#835](https://github.com/Garciloga/codezero/pull/835) | `codex/crm-core-workspace-redesign-20261127` | Portada y circuito comercial de Harkat |
| [#841](https://github.com/Garciloga/codezero/pull/841) | `codex/crm-inbox-demand-agenda-redesign-20261127` | Bandeja, radar y agenda |
| [#842](https://github.com/Garciloga/codezero/pull/842) | `codex/team-governance-views-redesign-20261127` | Credenciales, sucesión e impacto |
| [#844](https://github.com/Garciloga/codezero/pull/844) | `codex/team-project-continuity-views-redesign-20261127` | Proyectos, ProjectProof y continuidad |
| [#845](https://github.com/Garciloga/codezero/pull/845) | `codex/crm-headhunting-case-reports-redesign-20261127` | Operador, evaluaciones e informe empresarial |

## Criterio de integración

Los PRs más antiguos de diseño coincidían en varias líneas con la migración posterior de controles a `app/ui` en `main`. En esos puntos se conservaron los controles actuales y se restablecieron los imports de estilos de las ramas de diseño. Se eliminó una implementación duplicada del reporte mensual que había quedado tras la fusión. Las hojas `solicitudes.module.css`, `licenses.module.css` y `company-settings.module.css` quedaron sustituidas por los estilos más recientes de esas mismas vistas y se retiraron de la rama integrada.

Esta rama permite revisar el bloque completo en un solo diff. Los PRs originales siguen disponibles como historial de cada entrega. La revisión visual con cuentas autorizadas de owner, admin, manager y miembro, en escritorio y móvil, sigue pendiente antes de fusionar el bloque a `main`.

## Verificación de la rama integrada

Validado el 27 de noviembre de 2026:

- `npm run typecheck`: correcto.
- 55 pruebas enfocadas en Equipos, CRM, ProjectProof, credenciales, sucesión e impacto: 55 correctas, 0 fallidas.
- `next build`: correcto, incluidas las rutas y hojas CSS consolidadas.
- Después de incorporar `main` en `e4dcaf791`, se repitieron `npm run typecheck` y las 55 pruebas: todos correctos.
- Revisión posterior sobre `e4dcaf791`:
  - `npm run build` completo, con todas las comprobaciones de `prebuild`: correcto, con 389 páginas generadas.
  - Se ajustó `tests/organization-talent-map.test.mjs`, que buscaba el `<input>` antiguo del formulario de invitación. El formulario ahora usa `TextField` de `app/ui` y la prueba verifica que el puesto actual siga siendo obligatorio y el puesto objetivo opcional. Esta prueba corre en `prebuild`; sin el ajuste, el despliegue de la rama fallaba.
  - `npm test` completo: 6,731 pruebas, 68 fallidas antes del ajuste. 67 de esas fallas también ocurren en `main` (`e4dcaf791`) con los mismos archivos, así que no las introduce esta rama. La única nueva era la del formulario de invitación, ya corregida.
  - El CI de GitHub no corrió en esta rama: ningún job arrancó por un problema de pagos o del límite de gasto de la cuenta de GitHub. No es un fallo del código.
- Comprobación de imports y hojas CSS nuevas: ninguna hoja quedó sin referencia.
- `git diff --check`: sin errores de formato.

La verificación visual autenticada y la decisión de fusionar a `main` permanecen pendientes. El avance de 57/84 describe pantallas con trabajo de diseño en ramas o en esta rama integrada; no significa que el bloque completo esté terminado o publicado.
