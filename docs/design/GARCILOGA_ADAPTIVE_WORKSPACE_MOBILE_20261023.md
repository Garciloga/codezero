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


## Corte verificado del 23 oct 2026 · Integración nativa de PR #220

Se añadieron las siguientes piezas nuevas, siempre **en PR de borrador y sin despliegue**:

- Android: `NativeBiometricGate.kt` y conexión en `MainActivity`: protección local opt-in mediante API de biometría/credencial del sistema (Android 11+), únicamente invocable por navegación de usuario desde origen confiable; bloquea visualmente el regreso y nunca reemplaza la sesión Auth o políticas RLS. Se unificaron dos métodos duplicados `onResume/onPause` que bloqueaban la compilación de la rama base.
- Android: permiso `RECORD_AUDIO` solicitado **solo cuando** la web bajo `/mobile` requiere `RESOURCE_AUDIO_CAPTURE`, con origen HTTPS validado, rechazo de cámara y otros recursos, revocación por el SO.
- Android: `StudyReminderReceiver.kt` con aviso local opcional mediante alarma no exacta y `POST_NOTIFICATIONS` opt-in en Android 13+; notificación sin nombres ni progreso privado en pantalla de bloqueo, `receiver exported=false`, rango 1 min–30 días.
- Android: widget estático para abrir Garciloga; sigue sin presentar datos privados.
- iOS: `BrowserState` utiliza `LocalAuthentication` con credencial del dispositivo para bloqueo de regreso opt-in, `UserNotifications` para recordatorio local opt-in y marcador de agente de usuario para mostrar controles nativos únicamente en la app. `project.yml` describe Face ID/cámara/micrófono. **Sin compilación en Xcode ni test de iPhone, no certificar**.
- Centro móvil: enlaces nativos de activación/desactivación del bloqueo, enlace para programar aviso cuando existe fecha válida (manteniendo descarga ICS), grabación de voz con permiso explícito donde esté soportado, y funciones locales previas. Los esquemas `garciloga://...` solo son atendidos por las aplicaciones con origen web validado, no son acciones de permisos en el backend.
- Android: `versionCode=8`, `versionName=1.1.1` para evitar instalar una revisión antigua encima del PR Android 1.1.0 de `versionCode=7`. Requiere build del HEAD actualizado.
- Contratos de regresión: `tests/mobile-native-security.test.mjs` añadido.

### Evidencia de ejecución aislada (no producción)

En Vercel Sandbox con acceso a red denegado, copia del código de la rama sobre entorno Android de compilación y recursos residuales ajenos eliminados para aproximarlo a la rama, JDK y Android SDK ya disponibles:

- Las pruebas `node --test tests/mobile-adaptive-workspace.test.mjs tests/mobile-toolkit-contract.test.mjs` terminaron **8/8 PASS** después de corregir una aserción errónea del propio test.
- Antes de los cambios de biometría/recordatorio, `:app:assembleDebug :app:lintDebug` completó BUILD SUCCESSFUL.
- Tras añadir biometría y audio, el mismo build/lint volvió a completar BUILD SUCCESSFUL; la compilación de Android con recordatorios también terminó **exitCode=0**.
- Las advertencias Android Lint de localización y APIs antiguas no se contabilizan como pruebas de QA física superadas.
- El sandbox de validación se detuvo antes de ejecutar la nueva batería completa del HEAD. **No declarar validado el cambio de versión 1.1.1 ni el test nativo nuevo hasta repetir la comprobación.**
- No se realizó `npm run typecheck` completo de Next.js, ni pruebas E2E, ni compilación de iOS porque el entorno de pruebas de GitHub no ejecutó sus jobs y el sandbox aislado no contenía el proyecto web/paquetes completo.

### Bloqueos que impiden llamar al PR «completo»

1. M2 **Push remoto**: registrar propiedad de Firebase/APNs, claves en secretos protegidos, dispositivo+usuario, preferencias, revocación y servicio servidor; no activar por sí solo.
2. M7 **Widget dinámico**: hoy solo hay widget privado estático Android; WidgetKit iOS y widget de progreso requieren identidad validada, permisos y QA.
3. M10 **Learning Continuity privado**: faltan cifrado por cuenta, revocación de acceso de empresas, contenido offline elegible y reconciliación idempotente en servidor. TXT público no es sincronización.
4. M3/M12 **entrega formal de evidencia y video**: selección/previsualización no acredita competencias. Requiere vincularse con APIs de entrega existentes, consentimiento, retención, permisos y QA.
5. QR cámara en vivo, audio/video según contenedor y activación segura quedan pendientes de pruebas de compatibilidad.
6. Reconciliación de PR nativos #153 y #185, accesibilidad del orden de lectura en Adaptive Workspace, QA físico Android 17 y iPhone, CI y aprobación antes de Zona #76.

No se han modificado Stripe Live, pagos ni permisos de Supabase productivo.


## Certificación reproducida tras recuperación del sandbox · HEAD Android 1.1.1

**Entorno:** sandbox aislado con red denegada, sin secretos de producción, JDK 17 y Android SDK 36 con dependencias de Gradle en caché. Copia del código `mobile/android` de PR #220 sobre el workspace de compilación preexistente; se eliminaron los dos archivos adicionales `NativeTools.kt` y `shortcuts.xml` de otro borrador que no pertenecen a la rama. No se modificó el repositorio remoto fuera del PR.

- `node --test tests/mobile-adaptive-workspace.test.mjs tests/mobile-toolkit-contract.test.mjs tests/mobile-native-security.test.mjs`: **13 pruebas aprobadas, 0 fallidas**.
- `gradle :app:assembleDebug :app:lintDebug --offline --no-daemon`: **BUILD SUCCESSFUL**, 48 tareas (27 ejecutadas, 21 ya actualizadas).
- APK generado solo para QA local: **Android 1.1.1 / versionCode 8**, aproximadamente 877 KB; SHA-256 `4b4ac8b505b04a7d54b3aca2b80a43b20d3a589ecc849d01f810b39d60e74b5f`. La firma es de depuración; **no está certificado ni publicado**.
- Lint: sin errores bloqueantes en la tarea, se observaron **13 advertencias** en el informe (incluidas cadenas sin traducir de la puerta biométrica y compatibilidad de APIs antiguas); deben revisarse antes de distribución comercial.
- CI de GitHub y su cobertura integral **no sustituidos** por esta ejecución. `npm run typecheck`, pruebas E2E web, compilación iOS con Xcode y pruebas en teléfonos reales todavía no ejecutadas en este corte.
- El SHA del APK de arriba pertenece únicamente a la última compilación reproducida de esta sesión, no a una futura fusión de PR #153/#185.

