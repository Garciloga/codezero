# F12 Android · APK oficial 1.3.0 y backend publicados

Base: `2ce35ce96fade1efbcb1e9d568dc5e58cf306bba`. Rama: `workstream/android-engagement`.

## Historial: APK 1.2.0 aprobado y conservado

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
- La cola web `mobile-sync-queue.ts` sigue dedicada a autoevaluaciones privadas (`PracticeProgress`), sin cambios. Las respuestas a lecciones del puesto tienen otro contrato y se conservan en el almacén nativo cifrado; el envío reutiliza `submit_position_practice`, su UUID idempotente, permisos y calificación de servidor. No hay otro motor de calificación. El nuevo diario de cuenta guarda continuidad y preferencias, separado de las tablas académicas existentes.
- Entrada: Centro móvil → Herramientas Android → Estudio sin conexión y recordatorios. También desde el error offline existente y desde el widget. Se conserva el panel anterior de tres microlecciones públicas.

## Decisiones vigentes de Isaac · 25 octubre 2026

Firebase nuevo sin facturación; pruebas con Samsung Galaxy S25 Ultra y cuenta propietaria; estado sincronizado por cuenta y recuperable en otro dispositivo; conservar microrespuestas; incluir personal y empresarial autorizado; sin caducidad automática; continuar en PR sin merge y publicar después de terminar y validar. Estas decisiones sustituyen el alcance inicial de caché de siete días y métricas solo locales.

Personal usa el puesto guardado en el perfil y los cursos publicados disponibles en el catálogo existente. Empresarial usa el puesto de cada membresía activa y los cursos asignados a esa organización. No se inventó un catálogo empresarial distinto: se reutilizan permisos, contenido, versiones y prerrequisitos del servidor. Un contenido puede coincidir entre ambos contextos, con claves de caché separadas. Exámenes, proyectos y corrección formal conservan sus motores y condiciones existentes.

## Código de esta continuación

### Estado permanente por cuenta

`GET /api/mobile/engagement` obtiene ámbitos autorizados y lecciones/ejercicios sin respuestas correctas. Agrega cursos editoriales publicados cuando su flag existente lo permite. Los cursos reutilizan `mark_course_lesson_read` y las prácticas del puesto `submit_position_practice`, sin otro motor de calificación. Los envíos vuelven a validar acceso y contenido al reconectar.

Bóvedas AES-GCM por cuenta en el directorio privado sin respaldo, con AndroidKeyStore. Cerrar sesión oculta la cuenta y conserva trabajo cifrado pendiente; otra cuenta no lo muestra. El contador de sesión impide instalar respuestas de una sesión anterior. Borrar descargas elimina solo contenido recuperable, preservando borradores, cola y reflexiones. No hay TTL ni limpieza por antigüedad. El límite de seguridad del documento local/transporte es 8 MiB; superar capacidad produce error y conserva el archivo anterior, no lo elimina. No significa almacenamiento físico ilimitado.

`POST /api/mobile/engagement/state` acepta un diario UUID inmutable de actividad, preferencias, microrespuestas y puntos de continuación (respuestas parciales, borrador y posición). El servidor acumula una vez por UUID. Preferencias y borradores comparan revisión: un conflicto conserva el texto y ofrece usar la versión de la cuenta o reenviar la edición local contra la revisión actual. Los cambios dependientes esperan el acuse anterior; un conflicto bloquea la cadena completa hasta resolverlo. Se conserva el último borrador local al elegirlo. Las entregas académicas mantienen su política previa de contenido/revisión cambiada; no se afirma exclusión transaccional con otra entrega web concurrente.

La instantánea común alimenta racha, meta, preferencias y continuación en otro dispositivo. Historial de microrespuestas y versiones de borrador se conserva en el diario; la API pagina páginas de 100 registros. La interfaz muestra las reflexiones recientes y permite consultar las anteriores con red. El equipo nuevo obtiene lo ya sincronizado al iniciar sesión; un trabajo que sigue pendiente sin red permanece en su dispositivo original hasta que sincronice. Los permisos del sistema y el consentimiento de calendario se conceden en cada teléfono.

### Widget y avisos

