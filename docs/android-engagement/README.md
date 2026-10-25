# F12 Android · entrega de desarrollo, sin merge

Base: `2ce35ce96fade1efbcb1e9d568dc5e58cf306bba`. Rama: `workstream/android-engagement`.

## APK aprobado: distribución comprobada, sin recompilar

La entrega pública de otro trabajo (#257, ya fusionado al iniciar esta continuación) contiene el APK aprobado de #220. Este frente no fusionó ese PR ni desplegó otra web.

| Dato verificado descargando desde producción | Valor |
| --- | --- |
| Descarga estable | https://codezero-nine.vercel.app/descargas/android.apk |
| Archivo final | https://codezero-nine.vercel.app/downloads/garciloga-1.2.0.apk |
| Paquete | com.garciloga.android |
| versionName / versionCode | 1.2.0 / 9 |
| Fuente | feat/mobile-adaptive-workspace-20261023 · f941ed85a3af168a5296284dcab85721c19e7dba |
| Tamaño | 2,569,108 bytes |
| SHA-256 del APK | 04a93ff636f8d2baed2d36214f1fe6a27fcc151f217734541676c652ac812d22 |
| Certificado | CN=Android Debug, O=Android, C=US |
| SHA-256 del certificado público | fbac983629cc2e5e5307efd7374716251a2d2a07f9e88f4169088eae7321b340 |

`apksigner verify --print-certs` y `aapt dump badging` ejecutados sobre los bytes descargados. La URL estable redirige al mismo archivo y ambas descargas tienen el hash anterior. Isaac confirmó en esta conversación la publicación de esos mismos bytes como beta con firma Debug, resolviendo la diferencia con la petición inicial de release firmado. No es un release comercial ni Google Play. Instalación/actualización física siguen sin verificar aquí; no desinstalar una app con firma incompatible para forzar la actualización.

## Deduplicación e implementación

- Se inspeccionaron main, las ramas Android, #153, #220, #257, Garciloga HQ, la ficha Android del Roadmap y el frente F12. #220 ya está integrado; #153 conserva historia anterior. No se fusionaron otras ramas ni se creó otra Zona. #76 se conserva intacto aunque GitHub ya lo registra archivado/fusionado.
- Se reutiliza `GarcilogaWidgetProvider`, sus recursos, `StudyReminderReceiver`, el menú `NativeTools`, `GarcilogaMessagingService`, el adaptador FCM y `NativeBiometricGate`. El widget ya no hace red durante su actualización.
- La cola web `mobile-sync-queue.ts` sigue dedicada a autoevaluaciones privadas (`PracticeProgress`), sin cambios. Las respuestas a lecciones del puesto tienen otro contrato y se conservan en el almacén nativo cifrado; el envío reutiliza `submit_position_practice`, su UUID idempotente, permisos y calificación de servidor. No hay otro motor académico ni otra tabla.
- Entrada: Centro móvil → Herramientas Android → Estudio sin conexión y recordatorios. También desde el error offline existente y desde el widget. Se conserva el panel anterior de tres microlecciones públicas.

## Alcance del código

### A · Estudio sin conexión

`GET /api/mobile/engagement` usa la sesión activa, puesto personal guardado, plan y prerrequisitos existentes. Solo descarga lecciones accesibles y sus ejercicios; no descarga exámenes, proyectos, respuestas correctas ni contenido de otra organización. ES principal; aplicaciones y títulos EN secundarios. La caché dura siete días y tiene límite de 8 MiB; la pantalla muestra espacio y permite borrarlo (con confirmación de pérdida de envíos pendientes).

El archivo del directorio privado sin respaldo está cifrado con AES-GCM y una clave AndroidKeyStore. Guardar un ejercicio genera un UUID que no cambia en reintentos; la cola se elimina solo tras un acuse con el mismo UUID. Hay estados descargado, pendiente y sincronizado. Sincronizado significa recibido, nunca competencia acreditada. Las respuestas se validan en línea con la RPC existente.

La red al volver a la app, el callback de conectividad y un JobScheduler persistente disparan la sincronización. El trabajo toma la sesión WebView en memoria, sin persistir otra credencial. Un cambio de cuenta o cierre de sesión purga el almacén; un contador impide que una respuesta anterior a la purga reinstale datos. Un fallo de transporte conserva la cola y permite reintento.

Si cambia el contenido, el puesto o se observa trabajo más reciente del servidor, el envío queda bloqueado, conserva la respuesta y ofrece revisarla o descartarla. El usuario puede volver a la lección actual para preparar otra entrega. La comparación de revisión es optimista antes de la RPC; las entregas de servidor son registros anexados, no sobrescrituras. Falta una prueba concurrente real entre dispositivos; no declarar exclusión transaccional entre la lectura de revisión y otra entrega web.

### B · Widget existente ampliado

Dos diseños elegidos según el ancho, con cambio de tamaño: pequeño (2×2) y mediano. Racha de estudio local por cuenta/dispositivo, meta configurable y siguiente lección del último snapshot autorizado; tocar abre directamente la lección guardada. Sin datos personales si no hay descarga vigente. La racha cuenta prácticas guardadas/reflexiones locales; no inventa una racha histórica del servidor ni representa una nota. El consentimiento de descarga explica la información visible en el widget.

### C · Recordatorios y push

Preferencias nativas: opt-in, horario de meta diaria, horario de racha en riesgo, meta de 1/2/3/5 prácticas, silencio de 24 horas, desactivar/reactivar y permiso Android 13+. Alarmas inexactas, sin permiso de alarma exacta; se restauran tras reinicio o cambio de zona horaria. Se evitan recordatorios si la meta ya está cumplida; racha en riesgo requiere actividad previa.

Calendario: consentimiento propio más READ_CALENDAR del sistema; sin ambos no se consulta el proveedor. Consulta únicamente BEGIN/ALL_DAY para eventos cercanos, no títulos, asistentes ni descripciones; nada se envía al backend. Se deduplica por hora de inicio. El texto dice «evento», sin inferir que sea una demo. Revocar el permiso o el consentimiento detiene las consultas. Las reflexiones de 30 segundos se responden por RemoteInput, se guardan cifradas localmente y no se califican ni acreditan.

FCM existente pasa a mensajes de datos: los payloads con `notification` omiten el callback en segundo plano y podrían saltarse el silencio. El servicio aplica los controles locales también a avisos remotos; acepta `studyKind=daily|risk|calendar` con las mismas condiciones. Esto no configura un proveedor ni demuestra entrega remota. Los horarios inteligentes ya funcionan por alarmas locales en el código; el productor remoto de eventos diarios/racha no está conectado.

La pantalla nueva usa opción B (verde pizarrón, coral y controles redondos), textos ES/EN y el bloqueo biométrico ya existente. El APK de desarrollo tiene fuente 1.3.0/code 11; nunca reemplaza el archivo aprobado 1.2.0.

## Puertas pendientes

- QA instalada en Android 13+ y Samsung: modo avión, volver a red, matar/reabrir proceso, reiniciar, dos cuentas, biometría, teclado, TalkBack, denegación/revocación de permisos, calendario sin consultas no autorizadas, respuesta rápida y ambos tamaños de widget.
- E2E con sesión y datos aislados autorizados para descargar, enviar, reintentar el mismo UUID y cambiar la revisión desde otro cliente. No se ejecutó SQL remoto ni se escribieron datos en QA compartida.
- Política empresarial si Isaac quiere ampliar descargas a puestos/entregables de una organización. Actualmente se usa exclusivamente el puesto personal guardado.
- Decisión de producto para sincronizar racha/meta/reflexiones entre dispositivos. Ahora son locales y se identifican como tales.
- Configuración Firebase y productor de recordatorios remotos, seguida de entrega FCM real. Los identificadores no secretos van en las propiedades Gradle `fcmProjectId`, `fcmAppId`, `fcmApiKey`, `fcmSenderId`; la credencial privada existente `FCM_SERVICE_ACCOUNT_JSON` debe configurarse como secreto del backend/entorno autorizado, nunca en chat ni en Gradle. No se habilitó el proveedor.
- Firma de distribución comercial y prueba de compatibilidad de actualización cuando se solicite. Keystore y contraseñas solo en el equipo del propietario o secretos protegidos de CI, nunca en el repositorio/chat.
- Suite existente completamente verde y build integral, según el acta de validación. `baseline.json` documenta los 14 archivos fallidos antes de F12; no se arreglaron otros frentes ni se escondieron fallos.

No hay línea base de tareas aceptadas para calcular un porcentaje F12 ni una ETA. Ningún cambio de este frente está fusionado o publicado en producción. No se tocaron Stripe Live, cobros, SQL remoto, claves de firma ni PR #76.

## Acta de validación · 25 octubre 2026

- Android, JDK 17 / Gradle 8.13 / SDK y build-tools 36: `:app:lintDebug :app:assembleDebug :app:testDebugUnitTest` **BUILD SUCCESSFUL**. 6/6 pruebas JUnit/Robolectric PASS, incluidas denegación, consentimiento, consulta mínima de calendario y deduplicación. Lint: **0 errores**, 25 advertencias. Se corrigieron la guarda API de insets y los textos PT/FR que exigía el cliente existente, sin suprimir errores.
- APK 1.3.0/code11 generado solo para validación local: 2686819 bytes, SHA-256 `e1a1aaa634421711cde5ec283db886c688e356188c0437b97f59ddf859e65dc4`. No se distribuye ni sustituye al aprobado 1.2.0. El certificado debug local difiere del aprobado: no intentar actualizar una instalación con otra firma.
- `npm run typecheck`: PASS, salida 0. Pruebas nuevas de dominio 4/4 e integración HTTP 1/1 PASS con sesiones/RPC simuladas; pruebas del adaptador push 7/7 PASS. Seis archivos dirigidos PASS en la repetición final.
- `npm test`: **301 archivos PASS, 14 FAIL**, de 315. Los 14 fallos son exactamente los de la línea base (299/313 antes del incremento); **cero archivos fallidos nuevos**. No se declara cumplido el criterio de suite existente íntegramente verde. Listado y límites en `baseline.json` y `validation.json`.
- Build web: Turbopack compila el candidato; el proceso Next falla al capturar stdout de `tsc --showConfig` en este entorno. Typecheck separado PASS; no se declara build web integral ni despliegue.
- Escáner detect-secrets 1.5.0 sobre cambios: dos falsos positivos documentales revisados por hash exacto (nombre de variable y SHA del commit), cero hallazgos sin revisar; lote de correcciones final sin hallazgos. Claves, keystores y APK generados fuera de Git o ignorados.
- Las pruebas nativas usan un home escribible dentro de `build/`, con caché de Robolectric ignorada. El arreglo no cambia permisos productivos ni desactiva pruebas.
- No se ejecutó QA con teléfono, sesión remota o FCM real; las pruebas de HTTP usan adaptadores aislados. No se activó proveedor, cron remoto, flag o migración.
