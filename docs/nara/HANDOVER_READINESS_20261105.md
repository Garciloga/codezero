# Nara · Diagnóstico seguro de preparación para traspaso (5 noviembre 2026)

## Alcance de esta iteración

Se desarrolló un diagnóstico de **solo lectura** que informa al propietario sobre la capacidad real de transferir la publicación orgánica desde el autopiloto de ChatGPT al backend de Garciloga, sin confundir una conexión de ChatGPT con credenciales accesibles por Vercel.

### Desarrollo

- `lib/nara/handover-readiness.ts`: calcula un diagnóstico desde la autoridad de ejecución y un snapshot de Buffer, considerando validez temporal, paginación, frescura y limitaciones de conectores. **Siempre devuelve `canAutomaticallyRenewHandover:false` y `publishingAllowedByThisDiagnostic:false`**, pues todavía no hay evidencia verificable de Metricool ni del estado de la automatización desde el servidor.
- `app/api/admin/nara-handover-readiness/route.ts`: endpoint GET autenticado, exclusivo del propietario, con limitación de consultas. Lee el estado de transferencia mediante RPC protegido. Si existe una clave de Buffer configurada exclusivamente en servidor y el canal está autorizado, consulta inventario de seis estados (draft, needs_approval, scheduled, sending, sent, error), con límite de cinco páginas de hasta 50 publicaciones; cualquier página adicional o dato inválido deja el resultado incompleto. Las respuestas de error nunca se traducen en «todo despejado». No existen escrituras ni acciones de publicar en esta ruta.
- `app/components/nara-handover-diagnostics.tsx`: presenta publicador vigente, validez de constancia, estado de Buffer y bloqueos específicos de Metricool y ChatGPT.
- `app/components/nara-publications-desk.tsx`: integra el diagnóstico en el Centro de Publicaciones del propietario.
- `lib/nara/buffer-full-inventory.ts`: lectura completa de estados del canal autorizado, paginación estricta, datos validados por ID de cuenta, sin mutaciones GraphQL. `complete:true` solo al agotar páginas, y nunca equivale a cobertura de Metricool.
- `tests/nara-buffer-full-inventory.test.mjs`: verifica los seis estados, respuestas malformadas, canal equivocado, duplicados y límite de cinco páginas.
- `tests/nara-handover-readiness.test.mjs`: casos de cobertura parcial, caducada o futura; dependencia externa sin confirmar; constancia aparentemente vigente que no autoriza publicar; revisión estática de autenticación, rate limit, ausencia de endpoints de escritura.
- `package.json`: la suite está incluida en `test:nara:publishing`, ejecutada por `prebuild`.

### QA de accesos en Supabase

Proyecto **`garciloga-qa`** solamente. Dentro de `BEGIN/ROLLBACK` se comprobó:
- `authenticated` no tiene permiso para ejecutar `public.nara_queue_owner_handover_status(uuid)` y la invocación bajo ese rol fue denegada.
- `anon` no tiene permiso para ejecutar `public.nara_buffer_claim_next(timestamptz)` y la invocación bajo ese rol fue denegada.
- `authenticated` no puede leer directamente la tabla `nara.marketing_handover_evidence`.
- `service_role` mantiene permiso de lectura mediante la función protegida.

Estas verificaciones prueban permisos SQL; **no son equivalentes a pruebas autenticadas de navegador con sesiones reales de empresas y roles**, que siguen pendientes.

### Limitación de renovación autónoma

La renovación totalmente autónoma requiere obtener, desde un entorno de confianza del backend, evidencia actual de los tres elementos:

1. Inventario completo y reciente de Buffer para la cuenta autorizada.
2. Inventario y cuentas de Metricool durante la misma ventana, sin superar las cuotas.
3. Estado confirmado de desactivación del publicador anterior en ChatGPT.

Por ahora solamente Buffer ofrece una vía directa al backend sin añadir el plan de API de Metricool. Las conexiones de Buffer y Metricool a ChatGPT no suministran sus secretos automáticamente al servidor de Garciloga. **No se implementó ni fingió una renovación automática** y no se habilitó un segundo publicador. Cualquier intento de activar el motor propio sin los tres requisitos debe permanecer bloqueado.

El autopiloto de ChatGPT puede seguir publicando orgánicamente con su autonomía actual; Nara no pide al propietario aprobar cada contenido.

### Seguridad y producción

- `GARCILOGA_NARA_QUEUE_ENABLED` y `GARCILOGA_NARA_BUFFER_READ_ENABLED` se mantienen apagadas por defecto en el nuevo código.
- No se configuraron claves API, credenciales privadas, cron de envío, cambio de ejecutor, gastos ni migraciones de producción.
- El PR #591 sigue en borrador. Cualquier `READY` de Vercel acredita la compilación del commit de vista previa, **no** pruebas autenticadas completas ni publicaciones reales.
