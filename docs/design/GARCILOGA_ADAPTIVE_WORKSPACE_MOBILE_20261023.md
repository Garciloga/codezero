# Adaptive Workspace · App móvil · Decisión 2026-10-23

## Alcance real de este corte

La opción **2 · Adaptive Workspace** es la base aprobada. Se aprovecha `HomePersonalizer` y `FocusHome`, ya existentes. Primer incremento funcional en **rama aislada, sin despliegue**:

- `/inicio` autenticado en pantallas de hasta 900 px: densidad móvil **Compacta** (predeterminada) o **Cómoda**.
- Prioridad de bloques **Continuar mi ruta** / **Resumen y métricas** configurable; preferencia local por cuenta.
- Se conservan los controles anteriores: avance, accesos rápidos, panel detallado y compactación.
- Indicadores en dos columnas incluso a 320 px, encabezado reducido, zonas táctiles >= 44 px.
- Traducciones ES / EN / PT / FR. Se heredan temas claro/oscuro, acentos del usuario y la lógica de progreso.
- No cambia la experiencia de escritorio, pantallas públicas, permisos, backend, Stripe, Supabase o APK.

**No afirmar que está implementado en Android instalado, QA o producción** hasta integrar la rama, validar y desplegar. El HTML existente lo carga Android en su WebView solo cuando la web que visita recibe el cambio; esto NO instala un nuevo APK ni añade funciones nativas.

## Diferenciadores exclusivos móviles · Backlog

| Orden | Función | Condición y seguridad |
| --- | --- | --- |
| M1 | Acceso biométrico para reabrir sesión | Requiere integración nativa con credenciales protegidas; nunca suplanta Auth/RLS |
| M2 | Push de asignaciones, revisiones y certificados | Consentimiento explícito, tokens por dispositivo, preferencias y permisos por rol |
| M3 | Cámara de evidencia | Android ya admite seleccionar archivos y fotos; falta captura integrada y flujo de evidencia autorizado |
| M4 | Escáner QR | Lectura local y resolución en servidor; firma/verificación, límites contra abuso |
| M5 | Microlecciones y navegación con una mano | Sin modificar notas o criterios de evaluación; diseño móvil dedicado |
| M6 | Compartir nativo de diplomas y portafolio | Android tiene base de compartir en PR #153 (borrador, sin QA física); restringir a enlaces públicos aprobados |
| M7 | Widget de ruta y siguiente actividad | Mínimo de datos públicos en pantalla bloqueada; refresco seguro |
| M8 | Recordatorios locales de estudio | Opt-in y opciones de frecuencia/horario, sin spam |
| M9 | Evidencias de voz | Grabación con consentimiento, tamaño/cuotas/retención y permisos temporales |
| M10 | Offline de lecciones autorizadas | Caché cifrada por usuario, caducidad, invalidación y sincronización idempotente |
| M11 | Respuesta háptica configurable | El dock web ya usa vibración suave cuando está disponible; falta preferencia de usuario y pruebas nativas |
| M12 | Simulaciones con cámara | Opt-in, sin análisis biométrico ni grabación por defecto |

## Gates

