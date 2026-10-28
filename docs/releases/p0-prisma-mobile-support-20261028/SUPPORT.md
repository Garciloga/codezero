# Soporte por módulo y capturas

Se conserva un único sistema: support_tickets, support_ticket_messages, eventos y mutate_support_ticket. Catálogo común de 23 áreas y fallback existente. El formulario mantiene categoría, módulo, asunto, descripción y captura opcional; añade identidad autenticada/plan actual informativos. Fecha/hora las establece el servidor; no se acepta identidad/plan histórica desde el formulario.

La captura admite JPG/PNG/WebP hasta 2 MiB. Sharp valida y decodifica, limita píxeles, rechaza multipágina, rota/redimensiona y recodifica WebP sin metadatos. Bucket privado, registro previo al upload, reconciliación de fallos ambiguos y lectura mediante endpoint autenticado con ownership/operador, perfil activo y no-store. Sin enlaces públicos de Storage.

PR #274 aporta plan histórico y actual en listado/detalle operador. El detalle del cliente reutiliza supportTicketPlanHistory con filtro user_id; usa getUser y RLS. Las capturas/mensajes ajenos nunca se obtienen con el identificador de otro ticket.

Migración nueva extrae únicamente el contrato del trigger p0_ticket_plan_at_creation: snapshot de profiles.plan_name desde el servidor, inmutable ante cambio de plan, dueño o fecha; tickets antiguos permanecen NULL. No se crea tabla nueva ni se ejecuta backfill. Es el plan personal del perfil, tal como #274; no se reinterpreta como entitlement corporativo efectivo.

GARCILOGA_P0_TICKET_HISTORY queda opt-in sandbox hasta instalar SQL aislado y revisar. Si falta snapshot no se inventa el plan antiguo. Estados/respuestas/historial y controles existentes se conservan.

Validaciones pendientes: Auth/Storage reales, transacciones multiconexión, navegador/Android y permisos del despliegue real. Usuarios/datos reales intactos.

## Cierre de código de la continuación

Referencia actual: FINAL-SCOPE.md, CHECKPOINT.md y scope-validation.json. Se conservan los estados externos pendientes (aprobaciones, dispositivos, certificación y publicación) separados del porcentaje de implementación. No se activaron funciones públicas, pagos ni artefactos nuevos.