**Prioridad próxima:** corregir advertencias de localización Android; completar M2 push remoto y M10 offline privado seguro mediante servicios autorizados; hacer QA móvil real en Android/iOS y confirmar que todos los controles de densidad respeten accesibilidad. No activar cobros ni lanzar.


## Nuevo checkpoint autónomo · PR #220 · 23 oct 2026

### Código implementado y revisable

1. **QR de cámara en vivo M4:** `app/mobile/mobile-toolkit.tsx` usa `getUserMedia({video, audio:false})` y `BarcodeDetector` cuando está disponible. La cámara se cierra al detener, reconocer código, fallar, ocultar la app o desmontar el componente. Los valores QR se presentan truncados a 2.000 caracteres y nunca abren un enlace automáticamente. Continúa el selector de imagen como fallback.
2. **Permisos Android M4:** `MainActivity` solicita `CAMERA` en tiempo de uso y solo concede el recurso de WebView `RESOURCE_VIDEO_CAPTURE` para la ruta propia `/mobile`, con origen HTTPS validado. Rechaza peticiones mixtas o recursos adicionales; cámara no es requisito del dispositivo para instalar.
3. **Seguridad M1:** `NativeBiometricGate` bloquea el contenido antes de la vista de aplicaciones recientes, revoca el acceso anterior al pasar a segundo plano, mantiene oculto el contenido de la WebView para lectores de pantalla y descarta autenticaciones completadas después de pasar a segundo plano. Copia traducida ES/EN/PT/FR.
4. **Compartir nativo M6:** un toque desde `/mobile` abre `ACTION_SEND` en Android o `UIActivityViewController` en iOS con **URL pública fija**. No comparte rutas autenticadas, cookies ni datos de cursos. Navegador convencional conserva `navigator.share`.
5. **Widget estático iOS M7:** nueva extensión `GarcilogaWidget` con `WidgetKit` y `StaticConfiguration`. La app maneja únicamente `garciloga://open` como enlace externo permitido desde el widget; las acciones de seguridad no se atienden desde enlaces externos. No usa sesiones ni guarda datos privados. Falta compilación con Xcode y dispositivo real.
6. **Permisos WKWebView iOS M4/M9:** `WKUIDelegate` responde con `.prompt` únicamente a cámara o micrófono de marco principal y origen HTTPS confiable dentro de `/mobile`. Deniega permisos de orígenes, rutas, marcos y recursos mixtos no autorizados.

### Evidencia aislada reproducida

- **Pruebas específicas:** `node --test tests/mobile-adaptive-workspace.test.mjs tests/mobile-toolkit-contract.test.mjs tests/mobile-native-security.test.mjs` → **19/19 PASS, 0 fallos**, incluidos QR, seguridad de cámara/audio, widgets iOS y compartir.
- **Android 1.1.1 código 8:** `:app:assembleDebug :app:lintDebug --offline --no-daemon` → **BUILD SUCCESSFUL** en Vercel Sandbox aislado. APK Debug **aprox. 882 KB**, SHA-256 `af1531395dd6bdd661e03b2d77a5f95a42f5c99a20818521bea4f2a768e3784a`; sin firma para distribución, instalación física ni producción.
- **Lint Android:** **10 advertencias** en el informe, menos que 13 del corte anterior. La tarea Lint terminó correctamente. No confundir advertencias con errores fatales o QA superada.
- **Sintaxis web:** 5 archivos TS/TSX parseados con TypeScript 5.9.3 sin errores de sintaxis, **no** es `tsc --noEmit` con toda la plataforma.
- **Configuración iOS:** `project.yml` interpretado correctamente con YAML 2.8.1, widget definido e incorporado a la app y esquema `garciloga` registrado; **no** es un `xcodebuild` ni certificación de App Store.
- Sandbox sin producción: acceso únicamente a registro npm para verificadores aislados, dependencias de Android en caché y compilación offline.

### Pendientes que siguen bloqueando la terminación

- **M2 push remoto:** FCM/APNs, registro/rotación de tokens por dispositivo, permisos del usuario, proveedor y backend autorizado, eliminación tras logout y pruebas de entrega/revocación.
- **M3 y M12 evidencia oficial:** flujo de carga y entrega con permisos/retención, moderación y vínculo a proyectos sin dar por aprobada una actividad local.
- **M7 dinámico:** contexto privado solo con sesión/consentimiento y bloqueo de pantalla; Android/iOS widget actual es acceso seguro, no gráfico de progreso.
- **M10 offline privado:** cifrado por cuenta, clasificación de material, vigencia, revocación, revalidación y sincronización idempotente. TXT público no cuenta como avance formal.
- **QA real:** Xcode/iPhone, Android físico, tamaños 320/360/390/412 px, permisos denegados, accesibilidad de orden visual vs DOM, idioma, estado de sesión, batería, offline/online y firma.
- **Lanzamiento:** conciliación con PR Android #153/#185, CI completa y Zona #76. Sin autorización de merge ni despliegue productivo.

Referencia oficial para permisos WKWebView: https://developer.apple.com/documentation/webkit/wkuidelegate/webview%28_%3Arequestmediacapturepermissionfor%3Ainitiatedbyframe%3Atype%3Adecisionhandler%3A%29


## Checkpoint de desarrollo posterior · Microlecciones nativas offline

### Función nueva M10 parcial, real y limitada
- **Android:** la pantalla de falla de conexión ahora contiene `Practicar sin conexión`. Abre un selector nativo con 3 prácticas públicas incluidas directamente en los recursos del APK: atención al cliente, onboarding y gestión de proyectos; cada una explica claramente que no acredita competencias. Textos en ES/EN/PT/FR.
- **iOS:** el estado de error de red ofrece una acción equivalente en SwiftUI. Presenta las 3 prácticas integradas en una hoja con navegación y cierre, traducciones ES/EN/PT/FR. **No ejecutada en Xcode/iPhone.**
- Ambos mecanismos son independientes de cachés de usuarios, tokens, cuentas, exámenes y calificaciones. No son un sustituto de Learning Continuity cifrado ni de sincronización idempotente.

