# Garciloga iOS — prototipo de código fuente (NO publicado)

Esta carpeta desarrolla la iniciativa iOS del roadmap en el mismo PR de borrador que Android y la expansión académica. Es una primera aplicación **SwiftUI + WKWebView**, no un producto verificado, firmado ni distribuido. No hay cuenta de App Store configurada, IPA compilado ni pruebas en iPhone declaradas.

## Alcance
- Abre exclusivamente la web HTTPS oficial https://codezero-nine.vercel.app en WKWebView.
- Reutiliza las sesiones, membresías, RLS, permisos, planes, cursos y progreso validados por el servidor web; no contiene credenciales, tokens o código de lógica académica duplicado.
- Abre vínculos externos HTTPS, mailto y tel **solo tras pulsación del usuario**, fuera de la sesión web.
- No concede permisos de cámara, micrófono, rastreo ni notificaciones; no agrega JS bridge.
- Proporciona un error de conexión y botón de reintento traducidos a ES/EN/PT/FR.
- Los archivos seleccionados por formularios web están sujetos a la implementación y pruebas de WKWebView; no se promete soporte universal.
- Todo cambio web compatible se refleja al abrir la app; un cambio nativo requiere nueva compilación y revisión.

## Compilar en macOS
1. Instalar **Xcode 16 o posterior** y **XcodeGen 2.41 o posterior** (p. ej., con Homebrew).
2. Dentro de mobile/ios ejecutar: xcodegen generate
3. Abrir Garciloga.xcodeproj en Xcode; elegir un simulador iOS 16+.
4. Seleccionar esquema Garciloga y compilar. Para pruebas seleccionar GarcilogaTests.
5. Para probar en un iPhone físico, revisar el bundle ID y configurar firma de desarrollo en Xcode bajo una cuenta propia. **No incluir certificados, perfiles, contraseñas ni API keys en Git**.

El proyecto Xcode se genera localmente desde project.yml: no se incluye una carpeta .xcodeproj de edición manual. No ejecutar builds de macOS en CI sin comprobar los minutos disponibles del plan.

## Limitaciones y gates para distribución
- Esto **no equivale** a una app comercial disponible; el sitio web sigue siendo la fuente de funciones.
- OAuth/SSO, MFA, enlaces mágicos y flujos de retorno de proveedor externo requieren diseño de navegador del sistema y callback/deep link revisado; todavía no se acreditan en iOS.
- Sin modo sin conexión, notificaciones push, biometría, sincronización local ni descargas privadas persistentes; evitar promesas falsas.
- Pago o suscripción al abrir proveedores externos requiere revisión de **App Store Review Guidelines**, incluyendo compras digitales; no cambiar Stripe ni precios sin autorización.
- Verificar con cuentas sintéticas las organizaciones, permisos de empleado/manager/propietario, cierre de sesión, pérdida de red, orientación, texto ampliado, VoiceOver, contraste y cuatro idiomas.
- Validar carga de evidencias y navegación de formularios en dispositivos físicos, retención de cookies y privacidad de datos; evaluar WebKit con proveedores de identidad.
- Incorporar el logotipo oficial y los assets de tienda, aviso de privacidad, firma, TestFlight y revisión humana antes de publicación.
- La rama de preparación es **release/garciloga-lote-20261011, PR #42 Draft**. No hacer merge ni tocar producción o Supabase real por este prototipo.

## Seguridad
El origen autorizado se comprueba exactamente (HTTPS, host correcto, puerto estándar, sin userinfo). La política de origen es **de presentación, no de acceso**: el backend debe autorizar cada lectura, evaluación, progreso y cambio de equipo. Los destinos externos no comparten cookies del WKWebView. Nunca usar el User-Agent o la app instalada como prueba de identidad.

**Estado esperado en Notion: Borrador + Coming soon** hasta que se comprueben build, pruebas humanas y entrega real.