Se amplían el widget pequeño/mediano y las pantallas existentes. Caché local, sin consultas de red desde el widget; racha/meta/continuación usan la instantánea de cuenta más cambios pendientes. El toque abre el borrador o siguiente lección descargada. Diseño B, ES principal y EN secundario; se conservan PT/FR del cliente existente.

Alarmas locales y push usan horarios de cuenta, meta cumplida, silencio, consentimiento y permiso Android 13+. El productor SQL añade avisos diarios/racha a la bandeja/outbox existente y el despachador existente vuelve a comprobar elegibilidad justo antes de FCM. Flag nuevo `GARCILOGA_MOBILE_STUDY_REMINDERS=1`, desactivado por defecto; no hay cron duplicado. Push FCM data-only, TTL de 15 minutos y deduplicación local con la alarma. Registrar consentimiento de estudio conserva otras categorías elegidas para esa instalación.

Calendario requiere consentimiento propio y READ_CALENDAR antes de cualquier consulta. Solo se leen horarios y condición de día completo; nada del calendario se envía al servidor. La microrespuesta de 30 segundos se guarda cifrada, entra en el diario y se conserva por cuenta, sin nota ni acreditación. Una respuesta de una notificación antigua no puede escribirse en otra cuenta.

## SQL e infraestructura: preparación de producción

Los borradores se promovieron sin duplicar SQL a `20261025214327_android_engagement_account_state.sql` y `20261025214405_android_engagement_study_reminders.sql`, nombres generados por el CLI oficial 2.122.0. Requieren la migración Android existente `20261025150000_mobile_server_integrations.sql` de #220, reutilizada sin cambios. El preflight detectó que faltaban esas tablas; las tres migraciones ya se instalaron en producción.

Las pruebas locales aplican las migraciones definitivas; la de recordatorios instala el prerrequisito real y ejercita el trigger y outbox completos. RLS, UUID, conflictos, retención, revocación y borrado lógico de cuenta verificados. La cuenta borrada lógicamente tampoco puede leer/escribir el estado retenido. No se ejecuta SQL en QA compartida. El entorno local conserva su protección contra aplicar automáticamente todas las migraciones históricas.

### Firebase sin facturación

El propietario creó el proyecto **Garciloga**, ID `garciloga-b6685`, número público `622545767368`, y registró la app Android `com.garciloga.android`, App ID `1:622545767368:android:104b9ef1c7408ab6eb8efd`. Evidencia: capturas de CLI en su PC y configuración Android aportada, validada sin imprimir valores. No crear otro proyecto o app.

La autenticación Google permanece en el PC del propietario; este entorno no dispone de sus credenciales administrativas. El CLI/MCP local responde, pero no puede administrar ese proyecto sin autorización propia. Esto no impide compilar Android con su configuración pública. No se vinculó facturación desde este frente ni se usaron APIs de facturación; el plan Spark sin facturación sigue siendo requisito, no una comprobación administrativa remota realizada aquí. No contratar Blaze, Functions, Storage ni Analytics para este frente.

El script `node scripts/configure-android-firebase.mjs --input /ruta/privada/google-services.json --check` valida la configuración pública Android. Sin `--check` genera `mobile/android/fcm.local.properties`, ignorado por Git; Gradle reutiliza esas propiedades. Rechaza archivos de cuenta de servicio y no imprime valores. Las propiedades Gradle explícitas tienen prioridad.

La credencial privada del emisor FCM se configura exclusivamente en el almacén de secretos del backend autorizado bajo la variable ya existente `FCM_SERVICE_ACCOUNT_JSON`; nunca en Android, chat o repo. Mantener apagados los flags hasta validar. La firma de distribución se configura en el equipo propietario/CI protegido, sin cambiar la firma del APK aprobado.

## Validaciones y pendientes de la distribución

El acta estructurada es `validation.json`; `baseline.json` conserva los 14 fallos anteriores a F12. No sumar ejecuciones históricas como si fueran una nueva corrida.

Pendientes de validación; no equivalen a publicación comercial en tiendas:

- Proyecto y app Android ya registrados; configuración pública importada localmente y excluida de Git. Falta configurar el emisor en secretos del backend autorizado, confirmar plan sin facturación y probar FCM real, incluida app cerrada, permiso denegado, mute y token rotado.
- Migraciones y prerrequisito Android instalados/verificados en producción; faltan E2E con sesión propietaria y dos dispositivos. SQL de QA compartida prohibido.
- QA Galaxy S25 Ultra: modo avión, continuidad y conflictos, matar/reabrir/reiniciar, borrado solo de descargas, dos widgets, calendario opt-in/revocación, respuesta rápida, biometría, teclado y TalkBack. Falta la versión exacta Android/One UI, que se registrará durante QA.
- Suite global completamente verde y build web integral. La validación histórica del commit 85aae74e fue 301 archivos PASS/14 FAIL, exactamente los mismos 14 de main; Turbopack compiló y el entorno falló capturando stdout de `tsc --showConfig`. No declarar este criterio cumplido.
- Firma y compatibilidad de actualización con instalación existente. El APK local 1.3.0/code11 es de desarrollo y no sustituye el 1.2.0 aprobado; no distribuirlo con un certificado incompatible.

No hay porcentaje ni ETA sin línea base de aceptación. Este frente no hizo merges, cobros, Stripe Live, cambios a PR #76 ni a ramas ajenas. Bajo la autorización posterior se aplicaron exclusivamente las migraciones Android de producción y se desplegó el backend; no se ejecutó SQL en QA compartida. La publicación web/backend se distingue de la firma, distribución y QA del APK nuevo.

## Acta local de esta continuación · 25 octubre 2026

- Android JDK17/Gradle8.13/SDK36: `:app:testDebugUnitTest :app:lintDebug :app:assembleDebug` BUILD SUCCESSFUL. 10/10 JUnit/Robolectric PASS, lint 0 errores/27 advertencias. Incluye cifrado real AES-GCM con proveedor de claves exclusivamente de prueba, aislamiento entre cuentas, cierre de sesión sin pérdida, acuses, conflictos encadenados y preservación de archivo ilegible.
- APK local 1.3.0/code11: 2,707,660 bytes; SHA-256 `98a62038150b6dc68a206299be1c602cf8813ce5ddea422e639453fb05f146e9`. `aapt` confirma paquete y versión. No publicado, sin Firebase configurado, sin afirmar compatibilidad de firma con el aprobado.
- Typecheck PASS (salida 0). Diez archivos dirigidos PASS: dominio, HTTP con sesiones/RPC simuladas, paquete personal/empresarial, SQL real en PGlite con RLS, productor de recordatorios, configuración Android pública, consentimiento push y revalidación antes de llamar al proveedor. No son E2E remotos.
- Suite completa repetida: **308 archivos PASS / 14 FAIL de 322**. Comparación automática con `baseline.json`: exactamente los mismos 14 archivos, cero nuevos. El criterio de suite existente completamente verde sigue pendiente.
- detect-secrets 1.5.0: dos hallazgos revisados: literal ficticio `not-a-key` del test que rechaza credenciales privadas y SHA-256 público del APK local; hashes exactos en el allowlist existente, cero hallazgos sin revisar. El manifiesto de hashes fue validado estructuralmente y excluido del escaneo de sus propios hashes.
- Sin build web integral nuevo, CI certificado, teléfono físico, FCM real, proyecto Firebase creado, SQL remoto o despliegue. Firebase figura instalado/habilitado, pero sus herramientas no están cargadas en esta sesión. Detalles estructurados en `validation.json`; protocolo físico en `qa-s25-ultra.md`.

## Reintento Firebase · 25 octubre 2026

CLI oficial 15.34.1 verificada; MCP conectado y tools/list devuelve herramientas oficiales de proyectos/aplicaciones. Se resolvieron rutas de caché/logs de solo lectura usando ubicaciones de tarea en /tmp, sin cambiar HOME ni editar configuración global del agente. No se invocó create_project, create_app, deploy o una API de facturación.

Bloqueo comprobado en aquel reintento: `login:list` devuelve `No authorized accounts`; no hay secretos ni identidad Google configurados en este entorno. Falta autenticación privada. Nunca solicitar códigos OAuth, tokens, claves privadas o contraseñas por el chat. No se volvió a ejecutar la suite: este reintento no cambia código de producto.