### Evidencia de este último corte
- `node --test tests/mobile-adaptive-workspace.test.mjs tests/mobile-toolkit-contract.test.mjs tests/mobile-native-security.test.mjs`: **20/20 PASS, 0 fallos**. Se actualizó una aserción de texto después de renombrar el requisito de cifrado; el requisito de datos privados cifrados permanece obligatorio.
- `gradle :app:assembleDebug :app:lintDebug --offline --no-daemon`: **BUILD SUCCESSFUL**, 48 tareas (27 ejecutadas, 21 sin cambios); 10 advertencias Lint sin fallo de tarea.
- APK **Debug** Android 1.1.1 (código 8), ~886 KB; SHA-256 `eff90466f148a5f34ec94af95048c4298660e60762e7c6e203442a2763671590`. Borrador **sin** pruebas físicas, firma comercial ni publicación.
- Los verificadores YAML y TypeScript citados en el checkpoint anterior permanecen válidos para los archivos allí examinados; este corte añade SwiftUI y recursos Kotlin, por lo que **todavía exige Xcode y QA físico**.
- Queda cerrado en código el acceso offline a **material público básico**, no el trabajo completo M10. Siguen pendientes M2, evidencias formales, widgets de progreso con privacidad y sincronización de datos evaluables.

**No fusionado con main ni Zona de abordaje #76; no desplegado a Vercel ni distribuido como APK.**


## Decisión operativa · 23 oct 2026 · Lanzamiento gradual, sin E2E exhaustivo obligatorio

El propietario autoriza **reducir las pruebas E2E previas** y corregir defectos no críticos en versiones incrementales tras el despliegue. No equivale a aprobar una fusión/despliegue inmediato ni a declarar funciones incompletas como disponibles. Mantener #220 como borrador hasta decisión explícita de lanzamiento.

### Cambio de metodología
- **Se posponen** las matrices E2E amplias y el recorrido exhaustivo de todas las combinaciones de módulos, idiomas, pantallas y dispositivos. Se documentan hallazgos posteriores y se corrigen mediante hotfixes, evitando bloquear funcionalidades independientes.
- **No se posponen**: compilación/TypeScript y configuración válidas, autenticación de /mobile, aislamiento de organización y datos de usuario, permiso/denegación de cámara y audio, ausencia de exposición de datos personales, protección de pagos y prohibición de acreditar progreso sin validación del servidor. Las pruebas mínimas pueden ser manuales y enfocadas, no una suite E2E completa.
- **Android:** antes de distribuir APK, comprobar instalación/apertura en al menos un teléfono físico, acceso e inicio de sesión, retorno a segundo plano/biometría, uso y rechazo de permisos, ausencia de desbordamiento y franjas de safe-area. La compilación/lint ya ejecutada no sustituye estas comprobaciones.
- **iOS:** publicar solo tras Xcode, instalación en iPhone, firma y permisos; se puede lanzar primero la web y Android si iOS aún no está lista. No prometer paridad antes de compilar.
- **Backend/Stripe:** no modificar Stripe Live, facturación ni políticas RLS como parte de esta relajación. Cambios sensibles mantienen revisión propia y autorización explícita.

