# Nara Copilot — Acta de certificación funcional de Fase 5

**Fecha de inspección:** 6 de noviembre de 2026, aproximadamente 03:09–03:12 (America/Mexico_City).  
**Alcance:** modo de observación editorial de Fase 5, límites de seguridad y precondiciones de traspaso a Fase 6.  
**Resultado:** **CONFORMIDAD LIMITADA DEL MODO SOMBRA; CERTIFICACIÓN FUNCIONAL INTEGRAL PENDIENTE.**  
**Regla de salida:** no activar publicador del backend ni transferir control hasta resolver los bloqueos y verificaciones externas.  
**Matriz de evidencias:** **12 verificaciones favorables / 18 controles (67 %); 2 bloqueados y 4 no verificados**. Este cociente es cobertura del checklist, **no** probabilidad de éxito ni permiso de publicación.

## Trazabilidad técnica

- GitHub: PR #616 fusionado; commit de producción `4470cbdf7c7e94e8ece7831fc9fba7d0c378913b`.
- Vercel `codezero`: despliegue de producción `dpl_B427ZXHscz4X6evHKxMrZwQvJxVU`, **READY**, alias `garciloga.com` y `www.garciloga.com`; errores de ejecución Nara: ninguno detectado en la ventana de inspección. La falta de logs **no** prueba que se haya ejecutado la UI autenticada.
- El prebuild contiene `test:nara:publishing`, que contiene `tests/nara-phase5-shadow-readiness.test.mjs` (6 casos), y el build Next.js/TypeScript terminó correctamente.
- No se aplicaron escrituras sobre Base de Datos, Buffer, Metricool, Vercel Environment o automatizaciones durante esta inspección.

## Matriz de certificación

| ID | Control | Resultado | Evidencia / límite |
|---|---|---|---|
| F5-01 | Deploy de producción y aliases | **Aprobado** | Vercel READY para commit fusionado; dominio asociado |
| F5-02 | Prebuild, suite de contratos y TypeScript | **Aprobado** | Vercel READY; test de Fase 5 incluido en prebuild |
| F5-03 | Contrato API de lectura propietaria | **Aprobado estático** | `GET` con `getUser`, `requireOwner`, `consumeRateLimit`, `no-store`, sin `POST` |
| F5-04 | Protección de tabla/RPC de recibos | **Aprobado** | RLS activo; anon/authenticated sin SELECT, INSERT ni EXECUTE; service_role puede registrar |
| F5-05 | RPC propietario y actor inválido | **Aprobado** | RPC reales devolvieron 3 trabajos, 9 posts externos deduplicados, 0 recibos; actor falso rechazado con `owner_required` |
| F5-06 | Variables de activación seguras | **Aprobado** | Queue, Plan, Draft y Buffer-read = 1; Buffer-publish, Autonomous-scheduling y Editorial-autoschedule = 0 |
| F5-07 | Política de gasto pagado cero | **Aprobado** | `paid_spend_allowed=false`, 2 publicaciones/día máximo según política almacenada |
| F5-08 | Exclusividad del ejecutor | **Aprobado estado interno** | `active_executor=chatgpt`, `backend_ready=false`, sin evidencia de corte |
| F5-09 | Cola sin efectos de envío | **Aprobado** | 3 borradores, 0 `scheduled/dispatching/external_scheduled`, 0 intentos, 0 `published` internos |
| F5-10 | Lectura del conector de Buffer | **Aprobado alcance conector** | LinkedIn Garciloga: 3 posts (2 sent, 1 scheduled), paginación completa, canal no desconectado |
| F5-11 | Lectura del conector de Metricool | **Aprobado alcance conector** | Marca 7325810: 6 posts en ventana (2 PUBLISHED, 4 PENDING), no es inventario histórico completo |
| F5-12 | Automatizaciones originales | **Aprobado** | Autopiloto semanal y vigilancia diaria de ChatGPT siguen habilitados, sin modificarlos |
| F5-13 | Prueba de ejecución real del cron | **Bloqueado** | 0 recibos de endpoint. Sin prueba de origen automático Vercel; cron semanal siguiente lunes 9/11 07:15 CDMX |
| F5-14 | Frescura de observaciones de conciliación | **Bloqueado** | 16 filas / 9 posts únicos; última observación 06/11 00:41 CDMX, **148 min** de antigüedad a las 03:09; límite de lectura reciente 15 min |
| F5-15 | Buffer directo desde backend Garciloga | **No verificado** | Flag de lectura activo, pero no se ejecutó GET owner autenticado de preflight; acceso de conector ChatGPT no prueba credencial independiente |
| F5-16 | Metricool directo desde backend Garciloga | **No verificado** | Sin cobertura directa certificada por el backend; conector ChatGPT es distinto |
| F5-17 | Recorridos autenticados multirol en UI | **No verificado** | No se obtuvo prueba de sesión owner en `/admin/nara-publications`, ni denegación en sesiones de admin/empleado/otro tenant |
| F5-18 | Cobertura total y no duplicación de publicaciones | **No verificado** | En la muestra almacenada, 0 colisiones de fecha a ±30 min con tres borradores; datos antiguos y cobertura externa parcial impiden declarar ausencia global |

### Instantánea externa del 6/11 (mediante conectores de ChatGPT)

- **Buffer:** LinkedIn corporativo; 2 publicaciones `sent` del 4/11 y 1 `scheduled` para el 6/11 a las 14:35 CDMX.
- **Metricool:** Facebook del 5/11 10:30 e Instagram del 5/11 17:45 en `PUBLISHED`; Facebook 7, 10 y 12/11 y TikTok 6/11 18:00 aún `PENDING`.
- **BD Garciloga:** 3 borradores para LinkedIn (9/11 12:00), Facebook (11/11 12:00), TikTok (13/11 12:00), todos CDMX; 0 intentos de envío; registros de observación almacenados 148 min antes de la consulta. Los 9 ID únicos del conjunto registrado corresponden a los 9 posts examinados en los conectores; esto no demuestra inventario completo de ambos proveedores.

## Evaluación y criterio de liberación

1. **Modo sombra / solo lectura:** verificaciones de seguridad y despliegue favorables; es admisible conservarlo en producción con todas las capacidades de programación/publicación deshabilitadas.
2. **Autonomía completa / Fase 6:** **NO CERTIFICADA. Prohibido encender la publicación autónoma**. No existe constancia del cron automático ni cobertura directa completa de proveedores.
3. **Siguiente control no delegable:** tras el cron del 9/11, corroborar logs de Vercel y recibo SQL con procedencia auténtica; realizar GET autenticado del owner y las sesiones negativas de otros roles, actualizar observaciones usando datos reales sin inventar comprobantes y contrastar inventarios completos y recientes de Buffer y Metricool.
4. **No confundir build READY con QA funcional E2E.** Las E2E generales pueden mantenerse en backlog sin bloquear el despliegue de cambios de solo lectura. Las pruebas de seguridad, exclusividad, idempotencia y proveedor para habilitar un segundo publicador **sí** son obligatorias.

**Conclusión:** desarrollo Fase 5 desplegado, seguridad del modo sombra confirmada en los controles inspeccionados; **certificación integral y autorización de traspaso aún pendientes**.
