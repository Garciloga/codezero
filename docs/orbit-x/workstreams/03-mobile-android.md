# Garciloga · Orbit X · Frente 3 — movilidad y Android

**Fecha:** 2026-10-28 · **Estado:** implementación parcial; sin merge ni despliegue.

- **Repositorio:** `Garciloga/codezero`
- **Rama exclusiva:** `feat/orbit-x-f3-mobile-android`
- **Base inmutable:** `22ba9176203ed9fb70023a228a993e559875f3e1`
- **PR de destino:** `feat/orbit-x-integral-20261028` (#284, DRAFT)
- **Progreso F3 estimado:** **40% (+15 puntos porcentuales desde la entrega anterior de 25%)**. Es seguimiento del trabajo local, **no del proyecto global Orbit X**.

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
- `tests/orbit-x-f3-mobile-contract.test.mjs`: ocho verificaciones de contrato, incluidas regresiones del botón Atrás y precedencia del teclado. Pendientes de ejecución sobre checkout completo.
- `tests/orbit-x-f3-viewport.test.mjs`: ocho pruebas unitarias del cálculo real de geometría del viewport, sin red ni datos empresariales.

**Fuera del alcance:** CSS global del Design System, Prisma, Analytics, backend, RLS, Stripe, Supabase, firma de distribución y producción. Se editó exclusivamente el control del botón Atrás en el contenedor Kotlin localizado en `mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt`. El botón Atrás ahora cierra primero el menú móvil abierto en el origen autorizado, antes de navegar el historial. La distinción previa entre WebView M136+ y versiones antiguas se conserva.

## Cómo validar

Desde un checkout actualizado de esta rama:

```bash
node --test tests/orbit-x-f3-mobile-contract.test.mjs tests/orbit-x-f3-viewport.test.mjs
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
- **Progreso estimado F3: 40% (+15 pp desde 25%)**. Sigue pendiente el rendimiento en dispositivo real, accesibilidad, compilación Android y reconciliación del PR con cambios concurrentes del maestro. Avance global Orbit X sin cambios.

### Validación aislada verificable

```text
Source lib/mobile-viewport.ts: Git blob SHA-1 1e18cbd0e1fa80a33b92591573e454b7828c0102
node --test tests/orbit-x-f3-viewport.test.mjs
8 tests · 8 pass · 0 fail
```

La ejecución se efectuó en una reproducción mínima de la fuente cuyo blob coincide con GitHub, no como prueba del build Next, CI ni APK. Es necesario repetir la suite dentro de un checkout completo para cerrar el gate.