### Interruptor de emergencia implementado
- \`lib/mobile-release.ts\`: \`mobileToolboxPaused()\`.
- \`GARCILOGA_MOBILE_PAUSED=1\` (valor del entorno **en servidor**) oculta la entrada al Centro móvil en \`/inicio\` y redirige \`/mobile\` a \`/inicio\`.
- El valor por defecto conserva el Centro móvil visible; no se habilita ni cambia configuración de producción en este PR.
- Aplicar o revertir requiere un **nuevo despliegue web**. No desinstala APK/IPA previas ni desactiva funcionalidades nativas instaladas. No suspende el resto de los módulos académicos.
- Se recomienda probar el interruptor en preview antes de la primera publicación.

### Nuevo avance funcional M5: recomendaciones Pocket Coach
- \`app/mobile/page.tsx\` lee opcionalmente \`private_practice_progress\` con cliente Supabase del propio usuario \`getServerUser()/createServerSupabase()\`, \`eq("user_id",user.id)\`, RLS y validación \`validPracticeProgress\`. Sin service role ni identificadores aportados por el cliente.
- \`microlearningPlan(role,passed,3)\` del motor académico existente elige hasta 3 prácticas relevantes y enlace \`/practice#sample-...\` a la muestra real; las recomendaciones no equivalen a competencia profesional certificada.
- Falla sin bloquear la ruta si el backend o RLS no devuelven prácticas; mantiene las 5 tarjetas orientativas estáticas.
- No añade escrituras, cambios de cuota, aprobación académica o carga de evidencias.
- Pruebas enfocadas: dos contratos de código **PASS** (personalización y feature flag), y ejecución real Node 22 con \`--experimental-strip-types\` de \`microlearningPlan\` con roles distintos + \`mobileToolboxPaused\` **PASS**. El typecheck integral, visual/UX de móvil y QA físico permanecen pendientes.

### Criterio de presentación comercial
La primera versión que salga a producción debe mostrar con claridad qué funciones son locales y cuáles siguen en desarrollo. M2 push remoto, M3/M12 carga formal de evidencias, M7 widget privado dinámico y M10 sincronización de progreso offline **no pueden anunciarse como terminados** por el solo hecho de reducir E2E. Habilitarlas progresivamente con infraestructura, control de acceso y verificación específica.

### Flujo recomendado
1. **Incremento web:** recuperar compilación + checks breves de login/selección de ruta/permisos y confirmar \`GARCILOGA_MOBILE_PAUSED\`; desplegar solo con aprobación.
2. **Incremento Android:** instalación/debug/release, smoke físico y distribución gradual; cambios incrementales correctivos.
3. **Incremento iOS:** generar con Xcode, firmar y probar en iPhone antes de distribuir.
4. **Incrementos nativos/back-end posteriores:** push, entrega de evidencias, widgets con progreso y aprendizaje cifrado sin conexión, con sus pruebas de seguridad respectivas.


## Incremento lean M2 · Bandeja de avisos móviles (no push)

- \`app/mobile/mobile-notices.tsx\` añade botón **Consultar avisos** y actualización manual, con \`fetch('/api/notifications', {credentials:'same-origin',cache:'no-store'})\`, aborta peticiones anteriores al refrescar o desmontar, muestra hasta cinco avisos no leídos y enlaza a la bandeja oficial.
- Reutiliza el endpoint \`GET /api/notifications\` ya protegido por \`workspaceUser\` y RLS. No crea tablas, tokens, permisos nuevos, timers de sondeo ni notificaciones intrusivas; evita gastos de consultas automáticas. No mantiene avisos en \`localStorage\` ni cachés offline.
- \`lib/mobile-notice-links.ts\` valida de manera independiente cada entrada y admite exclusivamente rutas internas relativas, rechazando esquemas externos, \`//\`, barras invertidas, controles y secuencias de escape problemáticas. Recorta y valida los campos que se muestran; los atributos extra recibidos de la API se descartan.
- Si \`incomplete\` llega en la API, presenta aviso de fuente no disponible; el usuario puede consultar \`/notifications\`. Sin conexión ofrece error recuperable.
- \`tests/mobile-notice-links.test.mjs\`: **2/2 pruebas unitarias ejecutadas y aprobadas** con Node 22 (strip types), incluyendo rechazo de vínculos maliciosos y datos no autorizados. Sin E2E.
- M2 **push remoto** continúa pendiente hasta FCM/APNs, consentimiento, baja y endpoint servidor; esta implementación es exclusivamente **avisos dentro de la app con actualización manual**.

Se mantiene la decisión de lanzar por incrementos con E2E exhaustivos diferidos, pero autenticación, permisos y seguridad de datos no se consideran opcionales.


## Checkpoint PR #220 · Continuación «hasta lista» · 23 oct 2026

### Entregas adicionales guardadas en la misma rama

**M10: apuntes opt-in cifrados por cuenta, alcance deliberadamente acotado.**
- Archivos: \`lib/mobile-offline-crypto.ts\`, \`lib/mobile-offline-store.ts\`, \`app/mobile/private-mobile-notes.tsx\`; la página \`/mobile\` pasa el UUID de la sesión a través de \`MobileToolkit\`.
- AES-GCM 256 con IV aleatorio de 96 bits, sal aleatoria de 128 bits y derivación PBKDF2 SHA-256 de 250.000 iteraciones con frase de acceso aportada por el usuario (12 a 256 caracteres). AAD vinculado al UUID de cuenta, versión y caducidad.
- IndexedDB guarda **solo texto cifrado**, sal, IV y fecha. La clave y frase de acceso no se guardan. Guardado opcional, nota de hasta 5.000 caracteres, caduca a los siete días; el usuario puede borrarla.
- Importante: para acceder sin red, la ruta web \`/mobile\` debe permanecer abierta o haber podido cargar; **no funciona todavía al relanzar completamente sin red**. No es almacenamiento de evaluaciones, progreso acreditado ni sincronización entre equipos.
- Pruebas de criptografía: **3/3 PASS** en Node 22. Probadas frases erróneas, manipulación del objeto, otras cuentas, expiración y aleatoriedad. Verificación estricta TypeScript de librerías + componente React **PASS** en entorno aislado.
- No se ha solicitado migración ni escrito a Supabase. El borrado por política de expiración sucede cuando el dispositivo vuelve a leer el registro.

**M12: grabación directa de video para simulaciones.**
- Archivo: \`app/mobile/mobile-video-recorder.tsx\`, insertado en \`/mobile\`. Arranca a petición con video solamente y cámara frontal preferida (sin micrófono), limita a 60 segundos y 25 MB, detiene pistas de la cámara al terminar/ocultarse/desmontarse; muestra vista previa y descarga local.
- No se envía, califica, examina ni comparte sin acción adicional; selector de archivo previo queda disponible como alternativa. Si MediaRecorder/permiso no existe, se comunica la limitación.
- **2/2 verificaciones de contrato PASS** y \`tsc --noEmit --strict\` del componente **PASS** en entorno aislado. No se probó la cámara física.

**Corrección visual Android: integración cuidadosa de PR #185, sin fusionarlo.**
- Archivo: \`mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt\`. Adapta márgenes nativos a WebView >=M136 (safe-area CSS), trata IME en versiones >=M139 y conserva márgenes antiguos de respaldo. El panel offline sigue con sus propios insets; color de iconos de estado/navegación se adapta a encabezado privado.
- Conserva biometría, captura restringida, recordatorios, webview y widget del PR #220. No se mezclan los archivos ajenos de PR #153.
- Test incorporado \`tests/android-edge-to-edge.test.mjs\`: **3/3 PASS**.
- Android **Gradle :app:assembleDebug :app:lintDebug → BUILD SUCCESSFUL**, 10 advertencias Lint sin fallo bloqueante en el sandbox. APK Debug en esta compilación, SHA256 \`7bf82e6f78e6f85e8a41ebffab0ffedc5fdc00ffbd9f3c6edafc999e09730249\`. Se trata de build de laboratorio, no APK comercial firmado ni prueba visual en teléfono.
- La compilación de Android tiene el código Android HEAD de este corte, pero no certifica los cambios recientes de interfaz web que se cargan desde el servidor.

### Puertas mínimas antes de publicar un primer incremento (E2E exhaustivos diferidos)

1. Compilación web completa de Next.js y TypeScript del **checkout completo**, no únicamente pruebas de componentes aislados. Confirmar contrato de variables de entorno sin revelar secretos.
2. Login, cambio de cuenta, acceso \`/mobile\`, rechazo de acceso no autorizado, origen y permisos de cámara/micrófono, datos de otros usuarios y empresas; prueba negativa breve para cada ruta sensible.
3. Permisos y privacidad en Android real, arranque, logout, safe-area en 320/360/390/412 px, claro/oscuro, teclado y retorno con biometría; prueba visual del corte de texto.
4. Xcode + iPhone real para construir, instalar y verificar los módulos iOS (incluido WidgetKit). Sin ello, iOS puede permanecer aparte del lanzamiento web/Android.
5. Antes de dar por completa M2, conectar proveedor push (FCM/APNs), consentimiento y tokens rotables/revocables. Antes de acreditar M3/M12, habilitar entrega de evidencia autorizada y evaluación en servidor. Antes de dar por completo M10, cifrado de materiales académicos privados, revocación y sync idempotente; no usar el ejercicio local para simularlo. M7 widget dinámico privado sigue pendiente de identidad.
6. Aprobación de despliegue, conciliación de ramas nativas y método de rollback, sin tocar cobros Live ni producción de Supabase sin orden expresa.

**Estado del PR: DRAFT, listo para continuar iteración, no certificado para lanzamiento.** Se respetó la decisión del propietario de diferir matrices E2E amplias; los controles de acceso y privacidad esenciales permanecen obligatorios.


## Validación conjunta del corte actual · 23 octubre 2026
- Sandbox Vercel aislado, snapshot de herramientas Android y **archivos del PR #220 sincronizados expresamente**.
- Comando: `node --experimental-strip-types --test tests/mobile-adaptive-workspace.test.mjs tests/mobile-toolkit-contract.test.mjs tests/mobile-native-security.test.mjs tests/mobile-notice-links.test.mjs tests/mobile-offline-crypto.test.mjs tests/mobile-capture-contract.test.mjs tests/android-edge-to-edge.test.mjs` → **33/33 PASS, 0 FAIL**. Mayoritariamente pruebas unitarias/contratos; **no E2E**.
- En el mismo corte, Android compiló antes con `:app:assembleDebug :app:lintDebug --offline --no-daemon`: **BUILD SUCCESSFUL** para el MainActivity actual con safe-area PR #185, widget, biometría y permisos; 10 advertencias Lint no bloqueantes.
- TypeScript estrictamente verificado en módulos de cifrado, IndexedDB, notas y video React; **no equivalente** a `npm run typecheck` de toda la plataforma.
- Pendientes confirmados para lanzamiento completo: web Next build completo, acceso/autorización de almacenamiento de evidencias formales, push FCM/APNs y token management, sincronización offline evaluable, widget dinámico privado, compilación Xcode, smoke en Android/iPhone físico y autorización de despliegue. Ninguna cuenta, pago ni servidor productivo fue modificado.
- La tarea recurrente diaria de continuación del PR #220 fue restablecida de forma explícita. No fusionará ni desplegará automáticamente.


## Checkpoint adicional de accesibilidad · 23 oct 2026

**Problema detectado y corregido en esta ejecución:** la preferencia de prioridad móvil cambiaba el orden **visual** de bloques de Inicio con CSS \`order\`, sin cambiar el orden del DOM. Para lectores de pantalla y navegación con teclado eso podía presentar el resumen y la siguiente actividad en distinto orden al visible.

**Cambios reales en el PR #220:**
- \`app/adaptive-workspace-mobile-20261023.css\`: eliminado el reordenamiento visual \`order\` de KPI y misión. Añadido enlace de acceso destacado únicamente en móvil, con objetivo de 44px o más y anillo de foco visible.
- \`app/components/home-personalizer.tsx\`: la configuración móvil ahora se denomina **Acceso destacado** (ES/EN/PT/FR), alternando entre un enlace a Continuar mi ruta o Mi resumen. Se conservan la densidad Compacta/Cómoda y preferencias locales por cuenta.
- \`app/inicio/focus-home.tsx\`: los objetivos \`#mission-title\` y \`#gx-home-overview\` son enfocables programáticamente (\`tabIndex=-1\`); CSS reserva margen para que la cabecera flotante y safe-area no cubran el objetivo.
- \`tests/mobile-adaptive-workspace.test.mjs\`: se agregó una prueba para impedir que reaparezca CSS \`order\` y asegurar enlaces/objetivos accesibles. El test se volvió a ejecutar tras adaptar la aserción al nuevo marcador \`tabIndex\`.

**Evidencia de este incremento**: \`node --test tests/mobile-adaptive-workspace.test.mjs\` → **4/4 PASS** en Vercel Sandbox aislado, sin E2E. Esta es validación estructural; falta comprobación real con TalkBack, VoiceOver y anchuras 320/360/390/412 px. No se ejecutó \`npm run typecheck\` del checkout completo en esta ejecución.

**Estado general sin cambios**: PR #220 Draft, sin fusionar/desplegar; siguen faltando push remotas FCM/APNs, entrega formal y protegida de evidencias, widgets privados dinámicos, sincronización académica offline y compilación iOS con Xcode. Se mantienen gates mínimos críticos, con E2E amplios diferidos por decisión del propietario.


## Segundo checkpoint 23 octubre · Accesibilidad y háptica (PR #220)

**Accesibilidad de Adaptive Workspace:** se retiró el reordenamiento CSS visual que no coincidía con el DOM y se sustituyó por atajos destacados accesibles y verdaderamente enfocables a \`#mission-title\` o \`#gx-home-overview\`. Los destinos reservan margen para cabecera flotante/safe-area. Configuración disponible en ES/EN/PT/FR. \`tests/mobile-adaptive-workspace.test.mjs\` **4/4 PASS** en ejecución aislada, todavía sin lector de pantalla físico.

**M11, equivalencia nativa básica añadida:** \`garciloga://haptic/tap\` se muestra únicamente tras activar la casilla de respuesta táctil en \`/mobile\`. Android \`MainActivity\` requiere \`request.hasGesture()\` y origen actual HTTPS propio en \`/mobile\` antes de llamar a \`performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)\`. iOS \`BrowserContainer\` requiere enlace explícito del usuario desde origen de confianza y \`/mobile\`, y utiliza \`UIImpactFeedbackGenerator(style:.light)\`. Los navegadores compatibles mantienen \`navigator.vibrate\` como alternativa al interactuar. No es una capa háptica universal en todos los controles; depende del soporte y configuración del teléfono.

**Verificación de este corte**:
- \`node --test tests/mobile-haptics.test.mjs\` → **3/3 PASS**, validación estructural de permisos, origen y opt-in.
- \`gradle :app:assembleDebug :app:lintDebug --offline --no-daemon\` → **BUILD SUCCESSFUL** (53 segundos en sandbox con dependencias Android preinstaladas), **10 advertencias** de Lint; SHA-256 del APK debug de esta compilación: \`170c89e50218b07d21554292b7b5f0dec608583ec3302bb274037cb57e26883c\`.
- iOS quedó con Swift actualizado **sin xcodebuild ni prueba real**; no se publicó ninguna versión ni APK.
- La batería integral de Next.js/TypeScript y la prueba de instalación física **no se ejecutaron en este corte**. No atribuir resultados generales previos a los cambios recién añadidos.

### Puertas abiertas
M2 notificaciones push remotas con proveedor/credenciales, M3 entrega de evidencia académica en servidor, M7 widgets privados dinámicos, M10 sincronización académica idempotente/offline, Xcode y QA mínimo físico siguen pendientes. La reducción acordada de E2E **no exime** controles básicos de autenticación/RLS, privacidad, permiso de cámara/micrófono, pagos y apertura de app. \`PR #220\` continúa DRAFT sin fusión, producción o distribución.


## Integración consolidada · 23 de octubre de 2026 · PR #153 + PR #185 + PR #220

**Resultado:** los componentes compatibles de calidad Android del PR #153 y la adaptación de áreas seguras del PR #185 están integrados en la rama de desarrollo del PR #220. No se fusionaron estos PR individuales con `main`, ni con la Zona de abordaje #76, ni se alteró producción.

### Cambios de Android del PR #153 incorporados
- `NativeTools.kt`: búsqueda contextual en WebView, contador de resultados y siguiente/anterior, diálogo Android de imprimir/guardar PDF, compartir el enlace público, abrir Descargas y mantener la pantalla activa bajo elección del usuario.
- Para cumplir el objetivo de **máxima visibilidad en móvil**, el menú se invoca desde `/mobile` mediante un toque expreso y un origen confiable (`garciloga://tools/menu`), sin añadir la cabecera permanente de 48dp propuesta en #153.
- `AndroidManifest.xml` y `res/xml/shortcuts.xml`: accesos del launcher `Continuar` y `Ayuda`; destinos limitados a `/inicio` y `/help/tickets` sobre la URL HTTPS configurada. Si la app ya está activa se pide confirmación antes de cambiar de página.
- Recursos oficiales importados: `brand_wordmark.xml`, `ic_launcher_foreground.xml`, `splash_icon.xml`; se incorporaron 18 cadenas adicionales por idioma (es/en/fr/pt), sin eliminar las traducciones nativas creadas en #220.
- `MainActivity.kt` conserva manejo de permisos temporales, biometría, recordatorios, respuesta háptica, widget y edge-to-edge de #220. Se actualizó la marca de User-Agent a `GarcilogaAndroid/1.1.1`, utilizada **solo** para elementos visuales, nunca autenticación.
- `mobile/android/README.md` actualizado con alcance integrado y restricciones de QA.

