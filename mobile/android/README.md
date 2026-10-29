# Garciloga Android · Código fuente

## Identidad de notificaciones · 1.3.1 (29 octubre 2026)

Las notificaciones FCM, los recordatorios de estudio y sus versiones de pantalla bloqueada utilizan `@drawable/ic_stat_garciloga`, una versión **monocromática de la G oficial** optimizada para el área de 24dp de Android. El ícono temático del launcher se conserva sin cambios. El manifest fija el ícono y el color predeterminados para avisos FCM mostrados automáticamente por Android. El sistema puede colorear de blanco u otro tono el ícono pequeño según su tema; no admite el isotipo multicolor en la barra de estado.

Cambio nativo: `versionCode=12`, `versionName=1.3.1`. Requiere generar, instalar y validar una **APK nueva**. No se ha generado ni distribuido desde este cambio; las notificaciones ya mostradas y las versiones instaladas previamente conservarán su apariencia anterior hasta instalar y recibir un nuevo aviso.


## Estado verificado · Garciloga 360° · ciclo 6 · 24 octubre 2026

El código de PR #220 ya está fusionado en main; eso no acredita una nueva publicación de Android. En este ciclo se adapta la **web compartida**, sin cambiar Kotlin, permisos, dominio o versión nativa. No requiere un APK nuevo por sí solo, pero su compatibilidad física sigue pendiente. No se declara un despliegue web ni una app actualizada en teléfonos.

`node scripts/mobile-build-readiness.mjs` (desde la raíz) informa requisitos sin compilar ni publicar. En el entorno actual: Java disponible; faltan Wrapper JAR verificado, Android SDK 36/build-tools y adb. El intento `./gradlew :app:assembleDebug :app:lintDebug --offline --no-daemon` se detiene por ausencia del JAR; **no se generó APK**. Instalar requisitos siguiendo las instrucciones existentes y repetir compilación/lint, luego aceptación física.

La adaptación de teclado, formularios, orientación y áreas seguras se comparte con iOS en [SHARED-VIEWPORT.md](../SHARED-VIEWPORT.md). La web no solicita permisos nativos ni cambia el cálculo de progreso. Los estados históricos de las secciones siguientes se conservan como antecedentes y no sustituyen esta comprobación actual.

## Integración móvil 1.2.0 · PR #220 · 23 octubre 2026

**Antecedente del PR #220, hoy fusionado; no equivale a publicación de una versión.** Android 1.2.0 (`versionCode=9`, push FCM opcional y widget privado; antes 1.1.1) e integra sin fusionar a `main` los cambios compatibles de los PR #153 y #185.

- **Marca oficial:** recursos vectoriales para icono y splash, y logotipo vectorial adicional conservado en `res/drawable/brand_wordmark.xml`.
- **Herramientas nativas bajo demanda:** desde la ruta autenticada `/mobile`, el usuario puede abrir Buscar en la página, Imprimir/Guardar PDF, Compartir, Abrir Descargas y Mantener encendido. La implementación reutiliza `NativeTools.kt` del PR #153, pero **no muestra una barra fija de 48dp**, para conservar espacio visible en teléfonos pequeños.
- **Launcher:** accesos rápidos `Continuar` y `Ayuda` con destinos HTTPS fijos, sin URL suministrada por el remitente; un segundo lanzamiento solicita confirmación antes de reemplazar contenido no guardado.
- **Safe-area:** la adaptación WebView M136+/IME M139+ del PR #185 se mantiene integrada con los permisos, biometría y notificaciones locales del PR #220.
- **Integraciones existentes del PR #220:** recordatorios locales, bloqueo biométrico opt-in, webcam/QR/voz con permisos por origen, widget lanzador seguro y panel de estudio offline público. La parte de evidencias académicas y push remoto permanece pendiente.
- **QA aislado:** `:app:assembleDebug :app:lintDebug --offline --no-daemon` → BUILD SUCCESSFUL después de la integración del PR #153; 10 advertencias Lint. `tests/android-pr153-integration.test.mjs` → 3/3 PASS. No se ha instalado ni firmado para distribución comercial.
- **Pendiente físico:** abrir menú desde WebView, capturar/comprobar PDF, accesos del launcher, iconografía, teclado, franjas, biometría y TalkBack. No anunciar APK ni desplegar sin autorización.

---


**Tipo de proyecto:** aplicación Android en Kotlin + WebView segura, ubicada en `mobile/android/` del repositorio `Garciloga/codezero`. Se compiló un **APK debug 1.0.0** con GitHub Actions (10-10-2026); el código no incluye llaves de firma comercial. Esta app no modifica por sí sola Vercel, Stripe ni Supabase.

