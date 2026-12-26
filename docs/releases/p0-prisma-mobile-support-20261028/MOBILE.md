# PC / Android / iOS y descargas

PC/Android reutilizan el player y la superficie responsive de experiencia, módulos CSS existentes claro/oscuro, errores/loading, persistencia y formularios. El dashboard Starter y la variante corporativa reutilizan los componentes existentes. Navegación del cliente Android mantiene HTTPS/origen, restricciones WebView y OAuth existentes. No se publica APK nuevo.

## Hallazgo de distribución

`android-artifact-audit.json` contiene inspección binaria del AndroidManifest.xml del APK histórico. SHA-256 coincide con el inventario aprobado, pero debuggable tiene valor booleano verdadero (0xffffffff). API mínima 26 (Android 8), target 35, versión 1.2.0, 2 569 108 bytes. Esos datos describen el archivo en cuarentena, NO una descarga disponible.

Se movió a mobile/artifacts/quarantine/garciloga-1.2.0.apk, fuera de public. getAndroidApkRelease devuelve null y ningún override de entorno puede aprobarlo. /descargas mantiene estado no disponible; ruta APK 404. Play/App Store Próximamente. El servidor sólo podrá ofrecer un artefacto aprobado que exista y coincida con su hash; el registro actual está explícitamente no distribuible.

La base Android fuente es 1.2.1: no se la presenta como APK compilado. Base iOS existente preservada; no existe publicación App Store verificada.

## Preparación de certificación

- Ejecutar python3 scripts/android-artifact-audit.py <ruta> para inspección de manifiesto y hash. Este script no autoriza distribución y no verifica firma.
- Para un APK final release: apksigner verify --verbose --print-certs <apk>; comparar fingerprint del certificado con el aprobador humano, verificar debuggable=false, versión/minSdk y SHA-256 antes de incluirlo en el catálogo público.
- scripts/android-physical-evidence.mjs, herramientas Gradle y mobile/ios/build-ios.sh siguen disponibles.
- Matriz posterior: PC 1440/1024, Android 360/390/412, claro/oscuro, zoom 200%, navegación/reanudar/entregar/reintentar/comparar; accesibilidad, safe areas y ausencia de overflow horizontal.

Código preparado: launchers Prisma nativos Android/iOS, opt-in sólo de desarrollo; no se transmiten progresos privados al widget. Pendiente externo: firma/release APK aprobado, Xcode/SDKs/certificados, tiendas y certificación/dispositivos físicos. Nada de esto se presenta como PASS ni bloquea documentar un candidato de desarrollo.

## Actualización de la continuación

Launchers Prisma preparados en Android/iOS: Android usa -PprismaWidgetPreview=true sólo en debug; release conserva PRISMA_WIDGET_PREVIEW=false. Swift requiere DEBUG y PRISMA_WIDGET_PREVIEW en app y extensión; no se añade por defecto a project.yml. La URI iOS exacta garciloga://prisma se valida sin usuario, contraseña, puerto, query ni fragmento; la apertura en frío se conserva hasta crear WKWebView. Ambos abren /detroid/experiencia sin IDs ni nuevos datos privados. Esto no es un APK/App Store distribuible: Gradle/Kotlin, Swift/Xcode y dispositivos no se ejecutaron.

## Cierre de código de la continuación

Referencia actual: FINAL-SCOPE.md, CHECKPOINT.md y scope-validation.json. Se conservan los estados externos pendientes (aprobaciones, dispositivos, certificación y publicación) separados del porcentaje de implementación. No se activaron funciones públicas, pagos ni artefactos nuevos.