### Contrato real de evidencias
- El Centro móvil agrega la acción **Reportar fallo con captura** enlazada a `POST /api/support/tickets`, sin crear endpoints sensibles nuevos.
- Usa la sesión web, rate-limit existente, `request_id` idempotente y procesamiento de imágenes en el backend (JPG/PNG/WebP, máximo 2 MB, normalización por Sharp, almacenamiento privado y journal). No crea ni aprueba evaluaciones, proyectos o portafolios.
- `tests/mobile-support-evidence.test.mjs` → **2/2 PASS**, más `tests/mobile-evidence-support.test.mjs` para el contrato del otro incremento.
- **M3 académica** sigue parcialmente pendiente: una captura de soporte no debe anunciarse como evidencia académica certificada.

### Evidencia de compilación y regresión del ensamblaje
- En Vercel Sandbox Android aislado: `gradle :app:assembleDebug :app:lintDebug --offline --no-daemon` → **BUILD SUCCESSFUL**, 48 tareas (27 ejecutadas y 21 al día); 10 avisos de Lint no bloqueantes.
- APK **debug** ensamblado en este corte, SHA256 `c673358bb5ba90064b6d68de158a817b48a614a737eb210f7d16ee77e4042324`. El APK no se distribuyó ni tiene certificación física.
- `node --test tests/android-pr153-integration.test.mjs` → **3/3 PASS**, cobertura estructural de herramientas bajo demanda, shortcuts con destinos fijos, vectores oficiales y cuatro locales. `tests/mobile-support-evidence.test.mjs` → **2/2 PASS** en el mismo sandbox.
- El código Android compilado es la rama integrada a la hora de la prueba. Los cambios posteriores en el frontend web o el README no implican nueva instalación o build de Android.
- La prueba integral de Next.js, instalación Android/iOS física, compilación Xcode, los proveedores push FCM/APNs y la sincronización académica cifrada siguen fuera del alcance verificado.

