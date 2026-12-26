# Garciloga 360° · ciclo 6 de 8 · Android e iOS

Incremento web compartido implementado y validado localmente, con compilaciones nativas bloqueadas por requisitos del entorno. **Quedan 2 ciclos planificados (7–8)**; no implica que las aplicaciones estén compiladas, aceptadas o desplegadas.

## Arquitectura real conservada

Android es Kotlin/WebView con permisos por origen, controles de navegación, offline público, biometría, herramientas nativas y adaptaciones de insets existentes. Se conservan las ramas de WebView M136/M139 y la reserva de márgenes anterior. No se modifica Kotlin, Manifest, permisos, dominio, versionCode o firma por una adaptación de la web. Un APK nuevo no es necesario por estos cambios web; verificar su compatibilidad en un teléfono sigue siendo obligatorio antes de anunciar actualización.

iOS ya contiene SwiftUI + WKWebView, XcodeGen, widget, política de origen y tests. Se reutiliza ese proyecto, sin crear otro ni duplicar lógica académica. Se conserva el contenedor SwiftUI y el ajuste automático de contenido de WKWebView: no se agrega otra reserva nativa de áreas seguras sin prueba en iPhone.

Las interfaces siguen usando Auth, RLS, planes, evaluaciones, progreso, pagos y permisos del backend existente. No se crean datos demostrativos ni nuevas consultas a servicios por gestionar el viewport.

## Implementación compartida

- `lib/mobile-viewport.ts`: política de geometría aislada, sin valores de campos ni almacenamiento.
- `app/components/mobile-viewport.tsx`: una instancia global, eventos agrupados por requestAnimationFrame y cleanup completo. Sin polling, red, puente nativo o renderizado continuo.
- Detección de teclado requiere campo realmente editable y pérdida de altura superior a 120 px y al 20% de la referencia. Contempla visual viewport moderno y layout redimensionado de WebViews anteriores. Foco solo, radio/rango/archivo, teclado físico, pequeños cambios de barras y pinch zoom no bastan.
- Cambio de ancho significativo reinicia la referencia de orientación; al perder foco se libera el estado incluso con zoom. El campo se acerca sin animación si queda fuera de la zona visible.
- Dock y soporte se ocultan temporalmente con teclado; se libera su reserva y reaparecen después. No se capturan teclas ni contenido.
- Campos móviles de al menos 16 px para evitar zoom involuntario al enfocar en iOS. Se conserva zoom voluntario: sin maximumScale ni user-scalable=no.
- Márgenes izquierdo/derecho de safe-area independientes en contenido y dock, cabecera/dock compactos en altura horizontal reducida y blancos táctiles de al menos 44 px.
- Menú limitado por viewport y reserva inferior. La revisión visual detectó que el primer límite invadía el dock en horizontal; corregido. Soporte se oculta mientras el menú ofrece su enlace Soporte, evitando cubrir opciones.
- Mapas de rutas, competencias, Command y escenarios conservan alternativas 2D/lista y sus controles. No se inicia toda la experiencia espacial en Inicio.

Guía reutilizable: `mobile/SHARED-VIEWPORT.md`. READMEs Android/iOS actualizados para distinguir PR #220 fusionado, fuentes existentes, builds históricos y estado comprobado actual.

## Preparación y bloqueos nativos

`node scripts/mobile-build-readiness.mjs` informa requisitos sin descargar, compilar, firmar, publicar o inspeccionar secretos. `--strict` falla si una plataforma está bloqueada. Detectar requisitos nunca se presenta como build exitoso.

| Plataforma | Intento real | Resultado |
|---|---|---|
| Android | `./gradlew :app:assembleDebug :app:lintDebug --offline --no-daemon` | Exit 1: falta Wrapper JAR verificado. También falta SDK 36/build-tools configurado y adb. Java 21 disponible. No APK generado |
| iOS | `bash mobile/ios/build-ios.sh` | Exit 1: Falta Xcode. Entorno Linux sin macOS, xcodebuild, XcodeGen o xcrun. No aplicación de simulador ni IPA generado |

Los scripts y la estructura existentes quedan preparados para ejecutar compilación/lint/tests al disponer de requisitos. No se firma ni se configura una cuenta de distribución. No hay Android/iPhone físicos conectados ni pruebas de TalkBack/VoiceOver declaradas.

## Verificación local

- Suite general: **1.204 PASS / 0 FAIL / 0 SKIP**, incluyendo cinco pruebas nuevas de política de teclado/zoom/orientación y diagnóstico de requisitos. Se conservan pruebas de seguridad nativa, Auth, pagos y protección de datos existentes.
- Build completo con TypeScript y **216 páginas**: aprobado. Lint del repositorio sigue siendo alias de TypeScript; no se declara ESLint adicional.
- Navegador: **8/8 comprobaciones PASS**. Anchos 320/360/390/412/1280, geometría de teclado moderno y layout antiguo, no confundir zoom o radio con IME, restauración del dock/soporte, foco/campos, orientación 844×390, safe-area asimétrica 28/16 px y 20 px inferior, menú por encima del dock, controles táctiles y ausencia de desbordamiento/escrituras al explorar.
- Navegación representativa en Inicio, posiciones, competencias, simulador y Centro móvil; soporte por encima del dock. Capturas revisadas de 320 px y horizontal.
- **Límite explícito:** Chromium con touch y geometría visual/layout simulada; safe-area emulada por CDP. No es Android WebView real, Safari/WKWebView, teclado físico ni IME de fabricantes. Auth/organización del fixture sintéticos; no se certifica Supabase remoto.
- Sin nuevas dependencias, migraciones, cambios de Stripe/CFDI o textos de producto sin traducción. Se conserva la preferencia de tema aprobada y sus pruebas; CSS nuevo hereda tokens.

