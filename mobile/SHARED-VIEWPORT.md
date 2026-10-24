# Adaptación compartida · Garciloga 360° · ciclo 6

Implementada en código web, pendiente de publicación y de aceptación nativa física. Android presenta esa misma web con Kotlin/WebView; iOS dispone de SwiftUI/WKWebView con XcodeGen. No se duplica lógica de Auth, membresías, RLS, planes, Stripe o evaluación.

## Propiedad de áreas seguras

| Contenedor existente | Tratamiento conservado |
|---|---|
| Android 35+, WebView anterior a M136 | Márgenes nativos para barras/cutout e IME |
| Android 35+, WebView M136–M138 | CSS env para barras verticales y margen nativo para la diferencia del teclado |
| Android 35+, WebView M139+ | CSS env y visual viewport para IME; sin duplicar reserva vertical nativa |
| Android anterior / navegador | Comportamiento existente del contenedor y fallback CSS env a cero |
| iOS WKWebView | SwiftUI y ajuste automático existentes; comprobar iPhone antes de alterar reservas nativas |

No se modifican estas ramas nativas en este ciclo. La matriz describe código inspeccionado, no una prueba en cada versión de WebView.

## Capa compartida

`app/components/mobile-viewport.tsx`, montado una sola vez en el layout raíz, mantiene geometría transitoria en CSS/DOM. No transmite, guarda ni lee contenido de campos. `lib/mobile-viewport.ts` separa la política comprobable del acceso al DOM.

- Usa `visualViewport` cuando existe y conserva una altura anterior para WebViews que reducen también el layout al abrir IME.
- Requiere un campo editable y una reducción superior a 120 px y al 20% de la referencia para considerar abierto el teclado. Foco solo, radio/rango/archivo, teclado físico o cambios pequeños de barras del navegador no bastan.
- El zoom por pellizco no se interpreta como teclado. Al perder foco se libera el estado, incluso con zoom. Cambio de ancho significativo reinicia la referencia de orientación.
- Oculta temporalmente dock y soporte cuando el teclado ocupa espacio; la navegación y soporte reaparecen después. El contenido deja de reservar espacio del dock durante ese estado. Si un campo queda fuera de la zona visible al aparecer IME, lo acerca sin animación.
- Menú acotado por altura visible y reserva del dock; soporte flotante oculto mientras el menú abierto ofrece el enlace Soporte, para no tapar sus opciones. formularios de al menos 16 px para evitar zoom de foco de iOS sin bloquear zoom voluntario. No se fija maximumScale ni user-scalable=no.
- Safe-area izquierda/derecha se aplica por separado al contenido y dock en orientación horizontal. Cabecera y dock compactos en alturas menores a 500 px, conservando controles de al menos 44 px.
- Eventos agrupados por requestAnimationFrame; sin polling ni bucle de renderizado. Cleanup de listeners, frame pendiente, atributos y variables al desmontar.

Los mapas/escenarios mantienen sus listas y vistas 2D. No se descarga todo el 3D al entrar en Inicio ni se cambia el progreso por navegar.

## Reproducción y límites

`node scripts/mobile-build-readiness.mjs` es un diagnóstico **de requisitos**, nunca evidencia de compilación. `--strict` devuelve error si alguna plataforma está bloqueada. No descarga herramientas, inspecciona secretos, firma o publica. Después de instalar los requisitos: usar los scripts/builds nativos existentes y registrar artefactos y dispositivos de forma independiente.

QA web usa Chromium con geometría de viewport y safe-area simulada, cinco anchos y orientación horizontal. No reproduce necesariamente Safari, IME de fabricantes, Android de tres botones, VoiceOver/TalkBack o hardware real. Mantener esas pruebas como aceptación pendiente. La compatibilidad final depende de desplegar la web y probarla en los clientes reales; este ciclo no despliega.