### Política de integración y despliegue
- El PR #220 **permanece DRAFT** para preparar el siguiente lanzamiento; no mezclar cambios de la Zona #76 a ciegas, porque #76 acumula muchas áreas distintas y está marcado con conflictos propios.
- Se mantiene el acuerdo de **diferir los E2E exhaustivos**, sin reducir el smoke de acceso y aislamiento, permisos, privacidad, inicio real, compilación y operación de cobros.
- Para un primer lanzamiento gradual: construir el proyecto web completo, confirmar un teléfono Android real, un flujo de login y un ticket seguro, validar franja superior/inferior, y decidir con aprobación explícita la integración a Zona de abordaje.
- Todo módulo que no haya superado su activación real permanece marcado como parcial/no disponible en la interfaz. No hacer promesas de push, evaluaciones offline o widgets privados.


## Checkpoint integrado · Evidencia soporte, avisos opt-in y widgets diarios

**Novedades reales incluidas en la misma rama del PR #220:**

- **M3 · captura de soporte con entrega formal:** `app/mobile/mobile-support-evidence.tsx` crea un ticket desde la app con captura JPG/PNG/WebP opcional (máx. 2 MB), asunto y descripción, reutilizando `POST /api/support/tickets` que ya autentica al usuario, verifica origen, aplica rate limit, normaliza la foto y utiliza almacenamiento privado con journal de recuperación. El UUID idempotente lo crea el servidor en `app/mobile/page.tsx`. **No son evidencias académicas ni se otorgan créditos/certificados**.
- **M2 · avisos opcionales en primer plano:** `app/mobile/mobile-notices.tsx` permite activar «Revisar avisos al volver a la aplicación». Solo consulta `/api/notifications` tras consentimiento, al abrir o al regresar si han pasado al menos dos minutos. Usa sesión actual y descarta peticiones abortadas. **No son push FCM/APNs**, no consulta en segundo plano y no envía datos a servicios externos.
- **M7 · widgets de reto diario público:** `GarcilogaWidgetProvider.kt` actualiza un texto público al día usando `RemoteViews` y `Calendar.DAY_OF_YEAR`, con `appwidget-provider updatePeriodMillis=86400000`; `GarcilogaLauncherWidget.swift` ofrece siete entradas de calendario y `.atEnd` para refrescar cada día. ES/EN/PT/FR; sin identidad, progreso, tokens o calificaciones. **Widget personalizado de progreso continúa pendiente**, sujeto a privacidad y QA.
- Copia visual compatible con los cuatro idiomas donde la función lo exige; controles de apoyo y tamaño táctil añadidos en `mobile.css`.

**Evidencia verificable de este incremento:**

- Vercel **Preview, no producción** de commit `33617770c3a83d925060df15ca405a1cd12d06ae`: deployment `dpl_2V7Ji2ZE3DJd9pJkPZm4aFHiCki1`, estado **READY** y `next build` reportó «Compiled successfully», seguido de la fase TypeScript. Este despliegue no contiene necesariamente todos los commits posteriores de avisos/widget.
- `node --test tests/mobile-evidence-support.test.mjs tests/mobile-foreground-notices.test.mjs tests/mobile-widget-daily.test.mjs`: **5/5 PASS, 0 FAIL** en sandbox independiente. Son contratos/guardias; **no E2E**.
- Android compilado desde archivos actualizados del PR, incluyendo `NativeTools.kt`, `shortcuts.xml`, widget y permisos: `:app:assembleDebug :app:lintDebug --offline --no-daemon` → **BUILD SUCCESSFUL**, 10 advertencias Lint no bloqueantes. SHA256 APK depuración del entorno aislado: `8c9586f5742f64c3450a6fbe3f00cacaa6b8f6af73f0e4969c1666d23a1ca5ae`. **No se instala, publica ni firma como release**.
- WidgetKit iOS validado solo por código y pruebas de contrato, **sin Xcode ni simulador/iPhone**.
- Los intentos iniciales de Gradle fallaron por archivos del proyecto omitidos en la copia aislada (`shortcuts.xml` y `widget_background.xml`); tras sincronizarlos desde la rama, la compilación final tuvo éxito. No confundir fallos del sandbox parcial con fallos de compilación del repositorio.

