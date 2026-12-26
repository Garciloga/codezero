# Nara V14 — actualización prioritaria de fuentes

## Alcance
Modificación de la función pura de planificación `lib/nara/site-sync-plan.mjs`, dentro del PR experimental #885. No modifica rutas, autenticación, almacenamiento, contenido indexado, flags, ni cron. El cron existente selecciona hasta cinco URLs y el servicio admite hasta cinco. La función conserva su límite de planificación histórico para otros llamadores y sus pruebas existentes. Toda URL debe pasar el filtro existente `siteUrl` y estar presente en el sitemap descubierto.

- Solicitud temporal de revisión prioritaria para las cuatro guías discrepantes del informe V12/V13. Hasta dos plazas prioritarias por lote de cinco, desde 2026-11-28T00:00:00Z hasta 2026-12-06T00:00:00Z. Una revisión exitosa posterior a la fecha de solicitud retira la prioridad, no certifica la coincidencia documental. Después de la expiración se usa planificación ordinaria; revisar o renovar la solicitud si el PR se publica después.
- En un conjunto mixto sin prioridades, hasta dos URLs nuevas y al menos tres previamente indexadas en un lote de cinco cuando hay suficientes de ambas. Durante la prioridad, se reserva al menos una plaza de revisión ordinaria si hay fuentes conocidas disponibles. La rotación horaria de URLs nuevas y de la bolsa de fuentes antiguas evita dedicar todas las plazas a las mismas URLs fallidas. Se conserva una plaza para la más antigua.
- No se escribe un timestamp de revisión manualmente. Solo el rastreador existente puede actualizarlo con el contenido realmente recuperado.
- No sustituye la revisión de coincidencia exacta FAQ ni verifica en vivo las cuatro URLs. Ocho discrepancias siguen bloqueadas en las vistas previas V12/V13.

## Evidencia y reproducción
Revisión de solo lectura previa: 384/392 FAQ coincidentes; las cuatro páginas de la cola mantenían revisiones del 22 de noviembre UTC en V13. No se hizo una consulta nueva a Supabase en V14. Se reprodujeron ocho casos de lógica de selección con una función de URL simulada en JavaScript (el entorno no ofrecía URL de Node). Resultado 8/8, incluido un escenario simulado de dos lotes exitosos que cubre las cuatro prioridades, expiración, mezcla, duplicados y rotación. Se creó una suite Node que importa el filtro real y el planificador real; esta suite todavía no se ha ejecutado. El contrato de lote 5/5 y las barreras del cron fueron inspeccionados. No se afirma ejecución de CI, compilación, rastreo o despliegue.

`node --test tests/nara-site-sync-priority-v14.test.mjs tests/nara-site-learn-schedule.test.mjs tests/nara-native-learning-v2.test.mjs`

## Pendiente antes de liberar
Ejecutar Node/CI y revisar la vigencia de la solicitud prioritaria al preparar la versión. Tras una autorización separada de despliegue, verificar logs de sincronización e índice real; repetir la comparación de los 392 pares FAQ con evidencia de fuente actualizada. Mantener bloqueos donde no coincidan. No aumentar artificialmente la cobertura ni utilizar texto del repositorio como prueba de publicación. La cobertura experimental V13 permanece en 51/1000; V14 cambia el planificador, no el motor de respuestas ni los pesos neuronales.

## Preparación de publicación V72
El candidato de planificación V14 queda aislado en `scripts/lib/nara-site-sync-plan-v14.mjs`; la prueba V14 importa ese candidato. Se conserva el planificador activo de main sin cambios. El candidato no se activa en producción.
