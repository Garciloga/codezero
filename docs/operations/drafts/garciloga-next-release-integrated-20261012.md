# Garciloga — lote integrado para cierre de desarrollo (12 oct 2026)

**Rama de integración DRAFT. No es release, no se puede publicar automáticamente.**

## Código reunido
- PR #60 → #62 → #63: simulaciones, 45 decisiones, cursos intensivos (35 etapas), casos, nueve expedientes sin dictamen.
- Código coincidente de PR #51 y #55 ya existente en el HEAD de #63: QA preliminar, retroalimentación gated, estilos táctiles y fuente Android; no se duplicó.
- PR #56: reportes finales de evaluaciones profesionales, examen por puesto y rutas técnicas; consolidación explícita de los dos archivos en conflicto.
- PR #58: inicio contextual por rol, radar de competencias y localización de navegación. Su ruta queda protegida con `GARCILOGA_ROLE_HOME=1`, **OFF por defecto**; sin esa variable, vuelve al dashboard anterior.
- Todos los informes de debrief — Faro, examen de puesto y examen técnico — necesitan `GARCILOGA_ASSESSMENT_DEBRIEF=1`, **OFF por defecto**; el informe de desarrollo previo conserva su flag independiente.
- En el endpoint avanzado, **ambos informes son opt-in, OFF por defecto**: `GARCILOGA_ASSESSMENT_FEEDBACK` y `GARCILOGA_ASSESSMENT_DEBRIEF`; no se cambia ningún valor de producción.

## Puertas obligatorias previas a merge o despliegue
1. Node tests, typecheck, Next build, GitGuardian, E2E Chromium/Firefox/WebKit, i18n y accesibilidad sobre el SHA nuevo.
2. Probar rutas por rol y permisos reales en Supabase Test, dos tenants, acceso denegado cross-tenant, revocación y rollback.
3. Validar navegación real en Android físico; no se genera ni firma APK por esta integración.
4. Rúbricas A01–A09: revisión humana independiente (actualmente 0/9 dictámenes). Certificados y nueva oferta académica OFF.
5. Pagos, cuotas, migraciones y Stripe Live fuera de esta integración. PR #59 aislada, sin despliegue.
6. Confirmación específica para publicar únicamente lo que apruebe validación integrada; reversión documentada.

**No inferir resultado de CI hasta leer GitHub Actions de esta rama.**
