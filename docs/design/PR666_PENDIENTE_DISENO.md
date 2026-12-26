# PR 666 · Pendiente de diseño

Este PR reúne funciones con **código completo y probado** cuyo único pendiente es el diseño visual. Las páginas usan solo las clases base existentes (`wrap`, `card`, `pill`, `btn`, `btn secondary`, `muted`, `grid grid2`, `vivo-table-scroll`) y ganchos de clase nuevos **sin CSS**. Diseño: no cambiar lógica, rutas, formularios (`name`, `action`, `method`), textos legales ni atributos `data-*`/`aria-*`.

Todas las funciones están apagadas por bandera. Para verlas en local o preview:

```
GARCILOGA_PUBLISHED_COURSES=1 GARCILOGA_COURSE_ASSIGNMENTS=1 GARCILOGA_WORKSHOPS=1
GARCILOGA_PLAYBOOKS=1 GARCILOGA_WEEKLY_LEAGUE=1 GARCILOGA_COURSE_EDITOR=1
```

## 1. Cursos publicados (alumno)

Rutas: `/courses`, `/courses/[slug]`.
Ganchos: `published-courses`, `published-courses-list`, `published-courses-empty`, `published-course-card` (`data-assigned="true"` si su organización lo asignó), `published-course-assigned`, `published-course-meta`, `published-course-progress` (`data-percent`), `published-course`, `published-course-header`, `published-course-layout` (índice + lección; en móvil el índice debería colapsar), `published-course-index` (`li[data-read="true"]`, `a[aria-current="page"]`), `published-course-lesson`, `published-course-body`, `published-course-pager`.

## 2. Asignar cursos por competencia y equipo (manager)

Ruta: `/teams/[org]/courses`.
Ganchos: `team-courses`, `team-courses-form`, `team-courses-people` (lista de casillas; puede ser larga, se recomienda buscador o scroll), `team-courses-list` (`tr[data-status="done|in_progress|not_started|overdue"]`).

## 3. Talleres guiados

Ruta: `/workshops` (ya existía, sin diseño propio) y menú *YO APRENDO*. Recordatorios en la campana de avisos (categoría «Talleres guiados»).

## 4. Playbooks propios (empresa)

Rutas: `/teams/[org]/playbooks`, `/new`, `/[id]`, `/[id]/edit`.
Ganchos: `playbooks`, `playbooks-list`, `playbooks-empty`, `playbook-card` (`data-state="draft|published"`), `playbook-meta`, `playbook-progress` (`data-percent`), `playbook-form`, `playbook-form-module`, `playbook-edit`, `playbook`, `playbook-header`, `playbook-actions`, `playbook-layout`, `playbook-index` (`data-read`, `aria-current`), `playbook-step`, `playbook-body`, `playbook-pager`, `playbook-team`.
Nota: lectura igual que cursos publicados; conviene que compartan estilo.

## 5. Reto semanal y liga por equipos

Ruta: `/teams/[org]/league`.
Ganchos: `weekly-league`, `weekly-league-challenge`, `weekly-league-off`, `weekly-league-table` (`tr[data-rank]`; el 1.º puede destacarse sin sugerir ranking de personas).

## 6. Experience Center (marketing, PR #112)

Archivo estático `public/experience-center/index.html` (4 demos con datos ficticios). Pendiente: revisión visual, accesibilidad, interacción móvil y aprobación comercial antes de compartir (ver `docs/EXPERIENCE_CENTER_MARKETING.md`).

## 7. UX-M03 · Selector «Español» recortado (Notion: Falta código)

Bug de la cabecera pública en móvil/WebView: muestra «Españc». Reglas actuales: `app/brand-responsive.css:49-50` fija `select` a `110px`. Criterio de cierre (Notion): etiqueta completa en 4 idiomas y temas, sin desbordamiento ni scroll lateral, 320/360/390/412 px.

## 8. Bloque 4 · Diferenciadores (ya en main, sin CSS propio)

Rutas: `/diferenciadores` (SkillProof, Career GPS, Mission Control) y `/diferenciadores/escenarios` (Scenario Studio). Clases sin ninguna regla CSS: `d4-page`, `d4-products`, `d4-grid`, `d4-card`, `d4-metrics`, `d4-gaps`.

## 9. Pantallas de los bloques 2–5 que solo usan clases base (ya en main)

Funcionan con `card`/`btn`/tablas genéricas, sin diseño específico. Revisar jerarquía, tablas en móvil y estados vacíos:
- Equipo: `/teams/[org]/plans`, `/plans/[id]`, `/radar`, `/readiness`, `/impact`, `/succession`, `/credentials`, `/feedback`, `/academy`, `/academy/edit`, `/api`.
- Alumno: `/workshops`, `/resources`, `/growth/mobility`, `/oportunidades` (envoltura `opp-page` sin CSS).
- Interno: `/internal/academic/courses`, `/internal/academic/courses/[id]`, `/internal/academic/workshops`; Finanzas y operación usan la envoltura `finops-page` (+ `wide`) sin CSS: `/internal/command-center`, `/internal/finance/{alerts,cfdi,finops,stripe}`, `/internal/operations`.

## 10. Ganchos sueltos sin CSS (menor)

`company-public-steps`, `public-companies` (`/companies`), `company-marketing-path` (portada), `program-catalog`, `program-diagnostic-link`, `program-detail` (`/programas`, `/diagnostico`), `editorial-meta` (`/ruta`), `diploma-page`, `diploma-controls` (`/diplomas/[level]`), `inicio-empty` (`/inicio`), `technical-addon-spotlight` (`/modules`), `gx-passport-hero` (`/pasaporte`), `gx-practice-hero` (`/practicar`), `usage-page` (`/admin/usage`), `academic-draft-deep` (`/admin/curriculum/drafts`).

Método: se listaron las clases de cada `page.tsx` sin ninguna regla en `app/*.css`. Puede haber pantallas con clases base que ya se ven bien; la lista es para revisión, no un veredicto.

## Fuera de este PR

- Android/iOS, descargas y diseño táctil nativo: PR #220.
- Stripe (#213, #214): en espera por facturación, no es diseño.
