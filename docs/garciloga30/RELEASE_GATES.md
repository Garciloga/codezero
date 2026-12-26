# Release gates (Garciloga 360°)

Un módulo pasa a 100 % solo si cumple todo:

- [ ] Flujos principales funcionales en QA con datos reales (Supabase QA, no PGlite).
- [ ] `npm run typecheck`, `npm run build`, `npm test`, `npm run test:database` en verde.
- [ ] Aislamiento entre organizaciones y partners probado (PGlite hoy; E2E autenticado pendiente).
- [ ] Revisión visual 320/360/390/412 px, claro/oscuro/automático, WCAG 2.2 AA (pendiente de ejecución con Playwright).
- [ ] Traducciones EN/PT/FR de la UI revisadas (hoy solo ES + nombres de módulo).
- [ ] Sin defectos críticos abiertos.
- [ ] Aprobación del propietario antes de aplicar la migración en producción o activar `GARCILOGA_ECOSYSTEM`.
