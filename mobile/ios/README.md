# Garciloga iOS — prototipo de código fuente (NO publicado)

Esta carpeta contiene la iniciativa iOS del roadmap incorporada con PR #220, ya fusionado en main. Es una primera aplicación **SwiftUI + WKWebView**, no un producto verificado, firmado ni distribuido. No hay cuenta de App Store configurada, IPA compilado ni pruebas en iPhone declaradas.

## Verificación del ciclo 6 · 24 octubre 2026

La arquitectura SwiftUI + WKWebView y el proyecto XcodeGen ya existen; no se crea un segundo proyecto. La UI web reutilizable añade adaptación de teclado, formularios y orientación según [SHARED-VIEWPORT.md](../SHARED-VIEWPORT.md). Se conserva `contentInsetAdjustmentBehavior = .automatic` y el contenedor SwiftUI: no se añade una segunda reserva nativa de safe-area sin evidencia física.

`node scripts/mobile-build-readiness.mjs` reporta macOS, xcodebuild, XcodeGen y xcrun ausentes en este entorno. `bash mobile/ios/build-ios.sh` termina con **Falta Xcode**. **No se compiló IPA ni aplicación de simulador**, ni se validó iPhone. En macOS, instalar requisitos existentes, ejecutar el script para build/tests y solo después comprobar firma/entitlements y dispositivo; el script no publica ni provisiona automáticamente.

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


## Garciloga Executive — base visual de iOS · 22/oct/2026 (DRAFT, sin app nueva)

Se conserva el cliente SwiftUI/WKWebView ya existente, sin crear otro proyecto ni enviar una aplicación a TestFlight/App Store. El shell, panel sin conexión, progreso y safe areas comparten los tokens Executive con Android mediante `mobile/shared/executive-tokens.json`; `ExecutiveTokens.swift` contiene los valores tipados y la regla horaria de referencia, `ExecutiveTheme.swift` expone colores nativos. El tema de la página se **lee** del atributo `data-appearance` al cargar y al regresar al primer plano, sin un bridge nativo JS y sin usar ese valor para autorizar nada. Cambios de apariencia realizados dentro de una SPA sin navegación pueden reflejarse en la zona segura solo al volver al primer plano: QA real obligatorio. El modo horario se aplica desde preferencias web, no se fuerza desde iOS. `ExecutiveTokensTests.swift` incorpora los límites 08:00/19:00.

**Pendiente:** ejecutar `xcodegen generate`, `xcodebuild`/XCTest y pruebas reales en iPhone con una Mac, además de VoiceOver, Type Large, descarga/subida, login/SSO/MFA, offline, dark/light/scheduled, 4 idiomas y revisión de políticas App Store. Ninguna prueba iOS se declara aprobada en esta rama. No se crean cuentas, certificados, IPA, notificaciones push, cobros ni cambios productivos.

## Compilación automática con script (PR #220)
En una Mac con Xcode y XcodeGen: `cd mobile/ios && ./build-ios.sh`. Genera el proyecto, compila app + widget sin firma para el simulador y corre las pruebas; deja el detalle en `build-ios.log`. Con `--device` intenta además compilar para iPhone (requiere tu equipo de firma).

## Push remoto y widget privado (PR #220 · M2/M7)
- `aps-environment` y el App Group `group.com.garciloga.ios` están declarados en los entitlements. Para firmar en un iPhone hace falta el **Apple Developer Program**; sin él, el registro de push falla y la web lo informa.
- El servidor envía con APNs solo si existen `APNS_KEY_P8`, `APNS_KEY_ID`, `APNS_TEAM_ID` y `APNS_BUNDLE_ID` (y `GARCILOGA_MOBILE_PUSH=1`). El aviso solo dice el tipo de novedad y abre la bandeja.
- El widget usa un token propio de alcance mínimo guardado en el App Group; muestra solo conteos.


## Endurecimiento Maestro 2 · ciclo 01

Las acciones `garciloga://` requieren un clic originado en el frame principal de `/mobile` del origen oficial. El permiso de captura comprueba además el puerto HTTPS y la ruta del frame solicitante. Las pruebas XCTest correspondientes están en `OriginPolicyTests.swift`; requieren ejecución en Mac antes de aprobar el cambio nativo.

`build-ios.sh` propaga los errores de cada compilación y prueba, conserva stdout/stderr por fase y selecciona el simulador por UDID (prioriza uno iniciado). Puede fijarse con `GARCILOGA_SIMULATOR_UDID`. Requiere Python 3 para leer el inventario JSON. `--device` utiliza perfiles ya configurados y no solicita aprovisionamiento automático. Un fallo devuelve un código distinto de cero y nunca imprime el mensaje final de éxito. Las pruebas Node con herramientas simuladas verifican el script; no certifican una compilación Swift ni un dispositivo.
