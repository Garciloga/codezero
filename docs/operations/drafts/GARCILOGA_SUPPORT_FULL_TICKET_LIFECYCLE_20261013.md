# Garciloga Support · ciclo completo de tickets (borrador de integración)

**Corte:** 13/oct/2026 · **entorno:** sandbox local/aislado · **release:** NO AUTORIZADO.
**Dependencia:** PR #67 (integración B0), cierre/reapertura de cliente y esquema de soporte ya publicados.
Este documento describe implementación en código, no disponibilidad para clientes.

## Alcance funcional que añade esta rama

| Capacidad | Archivo / evidencia de código | Criterio verificable |
| --- | --- | --- |
| Creación, respuesta de alumno y estados básicos | `app/api/support/tickets/` y migraciones existentes | Usuario autenticado, origen confiable, cuotas y RPC transaccional |
| Cierre y reapertura por el dueño | `app/api/support/tickets/[id]/state/route.ts` + DRAFT SQL de PR #67 | Nunca permite cambiar tickets de terceros; OFF fuera de sandbox |
| Bandeja dedicada plataforma | `app/admin/support/page.tsx` | Sólo `owner/admin` activos; 50 más recientes, filtros de estado/prioridad |
| Vista del caso | `app/admin/support/[id]/page.tsx` | Conversación, notas privadas, eventos, SLA interno y controles |
| Asignación | `support_operator_action`, acción `assign` | Únicamente personal de plataforma activo, posibilidad de desasignar |
| Triage | Acciones `priority`, `transition` | Transiciones validadas y actualización auditable |
| Respuesta | Acción `reply` | Mensaje público, primera respuesta, paso a espera o en curso |
| Nota interna | Acción `note` | Tabla y permisos exclusivamente de servicio; no RLS cliente |
| Resolución | Acción `resolve` | Exige explicación de 8–2000 caracteres, mensaje visible y timestamp |
| Cierre | Acción `close` | Agente sólo cierra caso resuelto; cierre repetido no duplica auditoría |
| Reapertura | Acción `reopen` | Restaura estado abierto y contabiliza reapertura; historial conservado |
| Historial | `support_ticket_events` + timeline en página del ticket | Cliente sólo puede leer sus eventos públicos sin identidad de personal |
| Objetivos internos | `first_response_due_at`, `resolution_due_at` | Horas corridas por prioridad, vencimientos en bandeja, sin promesas comerciales |
| Seguridad | API / SQL / RLS | Origen + sesión + perfil + cuotas + columnas públicas limitadas |
| Concurrencia y rollback | RPC SQL + PGlite | Bloqueo `FOR UPDATE`, todo o nada con auditoría transaccional |
| Idiomas | `lib/localization/support-ops-copy.ts` | ES, EN, PT, FR con etiquetas de estados, acciones e historial |
| Legacy | `app/api/admin/support/tickets/update/route.ts` | Inactivo cuando nuevo módulo sandbox está habilitado |
| Automatización QA | `scripts/support-operator-db-check.mjs` + workflow | PostgreSQL efímero; no toca proyectos alojados ni usuarios reales |

### Máquina de estados

`open` ↔ `in_progress` → `waiting_user` → respuesta del alumno → `open`;
`open/in_progress/waiting_user` → `resolved` con resumen → `closed`.
Desde `resolved/closed` se puede reabrir a `open`. El alumno también puede cerrar directamente su caso bajo la RPC existente. Un agente no puede cerrar sin resolución previa.

`reply` no funciona mientras el caso esté resuelto/cerrado; primero debe reabrirse. El usuario puede responder a un resuelto por la RPC anterior, que lo vuelve a abrir. Esto conserva compatibilidad sin permitir al usuario editar prioridad o asignaciones.

### Operación y banderas

- `CODEZERO_ENVIRONMENT=sandbox` y `GARCILOGA_SUPPORT_OPERATOR_DESK=1` deben coexistir; de lo contrario la nueva API y vistas devuelven 404.
- La ruta de cierre/reapertura por cliente depende además de `GARCILOGA_SUPPORT_CUSTOMER_STATE=1`; se mantienen ambas banderas OFF en producción.
- Aplicar **sólo en PostgreSQL aislado** los scripts existentes, `garciloga-support-customer-state.DRAFT.sql` y, luego, `garciloga-support-operator-lifecycle.DRAFT.sql`. Estos dos archivos NO están en `supabase/migrations`.
- Las consultas y formularios del nuevo panel sólo funcionan tras instalar la función y columnas en ese entorno aislado. NO ejecutar manualmente la migración en Supabase cloud.
- No hay mensajes enviados por email, webhooks pagados ni integraciones externas. El módulo reutiliza el sistema de notificaciones pendiente, en otro frente de trabajo.
- No se conceden permisos de soporte a gerentes/empleados de empresas clientes. Sólo agentes de plataforma verificados; esto evita acceso transversal indebido.
- Notas internas no se muestran a usuario y no se envían por canales públicos. No colocar credenciales/datos de tarjeta.
- Límite actual de visualización: 50 tickets por página de bandeja, hasta 200 mensajes/eventos y 100 notas por detalle. Agregar paginación antes de la operación a escala.
- Objetivos internos iniciales: baja 48/240 h, normal 24/120 h, alta 8/72 h, urgente 2/24 h (primera respuesta / resolución). Son horas corridas, no SLA contractual. Revisar calendarios hábiles y feriados antes de ofrecer SLA.

## QA y puertas de salida

Pruebas automatizadas de borrador:
`node --test tests/support-operator-lifecycle.test.mjs tests/support-customer-lifecycle.test.mjs`;
`node scripts/support-operator-db-check.mjs`;
`npm run typecheck`;
`npm run build`.
La última SHA exacta y el resultado deben comprobarse en GitHub Actions, sin heredar PASS de un commit previo.

**Pendiente para certificar SUP-01:** QA E2E real de dos usuarios de empresas diferentes y operador activo; probar 403/404 cross-tenant y notas privadas; flujos de crear, responder, reasignar, escalar, resolver, cerrar y reabrir; concurrencia, accesibilidad y 4 idiomas en tres navegadores; migración, reversión y recuperación en Supabase Test; evidencias con SHA, ambiente, resultado y revisor. Correos reales SMTP/Resend, adjuntos seguros, paginación de volumen, reglas de calendario laboral y notificaciones no se declaran resueltos por este frente.

## Rollback

1. Deshabilitar `GARCILOGA_SUPPORT_OPERATOR_DESK` y `GARCILOGA_SUPPORT_CUSTOMER_STATE` en el entorno aislado; las rutas dejan de aceptar acciones.
2. Conservar la base de QA para auditoría; restaurar desde snapshot aislado si es necesario.
3. No eliminar notas/eventos en producción por scripts automáticos ni revertir una migración publicada sin respaldo y aprobación.
4. El retiro del código se realiza por reversión del PR de borrador; ninguna acción debe alterar `main` o producción.

**Estado:** `IMPLEMENTADO_EN_BORRADOR` si se confirma el commit; `QA_PENDIENTE` hasta CI en la SHA y pruebas E2E; `PRODUCCIÓN=OFF`.
