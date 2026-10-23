# Adaptive Workspace · App móvil · Decisión 2026-10-23

## Alcance real de este corte

La opción **2 · Adaptive Workspace** es la base aprobada. Se aprovecha `HomePersonalizer` y `FocusHome`, ya existentes. Primer incremento funcional en **rama aislada, sin despliegue**:

- `/inicio` autenticado en pantallas de hasta 900 px: densidad móvil **Compacta** (predeterminada) o **Cómoda**.
- Prioridad de bloques **Continuar mi ruta** / **Resumen y métricas** configurable; preferencia local por cuenta.
- Se conservan los controles anteriores: avance, accesos rápidos, panel detallado y compactación.
- Indicadores en dos columnas incluso a 320 px, encabezado reducido, zonas táctiles >= 44 px.
- Traducciones ES / EN / PT / FR. Se heredan temas claro/oscuro, acentos del usuario y la lógica de progreso.
- No cambia la experiencia de escritorio, pantallas públicas, permisos, backend, Stripe, Supabase o APK.

**No afirmar que está implementado en Android instalado, QA o producción** hasta integrar la rama, validar y desplegar. El HTML existente lo carga Android en su WebView solo cuando la web que visita recibe el cambio; esto NO instala un nuevo APK ni añade funciones nativas.

## Diferenciadores exclusivos móviles · Backlog

| Orden | Función | Condición y seguridad |
| --- | --- | --- |
| M1 | Acceso biométrico para reabrir sesión | Requiere integración nativa con credenciales protegidas; nunca suplanta Auth/RLS |
| M2 | Push de asignaciones, revisiones y certificados | Consentimiento explícito, tokens por dispositivo, preferencias y permisos por rol |
| M3 | Cámara de evidencia | Android ya admite seleccionar archivos y fotos; falta captura integrada y flujo de evidencia autorizado |
| M4 | Escáner QR | Lectura local y resolución en servidor; firma/verificación, límites contra abuso |
| M5 | Microlecciones y navegación con una mano | Sin modificar notas o criterios de evaluación; diseño móvil dedicado |
| M6 | Compartir nativo de diplomas y portafolio | Android tiene base de compartir en PR #153 (borrador, sin QA física); restringir a enlaces públicos aprobados |
| M7 | Widget de ruta y siguiente actividad | Mínimo de datos públicos en pantalla bloqueada; refresco seguro |
| M8 | Recordatorios locales de estudio | Opt-in y opciones de frecuencia/horario, sin spam |
| M9 | Evidencias de voz | Grabación con consentimiento, tamaño/cuotas/retención y permisos temporales |
| M10 | Offline de lecciones autorizadas | Caché cifrada por usuario, caducidad, invalidación y sincronización idempotente |
| M11 | Respuesta háptica configurable | El dock web ya usa vibración suave cuando está disponible; falta preferencia de usuario y pruebas nativas |
| M12 | Simulaciones con cámara | Opt-in, sin análisis biométrico ni grabación por defecto |

## Gates

1. Inspección visual y accesibilidad en 320, 360, 390, 412 px y tablets.
2. No duplicar safe-area en Android (reconciliar PR #153 y #185).
3. Probar permisos y notificaciones solo cuando se implemente integración nativa.
4. Verificar modo claro, oscuro y programado; tamaño de fuente accesible; TalkBack/VoiceOver.
5. `npm run typecheck`, pruebas Node, E2E real y compilación Gradle/iOS antes de aprobar cada etapa.
6. PR de esta rama **no se fusiona a Zona #76** sin autorización de lanzamiento y certificación.

## Fuera de alcance

Notificaciones push, biometría, offline, QR, widgets, audio, publicación de APK y App Store/Play Store son **backlog**, no funcionalidades añadidas por este cambio. Compartir Android está en PR #153 sin integración certificada; vibración táctil en navegación web es parcial, no una función nativa nueva.
