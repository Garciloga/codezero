# Pulido visual y Apps

Base: `ea9c1caa`, rama `design/ui-polish-v2`. Trabajo visual; sin cambios de negocio, rutas, datos o permisos.

## Diagnóstico previo (inspección del código)

1. Más de veinte capas de CSS compiten por controles y superficies.
2. Carga de varias familias; Söhne se referencia sin fuente disponible.
3. Radios de controles diferentes en las capas táctil y Executive.
4. Relieve de botones con cantos duros de 3–4 px.
5. Escala tipográfica central incompleta.
6. Movimiento disperso de 60 a 460 ms.
7. Checkboxes y radios con presentación nativa variable.
8. Foco azul, verde o personalizado según la capa.
9. Colores y sombras sueltos en paneles, inputs y tablas BI.
10. Métricas, tablas y estados comparten semántica pero difieren en presentación.

Plan: evolucionar `design-system-20261022.css`, los tokens Vivo y la capa táctil existentes. Mantener el serif editorial y las preferencias de usuario. Reutilizar LineIcon, StateMessage, MobileTabs, manifiesto y esqueletos; no crear otra biblioteca de UI.

## Apps

Encontrados por inspección: web responsive, PWA (`app/manifest.ts`, service worker), Android Kotlin/WebView y prototipo iOS SwiftUI/WKWebView. Los clientes nativos cargan la web oficial; los cambios web propuestos solo llegarían a ellos después de un despliegue autorizado. No se modifica ni se compila código nativo, ni se inicia F12.

Ya existen cuatro destinos móviles con icono y etiqueta, safe areas, estados offline nativos, iconos PWA 192/512 y maskable. Se conservan. No se agregan gestos nuevos. La navegación móvil ofrece vibración opcional de 8 ms solo ante un toque, si la API existe y no se pide movimiento reducido; su sensación física queda pendiente.

## Criterio de verificación

Las capturas de navegadores de escritorio con viewport móvil son emulación, no pruebas de Safari iOS o Chrome Android reales. TalkBack, VoiceOver, teclado virtual, háptica, notch físico, instalación PWA, Xcode/Gradle y comportamiento a 60 fps requieren dispositivos y herramientas dedicadas. No se declararán aprobados por inferencia.

Las pantallas por rol se verifican con la fixture local existente y sesiones sintéticas. No se usan sesiones reales ni servicios remotos.

## Cambios y evidencia final

Se unificaron tokens, Inter y serif editorial local, estados de botones y campos, selección nativa accesible, tarjetas y navegación, tablas BI, gráficas de progreso con toque/teclado y ampliación, iconos Lucide y estados vacíos/error/offline. Se mantienen las preferencias de apariencia. Las páginas de error y offline conservan traducciones ES/EN/PT/FR.

- Las nueve fases finalizaron con lint, tipos, 1027 pruebas y compilación aprobados (JSON en checks/). Después de las últimas correcciones pequeñas se repitieron 22 pruebas pertinentes, lint y build.
- Captura pública final: 48 vistas, Chromium y WebKit, 360/390/430/768/1024/1440 px, sin errores ni desbordamiento horizontal en esa matriz.
- Formulario: cuatro combinaciones de motor y apariencia; Space alterna checkbox, foco visible, errores en línea, email/autocompletado y carga con respuesta interceptada. Etiqueta 49,5 px, botón 49,8 px, contraste del botón 7,06:1. No se crearon cuentas.
- PWA: iconos y cinco imágenes de arranque disponibles; fallback offline real en Chromium, reintento al recuperar red y traducciones EN/PT/FR. Solo se observaron recursos públicos/estáticos en la caché.

### Apps por cliente

| Cliente encontrado | Mejora | Verificado | Pendiente |
|---|---|---|---|
| Web móvil | Sistema visual compartido, controles táctiles, gráficas ampliables, estados y navegación existente de cuatro destinos | Viewports móviles y tablet en Chromium/WebKit; formularios con teclado | Safari iOS/Chrome Android reales, teclado virtual, texto del sistema ampliado, TalkBack/VoiceOver, contraste exterior completo |
| PWA existente | Fondo verde, arranque con verde/coral, metadatos Apple, iconos existentes conservados, estados offline | Assets HTTP y ciclo offline/reintento en Chromium | Instalación y splash en dispositivos, notch y háptica física |
| Android WebView existente | Hereda los cambios web cuando se desplieguen | Inspección del cliente | Compilar y probar shell; F12 no iniciado |
| Prototipo iOS WKWebView | Hereda los cambios web cuando se desplieguen | Inspección del cliente | Xcode y pruebas en dispositivo |

### Límites para despliegue

Este PR es borrador para revisión, no certificación completa de despliegue. No se implementaron encabezados colapsables universales, pull-to-refresh ni conversión universal de tablas/filtros a tarjetas y bottom sheets: requieren revisión por pantalla y pruebas táctiles. No se acreditan 60 fps, lectores físicos, zoom del sistema, navegación nativa ni dispositivos reales. No se propone crear una app nativa. Cualquier nuevo frente Android F12 requiere decisión del propietario.

La rama tiene despliegues automáticos deshabilitados en vercel.json. No se ha desplegado ni fusionado. Las capturas usan datos sintéticos y los motores de escritorio no equivalen a navegadores móviles reales. Véase [índice de capturas](screenshots.md).

## Cierre de vistas por rol

42 capturas finales (alumno y responsable en /inicio, propietario en /admin), ambos motores y seis tamaños, con modo oscuro adicional a 390 px: HTTP 200, sin errores JS registrados ni desbordamiento horizontal. Se verificaron selección por teclado y diálogo de gráfica, Escape y foco contenido; búsqueda con restauración de foco, y perfil móvil. El fallo inicial de teclado era del ensayo: el panel detallado estaba cerrado.

La ruta /teams/[organizationId]/skills devolvió 404 en la fixture de producción y no queda acreditada por estas capturas. No se cambió autorización para forzar acceso; se requiere completar esa comprobación antes de aprobar despliegue. Las capturas de responsable corresponden a /inicio, no al mapa de competencias.