## Estrategia

La aplicación incorpora la **web real de Garciloga**, con URL de origen inicial `https://codezero-nine.vercel.app`. En lugar de duplicar cursos, evaluaciones, competencias o permisos de cada organización, la app presenta las funcionalidades *efectivamente publicadas* en esa web. Los módulos todavía en borrador o Coming soon no pasan a ser funcionales por instalar la app: se mostrarán cuando estén listos en el servidor. De este modo se conservan la autenticación y reglas de seguridad existentes y se evitan dos lógicas de evaluación diferentes.

### Qué incluye

- Navegación integrada HTTPS únicamente para el dominio configurado y enlaces externos en navegador independiente.
- Mismo inicio de sesión web (no incluye credenciales ni secretos); cookies administradas por Android WebView.
- Inicio, lecciones, práctica, asignaciones, progreso, empresas/equipos, perfiles, idiomas ES/EN/FR/PT y administración **en la medida en que esas pantallas ya funcionen en la web**.
- Selector nativo de archivos para `input type=file`, incluidas fotografías desde almacenamiento, y descargas HTTP(S) del dominio propio.
- Manejo del botón Atrás, indicador de carga, pantalla sin conexión y colores base de marca.
- Sin acceso a archivos locales generales, sin HTTP plano, sin permisos de cámara/micrófono, sin puente JavaScript, sin secretos embebidos y sin copia de datos privados en caché para aprendizaje offline.
- Ícono vectorial **provisional** con colores de la marca. El logotipo oficial aprobado se debe importar como recurso vectorial antes de distribuir la versión final.

### Alcance y límites conocidos

1. **No hay aprendizaje offline**. Las entregas/progreso solo se contabilizan con la web conectada. No hay cola de sincronización o acceso a materiales privados sin internet.
2. **No hay notificaciones push** en esta entrega: requieren un servicio y flujo de consentimiento adicional (por ejemplo FCM y registros de token autorizados en backend).
3. Inicio de sesión por correo/contraseña dentro de la web puede funcionar como en escritorio, pero **OAuth social, SSO, MFA y enlaces mágicos deben probarse** con un proveedor real; los proveedores externos abren el navegador y sus cookies no se comparten automáticamente con WebView. Requeriría callback/deep link y ajustes server-side para completar el flujo nativamente.
4. `blob:` / descargas generadas únicamente en el navegador no funcionan con Android DownloadManager. Para exportaciones de ese tipo, desarrollar un endpoint HTTPS autenticado o un flujo de compartición seguro.
5. Stripe externo abre el navegador. La distribución por Google Play requiere revisar políticas de facturación de contenidos digitales y las obligaciones de privacidad de Google Play; no se presupone su aprobación.
6. Un APK instalable manualmente es distinto de una app aprobada para Play Store. **El build debug sí pasó en GitHub Actions** (run 38082653308), pero no se verificó aún un conjunto completo de pruebas reales de autenticación, accesibilidad ni E2E. El propietario confirmó que instaló el APK y dio una impresión positiva inicial; esto no sustituye un ciclo de QA.

## Regla permanente: sincronización de despliegues web y Android

**Solicitud del propietario (10 octubre 2026):** cuando se prepare o ejecute un nuevo despliegue de Garciloga, incluir revisión y mantenimiento de su app Android en el mismo lote y documentar ambos en Notion. **No anunciar APK nuevo ni decir «Android actualizado» sin comprobarlo**.

### Matriz de decisión por despliegue

1. **Cambios solo en web (UI, rutas, cursos, permisos, evaluaciones o backend):** esta versión Android usa WebView apuntando a la web HTTPS oficial; el contenido publicado se carga al abrir/actualizar la app, sin reinstalar el APK. Revisar en Android al menos inicio de sesión, navegación, rol/organización, subida de archivos y acciones afectadas. Si todo es compatible, dejar constancia del SHA/URL del despliegue web y estado **«Android: compatible, sin APK nuevo»**. No reconstruir por rutina ni consumir cuota de CI innecesariamente.
2. **Cambio nativo (Kotlin, permisos, WebView, dominio permitido, descarga de archivos, recursos de marca, SDK, deep links):** actualizar código dentro de `mobile/android/`, incrementar `versionCode` y ajustar `versionName`, ejecutar `Garciloga Android APK (test)` y conservar el APK como artefacto; probar instalación y regresión antes de compartir una actualización con usuarios.
3. **Cambio de dominio, acceso/SSO, política de cookies o API:** comprobar si el host de `gradle.properties`, la lista permitida de WebView o los flujos OAuth requieren cambio nativo; si sí, aplicar el paso 2. Nunca cambiar el dominio sin verificar control HTTPS y sesiones.
4. **Versión comercial Google Play:** distinta de un APK debug. Requiere revisión legal y privacidad, firma de distribución y pruebas humanas; no publicar de forma automática.
5. **Cierre del lote:** registrar en la ficha Android de Notion qué desplegó la web, qué se comprobó en Android, si hubo APK (versión, SHA y enlace a Actions), y los pendientes. Conservar `PR #42` en borrador mientras no se hayan cumplido las puertas de lanzamiento.