## Configuración real Android recibida · 25 octubre 2026

`google-services.json` público del proyecto y app registrados por el propietario validado e importado a `mobile/android/fcm.local.properties` (excluido de Git, modo 0600). No se imprimió la API key ni se incorporó el archivo de configuración al repo. Los cuatro campos generados de BuildConfig coinciden con el archivo y están presentes en el DEX del APK. No se recibió una cuenta de servicio privada ni se autorizó la cuenta Google del propietario en este entorno.

Compilación con configuración real: `:app:testDebugUnitTest :app:lintDebug :app:assembleDebug` BUILD SUCCESSFUL, 10/10 pruebas nativas, lint 0 errores/27 advertencias. Dos archivos Node dirigidos (configuración pública y push) PASS; no se repitió la suite global ni TypeScript porque el código de producto no cambió. `aapt` confirma `com.garciloga.android` 1.3.0/code11 y apksigner verifica la firma local de desarrollo.

APK local con Firebase: 2,707,837 bytes, SHA-256 `3fc957790860248dbdd5579ee6436c142bd7fdfadef4945505c27c35dd86b2cd`. No distribuido: sustituye únicamente el artefacto de validación local, nunca el APK aprobado público 1.2.0. Falta emisor del backend, entrega real FCM y puertas de publicación descritas arriba. Configurar una credencial de envío únicamente en el almacén de secretos del backend autorizado, nunca adjuntarla al chat o repo. No se cambió facturación ni se verificó administrativamente el plan remoto.

## Petición de producción · 25 octubre 2026

Autorización explícita de Isaac para desplegar recibida. Inspección autenticada confirma destino Vercel codezerov1/codezero, dominio codezero-nine.vercel.app, producción READY en 2ce35ce96fade1efbcb1e9d568dc5e58cf306bba y PR #258 aún DRAFT sin merge, candidato 573b9d0e. No se creó otro deployment ni se cambiaron alias.

Variables consultadas solo como metadatos, sin descifrar valores: no figura FCM_SERVICE_ACCOUNT_JSON en producción. Se dieron al propietario pasos para una cuenta de servicio dedicada de envío y guardar el JSON únicamente como Secret de Vercel Production, nunca en chat/repo. No activar flags antes de verificar esquema y entrega real.

Nuevo `npm run build`: prebuild PASS y Turbopack compila en 65s; vuelve a fallar al leer la salida de TypeScript --showConfig, salida 1. Se revirtió únicamente el archivo de tamaños generado por ese comando para no incluir cambios ajenos. No se repitió la suite completa ni se atribuye el fallo a un error TypeScript de producto.

Publicación aún no ejecutada: faltan emisor FCM, migraciones definitivas y E2E aislado, build integral/suite verde y QA/firma compatibles del APK. La autorización de despliegue ya existe; estos son requisitos técnicos pendientes, no una nueva solicitud de permiso. Sin SQL remoto, Stripe Live, cobros, merges o cambios a #76.

## Continuación tras configurar el emisor · 25 octubre 2026

FCM_SERVICE_ACCOUNT_JSON confirmado como Sensitive solo para Production mediante metadatos Vercel, sin descifrar su valor. El proyecto de producción Supabase se confirmó con los scripts públicos del sitio (kwfzhpapvpdatdfwhouf), distinto a garciloga-qa. Se consultaron únicamente metadatos de tablas, claves y programación del runner en producción: faltan tablas móviles, existen claves y dependencias necesarias; garciloga-ops-runner activo cada cinco minutos. Tres avisos de seguridad previos se conservan como línea base, sin atribuirlos a F12.

El fallo del build local se reprodujo con spawnSync: proceso sale 0 pero stdout vacío. Next 16.4 documenta experimental.useTypeScriptCli=false para usar la API de TypeScript instalada; esta opción mantiene la comprobación de tipos, sin ignoreBuildErrors. Con ese ajuste, npm run build completo PASS (prebuild, Turbopack, TypeScript y generación de páginas).

Dos archivos de pruebas SQL definitivas PASS y cinco recorridos de la migración móvil existente PASS. Suite global final repetida: 308 archivos PASS/14 FAIL de 322; exactamente los mismos 14 de la línea base, sin nuevos. La autorización de producción está vigente; la instalación física y firma del APK siguen siendo una entrega distinta de la web/backend.

