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

Ya existen cuatro destinos móviles con icono y etiqueta, safe areas, estados offline nativos, iconos PWA 192/512 y maskable. Se conservan. No se agregan gestos ni vibración a controles existentes: requieren comprobar conflictos con navegación y tecnologías de asistencia en dispositivos.

## Criterio de verificación

Las capturas de navegadores de escritorio con viewport móvil son emulación, no pruebas de Safari iOS o Chrome Android reales. TalkBack, VoiceOver, teclado virtual, háptica, notch físico, instalación PWA, Xcode/Gradle y comportamiento a 60 fps requieren dispositivos y herramientas dedicadas. No se declararán aprobados por inferencia.

Las pantallas por rol requieren una sesión sintética autorizada para verificación visual completa; la fixture anónima no acredita los roles. No se usan sesiones reales ni servicios remotos.
