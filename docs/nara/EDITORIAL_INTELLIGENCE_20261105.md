# Nara Copilot · Inteligencia editorial bilingüe (2026-11-05)

## Objetivo
Nara elige temas, escribe propuestas originales en español e inglés y aprende de señales orgánicas verificables **sin requerir aprobación individual**. El propietario conserva control de la política; ninguna publicación externa debe activarse sin reconciliar la programación real.

## Código añadido
- `lib/nara/editorial-intelligence.ts`: motor determinista gratuito para cuatro líneas editoriales (decisiones y consecuencias, desarrollo de equipos, crecimiento profesional, talento). Las piezas contienen preguntas abiertas y CTA a `https://garciloga.com` sin promesas de funcionalidades desplegadas ni cifras inventadas.
- `lib/nara/buffer-performance.ts`: consulta de **solo lectura** a la API GraphQL de Buffer de publicaciones enviadas y métricas `impressions`, `reactions`, `comments`, `shares`, `reposts`. Solicitudes HTTPS autenticadas desde el servidor. Máximo 2 páginas de 50 publicaciones y tiempo de espera de 8 segundos por consulta.
- `supabase/migrations/20261105133000_nara_marketing_metric_samples.sql`: tabla privada de muestras de métricas de proveedor, inmutable, con RLS y sin permisos a `anon` o `authenticated`. RPC de lectura limitada al propietario bajo `service_role`. **No se proporciona una ruta de ingesta de métricas desde el navegador**.
- `app/api/admin/nara-editorial/route.ts`: GET autenticado para propietario, con rate limit; usa historial de la cola y muestras verificadas en el servidor; puede consultar Buffer si el conector del backend tiene credenciales y está habilitado.
- `app/components/nara-editorial-ideas.tsx`: visualización de hasta tres ideas y explicación de por qué se escogió el tema, señalando cuándo no hay métricas suficientes y cuándo falta multimedia o reconciliación externa.

## Ranking responsable
Solo se considera muestra de rendimiento cuando:
- Existe una fecha de actualización válida, de hasta 30 días, no futura.
- Hay al menos 100 impresiones de una publicación, contador de interacciones válido y sin cifras negativas.
- La publicación de Buffer coincide **exactamente** con texto generado por las plantillas de Nara para el canal e idioma. Otros contenidos no se etiquetan artificialmente con temas de Nara.
- Los resultados de LinkedIn no se comparan como si fueran equivalentes a métricas de Facebook, Instagram o TikTok.
- Si no hay datos verificables, se realiza una rotación equilibrada de temas. **No se afirma que haya optimización basada en datos inexistentes**.

## Formatos y seguridad
- LinkedIn y Facebook: borradores textuales elegibles, siempre sujetos a permisos/cupos/conciliación.
- Instagram y TikTok: **guiones**, no imágenes ni videos. No se pueden tratar como publicaciones multimedia terminadas.
- `externalCoverageComplete:false`, `autonomousDispatchAllowed:false` y `published:false` están presentes por diseño.
- El autopiloto existente de ChatGPT sigue siendo el **único publicador**. El código recién añadido no manda publicaciones, no modifica cuentas, no paga anuncios y no activa un segundo motor.

## Configuración
Sin costo adicional por el motor editorial determinista. La lectura remota requiere variables privadas del servidor:
- `GARCILOGA_NARA_QUEUE_ENABLED=1`: habilita el panel de Nara solo donde haya migraciones y autenticación verificadas.
- `GARCILOGA_NARA_BUFFER_PERFORMANCE_ENABLED=1`: habilita **únicamente lectura de métricas**.
- `GARCILOGA_NARA_BUFFER_API_KEY`: clave personal de Buffer, solo en servidor.
- `GARCILOGA_NARA_BUFFER_ORGANIZATION_ID`, `GARCILOGA_NARA_BUFFER_CHANNEL_ID`, `GARCILOGA_NARA_ALLOWED_TARGETS`: mismos identificadores de cuenta verificados.
- Los valores anteriores **no están habilitados en producción** y no se han incorporado secretos al repositorio.

## Preparación de sincronización automática de métricas
- `supabase/migrations/20261105134500_nara_buffer_metrics_ingest.sql` agrega una RPC de servidor para registrar muestras verificadas de Buffer de forma idempotente. Si cambia una métrica al día siguiente, conserva una nueva observación histórica; la consulta editorial utiliza solo el dato más reciente por publicación, no suma sus snapshots anteriores.
- `app/api/cron/nara-buffer-metrics/route.ts` es una ruta exclusiva del servidor, protegida con un secreto `CRON_SECRET`, comparación segura y tres banderas de configuración. La ruta **solo consulta Buffer y guarda métricas**; no puede enviar, cancelar o programar publicaciones.
- Un futuro cron de Vercel puede llamar la ruta, pero **no se ha activado programación automática de ese cron ni se han configurado claves de proveedor en producción**. Evitar cualquier consumo adicional no evaluado.
- Las muestras se atribuyen a un tema únicamente cuando el texto publicado coincide con una plantilla conocida de Nara; contenido no reconocido no se presenta como aprendido por ella.
- Configuración complementaria: `GARCILOGA_NARA_BUFFER_METRICS_INGEST_ENABLED=1`, `CRON_SECRET` de 32 caracteres o más (secreto de servidor). Ambas condiciones fallan cerradas por defecto.

## QA
- Migración aplicada solamente en `garciloga-qa` tras preflight `BEGIN/ROLLBACK`; una transacción posterior verificó inserción, lectura del propietario y bloqueo de modificaciones. Tras `ROLLBACK`, el entorno vuelve a cero muestras.
- Readback: `metric_samples=0`, `publication_jobs=0`, `publication_receipts=0`, `audit_events=0`, `saved_autonomy_policies=0`, `active_publisher='chatgpt'`.
- RLS habilitado; `anon/authenticated` carecen de lectura directa y de acceso a la RPC de métricas; `service_role` conserva únicamente el acceso de servidor previsto.
- Nuevas pruebas de Node: `tests/nara-editorial-intelligence.test.mjs` y `tests/nara-buffer-performance.test.mjs`; se incluyen en `test:nara:publishing` y en `prebuild`.

## Limitaciones pendientes
1. Las métricas reales de Buffer solo pueden consultarse desde Garciloga cuando se configure una clave válida en el secret store. El conector de Buffer de ChatGPT **no** otorga esa credencial a Vercel.
2. Metricool requiere la conexión ya autorizada de ChatGPT o un plan de API compatible; no se ha implementado acceso gratuito inexistente.
3. La ingesta protegida ya está desarrollada en código, pero su cron no está programado ni se han configurado credenciales en producción. **No afirmamos que ya esté aprendiendo de datos persistidos**.
4. No hay cron de publicación externo, arte multimedia final ni envío real desde Garciloga. Faltan pruebas de sesiones autenticadas de propietario/no propietario.
5. La rama del PR #591 permanece separada de producción. Ninguna función se ha fusionado ni desplegado a clientes.

## Documentación de proveedor
- https://developers.buffer.com/examples/get-posts-with-metrics.html
- https://developers.buffer.com/guides/post-metrics