### Estado actual

- Primera compilación **debug 1.0.0** aprobada: [GitHub Actions run 38082653308](https://github.com/Garciloga/codezero/actions/runs/38082653308).
- El propietario confirmó instalación y satisfacción inicial; faltan pruebas funcionales sistemáticas y accesibilidad.
- Los cambios web posteriores se reflejarán a través del sitio cuando sean compatibles con WebView; **Google Play no entrega actualizaciones automáticas de código nativo para este APK instalado manualmente**.

## Compilar en Windows (Android Studio)

1. Instala Android Studio y usa **JDK 17** (el que integra Android Studio suele servir). Instala **Android SDK 36** desde SDK Manager.
2. Descomprime `Garciloga-Android.zip` y abre la carpeta `Garciloga-Android` en Android Studio (File > Open).
3. Si Android Studio avisa que falta el archivo de Gradle Wrapper, desde Terminal (PowerShell) ejecuta `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\prepare-wrapper.ps1`. Este script solo descarga **Gradle Wrapper 8.13 oficial**, cotejando la huella SHA-256 publicada por Gradle. El `gradlew.bat` hace el mismo paso automáticamente.
4. Deja sincronizar Gradle con acceso a internet. Verifica que el archivo `local.properties` apunte a tu Android SDK (Android Studio puede crearlo automáticamente).
5. Ejecuta `./gradlew.bat :app:assembleDebug` desde PowerShell dentro de la carpeta del proyecto, o Android Studio > Build > Build APK(s).
6. El resultado aparecerá en `app\build\outputs\apk\debug\app-debug.apk`. Para una distribución real, usa Android Studio > Build > Generate Signed Bundle / APK y gestiona la firma tú, sin compartir tu keystore.

### Dominio configurable

El dominio verificado en documentos del proyecto es `https://codezero-nine.vercel.app`. Si el sitio oficial cambia, modifica `gradle.properties`:

```properties
garcilogaUrl=https://tu-dominio-verificado.example
```

También puede enviarse al compilar:

```powershell
.\gradlew.bat :app:assembleDebug -PgarcilogaUrl=https://tu-dominio-verificado.example
```

Solo cambia a un dominio HTTPS bajo tu control; la política de navegación se restringe a ese host exacto. Si cambias URL, el almacenamiento WebView/cookies de un dominio anterior no se migra automáticamente.

### Versiones y firma

- Aplicación: `com.garciloga.android` (cámbialo **antes** de la primera publicación si quieres otro identificador).
- `minSdk=26` (Android 8), `targetSdk=35`, `compileSdk=36`.
- Android Gradle Plugin `8.13.2`, Gradle `8.13`, Kotlin `2.2.20`, Java/JDK `17`.
- `versionCode=1`, `versionName=1.0.0`: incrementa `versionCode` por versión publicada.
- No hay llaves privadas, certificados, tokens, credenciales, ni firma de producción en este código.

## Lista de verificación antes de publicar

- [ ] Importar el **isotipo oficial** y comprobar icono en Android 8-16.
- [ ] Inicio/cierre de sesión reales, recuperación, MFA/SSO y cambio entre organizaciones.
- [ ] Validar las rutas de alumno, manager y propietario con usuarios de prueba distintos.
- [ ] Probar ejercicios, casos de decisión, evaluaciones, registros de progreso y asignaciones autorizadas (sin fabricar competencias).
- [ ] Verificar las descargas/exportaciones; desarrollar alternativa autenticada para `blob:`.
- [ ] Probar TalkBack, texto ampliado, modo oscuro, teclado, orientación y dispositivos físicos.
- [ ] Evaluar HTTPS y cookies de sesión, política de privacidad, consentimiento y requisitos de tiendas.
- [ ] Construir y firmar el APK/AAB **solo después** de pruebas de seguridad y regresión.

### Referencias del proyecto

- Código web: https://github.com/Garciloga/codezero
- Sitio indicado en documentación: https://codezero-nine.vercel.app
- Roadmap en Notion: `Aplicación Garciloga para Android` (Coming soon, 10 octubre 2026).

**Esta entrega no desarrolla ni modifica los módulos futuros:** solo enlaza la aplicación Android con el catálogo real de la web. Las evaluaciones, competencias, datos humanos, facturación y roles siguen bajo control del backend existente.

## Experiencia móvil adaptada (borrador de lanzamiento 1.0.1)

- La web incorpora barra de navegación inferior de cinco destinos, tarjetas móviles basadas en progreso real, acceso a retos publicados, habilidades y tareas; aplica en pantallas pequeñas, también en navegador móvil.
- La app Kotlin añade la marca de agente de usuario `GarcilogaAndroid/1.0.1` **solo para mostrar funciones de interfaz**. Este identificador **se puede falsificar** y nunca debe usarse en autorización, planes, pagos o RLS.
- Exclusivo en APK 1.0.1: botón «Compartir con Android» del panel, que invoca el selector de aplicaciones del sistema sin puente JavaScript. En web móvil común el botón no se muestra.
- Al ejecutar un nuevo despliegue web compatible, la interfaz web se refleja al abrir la app sin instalar un APK. El botón exclusivo de Android necesita APK **1.0.1**; la versión instalada 1.0.0 sigue siendo funcional pero no añade acciones Kotlin nuevas.
- Seguimos sin push, aprendizaje offline o biometría: necesitan consentimiento/notificaciones y servicio servidor, cifrado/sincronización y evaluación de amenazas. No solicitar permisos que aún no se usan ni simular características.
- Verificación mínima: permisos/organizaciones, rutas reales, progreso de lecciones, sesión/MFA, accesibilidad, lector de pantalla, modo oscuro, idiomas ES/EN/FR/PT y Android físico. Compilar debug y validar antes de compartir; no automatizar publicación comercial.

## Tema, barras y transiciones (borrador 1.0.3 · 11 octubre 2026)

Cambio nativo: `versionCode=4`, `versionName=1.0.3`, agente `GarcilogaAndroid/1.0.3`. **Compilado en debug y con lint sin errores; no se ha probado en un teléfono.** La versión instalada 1.0.1 sigue funcionando y recibe el rediseño web sin reinstalar; lo de esta lista requiere instalar un APK 1.0.3.

- **Modo oscuro del teléfono.** `values-night` usa un tema padre oscuro. Antes el tema era siempre claro y la WebView informaba `prefers-color-scheme: light` aunque el teléfono estuviera en oscuro, así que la web nunca abría en su tema oscuro salvo que la persona lo eligiera en Ajustes. Si el modo cambia con la app abierta **no** se recrea la pantalla (se perdería una evaluación en curso): se adopta en la siguiente apertura.
- **Barras del sistema (Android 15+).** Franja superior en verde pizarrón con iconos claros, igual que la cabecera de la web. La franja inferior toma el tema que la página muestra de verdad: se lee el atributo `data-appearance` del documento con `evaluateJavascript`, solo en el origen propio. Es una lectura de presentación; no hay `addJavascriptInterface` ni forma de que la página llame a código Android.
- **Teclado (Android 15+).** Con edge-to-edge el sistema ya no encoge la ventana; ahora el margen inferior suma el teclado, para que los campos de texto no queden tapados al escribir. **Es lo primero que conviene probar en un Android 15 o 16.**
- **Arranque y carga.** El logo de arranque se desvanece (Android 12+), la primera página aparece con un fundido cuando ya tiene contenido (con respaldo a los 2.5 s para que nunca quede invisible) y la barra de carga es coral, avanza de forma continua y se desvanece al terminar.
- **Pantalla sin conexión.** Con el isotipo, colores del tema claro u oscuro y un botón en píldora con onda al tocar.
- **Icono temático** (Android 13+) y corrección del error de lint `windowLightNavigationBar` (API 27 con mínimo 26).

Por probar en un dispositivo antes de compartir el APK: inicio de sesión, escribir en un formulario largo con el teclado abierto, rotación, modo oscuro del sistema, tema claro forzado desde Ajustes con el teléfono en oscuro, subida de foto y la pantalla sin conexión (modo avión).


## Garciloga Executive · actualización visual nativa 22/oct/2026 (DRAFT)

La identidad Executive está especificada en `mobile/shared/executive-tokens.json` y `docs/design/GARCILOGA_EXECUTIVE_MOBILE_20261022.md`. Los archivos de colores y la barra nativa de progreso se actualizan en una **rama aislada**; la UI principal sigue cargando el dashboard web oficial y solo adoptará el nuevo diseño cuando Claude publique la interfaz web aprobada. Compilar/instalar una APK nueva será necesario para actualizar estos colores nativos. No afirmar que una captura conceptual es QA Android. Seguir verificando safe-area y franjas inferiores en Android 15+.
