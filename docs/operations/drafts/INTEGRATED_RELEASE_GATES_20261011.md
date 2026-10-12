# Garciloga — lanzamiento único, estrategia A (11 octubre 2026)

**Decisión del propietario:** se eligió expresamente la **opción A**: un solo lanzamiento coordinado, sin publicar por separado los módulos pendientes. Mantener protegidos los módulos nuevos hasta que sus validaciones obligatorias estén completas y documentadas. Esto autoriza preparar, probar e integrar solo cuando los criterios se cumplan; **no autoriza saltar QA, hacer cargos reales, aplicar SQL riesgoso ni encender flags anticipadamente**.

## Línea base validada
- Producción web: `main` SHA `354e25f77764e0d5ca9ada5aa006de19096370ca`, Vercel `dpl_3MQPyv4gRz4n7z3XDxZ7F3H7tdCL` READY, alias `codezero-nine.vercel.app`, `/api/health` 200 (`ok=true, database=true`). Últimos PR #47 y #48 publicados.
- [PR #49](https://github.com/Garciloga/codezero/pull/49): optimización RLS de lectura de entregas **DRAFT**, con documentación SQL aún fuera de migraciones productivas. CI, Security y Chromium/Firefox/WebKit concluyeron SUCCESS en SHA `267e34fc`; después de editar este archivo, las comprobaciones deben repetirse para el nuevo SHA final. Sus cambios SQL **no** están aplicados a producción.
- Backup de esquemas de aplicación: GitHub Actions #38039056540 SUCCESS con restauración temporal/cifrado; **no** equivale a recuperación integral de Supabase Auth y Storage.
- PR #47 dejó los scripts de centro financiero y roles exclusivamente en `supabase/drafts/2026-10/`, con `GARCILOGA_INTERNAL_CENTER_ENABLED` apagado por defecto.
- No activar automáticamente Tutor IA, cambios de precio, Stripe Live, rutas Coming soon, ni distribuír APK debug como release firmado.

## Puertas obligatorias antes de un único despliegue comercial
- [ ] **Seguridad y migraciones:** repetir `pg_policies`, probar RLS por propietario, colaborador, manager, alumno, dos organizaciones y cuentas archivadas; promover SQL sólo tras pruebas aisladas de migración/rollback, revisión de grants, RBAC, sesiones y auditoría. Resolver cualquier diferencia en los predicados.
- [ ] **Administración:** invitación manual/automática sin reenviar ante 429, configuración SMTP real, alta y suspensión de staff, roles combinados, revocación, ausencia de acceso cross-tenant, guardas de ruta y API; evidencia owner/staff/no-staff.
- [ ] **Pagos y equipos:** Stripe **Test** real, compra de seats, webhook, reintentos, fallos, idempotencia, cancelación, reembolso y visibilidad por organización; no utilizar Stripe Live para pruebas.
- [ ] **Finanzas México:** transacciones/obligaciones/pagos y forecast con datos ficticios; identificación del régimen, CFDI, IVA/ISR/retenciones y dictamen de asesor fiscal; no prometer cálculos fiscales definitivos.
- [ ] **Academia:** revisión individual y firma de los 9 capstones, integridad de progreso/calificaciones/asignaciones y manager, escenarios de decisión y rúbrica verificable; completar las 12 rutas nuevas antes de retirar Coming soon, verificar contenidos específicos GRC.
- [ ] **Idiomas:** QA nativo separado de ES/EN/PT/FR de contenido y flujos; beta claramente etiquetada cuando corresponda, sin atribuir revisión inexistente.
- [ ] **Android:** QA real en teléfono de Avisos (incluida persistencia), sesión, idiomas, navegación, accesibilidad y actualización; obtener build *release* firmado y verificar canal privado/confiable de distribución antes de anunciar descarga pública. iOS sigue Coming soon hasta poder compilar y auditar en iOS.
- [ ] **Recuperación:** restauración en proyecto aislado, snapshot y rollback documentados; conocer explícitamente el alcance de Auth/Storage y cualquier cobertura incompleta.
- [ ] **Release:** CI/Security/E2E en commit final, code review, verificación de variables/flags, backups, migraciones previas compatibles, un único despliegue/alias productivo, smoke web y sesiones reales, errores de Vercel, plan de rollback, acta de aprobación y resultados en Notion.

## Protocolo de control
1. Trabajar con PR de borrador y candidatos verificables; no fusionar automáticamente todo lo que está en Notion. **Coming soon, On Hold y decisiones de precio/seguridad/carrera son excepciones explícitas hasta su propia aprobación.**
2. Consolidar cambios compatibles, no duplicar código ni documentación y minimizar compilaciones y consumo de Vercel.
3. Al pasar los gates y aprobar el cierre, registrar SHA, corrida de CI, ID de deploy, estado READY, dominios, cambios de base, smoke y resultado de cada frente.
4. Tras el release, actualizar misión, visión, descripción, ventajas, ayuda, marketing y notas de producto en Notion y Garciloga, sin anuncios que excedan las capacidades reales.
5. Si una validación falla, **NO desplegar ni encender ese módulo**; conservarlo en borrador y anotar incidencia, riesgo, dueño y corrección. No declarar la siguiente fecha de release como comprometida hasta reunir la evidencia.

---

## Anexo histórico: puertas del candidato original #47 (ya fusionado)

**Estado:** borrador, sin merge ni despliegue. Partes integradas: PR #43, #44, #46 y PR #45. Migración interna renombrada a `20261011121000_internal_rbac_finance_mx_draft.sql` para no duplicar el número `20261011120000` ya reservado para índice de PR #44. Todos los módulos /internal y su API están apagados a menos que `GARCILOGA_INTERNAL_CENTER_ENABLED=1`, y siguen sujetos a permisos owner/staff.
## Gates
- [ ] CI/Security/E2E de esta combinación; pruebas de SQL PGlite y permisos negativos.
- [ ] DBA: ejecución de migraciones de borrador y recuperación/rollback comprobadas en una base aislada; no aplicar a Supabase producción antes.
- [ ] QA real en Android: Avisos, selector de idioma, guardado de preferencias, roles y navegación.
- [ ] Separación de colaboradores y clientes y rutas legacy, invitación Auth, suspensión/auditoría y multicuentas probadas.
- [ ] Revisión fiscal profesional, régimen/CFDI real, conciliación Stripe Test y banco antes de anuncios financieros.
- [ ] Traducciones nativas y 9 proyectos finales evaluados por revisor académico; 12 rutas Coming soon con progresión segura; mantenerlas apagadas por ahora.
- [ ] Respaldo restaurado y verificado; SMTP y cobro comercial autorizado; APK release firmado y distribuido seguro.
- [ ] Liberación: un único merge, verificación Vercel READY y smoke, luego actualización de Notion y marketing.
No activar Tutor IA, Stripe Live, contenido Coming soon ni novedades públicas de APK por simples merges.