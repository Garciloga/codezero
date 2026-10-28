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

## Rollback del cierre de alcance

Primero deshabilitar CODEZERO_DETROID_LABORATORY_WRITE y mantener capítulos nuevos pendientes; después revertir el commit de código de scope-validation.json con el procedimiento de revisión habitual, sin resetear trabajo ajeno. La desactivación no borra decisiones, tickets, entregas ni auditoría.

Si se hubiera instalado la migración aditiva en una base aislada y fuera necesario retirar sus funciones, con revisión DBA: quitar el trigger detroid_stamp_chapter_rubric de learning_evidence_history; quitar public.submit_detroid_chapter_evidence(uuid,text,bigint,uuid,text,text,text), codezero_private.detroid_stamp_chapter_rubric() y codezero_private.lock_detroid_chapter_rubric(text,integer). Desactivar las actividades detroid-ch02..24-evidence-v2 y revocar aprobaciones nuevas; conservar registro de bindings, learning_activity_catalog, source links y evidencia académica mientras existan referencias. No usar CASCADE ni borrar historial. Antes de retirar lectura de un capítulo publicado, acordar recuperación/exportación de intentos históricos con los responsables.

No se ha aplicado ni ensayado rollback remoto; esta es la secuencia preparada para revisión, no una autorización para ejecutarla en producción.
