# Roadmap de Notion · tareas «Falta código» (corte 23 oct 2026)

Fuente: base «Roadmap · Siguientes pasos y Coming soon» (Garciloga HQ). Estado de cada tarea con «Falta código»:

| Tarea | Resultado |
| --- | --- |
| Módulo: Laboratorios de herramientas | Ya existía en el repo (`/tool-labs`, `lib/role-practice-map.ts`). Notion está desactualizado. |
| Centro de mando del fundador | Ya existía (`/internal/command-center`, `lib/command-center.ts` con fuentes trazables). Notion está desactualizado. |
| Add-on empresas: Playbooks propios | **Programado** en esta rama. |
| Reto semanal y liga por equipos | **Programado** en esta rama. |
| UX-M03 · Selector «Español» recortado | Es CSS/diseño: queda para el diseño. |

Fuera de «Falta código» pero con código posible: *Career Guidance* necesita primero aprobar modelo de perfil, señales, consentimiento y privacidad (Notion: «antes de tocar producción»). No se programó.

## Playbooks propios (sin aplicar, sin diseño)

- Migración `20261025130000_company_playbooks.sql`: `organization_playbooks` y `organization_playbook_reads`; `save_company_playbook`, `transition_company_playbook` (publicar/archivar) y `mark_playbook_step_read`.
- Editan owner/admin o `can_brand` (mismo permiso que la academia B3.3). Personas activas ven solo los publicados de su organización (RLS). Editar uno publicado lo devuelve a borrador; publicar crea una versión nueva y la lectura se vuelve a pedir.
- Pantallas: `/teams/[org]/playbooks`, `/new`, `/[id]` (lectura paso a paso + avance del equipo visible para editores), `/[id]/edit`. Formato del contenido igual que los cursos: «## Paso | minutos».
- Bandera: `GARCILOGA_PLAYBOOKS=1`. Precio y cobro del add-on siguen sin definir (Notion).

## Reto semanal y liga por equipos (sin aplicar, sin diseño)

- Migración `20261025140000_weekly_league.sql`: `organization_weekly_league` (opt-in por organización), `set_weekly_league` (owner/admin) y `weekly_league`, que devuelve solo totales por equipo.
- Cuenta casos semanales (`weekly-faro-*`) con evidencia revisada por manager/admin y sin errores críticos. Equipos de 5 o más integrantes activos, sin partners. Ranking por tasa de participación de la semana (lunes CDMX) y de la temporada; empates comparten posición. Sin nombres ni puntuaciones individuales.
- Pantalla `/teams/[org]/league` con el reto de la semana. Bandera: `GARCILOGA_WEEKLY_LEAGUE=1`.

## Pruebas

`scripts/academy-assignments-db-check.mjs` (en `npm run test:database`) ejecuta ambas migraciones en PGlite: permisos, RLS, versiones y exclusiones de la liga. Pruebas unitarias en `tests/playbooks-and-league.test.mjs`.

## Ganchos de clase para diseño (sin CSS)

`playbooks`, `playbooks-list`, `playbooks-empty`, `playbook-card` (`data-state`), `playbook-meta`, `playbook-progress` (`data-percent`), `playbook-form`, `playbook-form-module`, `playbook-edit`, `playbook`, `playbook-header`, `playbook-actions`, `playbook-layout`, `playbook-index` (`data-read`, `aria-current`), `playbook-step`, `playbook-body`, `playbook-pager`, `playbook-team`, `weekly-league`, `weekly-league-challenge`, `weekly-league-off`, `weekly-league-table` (filas con `data-rank`).