## Matrices locales de avance

Android: diez entregables iguales. Los seis primeros verificables aquí:

1. Arquitectura, ramas de insets y seguridad nativa existentes inspeccionadas y conservadas.
2. Política compartida de teclado moderno/antiguo y zoom.
3. Densidad por orientación, campos y navegación táctil.
4. Safe-area lateral, menú/dock y soporte contextual.
5. Diagnóstico reproducible y procedimiento de compilación, sin falsos artefactos.
6. Pruebas web/locales, regresión fuente y documentación con límites.
7. Build debug/lint nativos exitosos del estado actual.
8. Instalación e IME/barras/cutout/permisos en Android físico.
9. Flujos reales de sesión, módulos, adjuntos y pagos de la versión web publicada en la app.
10. TalkBack, rendimiento, batería y aceptación física final.

**Android: 60% local (6/10), 40% restante.** No significa que 60% de una app compilada esté certificada.

iOS: diez entregables iguales. Los cinco primeros verificables aquí:

1. Arquitectura SwiftUI/WKWebView/XcodeGen existente inspeccionada, sin duplicar aplicación.
2. Reutilización de UI/lógica web y conservación de safe-area nativa.
3. Adaptación compartida de teclado, zoom, formularios y orientación.
4. Diagnóstico de macOS/Xcode, procedimiento de build/tests/firma y bloqueo registrado.
5. Regresión local/web y documentación de reutilización y límites.
6. Generación real del proyecto con XcodeGen en macOS.
7. Build de simulador y XCTest reales.
8. Compatibilidad de WKWebView, cámara/archivos, teclado y navegación en iPhone.
9. Firma/entitlements y ejecución de dispositivo con la cuenta autorizada.
10. VoiceOver, rendimiento y aceptación física final.

**iOS: 50% local (5/10), 50% restante.** No representa una IPA compilada ni aplicación distribuible.

## Tabla de cierre · ciclo 6 de 8 previstos · restan 2

| Bloque | Avance real | Restante | Estado | Bloqueos / restante |
|---|---|---|---|---|
| Glass Enterprise | N/D | N/D | Base conservada | Aceptación visual global |
| Dashboard 360° | 80% (8/10) | 20% | Validado localmente | Conciliación global, escala y QA externa |
| Skills Universe 3D | 60% (6/10) | 40% | Incremento conservado | Gestos/relaciones y QA |
| Rutas inmersivas | 70% (7/10) | 30% | Incremento conservado | Hitos/certificaciones y QA |
| Command 3D | 80% (8/10) | 20% | Validado localmente | Escala y QA externa |
| Simuladores | 70% (7/10) | 30% | Incremento conservado | Más escenarios, entregables revisados y QA externa |
| Android | 60% (6/10) | 40% | Adaptación web validada; nativo bloqueado | Wrapper/SDK, build/lint y teléfono |
| iOS | 50% (5/10) | 50% | Preparación y web compartida verificadas | macOS/Xcode, build/tests/firma e iPhone |
| Soporte flotante | 80% (8/10) | 20% | Integrado, adaptado a teclado/menú | QA asistiva y física |
| Integración y QA | N/D | N/D | Pruebas locales aprobadas | Zona #76 y aceptación final |

Porcentajes sobre matrices de entregables locales; N/D no significa cero. Seis ciclos de ocho no equivalen a 75% del producto terminado.

## Colaboración, continuación y reversión

Rama `work/garciloga-360-support-20261024`; main `2532f81d` ya conciliado, fetch sin nuevos commits pendientes. PR #220 fusionado. Zona #76 abierta/Draft, HEAD `c88bb9ea`, con conflictos según GitHub; intacta. Sin push, PR duplicado, merge remoto o despliegue. Nada se anuncia como instalado o publicado.

Siguiente: **ciclo 7, consolidación visual y conexiones entre módulos**, con pendientes de gestos/relaciones respaldadas, hitos/certificaciones y escenarios. El número de ciclos es revisable si la aceptación requiere más trabajo. No hay ejecución futura autónoma programada.

Reproducción: `PM4_COMMAND_QA=1 PM5_IMMERSIVE_QA=1 node scripts/qa/academy-browser-fixture.mjs`, luego `node scripts/qa/garciloga-360-cycle6-browser.mjs`. Fixture descartable; no publicar. Diagnóstico nativo y comandos en la tabla anterior. Evidencias en `evidence/`.

Revertir el commit del ciclo 6 retira el controlador/CSS y restaura el comportamiento previo del soporte. No altera datos persistentes, preferencias, módulos nativos, versiones o migraciones.