## Producción web/backend comprobada · 25 octubre 2026

- Dominio: https://codezero-nine.vercel.app. Vercel READY, deployment `dpl_J89UEtXHsBAb33GUyXXsM4SagEwR`, URL de build https://codezero-q54xofvzd-codezerov1.vercel.app, fuente `c375144c143d50bebbc541e7ea632d3a29825806` en workstream/android-engagement. No merge de #258 ni ramas ajenas.
- Se aplicaron solo las tres migraciones Android al proyecto codezero confirmado por el cliente público. Versiones reales en historial: 20261025215040 mobile_server_integrations; 20261025215047 android_engagement_account_state; 20261025215053 android_engagement_study_reminders. Se mantienen los nombres de archivo generados localmente y este mapeo; no ejecutar db push masivo de migraciones históricas. QA compartida garciloga-qa intacta.
- RLS activado en las seis tablas de dispositivos/colas/estado; anon sin SELECT, clientes sin INSERT directo, escritura de diario solo backend. Snapshot no ejecutable por anon. Prueba del productor sin cuentas inscritas devuelve 0. Runner existente activo cada cinco minutos. Avisos de seguridad del proveedor sin nuevos tipos frente a la línea base (un INFO y dos WARN previos).
- FCM_SERVICE_ACCOUNT_JSON presente como Sensitive solo Production, sin descifrar. Flags de push y recordatorios activados. Pausa móvil previa de Production pasó de 1 a 0 para esta publicación; Preview queda pausado. Se mantienen opt-in por cuenta/categoría, permisos del sistema, mute y comprobaciones de meta/horario. No se afirma validación de la clave o entrega real FCM.
- Ocho comprobaciones HTTP PASS: inicio/login 200; GET de engagement/state sin sesión 401; POST de origen ajeno 403; POST de origen propio sin sesión 401; registro push sin sesión 401; descarga del aprobado 200 y mismo SHA-256. Sin errores/fatales en los logs consultados para este deployment (ventana 15 minutos), no una garantía de ausencia futura de errores.
- Build web local y remoto completos PASS, sin desactivar TypeScript. La primera suite tras promover migraciones detectó un nuevo fallo real de inventario de datos: resuelto clasificando explícitamente las tres tablas y probando retención, sensibilidad y protección del diario. Cuatro archivos dirigidos PASS. Suite final repetida: **308 archivos PASS / 14 FAIL de 322**, exactamente los mismos 14 de la línea base; cero nuevos. Los fallos históricos no se declaran resueltos.
- APK 1.3.0/code11 aún sin distribuir, firma comercial/actualización compatible y QA S25 Ultra pendientes. El APK público sigue 1.2.0/code9 con hash aprobado. No confundir despliegue de web/backend con actualización del binario instalado. F12 continúa abierto hasta comprobar cuentas, dos dispositivos y entrega FCM real.

Cierre de observación: dos trabajos push.dispatch completados en producción; no se afirma que hayan enviado un mensaje real. La suite final confirma que el fallo de clasificación quedó resuelto y permanecen únicamente los 14 archivos históricos. F12 no está cerrado comercialmente.

## APK 1.3.0 entregado para pruebas · 25 octubre 2026