**Gates que siguen abiertos:** push remotas FCM/APNs con tokens, consentimiento y backend; evidencia académica con rúbricas autorizadas; widgets privados dinámicos; sincronización acreditable offline; Xcode e instalación física de Android/iPhone; revisión de permisos, privacidad, autenticación/RLS y facturación antes del lanzamiento. El usuario acordó diferir E2E extensos, no pruebas críticas. **PR #220 permanece Draft y no fusionado, sin producción modificada**.


## Integración reforzada PR #220 · último corte del 23 octubre

**Se integraron directamente en el mismo PR, sin fusionar con main ni distribuir APK/IPA:**

- Capturas para **soporte privado**: `app/mobile/mobile-support-evidence.tsx` y `/mobile` usan el endpoint existente `POST /api/support/tickets`; JPG/PNG/WebP opcional <=2 MB, datos de incidencia requeridos, UUID de solicitud generado en servidor; el endpoint existente verifica origen/sesión, límites, normalización y journal privado. Es evidencia de soporte; **no evalúa ni acredita aprendizaje**.
- Avisos móviles **opt-in en primer plano**: `app/mobile/mobile-notices.tsx` puede consultar el inbox al volver al Centro móvil, a lo sumo una vez cada dos minutos, sin sondeo en segundo plano. Hay señal accesible de nuevos avisos respecto de la consulta anterior y se informa que **push remoto todavía no está disponible**.
- Widget con reto público diario en ambos sistemas: Android `GarcilogaWidgetProvider` y `widget_garciloga.xml` giran texto de práctica no privada con actualización diaria; iOS `GarcilogaLauncherWidget` usa timeline de siete días y cambio diario. ES/EN/PT/FR. **No se muestran calificaciones, cursos privados ni identidad**. El widget de progreso privado seguirá condicionado a autorización y QA.
- Recuperación PWA offline segura: `app/offline/page.tsx` ahora ofrece tres prácticas públicas de 3 minutos para cuando no hay red; el Service Worker existente solo guarda la página pública de offline sin cookies, iconos y archivos estáticos, nunca HTML de sesión ni respuestas de `/api`. No se concede avance por esas prácticas.

**Verificaciones observadas en esta ejecución:**

- `tests/mobile-evidence-support.test.mjs`, `tests/mobile-foreground-notices.test.mjs`, `tests/mobile-widget-daily.test.mjs`: **5/5 PASS**, pruebas de contrato/seguridad específicas; no E2E.
- `tests/mobile-offline-shell.test.mjs`: **2/2 PASS** en sandbox aislado.
- Android `gradle :app:assembleDebug :app:lintDebug --offline --no-daemon`: **BUILD SUCCESSFUL**, 10 advertencias Lint no bloqueantes, verificado tras sincronizar los archivos reales de la rama incluidos `NativeTools.kt`, `shortcuts.xml` y `widget_background.xml`. SHA-256 del APK **debug** `8c9586f5742f64c3450a6fbe3f00cacaa6b8f6af73f0e4969c1666d23a1ca5ae` (no firmado para release ni testeado en hardware).
- Dos despliegues **Preview, nunca producción**: `dpl_2V7Ji2ZE3DJd9pJkPZm4aFHiCki1` (SHA `33617770`) y `dpl_5yEJGNqK3oWPQan4m3vf3zVky6KF` (SHA `b2f7e039`), ambos con estado **READY** después del build Next.js. El último preview incluye capturas, avisos y widgets en la rama hasta ese SHA; **no incluye necesariamente cambios posteriores como la página offline**.

**Pendiente real antes de considerar 12/12 listas:** push FCM/APNs con proveedores/credenciales, entrega de evidencia **académica** autorizada, widget dinámico privado por cuenta, sincronización offline de progreso/idempotencia y revocación, Xcode/QA físico Android e iOS, autorización de lanzamiento. Los E2E exhaustivos permanecen diferidos a petición del propietario; **los controles mínimos de seguridad no**. El PR sigue **DRAFT / NOT MERGED**.

## Integraciones de servidor completas · 23 oct 2026 (Claude)

Las cuatro integraciones pendientes quedan programadas y probadas en servidor; todas apagadas por bandera hasta tener llaves/QA.

| Pieza | Código | Bandera | Qué falta (no es código) |
| --- | --- | --- | --- |
| **M2 Push remoto** | Migración `20261025150000`: `mobile_devices` (token por instalación, consentimiento por categoría, revocación; un token que cambia de cuenta se retira de la anterior) y `mobile_push_outbox` alimentada por trigger desde la bandeja. Envío en `lib/mobile-push-server.ts`: FCM HTTP v1 (JWT RS256 de cuenta de servicio) y APNs HTTP/2 (JWT ES256). Texto genérico por categoría; la notificación abre la ruta interna. Tokens inválidos se retiran solos. Trabajo de operación `push.dispatch` cada 5 min. | `GARCILOGA_MOBILE_PUSH=1` + `FCM_SERVICE_ACCOUNT_JSON` y/o `APNS_KEY_P8`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID` (`APNS_ENV=sandbox` en pruebas) | Proyecto Firebase (gratis) y propiedades Gradle `fcmProjectId/fcmAppId/fcmApiKey/fcmSenderId`; Apple Developer Program + llave APNs; QA en teléfonos. |
| **M3/M12 Evidencia formal** | `learning_mobile_evidence` + bucket privado `academic-mobile-evidence`. Subida directa con URL firmada (evita el límite de 4.5 MB de Vercel), verificación del contenedor por bytes, fotos re-codificadas a WebP (sin EXIF), adjunto solo a entregas propias sin revisión, máximo 5, retención 12 meses (`evidence.retention`), retiro antes de revisión. Quien revisa con permiso de gestión la ve en `/role-training/review`. | `GARCILOGA_MOBILE_EVIDENCE=1` | Aplicar migración en QA; QA de cámara/subida. |
| **M7 Widget privado** | Token `gw_…` aleatorio, solo su hash en BD, 30 días, revocable. `GET /api/mobile/widget` devuelve solo conteos (pendientes, vencen en 7 días, avisos sin leer). Android: `GarcilogaWidgetData` + proveedor; iOS: `Shared/WidgetShared.swift` en App Group. | `GARCILOGA_MOBILE_WIDGET=1` | Compilar Android/iOS; firmar App Group en iOS; QA físico. |
| **M10 Sincronización offline** | Práctica guardada sin conexión en IndexedDB (una instantánea por cuenta) y `POST /api/mobile/sync` idempotente por `mutationId`. Si otro dispositivo guardó antes, el servidor conserva sus datos y suma las prácticas marcadas offline. Nunca exámenes ni evidencias. Corrige la detección de conflicto (`40001`) en `/api/practice-progress`. | `GARCILOGA_MOBILE_SYNC=1` | QA autenticado en dos dispositivos. |

**Nativo:** Android 1.2.0 (versionCode 9) agrega Firebase Messaging, que solo se inicializa si la compilación trae configuración FCM (auto-init y analítica apagados). Las acciones `garciloga://device/identify`, `push/register`, `widget/token` y `widget/clear` solo se aceptan por toque en `/mobile` del origen confiable; la respuesta llega a la web como evento `garciloga-native`. Sigue sin haber puente JS→nativo. iOS: `PushRegistrar` (APNs), entitlements `aps-environment` y App Group, esquema compartido con pruebas.