1. Inspección visual y accesibilidad en 320, 360, 390, 412 px y tablets.
2. No duplicar safe-area en Android (reconciliar PR #153 y #185).
3. Probar permisos y notificaciones solo cuando se implemente integración nativa.
4. Verificar modo claro, oscuro y programado; tamaño de fuente accesible; TalkBack/VoiceOver.
5. `npm run typecheck`, pruebas Node, E2E real y compilación Gradle/iOS antes de aprobar cada etapa.
6. PR de esta rama **no se fusiona a Zona #76** sin autorización de lanzamiento y certificación.

## Fuera de alcance

Notificaciones push, biometría, offline, QR, widgets, audio, publicación de APK y App Store/Play Store son **backlog**, no funcionalidades añadidas por este cambio. Compartir Android está en PR #153 sin integración certificada; vibración táctil en navegación web es parcial, no una función nativa nueva.


## Ampliación solicitada: todas las funcionalidades dentro de PR #220

**Mismo PR de borrador, no un PR adicional.** La primera iteración incluye una ruta autenticada \`/mobile\` y una entrada desde \`/inicio\` solo visible con viewport móvil. Se mantiene el acceso a módulos oficiales para entregar evidencias o acreditar cursos; nunca se introduce una vía paralela de evaluación.

### Matriz de implementación verificable

| Función | Ruta o código en PR #220 | Estado real para la revisión |
| --- | --- | --- |
| M1 Biometría | \`lib/mobile-capabilities.ts\` | **Bloqueada**: debe proteger el retorno a una sesión, sin sustituir el login ni RLS. No se ha solicitado permiso ni integrado SDK |
| M2 Push | \`lib/mobile-capabilities.ts\` | **Bloqueada**: necesita proveedor FCM/APNs, token por dispositivo, preferencias, baja/revocación y políticas de retención |
| M3 Cámara/evidencias | \`app/mobile/mobile-toolkit.tsx\` | **Local parcial**: seleccionar/capturar según soporte del sistema, previsualizar sin upload, límite 10 MB; no acredita ni envía |
| M4 QR | \`app/mobile/mobile-toolkit.tsx\` | **Local parcial**: BarcodeDetector opcional desde imagen, salida de texto sin redirección; fallback si no es compatible |
| M5 Pocket Coach/microlecciones | \`app/mobile/mobile-toolkit.tsx\` | **Local funcional**: cinco tarjetas de práctica de tres minutos; sin datos privados ni inferencia de dominio de competencia |
| M6 Compartir | \`app/mobile/mobile-toolkit.tsx\` | **Local funcional donde hay Web Share** (fallback a portapapeles), únicamente URL pública. Android tiene compartir adicional en PR #153 sin integrar |
| M7 Widget | \`mobile/android/app/src/main/java/com/garciloga/android/GarcilogaWidgetProvider.kt\` + layouts/manifest | **Android básico**: widget estático de abrir la app sin datos personales; requiere compilar y comprobar en dispositivo. Progreso nativo e iOS aún pendientes |
| M8 Recordatorios | \`app/mobile/mobile-toolkit.tsx\` | **Local funcional**: genera archivo ICS, usuario debe importarlo y activar avisos; sin alarma ejecutada por Garciloga |
| M9 Notas de voz | \`app/mobile/mobile-toolkit.tsx\` | **Local parcial**: MediaRecorder si el contenedor concede permiso, con entrada alternativa de archivos; Android WebView actual deniega getUserMedia |
| M10 Continuidad offline | \`app/mobile/mobile-toolkit.tsx\` | **Parcial**: exportar microlección pública a TXT; ningún progreso privado offline ni sincronización hasta disponer de cifrado y lógica idempotente |
| M11 Háptica | \`app/mobile/mobile-toolkit.tsx\` | **Local parcial**: activación de vibración por sesión si navigator.vibrate existe; no equivalente en iOS/WebView incompatible |
| M12 Simulaciones con cámara | \`app/mobile/mobile-toolkit.tsx\` | **Local parcial**: capturar/seleccionar video según soporte, vista previa y reflexión sin datos biométricos; sin procesamiento ni carga |
| Evidence Capture | Herramientas M3 y M9 + enlaces a \`/practicar\` | **Preparación local**, no nueva ruta de entrega de evidencias |
| Learning Continuity | M10 + microlecciones descargables | **Solo materiales públicos**; pendiente sincronización segura |
| Pocket Coach | M5 | **Guía de bolsillo con selección explícita de objetivo**; adaptación a competencias evaluadas requiere datos autorizados |

### Especificación de cierre para capacidades bloqueadas

- **Biometría**: activar solo por consentimiento dentro de ajustes nativos, comprobar disponibilidad y alternativa con credencial del dispositivo. No almacenar biometría, contraseñas ni secretos en código o almacenamiento claro. Revalidar sesión y autorización del servidor después de desbloquear. Limpiar estado tras logout/cambio de cuenta.
- **Push**: servicio de tokens por cuenta+dispositivo con RLS y baja, permiso justo a tiempo, tipos autorizados del backend, payload mínimo sin datos sensibles en lockscreen, caducidad y deduplicación, pruebas en Android/iOS. Sin claves FCM/APNs no puede declararse activo.
- **Widget dinámico**: recuperar del servidor con token de alcance mínimo y expiración/consentimiento, no compartir cookies web ni mostrar calificaciones o nombre mientras el móvil esté bloqueado. Widget Android de lanzamiento sí está codificado y exige Gradle + QA.
- **Offline de materiales privados**: clasificación de contenido cacheable, cifrado y TTL, revocación al cambiar cuenta o empresa, límites de almacenamiento, revalidación online. Intentos de evaluación, certificados y pagos **jamás** se consideran definitivos offline.
- **Cámara y audio en WebView**: mantener \`PermissionRequest.deny()\` vigente hasta implementar prompts nativos de recursos concretos en páginas HTTPS permitidas y verificar ciclo de vida. No habilitar permisos globales.
- **iOS**: los widgets requieren WidgetKit y target firmado; permisos micrófono/cámara, notificaciones y LocalAuthentication tienen que existir en una compilación con Xcode y pruebas en un iPhone real. La app SwiftUI actual no se declara publicada.

### QA antes de fusionar PR #220

1. Ejecución de \`node --test tests/mobile-adaptive-workspace.test.mjs tests/mobile-toolkit-contract.test.mjs\`, \`npm run typecheck\` y \`npm test\`.
2. Vista móvil de Inicio y Centro a 320/360/390/412px, landscape, pantalla grande, tema oscuro/claro/programado, teclado y tamaño de fuente accesible.
3. Scanner QR con código inocuo, imagen sin QR, código con URL maliciosa (**solo mostrar texto**), MIME inválido, permisos negados; no abrir enlaces.
4. Fotos/audio/video de prueba con permisos denegados, archivos grandes y cancelación; nada se envía a Supabase.
5. Compartir con menú del sistema, Cancelar, fallback portapapeles; exportaciones ICS y TXT con apertura real en Android/iOS.
6. Gradle lint + assemble + widget Android añadido, rotación, app en segundo plano, relanzamiento, TalkBack, fuentes accesibles.
7. iOS SwiftUI / WKWebView: inspección de soporte de archivo/MediaRecorder/Web Share sin prometer equivalencia donde falte.
8. Revisar orden visual vs lectura accesible al modificar prioridad de tarjetas; no aprobar hasta resolver divergencias.
9. Reconcilación Android PR #153/#185 y release gate único #76 **solo con autorización y QA físico**.

**Fase de publicación**: nada del PR #220 debe fusionarse automáticamente ni usarse como prueba de que estas funciones ya están disponibles. El menú muestra estados precisos, no botones falsos de biometría/push/widget privado.
