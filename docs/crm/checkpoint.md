# CRM empresarial · Checkpoint exclusivo

Fecha: 2026-10-16. Repositorio: `Garciloga/codezero`. Rama exclusiva: `workstream/crm-enterprise`.
Base verificada: `main@c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`.

## Estado conservado en GitHub
- `app/crm/page.tsx`: interfaz autenticada multiempresa con cuentas, contactos, pipeline, tareas, interacciones, planes de éxito, auditoría y reportes.
- `app/api/crm/route.ts`: inserciones y cambios propios del CRM; comprobación de usuario, correo, empresa activa, rol, origen y límite de solicitudes.
- `lib/crm/domain.ts`: validaciones acotadas, reglas de permisos, clasificación de renovaciones/expansiones y puntuación explicable de señales comerciales sin datos fabricados.
- `supabase/migrations/20261016110000_crm_enterprise_core.sql`: cinco tablas CRM, log append-only, políticas RLS de acceso con empresa y perfil activo, FKs compuestas de aislamiento, índices y triggers.
- `supabase/migrations/20261016120000_crm_success_renewals_reports.sql`: planes de éxito, tipos de oportunidad y vistas SECURITY INVOKER para métricas agregadas y señales exactas por cuenta.
- `tests/crm-core.test.mjs`: regresiones puras de datos, estados, importes, riesgo y permisos.

## Resultado de pruebas y límites de evidencia
- Cinco pruebas representativas del núcleo reproducidas en Node 22 con `--experimental-strip-types`: **5 aprobadas / 0 fallidas**, sobre copia local equivalente de las funciones. Comprobación `tsc --noEmit` aislada del dominio: **aprobada**.
- **No verificado:** ejecución del test del checkout final, typecheck integral Next.js, build, E2E, PostgreSQL real, RLS multi-organización, navegador ni accesibilidad.
- SQL **no aplicado** a producción ni a Supabase QA compartido. Vistas y API no están activas sin ambas migraciones.
- La conexión GitHub permitió cambios sobre rama remota, pero no un clone autenticado local: no fue posible materializar un worktree Git físico. Se conserva el aislamiento por rama hasta disponer de checkout.
- Ningún merge, pull request, despliegue, modificación de `main`, de PR #76, ni escritura sobre módulos ajenos.
- **No declarar terminado ni estimar cobertura de 100%.** La puntuación actual es de señales comerciales (interacción, vencimientos, renovaciones), no el Customer Health Score integral con adopción, NPS y uso real.

## Cobertura funcional provisional
| Área | Estado verificable |
| --- | --- |
| Cuentas y contactos | Código backend + frontend, pendiente E2E |
| Leads | Prospectos vía cuentas; entidad y conversión de lead pendientes |
| Oportunidades y etapas | CRUD parcial y seis etapas, pendiente E2E |
| Interacciones | Registro + lectura, pendiente E2E |
| Tareas | Alta, vencimiento y completar/reabrir; alertas automáticas pendientes |
| Cartera | Lista y estado por organización, segmentación avanzada pendiente |
| Customer Success | Planes con objetivo, fecha, avance y estado; journeys pendientes |
| Onboarding y adopción | Estado de onboarding; métricas de adopción e hitos pendientes |
| Health Score | Señales comerciales explicables; score completo pendiente |
| Riesgo de churn | Indicador parcial; gestión de playbooks y alertas pendiente |
| Renovaciones/expansión | Tipificación y fechas; flujo de forecast y seguimiento pendiente |
| Automatizaciones | Pendiente |
| Dashboard | Resumen y agregados reales por moneda y etapa; métricas avanzadas pendientes |
| Historial | Actividades y auditoría insert/update, pendiente validar en DB real |
| Reportes | Vista agregada con RLS invocador; filtros, exportación y análisis avanzado pendientes |

## Próxima continuación estricta CRM
1. Corregir cualquier fallo de SQL/TS/RLS encontrado en checkout local independiente y Postgres **desechable**, sin tocar la QA compartida. Validar permisos usuario de organización A contra B, supervisor solo lectura, filas cruzadas y FKs.
2. Ejecutar `node --experimental-strip-types --test tests/crm-core.test.mjs`, luego typecheck/build del checkout final, pruebas browser y API.
3. Incorporar entidades de leads con conversión, hitos de onboarding, observaciones de adopción, alertas vencidas y playbooks anti-churn **solo en rutas, tablas y APIs CRM**.
4. Agregar paginación, forecast, reportes y exportación, validando volúmenes grandes y monetarios sin mezclar MXN/USD.
5. Actualizar este checkpoint con hechos, SHA, pruebas y fallos restantes. Mantener rama sin merge ni despliegue.

## Límites de integración
Consultar `organizations`, `organization_memberships`, `profiles` y `auth.uid()` exclusivamente para autorización. No añadir columnas ni modificar esas tablas. No escribir a HR, identidad, finanzas, soporte, UI global ni preferencias. Los futuros contratos de integración deberán residir en `lib/crm/`.
