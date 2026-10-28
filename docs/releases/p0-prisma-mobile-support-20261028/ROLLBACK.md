# Rollback sin pérdida de historial

No hubo despliegue ni instalación remota; rollback inmediato del candidato es volver al commit/base previo en otra rama de revisión. No modificar main, detroid ni ramas fuente, ni revertir PR de otros frentes.

Si se prueba en sandbox aislado: desactivar CODEZERO_DETROID, CODEZERO_DETROID_EXPERIENCE, CODEZERO_DETROID_LABORATORY y GARCILOGA_P0_TICKET_HISTORY. Desactivar también flags P0 comerciales/puesto según el snapshot de entorno anterior. No activar pagos ni sustituir variables de producción.

Los registros académicos y de soporte se preservan; no DROP CASCADE ni borrar datos al revertir aplicación. Para retirar únicamente el nuevo trigger en una base de pruebas autorizada:

    begin;
    drop trigger if exists p0_ticket_plan_at_creation on public.support_tickets;
    drop function if exists public.p0_capture_ticket_plan_at_creation();
    commit;

Conservar plan_at_creation y sus valores. Para volver a activar la inmutabilidad reinstalar el SQL canónico después de revisión. El laboratorio permanece inaccesible por flag; conservar tablas/grants/eventos para no perder auditoría. Restituir esquema sólo desde snapshot de la base aislada, no ejecutar rollback genérico destructivo sobre clientes.

La cuarentena del APK debug NO debe revertirse para habilitar descargas. Se necesita un artefacto release firmado/verificado y aprobación nueva. Google Play/iOS permanecen Próximamente.

## Actualización de la continuación

Para retirar sólo esta continuación: mantener CODEZERO_DETROID_ACADEMY ausente/0; no compilar el flag Prisma de preview nativo. No hay migraciones nuevas ni datos que borrar. El APK histórico permanece en cuarentena.
