# Push de Comunicados Globales (Android / FCM)

## Estado de este cambio
Implementado en rama para pruebas. **No** se ha aplicado la migración ni activado el envío en producción desde este PR. No confundir la presencia de código nativo con una entrega push verificada en un teléfono físico.

## Comportamiento
- El banner continúa en el layout autenticado y el aviso en la campana mediante `announcements_for_me`.
- El worker de `push.dispatch` (cada 5 minutos vía programador existente) evalúa comunicados **publicados y vigentes**, tanto globales como segmentados por empresa, rol, equipo y persona.
- Solo crea eventos para usuarios activos con al menos un teléfono registrado y **opt-in explícito a «Comunicados de plataforma, mantenimiento e incidentes»** (`operations`).
- Reutiliza `user_inbox_notifications` y su trigger para encolar uno por dispositivo aprobado, con deduplicación por aviso, usuario y versión. El ítem de transporte se oculta en la campana para evitar duplicados.
- FCM/APNs usan un mensaje **genérico**, sin contenido privado del comunicado en la pantalla bloqueada. Abre `/notifications`.
- Una revalidación en `mobile_push_claim` descarta mensajes pendientes ante opt-out, expiración, cancelación, edición, desactivación o pérdida de pertenencia a la audiencia.
- **No fuerza push** por ser un aviso «Obligatorio». Esa casilla solo impide cerrar el banner.

## Puesta en marcha (separada del merge)
1. Ejecutar `node --test tests/announcement-push.test.mjs` y `node scripts/announcement-push-db-check.mjs` en un entorno con dependencias instaladas; comprobar además tipado, pruebas E2E y Android físico con permiso de notificaciones.
2. Aplicar la migración `20261107110000_announcement_mobile_push.sql` en QA y verificar el RPC y el claim. Después, aplicar en producción **antes** de habilitar el flag.
3. Confirmar en Vercel producción `GARCILOGA_MOBILE_PUSH=1` y que `FCM_SERVICE_ACCOUNT_JSON` sea válido. La APK Android debe compilarse con `fcmProjectId`, `fcmAppId`, `fcmApiKey` y `fcmSenderId`; si faltan, recompilar/distribuir una APK aprobada. No exponer secretos.
4. Cada usuario debe abrir «Avisos en el teléfono» en la APK, elegir «Comunicados de plataforma» y tocar «Activar avisos». Un registro existente con únicamente `study` no concede consentimiento para anuncios.
5. Activar en Vercel producción `GARCILOGA_ANNOUNCEMENT_PUSH=1` **solo cuando** la migración, la cola y el proveedor estén verificados. No usar un comunicado real como primera prueba masiva.
6. E2E: en QA, enviar anuncio a un usuario de prueba (y otro excluido), programar uno futuro, reintentar la ejecución del worker, comprobar un único envío FCM en el teléfono autorizado con app cerrada, y verificar que cancelar o quitar opt-in antes del claim elimina el envío. Verificar botón al tocar la notificación, campana y banner, tanto en web como APK.
7. Documentar evidencia: versión APK, SHA del backend, ID del anuncio, cantidad en cola, estado `sent` sin tokens, trazas de proveedor y captura Android. No registrar tokens en logs.


## Configuración Firebase para el APK Android

En GitHub → Garciloga/codezero → Settings → Secrets and variables → Actions:
- Variable `GARCILOGA_FCM_PROJECT_ID`: ID del proyecto Firebase.
- Variable `GARCILOGA_FCM_ANDROID_APP_ID`: App ID de Android Firebase.
- Variable `GARCILOGA_FCM_SENDER_ID`: Sender ID de Cloud Messaging.
- Secreto `GARCILOGA_FCM_ANDROID_API_KEY`: API key cliente de Firebase (se incorpora al APK; no es una clave de servidor).

El workflow `.github/workflows/android-apk.yml` ya puede componer `fcm.local.properties` durante la compilación de Android y borrarlo antes de publicar el artefacto. Si falta cualquiera de las cuatro configuraciones, el workflow compila una APK sin push y deja advertencia. **Una APK anterior sin FCM no se transforma en compatible al actualizar únicamente la web.** Debe compilarse y distribuirse una APK nueva probada.

Para el backend usa un **service account distinto** en Vercel: `FCM_SERVICE_ACCOUNT_JSON` (solo server-side, no publicarlo en el repo, cliente ni logs). Revisar habilitación de la API Firebase Cloud Messaging HTTP v1 y el flag general `GARCILOGA_MOBILE_PUSH=1`. No habilitar la difusión `GARCILOGA_ANNOUNCEMENT_PUSH` hasta comprobar un envío a una audiencia de QA con consentimiento.

## Límites
El worker existente es cada ~5 minutos; un aviso programado no genera push exactamente al segundo de su inicio. Una notificación **ya entregada** por FCM/APNs no se puede retractar. Para los usuarios sin consentimiento, el banner y la campana siguen disponibles al abrir Garciloga.
