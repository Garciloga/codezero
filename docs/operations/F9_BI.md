# F9 · Analítica y Business Intelligence

Estado: **desplegable en modo demostración; el modo con datos reales queda listo para activarse en cuanto exista el llenado de datos**. Pruebas E2E/QA al final (propietario).

Origen: `workstream/business-intelligence` (`f782e02`, 86 commits, solo archivos nuevos).

## Qué incluye

- `/bi/[organizationId]`: tablero ejecutivo para **owners/admins activos** de la organización (cualquier otro usuario recibe 404). Muestra KPI de uso, clientes, personal, soporte e ingresos; adopción diaria; comparación contra la ventana anterior de igual duración; tendencia interactiva con tabla accesible; calidad y cobertura de los datos.
- `/api/bi/[organizationId]/export`: CSV/XLSX de resumen, tendencia y detalle, con unidades explícitas (los ingresos se exportan en centavos) y protección contra inyección de fórmulas.
- Enlace "Tablero ejecutivo (BI)" en la sección de equipo, visible solo para owner/admin.
- Reglas de datos: nunca se rellenan huecos con ceros, los snapshots solo se comparan si coinciden con el cierre de cada ventana y la paginación verifica conteos exactos para no truncar en silencio.

## Modos

| Modo | Cómo | Datos |
|---|---|---|
| Demostración (por defecto) | `/bi/<org>` | Cifras simuladas y deterministas, marcadas como **SIMULADO** en pantalla y en las exportaciones |
| Real | `/bi/<org>?mode=live` + `GARCILOGA_BI_APPROVED_VIEW=1` | Vista `organization_bi_daily_v1` con la RLS del propio usuario |

Sin `GARCILOGA_BI_APPROVED_VIEW=1`, el modo real responde con un aviso y **no** sustituye los datos por cifras simuladas. Los segmentos (cohortes) en modo real requieren además una aprobación por organización (`lib/business-intelligence/privacy.mjs`). La v1 solo admite el segmento `overall`.

## Migración

`supabase/migrations/20261021100000_bi_read_model_v1.sql`, generada a partir de `docs/business-intelligence/schema-review.sql`. Es idempotente y requiere PostgreSQL 15+.
- Tabla `bi_daily_metrics_v1`, con RLS forzada: solo owners/admins activos de una organización activa leen sus filas. `authenticated` solo tiene `SELECT` y nadie del lado cliente puede escribir.
- Vista `organization_bi_daily_v1` con `security_invoker`.
- Verificada con PostgreSQL embebido en `tests/business-intelligence-migration-pg.test.mjs`: aplicarla dos veces, CHECK de segmento y métrica, aislamiento entre organizaciones, un miembro sin rol de admin no ve nada y `anon` queda denegado.

## Pendiente para el modo real (decisión + desarrollo)

**Nadie llena todavía `bi_daily_metrics_v1`.** Falta un job de actualización diaria (función de servidor o cron) que escriba un valor total por organización, día y métrica. Hay que acordar la fuente y la definición de cada métrica:

| Métrica | Tipo | Fuente a definir |
|---|---|---|
| `registered_users` | snapshot | p. ej. membresías activas de la organización |
| `daily_active_users` | snapshot | p. ej. usuarios con progreso o actividad ese día |
| `activity_events` | flujo | eventos de aprendizaje del día |
| `active_customers` | snapshot | CRM (F3) |
| `active_employees` | snapshot | RR. HH. (F2) |
| `tickets_created` / `tickets_resolved` | flujo | soporte (F5); hoy los tickets son por usuario, no por organización |
| `revenue_cents` / `paid_subscriptions` | flujo / snapshot | Billing (F4); BI no calcula impuestos ni prorrateos |

Regla del contrato: si la fuente no tiene el dato de un día, no se escribe la fila; no se inventan ceros.

## Pasos de despliegue

1. Desplegar el código: el tablero funciona en modo demostración sin ninguna migración.
2. Aplicar la migración en `garciloga-qa`, construir el job de llenado y validarlo contra las fuentes.
3. Activar `GARCILOGA_BI_APPROVED_VIEW=1` en Preview y revisar el modo real; después, producción con aprobación.

## Checklist de QA (para el final)

- Owner/admin de A ve el tablero de A; un miembro, un usuario ajeno o un owner de B reciben 404.
- La demostración muestra la etiqueta SIMULADO en pantalla y en CSV/XLSX.
- Con el modo real sin aprobar aparece el aviso y no hay cifras.
- Las exportaciones abren en Excel, con unidades correctas, sin fórmulas ejecutables y con el rango de fechas correcto.
- La tendencia y la tabla se pueden usar con teclado; vista móvil a 320/360/390/412 px.

## Correcciones hechas al integrar

- `tests/business-intelligence-comparison-ui.test.mjs`: la aserción buscaba un patrón anterior a una refactorización del cálculo de variaciones.
- `tests/business-intelligence-export-load.test.mjs`: al fixture le faltaba `measures`, que el exportador necesita para etiquetar las unidades.
- Traducciones EN/PT/FR del tablero.

Resultado en la rama de entrega: `npm test` 927/927, typecheck y Next build PASS.
