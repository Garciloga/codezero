# Garciloga Pocket · Pulso (propuesta móvil diferenciada)

Fecha: 2026-11-05. Alcance: fase M0, en rama `feat/garciloga-pocket-prioridades-moviles-20261105`. **No fusionado ni desplegado** al crear este documento.

## Decisión de producto

Garciloga no debe presentar las mismas 48 capacidades como paneles pequeños en un teléfono. El escritorio es para **configurar, comparar, diseñar y auditar**; el móvil debe priorizar **consultar, completar, capturar, responder y resolver en contexto**. El usuario no pierde licencias ni acceso directo por el tamaño de la pantalla. La distinción es de **presentación y prioridad de flujo**, nunca una regla de autorización.

### Acciones de primera línea por rol

| Área | Móvil, prioritario | Escritorio, prioritario |
| --- | --- | --- |
| Persona | Continuar un curso, micropráctica, Prisma breve, avances propios, evidencias | Árboles Prisma completos, análisis del pasaporte, lectura comparativa de recursos |
| Team leader | Pendientes del equipo autorizado, comentarios, reuniones 1:1 y seguimiento breve | Matriz de competencias, organigrama completo, campañas, evaluaciones detalladas |
| Administrador empresarial | Resumen de alertas y decisiones delegables, aprobaciones con confirmación | Planes/licencias, permisos, configuración empresarial, reportes, finanzas y políticas |
| Workforce | Registrar asistencia, consultar horarios y solicitar ausencias si la función está operativa | Políticas, cierres, exportaciones, nómina y reportes extensos |
| Talent y Harkat | Consultar alertas y responder sobre oportunidades habilitadas | Orden completa de headhunting, entrevistas, contratos y gestión CRM masiva |

**Time Off y documentos laborales** todavía no están mapeados como capacidades vendibles operativas en el catálogo 360°, por lo que este diseño no los habilita ni agrega falsos accesos.

## Diferenciador propio del teléfono: Pulso

El punto de entrada `Garciloga Pocket` abre `/mobile` desde `/inicio` solo en pantallas hasta 900 px. Allí el usuario elige una intención a la vez:

1. **Practicar:** Pocket Coach, microlección de 3 minutos sin evaluación automática.
2. **Foto:** preparar fotografía local de evidencia, sin subir ni validar por el solo hecho de tomarla.
3. **Escanear QR:** lector del dispositivo cuando exista soporte, sin navegar a URLs no verificadas.
4. **Mi voz:** captura temporal, reproducible/descargable en el dispositivo, sin transcripción ni subida automática.

**No son nuevos endpoints.** Esta fase reutiliza las herramientas locales ya existentes en `app/mobile/mobile-toolkit.tsx`. Lo nuevo es el flujo de intención única y la priorización móvil. Una futura fase podría conectar captura contextual a un expediente autorizado y, siempre con revisión explícita, convertirla en evidencia/ticket/tarea. No se afirma que esa conversión exista hoy.

### Reducción de saturación (M0 implementado en rama)
- Una **única** tarjeta de acción principal a la vez, elegida mediante cuatro controles táctiles `aria-pressed`.
- Al abandonar el QR se detiene su cámara. Al salir del panel de audio durante una grabación, se detiene y finaliza la captura local.
- Avisos, notas privadas y soporte quedan en una sección expandible, sin eliminar sus componentes o sus autorizaciones existentes.
- Recordatorios, video de autoevaluación, biometría y herramientas opcionales quedan en «Más herramientas del dispositivo» cerrado por defecto.
- El inventario técnico de funciones queda en una sección de detalles, no en la primera pantalla.
- Una entrada discreta en el inicio personal con ES/EN/PT/FR, visible solamente a <=900 px y oculta cuando `GARCILOGA_MOBILE_PAUSED=1`.
- La navegación inferior, el soporte Nara actual, la WebView Android y las pantallas PC permanecen sin cambios.

## Estándar de calidad móvil

Diseño con variables reales del tema claro/oscuro y acento del usuario; fuente legible, tamaños táctiles >=44 px, soporte a 320/360/390/412 px, pantallas con notch, teclado virtual y `prefers-reduced-motion`. No duplicar barras o menús. Evitar tarjetas masivas, filas horizontales interminables y cuadros de alta densidad. La navegación «Más» no puede implicar que una función sea gratuita ni habilitada.

No incorporar geolocalización, micrófono ni cámara sin interacción explícita. Las fotos y notas locales no equivalen a un ticket, una calificación ni una evidencia formal. Las rutas oficiales vuelven a comprobar permisos y consentimiento.

## Fases posteriores propuestas

- **M1 — Inicio Pulso por rol:** máximo tres prioridades respaldadas por datos reales, contador personal, una acción primaria y rutas a la PC para gestión compleja. Mantener acceso completo por navegación secundaria.
- **M2 — Captura contextual:** foto/voz/QR vinculados a evidencia, soporte u observación **solo mediante APIs existentes autorizadas**, consentimiento, cotas y confirmación.
- **M3 — Workforce de bolsillo:** Clock In/Out, horario, solicitudes y estados reales; nunca publicar Time Off/Documentos antes de migración y permisos reales.
- **M4 — Líderes en movimiento:** aprobaciones puntuales con doble confirmación, 1:1, alertas legítimas, sin datos de subordinados fuera de alcance.
- **M5 — Profundidad selectiva:** enviar trabajo complejo a PC mediante un vínculo seguro o edición adaptada; no impedir manualmente las rutas en móvil ni alterar la autorización por dispositivo.
- **M6 — Optimización:** telemetría agregada consentida, presupuesto de carga, accesibilidad TalkBack y pruebas Android 1.3.2 / navegadores.

## Verificaciones de fase M0

```sh
node --test tests/mobile-pocket-priorities.test.mjs
npm run typecheck
npm run build
```
QA: interacción cámara y QR con paneles alternados; permiso denegado y retorno; audio grabándose y cierre de panel; notas, soporte y avisos en detalles; light/dark; 320/360/390/412 px; pantalla de teclado, contraste, VoiceOver/TalkBack, Android WebView vs web. Verificar que el feature switch móvil oculta enlace y redirige si está pausado. No reclamar pruebas físicas completadas por el solo hecho de obtener build READY.

**Salida esperada M0:** UI de inicio móvil más deliberada y caja Pocket menos saturada, sin cambios de permisos/datos/cobros. La plataforma de PC permanece intacta; producción requerirá fusión y despliegue explícitos.
