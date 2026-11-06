# Nara · Puente de estados de Buffer y Metricool desde ChatGPT
**Fecha:** 5 de noviembre de 2026

## Para qué existe
Los conectores de Buffer y Metricool utilizados por el autopiloto de ChatGPT no transfieren sus credenciales al backend de Garciloga. En particular, la API REST pública de Metricool no forma parte de los planes gratuitos. Para evitar una compra adicional, el nuevo puente permite **guardar observaciones de los conectores ya conectados a ChatGPT**, cuando un proceso autorizado pueda comunicarlas mediante la conexión Supabase del propietario.

**Esto no es una conexión directa de Metricool con Vercel**, ni certifica de forma independiente los datos que ChatGPT leyó; se trata de observaciones de origen identificado.

## Código
- `supabase/migrations/20261105150000_nara_connector_observation_bridge.sql`: tabla privada `nara.connector_observations`, con RLS y registros inmutables, deduplicados por proveedor, cuenta, post y fecha.
- `public.nara_record_connector_observations(p_actor,p_source_run_id,p_observations)`: ingesta de servicio, máximo 60 observaciones por ejecución, cuentas canónicas, estados originales, fecha observada fresca (últimos 30 días) y referencia de fuente. Excluye `anon` y `authenticated`; solo puede utilizarse mediante el rol autorizado del servidor/conector.
- `public.nara_connector_owner_latest(p_actor,p_limit)`: consulta protegida del propietario que devuelve la última observación de cada post, sin declarar publicaciones como comprobadas.
- `GET /api/admin/nara-connector-observations`: endpoint de solo lectura con autenticación de propietario, límites y `Cache-Control: private, no-store`; respuesta `providerVerified:false`, `publishedReceipts:false` y `automaticHandoverAuthorized:false`.
- `app/components/nara-connector-observations.tsx`: muestra las observaciones en el Centro Editorial separadas de los recibos verificados de Buffer.

## Contrato de ingesta para el proceso autorizado
El cuerpo `p_observations` es un arreglo JSON de objetos:
```json
[
  {
    "provider": "metricool",
    "channel": "instagram",
    "accountIdentity": "instagram:garciloga",
    "externalId": "ID_VERIFICADO_DEL_PROVEEDOR",
    "remoteStatus": "PENDING",
    "text": "Texto realmente leído del post",
    "observedAt": "2026-11-05T14:00:00Z",
    "dueAt": "2026-11-06T17:00:00Z",
    "sourceReference": "metricool-brand-7325810-read-20261105"
  }
]
```
El proceso también debe suministrar un `p_actor` de un propietario activo y un `p_source_run_id` estable. Solo se permite escribir a través del conector con permisos de servidor; **nunca desde navegador o cliente público**.

## Garantías y lo que NO hace
- Los campos `SENT` y `PUBLISHED` se conservan como etiquetas informadas, sin generar `publication_receipts` y sin cambiar ningún trabajo a `published`.
- No existe ninguna función del puente que cambie `active_executor`, cree o reclame un trabajo de Buffer, pause automatizaciones o emita una constancia de traspaso.
- Un post repetido, sin cambios en su fecha de observación, se inserta una sola vez. Una observación nueva se agrega al historial de forma inmutable.
- Un error o ausencia de datos no significa inventario sin duplicados; la conciliación entre proveedores sigue siendo un bloqueo para la transferencia del backend.
- El puente no tiene llamadas externas, no precisa la API de pago de Metricool y no modifica la agenda actual.

## QA
- Aplicada la **migración Nara #21 solamente en `garciloga-qa`**. Una prueba `BEGIN/ROLLBACK` insertó 1 observación `PENDING` de prueba, verificó que la segunda ejecución insertara 0, el propietario leyera 1, el trigger rechazara cambios y no se crearan comprobantes, intentos de envío o certificados. Sin datos persistentes tras la prueba.
- `tests/nara-connector-observation-bridge.test.mjs` se añadió al `prebuild`. Falta verificar compilación completa del HEAD actual.
- **Sin datos reales sincronizados todavía.** La automatización de ChatGPT no ha sido cambiada para escribir en el puente. Antes de utilizarlo en producción hay que verificar que el proceso programado puede llamar al conector Supabase apropiado con permisos específicos y sin introducir secretos en el prompt. No afirmar lo contrario.

**Estado:** infraestructura de sincronización desarrollada, activación pendiente. PR #591 sigue en borrador, sin cambios en producción.

## Comprobación de interoperabilidad con datos reales
El 5/11/2026 a las 21:06 UTC, una consulta autorizada a `Metricool.getScheduledPosts` de la marca `7325810` devolvió seis publicaciones: **cinco `PENDING` y una `PUBLISHED`**, en Facebook, Instagram y TikTok. En esta conversación se transformaron esas seis respuestas al contrato de `nara_record_connector_observations` y se ejecutó la ingesta en **garciloga-qa** dentro de `BEGIN/ROLLBACK`. La lectura `nara_connector_owner_latest` devolvió los seis estados con origen `chatgpt_connector_attested`. La transacción se revirtió: **no dejó ninguna fila persistida** y no publicó ni cambió nada en las redes.

Esto comprueba la compatibilidad concreta del puente entre las herramientas conectadas y la base de datos de QA. **No comprueba que la automatización programada pueda llamar Supabase por sí sola** ni que el backend pueda consultar Metricool directamente. Esas integraciones siguen pendientes antes de activar el flujo real.
