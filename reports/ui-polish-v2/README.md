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

Los bloqueos de implementación y la comprobación PWA HTTPS identificados en este informe quedaron cerrados. El PR está preparado para revisión y una orden posterior de despliegue. Se añadieron encabezado móvil compacto, tarjetas en BI, habilidades y evidencia, filtros BI en hoja inferior y gráfica BI ampliable. Se conserva el gesto de recarga del navegador; no se intercepta el gesto de volver ni se añade un gesto global que interfiera con lectores. No se acreditan 60 fps ni compilaciones nativas. Cualquier nuevo frente Android F12 requiere decisión del propietario.

La rama tiene despliegues automáticos deshabilitados en vercel.json. No se ha desplegado ni fusionado. Las capturas usan datos sintéticos y los motores de escritorio no equivalen a navegadores móviles reales. Véase [índice de capturas](screenshots.md).

## Cierre de vistas por rol

42 capturas finales (alumno y responsable en /inicio, propietario en /admin), ambos motores y seis tamaños, con modo oscuro adicional a 390 px: HTTP 200, sin errores JS registrados ni desbordamiento horizontal. Se verificaron selección por teclado y diálogo de gráfica, Escape y foco contenido; búsqueda con restauración de foco, y perfil móvil. El fallo inicial de teclado era del ensayo: el panel detallado estaba cerrado.

El 404 inicial quedó explicado: /skills es Avance por puesto y requiere GARCILOGA_TOOL_LABS=1, apagado en aquella fixture. El mapa de competencias corresponde a /evidence. Con la configuración correcta ambas rutas devuelven 200; no se cambió autorización de producción. La matriz ampliada sustituye las capturas iniciales de responsable por la ruta de evidencia real.

## Cierre adicional solicitado

- 70 capturas finales por rol/ruta en Chromium y WebKit: alumno, evidencia del responsable, habilidades por puesto, propietario y BI autorizado simulado; seis tamaños y oscuro adicional a 390 px. Sin errores JS ni desbordamiento horizontal registrados.
- Filtros BI en diálogo nativo como hoja inferior móvil; Escape y restauración de foco. Selección BI por teclado y ampliación. Tablas BI/evidencia/habilidades convertidas en tarjetas etiquetadas, sin inventar operaciones por fila donde no existen.
- El encabezado móvil se mantiene accesible y se compacta tras el desplazamiento; respeta movimiento reducido. Se conserva el gesto de recarga del navegador y el gesto nativo de volver.
- Se corrigió un desbordamiento detectado en WebKit con texto CSS al 200 %, mediante ajuste de las columnas internas de las tarjetas de progreso. La emulación de tamaño CSS se registra separada del ajuste de texto del sistema.
- Suite completa final: 1027/1027 pruebas aprobadas; 18 pruebas focalizadas de localización, UI BI y móvil aprobadas; tipos y compilación aprobados.

### Pruebas físicas aportadas por el propietario

El usuario confirmó en esta conversación que la vista local carga en su iPhone y Android y que pudo recorrer navegación, panel/gráfica y filtros BI sin controles tapados ni texto cortado. También confirmó VoiceOver y TalkBack, orden/nombres, entrada/salida del diálogo y texto del sistema ampliado en ambos. Modelos, versiones de SO y navegador no fueron proporcionados. Son resultados manuales informados por el usuario, no pruebas físicas ejecutadas por el agente.

Cerrado posteriormente: el usuario confirmó instalación, arranque con identidad, recarga en modo avión y recuperación de red en iPhone y Android sobre la vista previa HTTPS del commit 3e20115e. La vista LAN HTTP no se usó para acreditar estos puntos. No se ha desplegado producción ni iniciado F12. Guía y registro: [device-checks.md](device-checks.md).

## Preparación para despliegue

Vista previa Vercel dpl_EnnuZNKGNqhUf9FbcR6ayuVW9Lhi, commit 3e20115e757a22699f1100859ab2ee4ec4d9ba8c, proyecto codezero / CodeZero: READY. /offline devuelve HTTP 200 mediante acceso autenticado del conector. El propietario confirmó el ciclo PWA completo en ambos teléfonos. La actualización posterior solo documenta resultados; no cambia el código de la vista previa.

Preparado para una orden posterior de despliegue de la web/PWA, sujeto a los controles de rama vigentes. No incluye publicar o compilar shells nativos ni F12. Permanecen como límites no medidos: 60 fps, contraste físico exterior y sensación háptica. No se han desplegado dominios de producción ni fusionado el PR.
