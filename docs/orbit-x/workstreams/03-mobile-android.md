# Garciloga · Orbit X · Frente 3 — movilidad y Android

**Fecha:** 2026-10-28 · **Estado:** implementación parcial; sin merge ni despliegue.

- **Repositorio:** `Garciloga/codezero`
- **Rama exclusiva:** `feat/orbit-x-f3-mobile-android`
- **Base inmutable:** `22ba9176203ed9fb70023a228a993e559875f3e1`
- **PR de destino:** `feat/orbit-x-integral-20261028` (#284, DRAFT)
- **Progreso F3 estimado:** **91% (+1 punto porcentual desde la entrega anterior de 90%)**. Es seguimiento del trabajo local, **no del proyecto global Orbit X**.

## Defectos confirmados en el código base

1. `mobile-tabs.tsx` dibuja **cinco** destinos; `mobile-nav-breathing-20261022.css` y `f6-mobile-shell-20261022.css` repartían la cuadrícula en **cuatro** columnas.
2. `VivoShell` pasaba `orgId` a las pestañas sin trasladar la autorización `team`: ser miembro de una organización no equivale a poder consultar Equipos.
3. Las pestañas internas de Orbit ya tienen desbordamiento horizontal, pero no centran el destino activo cuando queda fuera de la zona visible.
4. El dock reserva 72 px en la capa móvil F6 y otras capas reservan 76 px, generando posible espacio impreciso. En horizontal la altura real del dock baja a 44 px pero quedaba la reserva vertical general.
5. El panel de menú usa altura limitada, pero falta comprobar con dispositivos reales IME, orientación, gestos, TalkBack y WebViews anteriores a M136. **No afirmamos fallos visuales no observados en dispositivo.**

## Correcciones aplicadas (solo propiedad del F3)

- `app/components/mobile-tabs.tsx`: mantiene cinco pestañas y condiciona el acceso rápido a Equipos a `teamTabAllowed`. Cuando no se autoriza, conserva la ruta personal original sin fabricar permisos.
- `app/components/vivo-shell.tsx`: transmite `Boolean(team)` calculado con el rol y las capacidades de organización que ya recibe el shell.
- `app/mobile-nav-breathing-20261022.css` y `app/f6-mobile-shell-20261022.css`: cinco columnas coherentes; objetivos táctiles de 60 px y texto que puede partirse en pantallas estrechas.
- `app/components/orbit-navigation.tsx` + `.module.css`: al cambiar de sección, centra horizontalmente la pestaña activa si no es visible, sin salto vertical; mejora scroll táctil y foco en navegación compacta.
- `app/f6-mobile-shell-20261022.css` + `app/mobile-viewport.css`: reserva estándar de 76 px; reserva compacta de 58 px en landscape bajo 500 px de alto; no duplique los safe areas gestionados por el cliente nativo heredado.
- `scripts/build-orbit-android.sh`: utiliza wrapper local cuando está disponible, o Gradle externo. La variante solo es **review/debug** y no se publica.
- `tests/orbit-x-f3-mobile-contract.test.mjs`: diez verificaciones de contrato, incluidas regresiones del botón Atrás y precedencia del teclado. Pendientes de ejecución sobre checkout completo.
- `tests/orbit-x-f3-viewport.test.mjs`: ocho pruebas unitarias del cálculo real de geometría del viewport, sin red ni datos empresariales.

**Fuera del alcance:** CSS global del Design System, Prisma, Analytics, backend, RLS, Stripe, Supabase, firma de distribución y producción. Se editó exclusivamente el control del botón Atrás en el contenedor Kotlin localizado en `mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt`. El botón Atrás ahora cierra primero el menú móvil abierto en el origen autorizado, antes de navegar el historial. La distinción previa entre WebView M136+ y versiones antiguas se conserva.

## Cómo validar

Desde un checkout actualizado de esta rama:

```bash
node --test tests/orbit-x-f3-mobile-contract.test.mjs tests/orbit-x-f3-viewport.test.mjs tests/orbit-x-f3-tabs.test.mjs tests/orbit-x-f3-gradle-safety.test.mjs tests/orbit-x-f3-browser-runner.test.mjs tests/orbit-x-f3-review-config.test.mjs tests/orbit-x-f3-viewport-client.test.mjs
node --test tests/mobile-toolkit-contract.test.mjs tests/sala-espera-menu-legibility-20261024.test.mjs
npm run typecheck
```

Matriz manual pendiente: 320/360/390/430 px, Android WebView, Chrome móvil, modo claro/oscuro, teclado/IME, orientación vertical-horizontal, cambio de empresa, rol `learner` sin `can_view_teams`, `manager`, foco accesible, TalkBack y botón Atrás.

## APK candidata, sin producción

**Requisitos:** JDK 17, Android SDK 36, Android Gradle Plugin 8.13.2 y Gradle 8.13 (o wrapper JAR oficial verificado por el procedimiento del README). No ejecutar en CI de pago.

```bash
bash ./scripts/build-orbit-android.sh
```

En Windows, después de preparar el wrapper conforme a `mobile/android/README.md`:

```powershell
cd mobile/android
.\gradlew.bat -PgarcilogaReview=true :app:testDebugUnitTest :app:assembleDebug
```

Artefacto **solo si la compilación termina correctamente**: `mobile/android/app/build/outputs/apk/debug/app-debug.apk` con ID `com.garciloga.android.review`. No firmar release, no subir a público.

## Evidencia y bloqueos

- **Confirmado por lectura del repositorio:** conflicto cinco/cuatro, ruta del shell, CSS mobile, detección de safe areas del Android nativo, wrapper de Gradle.
- **Pruebas ejecutadas:** 8/8 PASS de geometría del viewport en Node 22.16.0 con TypeScript, usando una copia local del blob **Git SHA `1e18cbd0e1fa80a33b92591573e454b7828c0102` verificada con `git hash-object`**. Esa fuente coincide exactamente con `lib/mobile-viewport.ts` de la rama; la ejecución es aislada, no del checkout integral.
- **Pendiente de ejecución completa:** pruebas Node de contrato, TypeScript integral y Next build. El entorno actual no tiene checkout completo ni Android SDK. No declarar PASS de integración.
- **BLOCKED:** Android SDK/emulador o teléfono real y APK de prueba; sin evidencia de prueba visual/funcional en dispositivo.
- No se reclamará PASS funcional hasta ejecutar las pruebas. No se modificó el porcentaje global de Orbit X.

## Continuación F3 · safe areas y retorno Android (28 octubre 2026)

- Se corrigieron los selectores de `data-native-insets="true"` que borraban `env(safe-area-inset-*)` incluso en WebView M136+. En Android M136+ el CSS recibe los insets; en motores antiguos el cliente nativo aplica los márgenes y el CSS recibe un valor cero. **El atributo del servidor identifica Android, no una versión de WebView**, por lo que no debe utilizarse para desactivar los safe areas.
- Se quitó el selector Android específico que podía imponerse al `padding-bottom:0` al abrir el teclado en una pantalla de altura compacta. El viewport visual conserva prioridad sobre landscape.
- `MainActivity.navigateBack()` comprueba un origen HTTPS de confianza, cierra `details.vivo-mobile-navigation[open]` mediante una evaluación JavaScript **iniciada por Android**, y solo si no había menú abierto utiliza `browser.goBack()` o cierra la Activity. No se registra `addJavascriptInterface`. La prueba nativa en dispositivo sigue **BLOCKED**.
- No se alteraron API, permisos, módulos de negocio, identidad, Stripe, Supabase ni Android de producción.
- **Progreso estimado F3: 50% (+10 pp desde 40%)**. Sigue pendiente el rendimiento en dispositivo real, accesibilidad, compilación Android y reconciliación del PR con cambios concurrentes del maestro. Avance global Orbit X sin cambios.

### Validación aislada verificable

```text
Source lib/mobile-viewport.ts: Git blob SHA-1 1e18cbd0e1fa80a33b92591573e454b7828c0102
node --test tests/orbit-x-f3-viewport.test.mjs
8 tests · 8 pass · 0 fail
```

La ejecución se efectuó en una reproducción mínima de la fuente cuyo blob coincide con GitHub, no como prueba del build Next, CI ni APK. Es necesario repetir la suite dentro de un checkout completo para cerrar el gate.

## Continuación F3 · permisos por defecto y pruebas aisladas (28 octubre 2026)

- `app/components/mobile-tabs.tsx`: `teamTabAllowed` ahora es **false por defecto**; incluso si se reutiliza sin el contenedor autorizado, no aparece un enlace de Equipos. `VivoShell` sigue pasando explícitamente el resultado de sus permisos existentes.
- `tests/mobile-toolkit-contract.test.mjs`: la prueba histórica de Equipos ahora suministra autorización explícita. No se relajan los controles existentes.
- `tests/orbit-x-f3-tabs.test.mjs`: siete regresiones de renderizado/selección por rol y módulo, incluyendo revocación, cursos desactivados, Prisma y cuatro idiomas.
- `MainActivity.navigateBack()`: al cerrar el menú, el foco vuelve a su `summary` y el callback de JavaScript no navega si la URL cambió mientras esperaba. Mantiene origen HTTPS autorizado y ausencia de puente de JavaScript hacia Android.
- `app/f6-mobile-shell-20261022.css`: visible `:focus-visible` en el dock y mínimo de 12px de etiqueta en ancho hasta 360px; respeta las variables de color aprobadas.
- `app/mobile-viewport.css`: panel de menú limitado por la altura visible cuando se abre teclado IME.
- `tests/orbit-x-f3-mobile-contract.test.mjs`: diez invariantes de fuente preparadas; **requieren ejecución completa en checkout**, no se anotan como PASS integrado.

### Evidencia ejecutada en esta entrega

- **7/7 pruebas de comportamiento móvil PASS** en Node 22.16 con el TSX original de `app/components/mobile-tabs.tsx`, compilado con TypeScript y dependencias React/Next simuladas localmente. Se comprobó el blob con `git hash-object` contra GitHub: `229561c2b6dd27e3c377ca697f4134a3d6443a0b`. Esta prueba aislada inspecciona elementos y rutas, **no es SSR Next ni un navegador real**.
- **8/8 pruebas unitarias de viewport PASS** ejecutando exactamente `tests/orbit-x-f3-viewport.test.mjs` (blob `afd6fac3fded6e7917322201f2fa55fdb7e802e6`) sobre `lib/mobile-viewport.ts` (blob `1e18cbd0e1fa80a33b92591573e454b7828c0102`), verificados por `git hash-object`.
- **13/13 comprobaciones adicionales de código fuente PASS** sobre el árbol actual de GitHub: default deny, foco, teclado, persistencia de cinco columnas, ausencia del puente nativo y estado de suites.
- **No ejecutados:** suite Node completa de checkout, TypeScript semántico, build Next y compilación Gradle.
- **BLOCKED:** Android SDK, emulator/terminal físico, TalkBack, teclado real, WebView real, capturas nativas y APK de prueba. No se afirma compatibilidad visual final.

**Progreso F3: 50% (+10 pp desde 40%)**, sin cambiar avance global Orbit X. El PR #287 sigue DRAFT; no fusionar, no desplegar, no firmar ni distribuir APK.


## Continuación F3 · estabilidad del dock y del botón Atrás (28/10/2026)

- **Android:** se añadió `backDecisionPending` para impedir dos retrocesos consecutivos cuando el segundo gesto llega antes del resultado de `evaluateJavascript`. Se libera en el callback, se conserva la validación de origen HTTPS, la restitución del foco y el bloqueo de respuestas pertenecientes a otra URL. No se añadió ningún puente JavaScript a Android ni dependencias nuevas. Pendiente de verificación con gestos en dispositivo.
- **Dock de cinco destinos:** se limita a dos líneas la representación visual de nombres largos en francés/portugués y se preserva el nombre completo en `aria-label`/`title`, sin alterar el texto, los permisos ni el logotipo.
- **Suite de contratos:** `tests/orbit-x-f3-mobile-contract.test.mjs` ahora define **12 pruebas** (antes 10). Se revisaron **14 invariantes de fuente: 14/14 PASS** contra los archivos de GitHub, incluyendo la guarda anti-reentrada y la semántica accesible. Esto NO acredita la ejecución del archivo de test Node.
- **Smoke de Chromium:** se añadió `scripts/orbit-x-f3-browser-smoke.mjs`. Utiliza las hojas CSS reales y un fixture sintético sin credenciales, consulta seis tamaños/estados (320, 360, 390, 430, horizontal 667 y teclado 390), mide columnas, límites, desbordamiento, dock y reserva inferior. **PREPARADO, sin ejecución acreditada contra un checkout íntegro**. Se ejecuta manualmente con `node scripts/orbit-x-f3-browser-smoke.mjs` cuando esté disponible Chromium. No necesita CI de pago.
- En el entorno aislado disponible se repitió la prueba pura de viewport **8/8 PASS** sobre el blob original de GitHub y el ejecutor de pestañas **7/7 PASS**. Estas pruebas no incluyen las nuevas correcciones de Kotlin ni el sistema completo de estilos.

**Cierre de esta entrega:** **F3 55% (+5 pp desde 50%)** como estimación conservadora. Pendientes principales: prueba del smoke sobre checkout completo, suite Node, typecheck/build Next, compilación y prueba física de APK, orientación/teclado/TalkBack y reconciliación con el PR maestro. Sin modificar el porcentaje global Orbit X ni desplegar.


## Continuación F3 · gate de compilación Android y carrera de retorno (28 octubre 2026)

- **Gate Gradle:** `scripts/build-orbit-android.sh` ahora comprueba la suma SHA-256 del JAR de Gradle Wrapper contra la publicada y fijada en `mobile/android/gradlew` (`81a82aaea5abcc8ff68b3dfcb58b3c3c429378efd98e7433460610fecd7ae45f`). Si falla la verificación, la compilación se bloquea antes de ejecutar Java. Cuando se usa Gradle externo se requiere exactamente la versión **8.13**. Tras una ejecución supuestamente exitosa, el script exige un APK de prueba no vacío antes de anunciar un candidato. Se mantienen exclusivamente tareas `testDebugUnitTest` y `assembleDebug`, con la variante `garcilogaReview`.
- **Pruebas de seguridad reales:** `tests/orbit-x-f3-gradle-safety.test.mjs` contiene **7 pruebas Node**, ejecutadas en una copia local aislada de tres archivos cuyo Git blob coincide con el repositorio: script `e809a5191b3131a84380c82777bc410a34f43874`, `gradlew` `d556d2ba5f1bef273cfec9d1123ba9f18cf6ee18`, test `663e53d3564414266a6723eb2244b5840dee82d7`. **Resultado: 7 PASS, 0 FAIL**. Incluyen SDK ausente, JAR inválido, Gradle 8.12, falsa compilación sin APK y transmisión exclusiva de tareas debug. Los ejecutables Gradle de estas pruebas son deliberadamente sintéticos: **no demuestran compilación Android**.
- **Kotlin:** el bloqueo de gestos Atrás simultáneos ahora se libera al empezar una navegación de WebView o al actualizar el historial de navegación de Next.js, para no quedar bloqueado si la página anterior nunca entrega su respuesta. Se conserva el retorno de foco y el aislamiento por origen autorizado; falta validarlo físicamente.
- **Pendientes:** smoke de Chromium con CSS real ejecutado en checkout, tests completos de Next/TypeScript, SDK/Gradle y dispositivos Android, modo claro/oscuro, TalkBack, IME, captura de pantallas y reconciliación final. Sin ejecución de GitHub Actions, merge, deploy o firma/publicación de APK.

**Avance estimado Frente 3: 60% (+5 pp desde 55%)**; avance global Orbit X sin modificaciones.


## Continuación F3 · diagnóstico de Chromium y navegación Escape (28 octubre 2026)

- Se intentó ejecutar realmente `scripts/orbit-x-f3-browser-smoke.mjs` en Chromium 144 del entorno disponible con un fixture móvil **sintético**. El navegador no devolvió DOM y terminó con `ETIMEDOUT`. **Estado: BLOCKED**; no implica un fallo ni un PASS de las pantallas de Garciloga. El entorno carece además de checkout completo, por lo que esta ejecución sirve para diagnosticar el runner, no para validar todas las hojas CSS originales.
- **Runner corregido:** aísla `--user-data-dir` en una carpeta temporal, deshabilita actividad de red/background, diferencia ejecución fallida, señal, timeout, salida vacía y DOM no devuelto. Estas condiciones generan **BLOCKED / código 2** sin atribuirse falsamente a defectos de CSS. El script limpia su carpeta temporal. Blob Git validado tras la corrección: `76c36cc039a09ff15f88f7bf3babec7f52d32d0f`.
- **Pruebas nuevas ejecutadas:** `tests/orbit-x-f3-browser-runner.test.mjs` **3/3 PASS**; simula navegador que termina sin DOM o falla con un error, y verifica ausencia de operaciones de red/despliegue. Se confirmó que su archivo local corresponde exactamente al blob GitHub `8b3f6c8b59df29f135f60dfb1010ee0f343facee`. No se simula una pantalla visual aprobada.
- **Accesibilidad:** `VivoShell` solo gestiona Escape si el menú de navegación móvil está abierto, ejecuta `preventDefault` y `stopPropagation` antes de cerrarlo y devuelve el foco al `summary`. Así evita activar en paralelo atajos globales de Escape como el modo enfoque.
- **Regresiones preparadas:** la suite de contratos F3 aumenta de 12 a **14** casos para cubrir Escape y diagnóstico del navegador. Estos tests de lectura integral de repositorio todavía no se han ejecutado contra un checkout completo.
- **Validación local aislada reproducida en esta entrega:** `node --test` de pruebas del runner, gate Gradle y geometría del viewport **18/18 PASS**, además de **7/7** casos previos de pestañas, con hashes de fuentes contrastados con GitHub. Ninguno de esos PASS equivale a ejecución Next integrada, Android SDK, APK compilada, pruebas físicas o TalkBack.

**Avance estimado F3: 67% (+4 pp desde 63%)**. Quedan bloqueadas la prueba responsive con Chromium funcional y CSS íntegro, la compilación Next/Gradle, el dispositivo físico y la reconciliación final. El avance global Orbit X no se modificó; no se fusionó ni desplegó nada.


## Continuación F3 · primer render del menú, identidad QA y verificación SDK (28/10/2026)

- **Menú hidratado:** el shell entrega su navegación con `<details open>` para escritorio. En móviles (<=900px), `app/f6-mobile-shell-20261022.css` mantiene oculto el panel mientras no exista `data-navigation-ready="true"`, que `VivoShell` agrega tras determinar `matchMedia` al hidratarse. Así se evita el destello de un menú abierto desde SSR sin afectar su estado de escritorio.
- **Prueba de contrato adicional** en `tests/orbit-x-f3-mobile-contract.test.mjs`: verifica la ocultación anterior y la marca de hidratación; el archivo de contrato queda **preparado, no ejecutado en checkout íntegro**.
- **Identidad Android de QA:** el bloque `garcilogaReview` de `mobile/android/app/build.gradle.kts` muestra `Garciloga Orbit X F3` y sufijo `-review-orbit-f3` (el identificador `com.garciloga.android.review` y la URL HTTPS de QA fijada permanecen intactos). No se modificaron `versionCode=11`, `versionName=1.3.0`, ni `applicationId` comercial. El incremento de versión de distribución, si procede, corresponde a un ciclo de publicación posterior y aprobado.
- **Cuatro contratos nuevos** `tests/orbit-x-f3-review-config.test.mjs` sobre aislamiento de la variante, restricción de URL, incompatibilidad de modos preview/review y ausencia de puente inseguro. Elaborados; no ejecutados desde un checkout íntegro.
- **Gate real de SDK Android:** el script `scripts/build-orbit-android.sh` ahora comprueba que el directorio `platforms/android-36` exista bajo `ANDROID_HOME` o `ANDROID_SDK_ROOT`. Evita anunciar disponibilidad de SDK solamente por una variable no vacía.
- **Prueba reproducible ejecutada:** `tests/orbit-x-f3-gradle-safety.test.mjs`, **8/8 PASS** con Node 22.16.0 en copia aislada cuyo hash Git coincide exactamente con GitHub: script `409ae8b2ad6ca47fb35219e07eab96070f078ea3`, prueba `176331786745da42428d9e91d228c322c9131205` y `gradlew` `d556d2ba5f1bef273cfec9d1123ba9f18cf6ee18`. Se corrigió una expectativa anterior que aún buscaba el texto `Android SDK 36` y no el nuevo `Android SDK platform 36`. Las pruebas usan Gradle simulado y **no generan una APK real**.
- **Validación remota:** 12/12 invariantes de código comprobadas contra archivos de GitHub para SSR, acceso de QA, versión comercial inmutable y puente Android. No equivalen a pruebas visuales ni compilación.

**F3 67% (+4 pp desde 63%)** como estimación de implementación. Bloqueos: Chromium no devuelve DOM en este entorno; continúan pendientes Next.js E2E/typecheck/build, Android SDK real, APK debug, dispositivo y TalkBack. PR #287 DRAFT, sin fusión ni despliegue. Sin cambio al avance global Orbit X.

## Continuación F3 · caducidad del Back y foco accesible (28/10/2026)

- **Protección de concurrencia Android:** `MainActivity` ahora distingue las solicitudes de Atrás con `backDecisionToken`. Cada llamada que evalúa la visibilidad del menú WebView tiene un timeout de 1500 ms; si la respuesta no llega, se desbloquea el siguiente gesto sin navegar automáticamente. Una respuesta de otra página o de una solicitud expirada ya no puede liberar el bloqueo de la petición actual. La carga de otra página, la navegación SPA y la destrucción de la Activity cancelan y descartan las solicitudes anteriores.
- **Navegación accesible del menú:** al activar un enlace del menú móvil, se cierra `details` y el foco se traslada al landmark estable `#main-content`, que dispone de `tabIndex={-1}`. Si se toca fuera, al cerrar el menú se devuelve el foco a `summary` cuando el foco anterior estaba dentro del panel. Esto evita dejar el foco en un enlace visualmente oculto.
- `tests/orbit-x-f3-mobile-contract.test.mjs` pasó de 15 a **19 casos**, con nuevas verificaciones del token/timeout/ciclo de vida y del foco en cierre y navegación.
- **Ejecución aislada real (sin checkout completo):** 19/19 aserciones de contrato F3 y 4/4 aserciones de variante Android ejecutadas directamente como JavaScript, tomando sus cuerpos de prueba y los archivos de fuente de los blobs actuales de GitHub mediante el conector. Para estas pruebas se reemplazaron los módulos de lectura de Node por una lectura en memoria y se conservaron los patrones de aserción; **no es la ejecución del `node --test` íntegro**, ni una prueba de compilación o de dispositivo.
- Los tests de variante revisados conservan `applicationId=com.garciloga.android.review`, URL QA verificada y versión comercial 1.3.0. No se alteraron permisos, lógica académica, Stripe, Supabase, ni la rama maestra.
- **Pendiente/BLOCKED:** compilación Android/Kotlin real y verificación de retorno bajo carga, dispositivo con gestos, Android WebView real, VoiceOver/TalkBack, Next.js typecheck/build y Chromium visual. El riesgo de la lógica de token queda reducido por revisión y contratos, pero **no certificado en una APK**.

**Progreso F3 estimado: 70% (+3 pp desde 67%)**; avance global Orbit X sin cambios. PR #287 DRAFT, sin merge, despliegue, firma ni distribución.

## Continuación F3 · validación del artefacto APK debug (28/10/2026)

- **Defecto corregido:** el script anterior aceptaba como candidato cualquier archivo no vacío en la ubicación de `app-debug.apk`. Esto podía etiquetar como APK una salida corrupta o perteneciente a un paquete diferente.
- **Gate nuevo en `scripts/build-orbit-android.sh`:** antes de comunicar un APK candidato, exige que `unzip -tqq` valide el ZIP y que `aapt dump badging`, proveniente del Android SDK configurado, reconozca explícitamente `com.garciloga.android.review`. Si falta `unzip`, `aapt`, el archivo ZIP es inválido o el paquete no corresponde a QA, informa `BLOCKED` y sale con código 2. Conserva las restricciones de SDK API 36, Gradle 8.13, checksum de Wrapper y tareas exclusivamente debug; no publica nada.
- **Pruebas reales ejecutadas, sin checkout completo:** `node --test tests/orbit-x-f3-gradle-safety.test.mjs tests/orbit-x-f3-viewport.test.mjs` en una reproducción local de fuentes **con hashes Git idénticos** al repositorio: `scripts/build-orbit-android.sh` (`c89d3699fe0664c773044b9a611aaecabec99e85`), `tests/orbit-x-f3-gradle-safety.test.mjs` (`d6ec96bcbc282f0286c9714e20a52d4efb5781bb`), `lib/mobile-viewport.ts` (`1e18cbd0e1fa80a33b92591573e454b7828c0102`) y `tests/orbit-x-f3-viewport.test.mjs` (`afd6fac3fded6e7917322201f2fa55fdb7e802e6`). **19/19 PASS, 0 FAIL**; 11 del gate de compilación simulado y 8 de geometría.
- **Alcance de la simulación:** la prueba positiva usa un ZIP sintético y un ejecutable `aapt` simulado, únicamente para verificar las ramas del gate. No acredita que se haya compilado, firmado, instalado o validado un APK Android real.
- **Contrato estático reforzado:** `tests/orbit-x-f3-mobile-contract.test.mjs` ahora exige controles de ZIP e identidad QA. No se contabiliza como ejecución completa de Node sobre checkout.
- **Pendientes:** `node --test` en checkout completo, `npm run typecheck`, Next build, Chromium visual funcional, Android Gradle/SDK completo, TalkBack, pruebas de gestos y APK en teléfono. No usar GitHub Actions pagadas.

**Progreso estimado F3: 73% (+3 pp desde 70%)**. Sin cambios al avance global Orbit X. PR #287 permanece DRAFT, sin merge, despliegue ni distribución.

## Continuación F3 · estabilidad del teclado entre campos (28/10/2026)

- **Problema confirmado por código:** `app/components/mobile-viewport.tsx` reiniciaba `baselineHeight` cuando `editing=false` en el instante entre `focusout` y `focusin`. Algunos WebViews reducen `window.innerHeight` al mostrar el teclado; por eso el siguiente campo podía dejar de reconocer la oclusión y volver a mostrar el dock debajo del teclado.
- **Corrección en `lib/mobile-viewport.ts`:** nuevo `nextMobileViewportBaseline` conserva la referencia de altura no ocluida mientras la ventana visual esté reducida, incluso si el foco cambia. Solo reajusta la referencia al recuperar casi toda la altura visible (tolerancia 24 px) o si cambia significativamente el ancho de pantalla (>40 px, orientación).
- **Corrección en `app/components/mobile-viewport.tsx`:** usa esa función pura para actualizar la referencia; descarta un marcador de teclado que quedó activado cuando el usuario aplica pinch zoom sobre un editor, sin tratar el zoom como un teclado real.
- **Regresiones nuevas ejecutadas:** siete pruebas de baseline añadidas a `tests/orbit-x-f3-viewport.test.mjs` (ahora 15); cuatro pruebas de integración aislada añadidas en `tests/orbit-x-f3-viewport-client.test.mjs`, que ejecutan el efecto real transpilado y simulan los eventos `focusin`, `focusout`, `resize`, rotación y cambio de escala.
- **Evidencia local verificable:** `node --test tests/orbit-x-f3-viewport.test.mjs tests/orbit-x-f3-viewport-client.test.mjs` → **19 PASS, 0 FAIL** en Node 22.16.0. Los blobs Git **identifican byte a byte** los archivos fuente y de test contra GitHub: `lib/mobile-viewport.ts` (`cde0e92e8b28cb2d6280a7b162db8a57389a694e`), `app/components/mobile-viewport.tsx` (`eb43b5849b1fa7e5bc86f69423fc6a0f8cea0e0d`), prueba pura (`1933786571f3ed90d559c13c3bf4f332108d9d78`) y prueba de efecto (`bbca57b9a2c6a86c5525cf55e907d71d24207035`).
- **Alcance:** ejecución aislada del código real mediante TypeScript + mocks de browser/React, **no** un checkout integral de Next.js ni una prueba en WebView, Android físico o APK. No se pueden deducir métricas de rendimiento, comportamiento de un teclado real o certificación visual de estas pruebas.
- **Contrato de fuente adicional:** `tests/orbit-x-f3-mobile-contract.test.mjs` ahora verifica el nuevo cálculo y prohíbe el borrado de la referencia al desenfocar.

**Progreso estimado F3: 77% (+4 pp desde 73%)**. Sigue DRAFT, sin fusionar ni desplegar. No cambió el avance global Orbit X.

## Continuación F3 · eliminar destello del dock durante IME (28/10/2026)

- **Defecto funcional identificado:** el cambio anterior guardaba `baselineHeight` al perder el foco, pero `mobileViewportState` apaga intencionalmente `keyboard` cuando `editing=false`. Por ello `MobileViewport` seguía borrando `data-mobile-keyboard` en el hueco entre `focusout` y `focusin`, aunque el teclado continuara ocupando espacio. El dock podía reaparecer brevemente.
- **Corrección:** `lib/mobile-viewport.ts` incorpora la función pura `shouldHideMobileDock`, que conserva oculto el dock *solo* cuando previamente había teclado y la oclusión visual continúa. No interpreta un desenfoque o un redimensionamiento por sí solos como teclado. Al recuperarse el viewport, girar a tamaño de escritorio o recibir medidas inválidas, deja de ocultarlo.
- **Enfoque de formularios:** `app/components/mobile-viewport.tsx` comprueba cada `focusin`, además de la apertura inicial del teclado, y ejecuta `scrollIntoView` para un nuevo campo que quede detrás del IME. Se eliminan los escuchadores al desmontar.
- **Pruebas nuevas:** cinco casos puros del estado del dock y dos simulaciones del efecto React en `tests/orbit-x-f3-viewport.test.mjs` y `tests/orbit-x-f3-viewport-client.test.mjs`. La suite pura sube a **20 tests** y el efecto a **6 tests**.
- **Ejecución aislada real:** `node --test` → **26/26 PASS** (viewport + efecto React). En la misma entrega se ejecutaron **11/11 PASS** del gate Gradle simulado y **3/3 PASS** del control del runner Chromium: **40/40 PASS** combinados. `tsc --strict --noEmit --target ES2022 --lib ES2022,DOM lib/mobile-viewport.ts` → **PASS**. Se ejecutaron copias locales cuyo `git hash-object` coincide con los cuatro blobs remotos: `b1622767a462701c1e86fb53372acad133881121`, `57ff98417a70d5aa9537e0194f36aa513107d2b1`, `6b3091578070e0d346d3b0169a5dddf8286a5af4`, `b6325bfed030abe2c9ff107269a096e5bdd87843`.
- **Nuevo contrato de regresión** añadido a `tests/orbit-x-f3-mobile-contract.test.mjs`; debe repetirse sobre checkout completo. Los resultados de esta entrega no acreditan WebView físico, TalkBack, Next.js integrado ni un APK compilado.
- **Diagnóstico visual:** Chromium headless continúa agotando su tiempo incluso con una página `data:` mínima en este contenedor, sin devolver DOM. `BLOCKED` por entorno, no fallo confirmado de UI.

**Progreso estimado F3: 80% (+3 pp desde 77%)**. La implementación de UI continúa; validación de integración y dispositivo siguen pendientes. PR #287 DRAFT, sin merge, despliegue, firma ni distribución. El porcentaje global Orbit X permanece sin modificaciones.

## Continuación F3 · compatibilidad WebView Atrás y atajos de navegación (28/10/2026)

- **Android WebView antiguo:** el JavaScript enviado por `MainActivity.navigateBack()` ya no permite que un `trigger.focus({preventScroll:true})` no compatible haga fallar toda la consulta y provoque un retroceso de historial no deseado. Intenta `focus()` sin argumentos, y no condiciona la respuesta `true` a que el foco sea posible.
- **SSR/hidratación:** el `<details open>` del render de escritorio está oculto en móviles hasta que React establece `data-navigation-ready="true"`. El botón Atrás de Android ahora **ignora ese menú invisible** y únicamente lo cierra cuando está realmente listo y abierto. Conserva origen HTTPS autorizado, token de solicitudes y timeout de 1.5 s.
- **Navegación móvil y accesibilidad:** los enlaces abiertos con Ctrl/Cmd, Shift, Alt, botón secundario o evento previamente cancelado **no cierran el menú ni trasladan el foco** a la página actual. La navegación normal mediante clic o Enter sigue cerrando el menú y enfocando `#main-content`. Se protegió también el caso de `event.target` que no sea un elemento DOM.
- **Pruebas incorporadas:** `tests/orbit-x-f3-android-back-js.test.mjs` reconstruye y evalúa la cadena JavaScript **real de Kotlin**, sin copiar su lógica, mediante `node:vm` y agrega un contrato de seguridad para el origen y callbacks obsoletos. `tests/orbit-x-f3-menu-click.test.mjs` extrae y ejecuta el manejador real del menú. Ambos requieren ejecución formal sobre checkout completo.
- **Evidencia ejecutada en esta sesión:** se volvieron a ejecutar con Node **37/37 PASS** de las suites aisladas disponibles (viewport, efecto React, gate Gradle simulado; blobs originales verificados). Con JavaScript extraído del blob actual de Kotlin se ejecutaron **7/7 PASS** (menú visible, SSR, WebView antiguo, foco bloqueado, escritorio). El manejador extraído del TSX pasó **10/10 PASS** (clic/Enter, modificadores, destino, escritorio). También se ejecutaron **23/23 aserciones de contrato de fuente** sobre archivos reales de GitHub, con lectura simulada en memoria. Estas 23 aserciones no son ejecución del `node --test` integral.
- **Bloqueos:** no existe evidencia nueva de `npm run typecheck` ni build de Next completo; Chromium sigue sin devolver un DOM en el contenedor; sin compilación Gradle/Android, APK nueva, emulador, teléfono físico o pruebas TalkBack. **No declarar certificación funcional Android ni compatibilidad visual definitiva**.

**Progreso F3 estimado: 83% (+3 pp desde 80%)**. Este indicador corresponde exclusivamente al Frente 3 y no al Orbit X global. El PR #287 continúa DRAFT; no se modificó `main`, Stripe, Supabase, producción, firma comercial ni APK pública.

## Continuación F3 · compilación Kotlin real aislada y protección de Activity destruida (28/10/2026)

- **Corregido:** `MainActivity.navigateBack()` ahora comprueba `isFinishing || isDestroyed` **antes** de acceder a `browser`. Un callback de Atrás que llegue durante la destrucción de la Activity ya no intenta ejecutar JavaScript sobre un WebView que podría haber sido destruido. No se modificaron permisos ni infraestructura remota.
- **Nuevo test de compilación:** `tests/orbit-x-f3-kotlin-back.test.mjs` lee el archivo Kotlin real, extrae literalmente `invalidateBackDecision()` y `navigateBack()`, crea dependencias locales simuladas (Handler, Uri y WebView), los compila con `kotlinc` y ejecuta las transiciones mediante Java. En un checkout completo necesita Kotlin + JRE; no dispara GitHub Actions.
- **Evidencia ejecutada:** Kotlin JVM 1.9 compiló sin errores ambas funciones y ejecutó **12/12 escenarios PASS**, incluido el nuevo guard de Activity destruida; se probaron pulsaciones duplicadas, callback atrasado, expiración sin navegación automática, cambios de página/URL, origen no autorizado, menú abierto/cerrado y fin de historial. La construcción automatizada del fixture desde `tests/orbit-x-f3-kotlin-back.test.mjs` se comprobó en el intérprete JS contra el archivo actual de GitHub y verificó que las funciones extraídas correspondan exactamente al contenido remoto. Este ensayo no compila el resto de Android ni usa un WebView real.
- **Regresión existente repetida:** `node --test` de tres suites en copia local, con los seis archivos idénticos a los blobs de GitHub → **37/37 PASS** (viewport/IME, efecto React y gates de Gradle simulados). El contrato de fuentes `tests/orbit-x-f3-mobile-contract.test.mjs` añade el guard nativo y la presencia de la prueba Kotlin → **24/24 PASS** en ejecución aislada de aserciones sobre archivos de GitHub (no `node --test` completo).
- **Unificación offline:** `scripts/orbit-x-f3-verify.sh` ejecuta la batería de tests propios y la compilación Kotlin cuando se dispone de un checkout con dependencias. Falla con `BLOCKED` si faltan Node, Kotlin o Java. La prueba de Chromium sigue siendo opcional con `F3_BROWSER_SMOKE=1`, porque en el contenedor disponible el navegador no devuelve DOM. Verificación `bash -n` del script → PASS. El comando unificado no se ha ejecutado con un checkout completo.
- **Bloqueos restantes:** falta instalación/configuración de Android SDK API 36 y Gradle 8.13 para compilar la APK de revisión, instalación y prueba física, compatibilidad de gestos/teclado/TalkBack, comprobación Next.js `typecheck`/`build` e inspección visual responsive real. La compilación aislada de dos métodos Kotlin **no** es una APK certificada.

**Avance estimado del Frente 3: 85% (+2 pp desde 83%)**. Se conserva el progreso global Orbit X, PR #287 DRAFT, sin fusionar, desplegar, firmar ni publicar una APK.

## Continuación F3 · límites responsive, APK QA y runner de GitHub (28/10/2026)

- **Bloqueo de integración detectado en GitHub:** el workflow existente `Garciloga Android APK (test)` tenía ejecuciones fallidas recurrentes para este PR, incluida `40784681300` en el SHA `22b84596…`. Los registros de job devolvieron `404 BlobNotFound`, así que **no existe evidencia suficiente para atribuir el fallo a Kotlin, SDK, Gradle u otra causa concreta**. Tampoco debe interpretarse el estado `mergeable=true` como certificación.
- **Prevención de gasto y artefactos erróneos:** `.github/workflows/android-apk.yml` ahora salta exclusivamente el job Android cuando `github.event_name == 'pull_request'` y `github.head_ref == 'feat/orbit-x-f3-mobile-android'`. No cambia otras ramas, PR o disparadores manuales, ni el comando histórico de ensamblaje debug. El run `40786602927` concluyó **skipped**, demostrando que en esa ejecución no se lanzó el job de compilación. La omisión es consciente y no equivale a un build aprobado. No se relanzaron Jobs/Actions.
- **Corrección responsive:** `app/mobile-viewport.css` elimina el mínimo forzado de 112 px en el menú abierto con teclado y acota también la regla normal a `max(0px,min(580px,68dvh,calc(...)))`. Evita alturas máximas negativas o un panel que invada el teclado en paisaje bajo. Pruebas de fuente no sustituyen el navegador real, todavía bloqueado.
- **Validación de APK QA endurecida:** `scripts/build-orbit-android.sh` exige `aapt` de build-tools `36.0.0` (sin aceptar versiones anteriores), además de archivo ZIP íntegro, `applicationId` `com.garciloga.android.review`, `versionCode=11`, `versionName=1.3.0-review-orbit-f3` y marcador de artefacto `application-debuggable`. Nunca firma ni publica APK. Ante cualquier contradicción devuelve `BLOCKED`.
- **Evidencia real local:** `node --test tests/orbit-x-f3-gradle-safety.test.mjs` → **14/14 PASS, 0 FAIL** tras corregir dos expectativas antiguas de test. Se compararon los hashes Git de las dos copias ejecutadas contra GitHub: script `fdacc5c7dc96237b79512753920ed193e3ba3c87`, test `1fedebc3c625b2fa0a965a8956c768b057bf0a93`. El caso positivo usa ZIP mínimo y `aapt` simulado: **no es compilación real**.
- **Evidencia adicional de regresión:** seis comprobaciones de selectores CSS y política CI superadas en V8 sobre fuentes de GitHub; 24/24 aserciones de contrato fuente F3 superadas después de reconciliar dos expectativas antiguas. `tests/orbit-x-f3-mobile-height-ci.test.mjs` quedó añadido y `scripts/orbit-x-f3-verify.sh` incluye su ejecución. No se ha ejecutado el conjunto Next.js integrado.
- **Acción de cierre pendiente:** compilar `-PgarcilogaReview=true` en máquina con Android SDK 36.0.0/Gradle 8.13, verificar `aapt`, ejecutar Next `typecheck/build`, revisar en teléfono la navegación, rotación, teclado y TalkBack, y reproducir/diagnosticar el CI fallido solo tras autorización de recursos. Se mantiene separación del producto comercial.

**F3 87% (+2 pp desde 85%) como estimación de implementación de código**; la certificación funcional de Android permanece BLOQUEADA. El avance global Orbit X no se modifica. PR #287 DRAFT, sin merge, despliegue ni APK de distribución.

## Continuación F3 · tema Android en caliente y revisión de accesos de QA (28/10/2026)

- **Fallo funcional detectado y corregido:** el `onConfigurationChanged()` de `MainActivity.kt` no actualizaba `systemNight` ni la paleta nativa; el cambio claro/oscuro del sistema se reflejaba solo al volver a abrir la aplicación. La nueva función `readNativePalette()` resuelve los diez colores de `values/values-night` tanto al iniciar como al cambiar `uiMode`, sin volver a crear la Activity o la WebView.
- **Actualización visible:** en el cambio de modo se actualizan el fondo con gradiente de la Activity, el fondo del WebView, el tinte de la barra de progreso y las barras de sistema en Android 14 o anterior. En Android 15+ se refrescan las franjas nativas, respetando el modo visual elegido por la página del origen confiable y la disponibilidad de CSS safe areas. Los cambios de orientación recalculan insets aun cuando `uiMode` no haya cambiado.
- **Panel sin conexión:** `refreshOfflinePanelTheme()` recrea solamente sus controles nativos con la nueva paleta; mantiene visibilidad, transparencia y posición y devuelve foco al botón de reintento si un control del panel estaba enfocado. **No sustituye el WebView**, no toca su URL y no modifica cookies, sesiones ni progreso.
- **Revisión de accesos rápidos:** se detectó inicialmente el `targetPackage` comercial en `res/xml/shortcuts.xml`, pero se verificó que **ya existía** `src/review/res/xml/shortcuts.xml` con ambos accesos dirigidos a `com.garciloga.android.review`, y que Gradle lo incluye únicamente en la variante debug de QA. No se cambiaron esos recursos; se añadió una regresión para prevenir futuras colisiones con la app oficial.
- **Pruebas nuevas ejecutadas:** `tests/orbit-x-f3-theme-shortcuts.test.mjs` → **11/11 PASS** de contratos de tema y acceso aislado QA, evaluados directamente contra blobs GitHub. La nueva `tests/orbit-x-f3-kotlin-palette.test.mjs` genera Kotlin a partir de `Palette` y `readNativePalette` productivos; se compiló ese fragmento con `kotlinc` 1.9 y se ejecutó con Java → **3/3 transiciones PASS** (claro/oscuro/claro). Esta última prueba valida los colores del helper, **no** el ciclo de vida Android completo ni la actualización visual de la Activity en un dispositivo.
- **Contrato de integración F3:** `tests/orbit-x-f3-mobile-contract.test.mjs` amplió cobertura a tema y accesos; **25/25 aserciones PASS** en ejecución JavaScript aislada sobre los archivos actuales de GitHub. El verificador `scripts/orbit-x-f3-verify.sh` incluye ambas pruebas nuevas. Aún no se ha ejecutado en un checkout íntegro ni con Gradle/SDK Android.
- **Bloqueos vigentes:** los runs históricos del workflow Android fallaron y sus registros no están disponibles; F3 tiene exclusión explícita del job Android y el resultado `skipped` no certifica nada. Siguen pendientes `npm run typecheck`/`next build`, Gradle con Android SDK 36, una APK debug de QA comprobada, Android/WebView físico, TalkBack y verificación visual de la transición claro/oscuro.

**Avance estimado F3: 89% (+2 pp desde 87%)**, exclusivamente de implementación; certificación Android aún BLOQUEADA. Orbit X global no cambia. PR #287 permanece DRAFT; sin fusionar, desplegar, firmar o distribuir APK.

## Continuación F3 · coherencia del tema Android bajo navegación asíncrona (28/10/2026)

- **Defecto funcional localizado:** `syncChromeWithPage()` consulta cada cierto tiempo la apariencia web para colorear la barra superior/inferior de Android 15+. La respuesta de `evaluateJavascript` era asíncrona y carecía de cancelación, lo que permitía que una respuesta atrasada de otra ruta o de un tema anterior sobrescribiera los colores recién aplicados.
- **Solución en `MainActivity.kt`:** `chromeQueryToken` identifica de forma creciente las consultas. Cada cambio de documento, ruta SPA, pausa, destrucción y cambio de tema del sistema invalida consultas anteriores. El callback exige token vigente, Activity viva, vista original y URL exacta actual antes de llamar a `applyPageTheme`. No añade puentes JS, no modifica autenticación, navegación, permisos o RLS.
- **Prueba de Kotlin compilado:** `tests/orbit-x-f3-kotlin-chrome.test.mjs` extrae literalmente `invalidateChromeQuery()` y `syncChromeWithPage()` del Kotlin de producción, sustituye solo Android SDK por dobles JVM y compila con Kotlin 1.9/Java 21. La ejecución local del fixture generado con esas funciones pasó **10/10 escenarios**, incluyendo tema claro/oscuro, respuestas fuera de orden, invalidación, cambios URL, página externa, Activity destruida/finalizando, WebView diferente y API Android 14. Fuente Kotlin remota Git `402f327e9c70d1a22d06619960a1e23277bd8231`. La creación del fixture desde la prueba publicada (`e33cb62a1b46727747e7ea69bb7b243d7e98367e`) se validó con JS sobre esos blobs.
- **Cobertura y herramienta offline:** `tests/orbit-x-f3-mobile-contract.test.mjs` incorpora un contrato de ciclo de vida y coherencia de URL; verificadas **12/12 condiciones nuevas** contra los archivos de GitHub. `scripts/orbit-x-f3-verify.sh` ahora incluye el test de Kotlin de apariencia. La suite completa de contratos se debe repetir en checkout íntegro: no se declara `node --test` global PASS en esta entrega.
- **Entorno de compilación:** verificado: Kotlin JVM 1.9 y Java 21 disponibles; no hay `ANDROID_HOME`, `ANDROID_SDK_ROOT` ni plataforma API 36 configurados. Por tanto **no se ha generado un APK** ni ejecutado Gradle real. Chromium visual, Next typecheck/build, emulador y TalkBack también permanecen pendientes.

**Avance estimado de implementación F3: 90% (+1 pp desde 89%)**. Es un indicador de código, no certificación de Android. PR #287 DRAFT, sin merge, publicación, firma, migraciones o despliegue. El avance global Orbit X permanece intacto.

## Continuación F3 · cancelación del sondeo de apariencia en segundo plano (28/10/2026)

- **Fallo de ciclo de vida corregido:** `chromeSync` consultaba cada 1500 ms la apariencia web. `onPause()` eliminaba el callback pendiente, pero una ejecución ya despachada todavía podía programar otro sondeo. El nuevo estado `chromePollingActive` se activa únicamente en `onResume()` y se desactiva antes de limpiar callbacks en `onPause()`/`onDestroy()`. Tanto el Runnable como `syncChromeWithPage()` (inicio y devolución de `evaluateJavascript`) requieren actividad en primer plano y viva. Se preservan el token de navegación y la comprobación de origen.
- **Prueba Kotlin de sondeo existente ampliada:** `tests/orbit-x-f3-kotlin-chrome.test.mjs` incluye casos de actividad pausada y reanudación: **12/12 PASS** en Kotlin/JVM 1.9 compilado con métodos productivos y dobles Android.
- **Nueva prueba ejecutable:** `tests/orbit-x-f3-kotlin-chrome-polling.test.mjs` extrae el `Runnable` real de `MainActivity.kt`. Una compilación Kotlin 1.9 del fragmento y su ejecución local aprobaron **8/8 escenarios**, incluidos callbacks en vuelo al pausar, reanudación, destrucción, finalización, API 34 y pulsaciones repetidas de resume. La generación exacta del fixture a partir de blobs actuales de GitHub se verificó. Total del desarrollo de esta entrega: **20/20 escenarios Kotlin PASS**; no es `assembleDebug` de Android.
- **Suite y contratos:** `scripts/orbit-x-f3-verify.sh` incluye ambas comprobaciones JVM; `tests/orbit-x-f3-mobile-contract.test.mjs` amplía a 28 contratos; las dos nuevas aserciones relacionadas con el sondeo se ejecutaron en V8 con contenido original del repositorio y **pasaron**. No se ha corrido esta suite completa contra un checkout Next.js íntegro.
- **Bloqueos sin cambios:** `npm run typecheck`/`next build` reales, Android SDK API 36/Gradle para generar APK QA, WebView y Android físico, TalkBack/gestos y revisión visual Chrome. No se activaron Actions, no hubo despliegues ni se generó APK.

**Avance F3 estimado: 91% (+1 pp desde 90%)**. Se refiere a implementación de código, no a certificación Android; Orbit X global no se modifica. PR #287 DRAFT, sin merge o publicación.

## Cierre solicitado · compilación y certificación local preparada, sin resultado APK (28/10/2026)

- **Orden recibida:** ejecutar el cierre restante de F3 sin sacrificar aislamiento del PR #287. Inspección de ejecución local: Node 22, Java y `kotlinc` disponibles; **sin Android SDK/platforms/android-36, Gradle 8.13 instalado ni checkout completo**; `git ls-remote https://github.com/Garciloga/codezero.git` falló por DNS. Por tanto NO se pudo ejecutar `npm run typecheck`, `npm run build`, Android Gradle real ni producir `app-debug.apk`. Tampoco se dispone de dispositivo Android/TalkBack.
- **Vercel verificado:** el proyecto de web `codezero` no tiene despliegues identificados para `feat/orbit-x-f3-mobile-android`. El sitio QA configurado `garciloga-w2-qa-mobile-20261018-codezerov1.vercel.app` corresponde al proyecto con builds del 18/oct, no a una versión F3 validada. **Aunque se compilara la APK QA, su WebView no certificaría la nueva interfaz F3 sin un despliegue preview verificable de ese código**. Se mantiene el pin de QA en vez de redirigirlo silenciosamente a producción.
- **Nuevo script Windows:** `scripts/build-orbit-android.ps1` comprueba SDK API 36, build-tools/aapt 36.0.0, Wrapper JAR SHA-256 pinneado o Gradle exacto 8.13, ejecuta solo `-PgarcilogaReview=true :app:testDebugUnitTest :app:assembleDebug`, inspecciona ZIP/manifest/classes.dex, applicationId, versionCode 11, versionName `1.3.0-review-orbit-f3`, carácter debug y muestra SHA-256 de la APK. Cualquier fallo devuelve `BLOCKED`; no firma release ni distribuye.
- **Certificación local en secuencia:** `scripts/orbit-x-f3-certify.ps1` exige la rama exacta F3, verifica requisitos Android antes de invertir tiempo en builds, 18 suites F3 reproducibles (incluidas pruebas Kotlin), `npm run typecheck`, `npm run build`, y por último ejecuta el script Android QA. Nunca fusiona, despliega o dispara Actions. No se ejecutó aquí porque faltan herramientas/checkout; **ningún resultado PASS integral se afirma**.
- **Pruebas de seguridad de scripts:** `tests/orbit-x-f3-windows-build.test.mjs` (7/7), `tests/orbit-x-f3-certification-entrypoint.test.mjs` (7/7) pasaron en evaluación aislada de aserciones sobre blobs actuales de GitHub. Las 18 suites del verificador bash y PowerShell se cotejaron en sus listas. No hay PowerShell instalado en este contenedor para validar una ejecución real del script Windows.
- **Comando pendiente en una máquina Windows con repositorio y SDK:** primero `npm ci` si no hay `node_modules`, luego `powershell -NoProfile -File .\\scripts\\orbit-x-f3-certify.ps1`. Requiere conectar la ubicación correcta del SDK y Gradle verificado; no crear APK en el dispositivo sin resultados PASS. Posteriormente probar APK en teléfono/Emulador y TalkBack con QA F3 actualizado.
- **Criterio de cierre:** solo reconocer compilación web/apk certificadas tras logs PASS reales, SHA del binario, pruebas de hardware y versión web F3 en QA. La ausencia de estas evidencias es **BLOCKED**, no éxito ni fallo de código confirmado.

**Avance F3 se mantiene en 91% (sin incremento sin compilación integral).** PR #287 DRAFT; sin merge, publicación, despliegue, firma o modificaciones a Stripe/producción.
