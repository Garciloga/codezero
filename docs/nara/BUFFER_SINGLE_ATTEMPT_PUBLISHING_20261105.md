# Nara Copilot · Publicador Buffer de un solo intento (5 nov 2026)

## Objetivo cumplido en código
El backend de Garciloga dispone de un adaptador Buffer capaz de crear una programación de texto en el canal LinkedIn corporativo usando `createPost` / `customScheduled` / `automatic` y una fecha exacta. También puede consultar el post por ID y distinguir **programado** de **realmente enviado**.

La API oficial de Buffer no documenta un token de idempotencia para `createPost`. Por ello se implementa un patrón conservador **at-most-once**: una reserva de intento duradera precede a la petición HTTP; si el resultado es ambiguo, el trabajo se congela para conciliación, sin reintento automático ni duplicación por cron.

## Piezas
- `lib/nara/buffer-publisher.ts`: `scheduleBufferOnce`, `getBufferDelivery` y `preflightBufferDuplicate`, GraphQL oficial por HTTPS, cuenta exacta y datos validados. No reintenta solicitudes.
- `supabase/migrations/20261105140000_nara_buffer_outbox_at_most_once.sql`: tabla privada `nara.buffer_outbound_attempts` (un intento por `job_id`), funciones `nara_buffer_claim_next`, `nara_buffer_record_scheduling`, `nara_buffer_list_delivery_checks`, `nara_buffer_confirm_delivery`.
- `app/api/cron/nara-buffer-publish/route.ts`: acción GET con autenticación `CRON_SECRET` y flags cerrados por defecto; verifica credenciales y destino, reserva en SQL, consulta inventario Buffer y, solo si no hay coincidencias y cobertura Buffer completa, hace **un único intento de programación**. La cobertura Metricool debe haberse confirmado en el corte de ejecutor.
- `app/api/cron/nara-buffer-confirm/route.ts`: consulta a Buffer el estado real del `remote_post_id`; solo cuando Buffer devuelve `sent`, con fecha y contenido/canal/hora coincidentes, crea comprobante inmutable y marca `published`. `scheduled` no genera comprobante.
- Interfaz de Nara distingue «En cola interna», «Programada en Buffer (pendiente de envío)», «Conciliación» y «Publicada».

## Condiciones de seguridad
1. **Sin autorización individual por post:** trabajos internos usan la política autónoma vigente. La autorización es permanente y revocable.
2. **Un solo ejecutor:** ChatGPT permanece como `active_executor='chatgpt'`. No se transfiere al backend ni se activa automáticamente un cron. Para un futuro traspaso, la tabla `marketing_execution_authority` requiere `active_executor='backend'`, `backend_ready=true` y `cutover_verified_until` futuro. No existe endpoint público ni RPC capaz de cambiar este valor.
3. **Conciliación externa previa:** el corte manual y auditado debe comprobar programaciones existentes en Buffer y Metricool, y detener la automatización de ChatGPT antes de permitir el primer envío del backend. No se inventa una API gratuita de Metricool.
4. **Sin reintentos ambiguos:** si falla el HTTP, Buffer devuelve datos incompatibles, el inventario Buffer es parcial, aparece un contenido duplicado o falla el guardado del resultado, queda una reserva única que impide llamar `createPost` otra vez sin conciliación comprobada.
5. **Sin falsas publicaciones:** `PostActionSuccess` con estado `scheduled` solo confirma programación en Buffer. Un recibo de publicación aparece exclusivamente tras lectura remota `sent`.
6. **Un canal y texto:** LinkedIn corporativo por Buffer, solo texto y sin archivos multimedia en esta versión; cuenta permitida exclusivamente en variables del servidor.
7. **Sin gasto:** anuncios y promoción pagada siguen prohibidos. No se ha instalado ningún servicio de IA externo de pago.

## Configuración futura (NO habilitada)
- `GARCILOGA_NARA_QUEUE_ENABLED=1`
- `GARCILOGA_NARA_BUFFER_PUBLISH_ENABLED=1` — habilita **únicamente** la ruta de programar Buffer; no se configura hasta probar traspaso y permisos.
- `GARCILOGA_NARA_BUFFER_CONFIRM_ENABLED=1` — habilita la confirmación de `sent`.
- `GARCILOGA_NARA_BUFFER_API_KEY` — clave personal Buffer guardada en el secret store, NUNCA `NEXT_PUBLIC_`.
- `GARCILOGA_NARA_BUFFER_ORGANIZATION_ID`, `GARCILOGA_NARA_BUFFER_CHANNEL_ID`, `GARCILOGA_NARA_ALLOWED_TARGETS` — identificadores y cuentas verificadas.
- `CRON_SECRET` — secreto privado suficientemente largo, solo servidor.
- No se añadieron tareas de publicación al `vercel.json`; la integración todavía requiere pruebas de sesiones auténticas, credenciales legítimas, inventario y corte sin dos publicadores.

## Pruebas
- Migration `20261105140000` aplicada **solo a `garciloga-qa`** tras verificación SQL previa.
- `BEGIN/ROLLBACK` en QA: el ejecutor `chatgpt` no permite reclamar; el corte simulado en transacción permite reservar exactamente una vez; otro reclamo no duplica; resultado `accepted_scheduled` no produce recibo; solo `sent` con ID confirmado genera comprobante; resultado ambiguo `reconcile` no puede reenviarse.
- `tests/nara-buffer-publisher.test.mjs` comprueba GraphQL, respuesta remota, estados, inventario, duplicados, seguridad de fecha/cuenta, idempotencia at-most-once y rutas protegidas (HTTP mock, **sin crear publicaciones reales**).
- QA tras `ROLLBACK`: ningún intento, trabajo, recibo o política de prueba persiste.

## Referencias oficiales
- https://developers.buffer.com/examples/create-scheduled-post.html
- https://developers.buffer.com/guides/posts-and-scheduling.html
- https://developers.buffer.com/reference.html

**Estado:** código listo para compilar/validar; publicado en PR #591 de borrador, sin fusionar ni desplegar a producción. No se afirma envío efectivo a LinkedIn hasta probar el proveedor y finalizar traspaso.
