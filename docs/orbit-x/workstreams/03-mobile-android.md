# Garciloga · Orbit X · Frente 3 — movilidad y Android

**Fecha:** 2026-10-28 · **Estado:** implementación parcial; sin merge ni despliegue.

- **Repositorio:** `Garciloga/codezero`
- **Rama exclusiva:** `feat/orbit-x-f3-mobile-android`
- **Base inmutable:** `22ba9176203ed9fb70023a228a993e559875f3e1`
- **PR de destino:** `feat/orbit-x-integral-20261028` (#284, DRAFT)
- **Progreso F3 estimado:** **25% (+25 puntos porcentuales respecto del arranque 0%)**. Es seguimiento del trabajo local, **no del proyecto global Orbit X**.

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
- `tests/orbit-x-f3-mobile-contract.test.mjs`: seis verificaciones de regresión estáticas, sin acceso a la red ni datos empresariales.

**Fuera del alcance:** CSS global del Design System, Prisma, Analytics, backend, RLS, Stripe, Supabase, firma de distribución y producción. No se editó el contenedor Kotlin: se localizó en `mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt` y ya trata WebView M136+ y versiones antiguas de forma diferenciada.

## Cómo validar

Desde un checkout actualizado de esta rama:

```bash
node --test tests/orbit-x-f3-mobile-contract.test.mjs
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
- **Pendiente de ejecución local:** Node test, TypeScript integral y Next build. El entorno de esta ejecución no incluye checkout completo ni dependencias de la app.
- **BLOCKED:** Android SDK/emulador o teléfono real y APK de prueba; sin evidencia de prueba visual/funcional en dispositivo.
- No se reclamará PASS funcional hasta ejecutar las pruebas. No se modificó el porcentaje global de Orbit X.