Isaac pidió el APK para empezar QA. Se entregaron exactamente los bytes ya compilados con Firebase, sin recompilar ni reemplazar el aprobado: [Garciloga 1.3.0 F12 QA en Drive](https://drive.google.com/file/d/1-kYMKkpsN0M7e-49gX7eP2A1NRZQ94RP/view?usp=drivesdk) y [SHA-256](https://drive.google.com/file/d/1WjkAIl8J9lTbBX3_I9Xn2HtxsBo_f3a4/view?usp=drivesdk). Archivo privado en el Drive conectado del propietario, no una publicación comercial. Se verificó su metadata y se volvió a descargar mediante el conector: 2,707,837 bytes, paquete com.garciloga.android, 1.3.0/code11 y SHA-256 3fc957790860248dbdd5579ee6436c142bd7fdfadef4945505c27c35dd86b2cd coincidentes.

La firma de esta beta es Android Debug, certificado público SHA-256 6d8af3aa4fd02fdbff3e9810921ecb35312962cada4b3bb8b595394d1042749e, diferente del aprobado 1.2.0 (fbac983629cc2e5e5307efd7374716251a2d2a07f9e88f4169088eae7321b340). Android no permite actualizar directamente ese APK aprobado con esta beta. No indicar desinstalar o borrar datos para forzar: podría perder trabajo local pendiente. Se puede probar en un equipo sin ese paquete instalado; resolver continuidad de firma antes de actualizar la instalación existente. La compatibilidad en el S25 Ultra sigue sin acreditar.

No hay una descarga GitHub Release funcional de esta beta: el intento de subir el asset devolvió 401 y la lectura posterior del release devuelve no encontrado. El enlace verificado entregado es el de Drive. Descarga productiva aprobada 1.2.0 intacta; sin otro despliegue web, SQL o merge en este paso. FCM real y QA física siguen pendientes.

## APK 1.3.0 como descarga oficial · 25 octubre 2026

Por instrucción explícita de Isaac («pásala como la oficial y publícala como tal, despliega»), los mismos bytes entregados para QA pasan a distribución oficial directa. No se recompiló, cambió firma ni convirtió Debug a release. Canal oficial: https://codezero-nine.vercel.app/descargas/android.apk → https://codezero-nine.vercel.app/downloads/garciloga-1.3.0.apk. Paquete com.garciloga.android, versionName 1.3.0, versionCode 11, 2,707,837 bytes, SHA-256 3fc957790860248dbdd5579ee6436c142bd7fdfadef4945505c27c35dd86b2cd.

Vercel READY, deployment dpl_BHDNzHdpZ6qRyXeTF6HNM4MCn7Rn, código b3c9f19439d4d2677c4663353e6e28a34b5c6527, URL https://codezero-pdce1jkq6-codezerov1.vercel.app. Se comprobaron los bytes descargados desde producción con SHA-256, apksigner y aapt: firma Debug 6d8af3aa4fd02fdbff3e9810921ecb35312962cada4b3bb8b595394d1042749e. Descarga versionada anterior 1.2.0 conservada y verificada con su hash original.

Las páginas públicas dejan de fijar referencias obsoletas a 1.2.0 como versión actual. Descargas muestra versión/nombre de archivo actual, hash y aviso visible de firma Debug e incompatibilidad con el aprobado anterior: no desinstalar ni borrar datos para forzar. La publicación oficial no cambia esta limitación técnica ni demuestra QA físico, actualizaciones compatibles o entrega real FCM. Google Play/iOS siguen pendientes.

Verificación de esta entrega: dos archivos de pruebas de artefactos/selector PASS; prebuild y npm run build completos PASS, incluido TypeScript. Nueve pruebas HTTP de producción PASS: descargas 1.3/1.2 con hashes, página de descargas con aviso y nombre correcto, inicio/roadmap/cómo funciona 200, APIs sin sesión 401 y origen ajeno 403. No se repitió la suite global ni Android, porque no cambió el binario ni los módulos de F12; última suite global 308 archivos PASS/14 FAIL históricos. Revisión React: componentes permanecen de servidor, sin nuevos hooks, fetches, dependencias o paquetes cliente; aviso semántico visible y enlace de descarga con nombre dinámico.

Observabilidad: se registró un error operation_telemetry_unavailable desde GET /api/profile/photo. No se modificaron esa ruta, sus dependencias ni paquetes respecto al despliegue anterior; no se afirma resuelto ni que la telemetría esté limpia. Descargar el APK y las páginas verificadas funcionó; la sesión propietaria y sus fotos no se probaron.

Firma: copia local privada del keystore actual conservada fuera del repositorio, con permisos restringidos. La integración GitHub devolvió 403 al consultar Actions Secrets, por lo que no pudo configurarse respaldo CI. Resguardo permanente y política de firma siguen pendientes; no se publica el keystore ni se pega en chat. Sin nuevos cambios SQL, Stripe, facturación o merges en este paso. PR #258 sigue sin fusionar; no cerrar F12 por el solo cambio de canal de descarga.
