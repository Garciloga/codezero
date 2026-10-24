# Garciloga Executive — diseño multiplataforma aprobado · 22 oct 2026

## Decisión
La opción **Garciloga Executive (opción 1)** es la referencia visual obligatoria para el próximo rediseño web, Android y futuro iOS. El mockup aprobado por el propietario es una **referencia de intención visual**, NO una captura de producción. Garciloga es una **Workforce Development & Skills Intelligence Suite**, para capacitación y gestión de habilidades internas; NO es un ATS/reclutador.

## Contrato visual implementable
- Escritorio: sidebar verde bosque #073A2D, expandible/compacto, áreas limpias sobre marfil #F6F5F0, tarjetas claras #FFFEFB con bordes sutiles; títulos formales legibles y datos alineados. Verde de acción #09634D.
- Oscuro: canvas #0B1512, tarjetas #15231E, texto #EEF6F2, acento #73D5BF. Nunca utilizar fondos blancos residuales en navegación nativa.
- Dashboard empresarial: KPIs de competencias, rutas y equipos; academias, asignaciones, matriz, próximas evaluaciones e impacto medido. Respetar rol/tenant/entitlements; jamás inventar un porcentaje real a partir de un mockup.
- Estudiante: ruta, siguiente actividad, competencias, certificados y progreso. Navegación inferior compacta en Android/iOS; no clonar layout de escritorio.
- Interacción: foco visible, objetivo táctil >=44pt/44dp, scroll vertical sin overflow horizontal 320/360/390/412, tablet y escritorio; VoiceOver/TalkBack y tamaño de texto ampliado. Sombras y transiciones discretas, sin animación si reduce motion.
- Temas: claro, oscuro, dispositivo y horario (08:00–18:59 claro, 19:00–07:59 oscuro **según hora local**). No anular preferencias anteriores del usuario.
- Internacionalización: ES base y traducciones EN/PT/FR sujetas a revisión; conservar controles auténticos de idiomas existentes.
- Android: el código nativo reutiliza los tokens de Executive; hay que compilar APK nuevo y confirmar barras de sistema/IME/safe-area físico. La web remota debe implementar el diseño Executive por Claude para que aparezca en la WebView.
- iOS futuro: aprovechar `mobile/ios` SwiftUI/WKWebView ya existente; solo preparar código sin firmar, compilar en macOS ni lanzar. Las APIs de captura, notificaciones y offline siguen desactivadas hasta permisos explícitos, backend y QA.

## Fuente única de colores
`mobile/shared/executive-tokens.json` define colores y horario; Kotlin XML y Swift `ExecutiveTokens.swift` deben permanecer sincronizados. `tests/mobile-executive-contract.test.mjs` verifica esta coherencia.

## Portales, privacidad y controles comerciales
- Sitio público Contacto: solo correo institucional, WhatsApp Business y ticket; sin nombre/alias de propietario.
- Movilidad interna corresponde al bloque 5. Vacantes externas son add-on futuro (bloque 6): apagado e invisible por defecto en cuentas corporativas no contratantes; validación **servidor**; Pro individual activo 20% de descuento **solo add-on** al lanzarse, aún sin tarifa aprobada.
- No implementar Stripe Live, funcionalidades de reclutamiento ni pantallas con datos falsos que parezcan producción.

## Gates de Claude para habilitar despliegue
1. Reconciliar PR #149 y mejoras posteriores de UI, PR #192/#193 y el cliente Android antes de introducir el nuevo sistema de diseño. No duplicar estilos ni romper funcionalidad.
2. Implementar Executive en páginas web y experiencias por rol con tokens CSS; verificar visualmente escritorio + 320/360/390/412 + tablet + Android en modos claro/oscuro/horario.
3. Ejecutar `node --test tests/mobile-executive-contract.test.mjs`, `npm run typecheck`, `npm test` y `npm run build` en HEAD; Gradle `:app:lintDebug :app:assembleDebug` para Android y QA física de Samsung. Registrar PASS/FAIL/BLOCKED y SHA.
4. iOS: compilar y probar en Mac/iPhone cuando se autorice la fase. No reportar Build PASS ni App Store disponible sin evidencia.
5. Todo se mantiene **DRAFT**; sin merge a main, sin modificación de PR #76, producción, Stripe Live ni Supabase prod hasta aprobación y QA.

Este lote es preparación técnica visual de los clientes móviles, **no despliegue** ni implementación de todo el dashboard Executive.

## Web · implementación (rama `ccr-e366edc4-hib87z`, sin desplegar)
- Integrada la rama `feat/mobile-executive-android-ios-20261022` para compartir `mobile/shared/executive-tokens.json`.
- `app/executive-design-20261022.css` (última capa): canvas marfil con degradado a `canvasLightEnd`, tarjetas `cardLight`, bordes `borderLight`, sidebar `ink`; oscuro con `canvasDark`/`cardDark`/`borderDark` y acción `actionDark`. La paleta personalizada del usuario sigue teniendo prioridad.
- `lib/vivo-design.ts` (base, manifiesto e imágenes sociales) y el acento verde por defecto (`lib/user-appearance.ts`: claro `#09634D`, oscuro `#73D5BF` con texto `#0E2A22`) alineados; barra del navegador/sistema `#F6F5F0` / `#0B1512`.
- `tests/executive-web.test.mjs`: igualdad web ↔ tokens compartidos y contraste WCAG AA (texto, texto secundario, botones y sidebar) en claro y oscuro.
- Verificación visual con el CSS compilado real en Chromium: 1280, 390 y 320 px, claro y oscuro. Pendiente: QA autenticado por rol, tablet y Android físico con APK nuevo.
