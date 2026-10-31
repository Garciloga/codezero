# Suite de desarrollo integral · 10 módulos · V1 de integración segura

## Alcance real
Se prioriza **reutilizar** los sistemas empresariales y profesionales ya presentes. La vista `/suite-desarrollo` integra diez accesos con comprobaciones de organización y rol, en cuatro idiomas y con indicación explícita cuando el sistema está deshabilitado. No declara completadas prestaciones que todavía no existen.

| # | Concepto solicitado | Implementación de esta entrega | Persistencia nueva |
|---|---|---|---|
| 1 | GrowthPlan 90 días | **Nuevo** `/plan-90`: plan sugerido de 30/60/90 días usando la matriz canónica de evidencias revisadas. | No; propuesta regenerable por sesión |
| 2 | Academia Corporativa | Integra `/teams/[org]/academy` con recursos, branding y edición empresarial ya existentes. | Reutiliza organización y academia |
| 3 | Conversation Lab | Integra `/detroid/conversaciones`: simulaciones causalmente encadenadas, guardadas solo cuando está autorizado. | Reutiliza Prisma |
| 4 | MentorMatch | Integra `/teams/[org]/feedback`: mentorías internas con consentimiento mutuo. **Emparejamiento automático no implementado.** | Reutiliza pares |
| 5 | Onboarding Empresarial | Integra hitos auditables 30/60/90 del equipo y la ruta personal existente. | Reutiliza onboarding |
| 6 | One-on-One | **Nueva** `/one-on-one`: plantilla de cuatro puntos que permanece en memoria de la pestaña y solo se copia voluntariamente. Vincula al feedback empresarial. **No crea reuniones en calendario ni guarda minutas.** | No |
| 7 | Learning ROI | Integra `/teams/[org]/impact`: estudios con línea base, comparación y límites de causalidad; owner/admin. | Reutiliza estudios |
| 8 | ProjectProof | **Nueva** `/project-proof`: vista privada de entregables/proyectos personales ya aprobados; enlaces al portafolio voluntario. **No certifica proyectos de empresa.** | No |
| 9 | Training Campaigns | **Nueva** `/teams/[org]/training-campaigns`: agrupación de asignaciones de cursos existentes por curso/mes, plazos, lecciones y vencimientos. **No envía correos ni campañas automáticas.** | No |
| 10 | Career Mobility | Integra `/growth/mobility`: comparación de roles internos, perfiles y evidencias propias, con celdas pequeñas ocultas. | Reutiliza movilidad |

## Seguridad
- `accountNavigation()` + perfil activo para nuevas pantallas individuales. No se confía en organization_id arbitrario: los enlaces de la suite solo se generan con UUID de una membresía activa.
- Para campañas, `courseAssignmentContext(org)` revalida los permisos de manager y el conjunto visible de usuarios; los datos agregados no contienen nombres ni IDs de personas.
- Para proyectos, `personalPortfolioData(account.user.id)` conserva la política de evidencia personal aprobada; no modifica `public_portfolios`.
- Para el plan personal, `trainingPerson(account.user.id,org)` usa el lector canónico RLS de evidencias y perfil; un nivel con menos de 3 evidencias **no se trata como debilidad**, y un objetivo sugerido no se marca automáticamente como cumplido.
- Las notas One-on-One no se envían al servidor, no usan localStorage ni se registran en la aplicación: el usuario copia el texto por decisión propia.
- Los flujos administrativos existentes conservan sus propios guardas y flags. No hay nuevas migraciones, Stripe, pagos, llamadas de IA ni notificaciones automáticas.

## Validación y límites
- `tests/growth-suite-ten-modules.test.mjs` como gate de prebuild, con perfiles, localizaciones, delimitación de evidencia, campañas y autorización.
- Preview Vercel + TypeScript para esta entrega; no se considera production-ready sin validación de un usuario real con sus permisos.
- E2E y GitHub Actions permanecen omitidas por decisión previa del propietario; NO se reportan como PASS.
- **Desarrollo futuro** aún necesario para completar totalmente los diez conceptos: plan 90 días persistente y editable con aceptación humana; emparejamiento interno inteligente consensuado; agenda/actas de 1:1 persistidas con ACL; proyectos empresariales vinculados a validadores; campañas programadas de mensajes; evaluaciones operacionales de impacto antes de autorizar marketing.
- El PR queda en **Zona de abordaje**, no desplegado en producción automáticamente.