**Compilación:** Android y iOS **no se compilaron en este entorno** (sin Android SDK por política de red, sin macOS). `android-apk.yml` ahora compila en cada PR que toque `mobile/android`. iOS: `cd mobile/ios && ./build-ios.sh` en una Mac con Xcode y XcodeGen.

**Pruebas:** `scripts/mobile-integrations-db-check.mjs` (PGlite, 5 comprobaciones de permisos, consentimiento, cola, widget, evidencia y sincronización), `tests/mobile-server-integrations.test.mjs` (7: firmas JWT verificadas, payload sin datos privados, clasificación de errores, detección por bytes, token y fusión). Suite completa 1091/1091, typecheck y build OK.


## Checkpoint de revisión y compilación · 23 oct 2026 · integración aportada

### Avances verificados en este corte
- Se revisó el nuevo código incorporado en PR #220 para **FCM/APNs, evidencias académicas, widget con autorización independiente, y sincronización de práctica offline**. Existe implementación de rutas y servicios, todavía bajo banderas `GARCILOGA_MOBILE_PUSH`, `GARCILOGA_MOBILE_EVIDENCE`, `GARCILOGA_MOBILE_WIDGET` y `GARCILOGA_MOBILE_SYNC`; la existencia del código no equivale a proveedor configurado ni a lanzamiento.
- **Web:** Preview Vercel del commit `48749f38e97744e07f74ef73fb594470af42ef91` en estado **READY**, `dpl_5Rvo9JmwAzmRa9r6ke6DrUNpoVvW`; el commit es anterior al parche de cifrado descrito abajo.
- **Android:** reconstrucción del código añadido versión **1.2.0, versionCode 9**, con Firebase Messaging 24.1.0: `assembleDebug` + `lintDebug` **BUILD SUCCESSFUL**, 48 tareas, **16 advertencias** Lint; APK debug 2.5 MB con SHA-256 `f48fc2ba124d1f6fec651bbfe08c8b7bb0ccad51212d5bf10cf4d12045175b99`. Sin firma de distribución ni instalación en Samsung.
- **Backend/migración:** `scripts/mobile-integrations-db-check.mjs` en PGlite reportó **5/5 PASS**, incluyendo consentimiento push, RLS/privacidad, token de widget, autorización de evidencia y libro de idempotencia. `tests/mobile-server-integrations.test.mjs`: **7/7 PASS** (firmas FCM/APNs, formatos, sanitización y conflictos).
- **Supabase QA:** se aplicó exitosamente, **solo en QA** (`lfbviwinvgcydgcpfezp`), la migración del archivo `supabase/migrations/20261025150000_mobile_server_integrations.sql`, registrada mediante el conector como `mobile_server_integrations_pr220_qa`. Se comprobó inmediatamente que existen `mobile_devices`, `mobile_push_outbox`, `learning_mobile_evidence` y `mobile_sync_mutations`, todas con RLS habilitada y sin acceso anónimo de lectura. Las tablas internas push/sync y dispositivos no conceden SELECT general por tabla a usuarios autenticados. Conteos iniciales QA de dispositivos y mutaciones: cero. **Ninguna migración aplicada a producción**.
- **iOS:** el `project.yml` pasó parseo YAML y validación de targets Garciloga, GarcilogaWidget, GarcilogaTests, sus grupos de acceso y dependencias; **xcodebuild no disponible** en Linux, por lo que IPA/iPhone siguen NO RUN.

### Corrección P0 de privacidad offline incluida en el PR
El primer código de `lib/mobile-sync-queue.ts` guardaba `PracticeProgress` en texto legible en IndexedDB. Ahora se almacena **únicamente una envoltura cifrada** usando AES-256-GCM, IV aleatorio por guardado, AAD vinculado a la cuenta y fecha de expiración, y una clave local aleatoria `CryptoKey` no exportable guardada en otro almacén IndexedDB del mismo origen. Expiración a siete días, `mutationId` aleatorio criptográfico; nuevos guardados mantienen la revisión base y nunca contienen exámenes ni resultados certificados.
- La actualización del almacenamiento IndexedDB de **v1 a v2 elimina las antiguas prácticas locales pendientes sin cifrar** por seguridad. Las prácticas **ya enviadas y confirmadas en servidor no se borran**, pero un usuario que tuviera progresos aún sin sincronizar en el viejo formato debe recuperarlos manualmente/repetirlos. No migrar texto plano silenciosamente.
- `discardOfflineSync` permite purgar cola y clave de la cuenta, pero todavía es necesario revisar integración de logout/dispositivo para una certificación completa.
- Este cifrado protege los bytes persistidos; **no previene XSS ni hace seguro a un dispositivo desbloqueado y comprometido**. La práctica local no acredita competencias.
- `tests/mobile-offline-sync-encrypted.test.mjs`: **5/5 PASS** usando IndexedDB simulado y Web Crypto real; se probó cifrado persistido, separación de cuentas, integridad, reintentos, revisión base y eliminación de v1. `tsc --strict --noEmit` del módulo y dependencias mínimas: **PASS**.
- **Pendiente:** integración completa de sesión, borrado en logout, UX de datos v1 descartados, ejercicio de revocación por cuenta, QA de dispositivo real.

### Condiciones de salida
Se mantienen E2E exhaustivos diferidos a petición del propietario; **no diferir** autenticación, permisos de cámara/micrófono, RLS por organización, privacidad, integridad de progreso y pagos, prueba física de APK/iOS, credenciales reales FCM/APNs, Xcode y firma comercial. El PR permanece Draft y no fusionado. Conservar claves de proveedores y secretos solo en entornos protegidos; no activarlos hasta QA real. Hay workflows CI de GitHub en estado FAIL pese a las compilaciones aisladas correctas: investigar su causa antes de merge.
