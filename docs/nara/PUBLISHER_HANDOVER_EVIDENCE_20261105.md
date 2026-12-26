# Nara · Transferencia auditada del publicador (5 de noviembre de 2026)

## Problema y solución
El nuevo backend de Garciloga **no puede comenzar a publicar en Buffer** simplemente cambiando `active_executor` de `chatgpt` a `backend`. La migración `20261105143000_nara_verified_handover_evidence.sql` exige una constancia de traspaso inmutable, reciente y específica para la cuenta y semana que se pretende publicar.

La constancia es una **atestación operativa**, no una verificación independiente del estado de ChatGPT, Buffer o Metricool. Solo se debe generar tras consultar realmente los conectores y comprobar que la automatización anterior quedó detenida. No existe endpoint público de activación del ejecutor.

## Comprobaciones previas al traspaso
1. Confirmar que la tarea de ChatGPT `Autopiloto marketing Garciloga` (`6aebd8374f4c8191a1a8a5a1ec79bc7f`) está deshabilitada y registrar la hora de la verificación.
2. Consultar Buffer, organización `6aebe46b95256ef5ab1d9eba`, canal LinkedIn `6aebe4a5e29c69a17167edfc`; agotar paginación, comprobar programadas/enviadas y conservar una referencia de consulta comprobable.
3. Consultar Metricool, marca `7325810`; confirmar las cuentas conectadas, especialmente que ninguna reproduce el mismo LinkedIn corporativo. Conservar evidencia y comprobar las publicaciones programadas de la semana.
4. Sumar las publicaciones externas programadas en todas las redes para la **semana local Ciudad de México**. La constancia incluye `scheduled_external_this_week`; la base de datos suma ese valor a los trabajos internos de Nara, y rechaza el envío si juntos superan **tres publicaciones semanales**.
5. Confirmar que no existen duplicados o conflictos. La comprobación de contenido en Buffer se repite además **justo antes** de cualquier solicitud `createPost`.

## Controles introducidos
- `nara.marketing_handover_evidence`: tabla privada con RLS, insertable exclusivamente por el servicio autorizado, inmutable desde su creación y limitada a un vencimiento máximo de 15 minutos. Registra quién realizó la verificación, fechas, cuentas, semana, publicaciones externas y referencia de las comprobaciones.
- `nara.marketing_execution_authority.handover_evidence_id`: obligatorio para que `active_executor='backend'` sea válido. En ausencia de certificado, PostgreSQL rechaza el cambio.
- Trigger `nara_require_handover_on_attempt`: controla nuevamente ejecutor, certificado, cuenta, semana y cupo **antes de insertar el intento duradero**.
- Funciones `nara_buffer_claim_next` y `nara_buffer_verify_attempt`: repiten la comprobación del certificado, la delegación de la política y el cupo. Una constancia caducada o un cambio de autonomía impiden continuar.
- RPC de solo lectura `nara_queue_owner_handover_status`: devuelve al panel del propietario únicamente si existe una constancia vigente, su caducidad, semana y total de publicaciones externas. No devuelve credenciales ni ofrece operaciones de escritura.
- `app/api/admin/nara-publications/route.ts` y `nara-publications-desk.tsx`: muestran el estado real del traspaso.

## QA y limitaciones
- Migración aplicada **solo** al proyecto Supabase `garciloga-qa`, nunca a producción. Con ella hay **19 migraciones de Nara** aplicadas en QA.
- Prueba SQL `BEGIN/ROLLBACK`: cambio de ejecutor rechazado sin constancia; una constancia con tres publicaciones externas bloquea un cuarto trabajo; otra con dos publicaciones externas + un trabajo interno permite un único intento; una pausa posterior deshabilita el envío.
- Comprobación posterior: `active_executor='chatgpt'`, `backend_ready=false`, `handover_evidence_id=null`, sin constancias, trabajos, intentos o recibos persistentes de prueba. `anon` y `authenticated` sin privilegios de acceso.
- Un certificado de operador **no demuestra por sí mismo** que ChatGPT esté pausado. Antes de activarlo se necesita confirmación real por conectores y verificación de una sola fuente responsable. La API Metricool no está conectada directamente al backend en plan gratuito.
- La verificación de cupos se basa en una fotografía de los proveedores. Su vigencia es corta para reducir riesgos de cambios externos, por lo que el sistema se bloquea cuando vence. Para operación autónoma continua hay que desarrollar posteriormente un proceso seguro de renovación de evidencia desde conectores de lectura.
- No se habilitó `GARCILOGA_NARA_BUFFER_PUBLISH_ENABLED`, no se añadió cron a `vercel.json`, no se transfirieron tareas de ChatGPT, no se realizó ningún envío real a Buffer.
