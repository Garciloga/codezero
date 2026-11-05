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


## Corrección de dirección: app operativa, no solo una caja de microherramientas

Tras la revisión del 5 de noviembre, se modifica el principio de M0. **Garciloga Móvil debe incluir funciones operativas esenciales en primera línea**; «Pulso» es solamente un menú complementario de acciones de cámara/voz/QR.

### Primera implementación técnica en PR #583 (revisada)
- `/mobile` muestra «Mi espacio de trabajo» antes de Pocket: **Clock In y Time Tracking**, **Time Off** y **Documentos laborales** como áreas principales.
- Clock In reutiliza el componente **`InicioTimeClock`** que ya existe en `/inicio`, incluidos sus flujos de jornada autorizados por RPC `has_module_access('time_tracking')` y `tt_my_context`, así como el reloj Free cuando existe su membresía. No se diseñó otro controlador de marcas ni endpoint de pagos.
- «Mi historial» abre `/asistencia?empresa=...` **solo** si `has_module_access('time_tracking')` devuelve `true` para la organización seleccionada.
- **Time Off y Documentos laborales son módulos funcionales pendientes** en el inventario de capacidades: aparecen claramente como principales pero con estado «En desarrollo» y sin formularios falsos ni enlaces a rutas inexistentes. Para hacerlos operativos se necesitan modelo de datos, RLS, contratos/entitlements y QA específicos.
- Academia/prácticas, Pasaporte y Notificaciones continúan con accesos principales a rutas existentes.
- La barra inferior de la vista personal añade **«Mi día»** cuando `GARCILOGA_MOBILE_PAUSED` no está activado; se mantienen Inicio, Formación y una cuarta opción (Prisma o comunidad), mientras que Mi ruta queda accesible desde Pasaporte y navegación secundaria. Team/company/platform conservan navegación de roles y controles originales.
- «Pulso · Acciones rápidas» se muestra más abajo como sección desplegable, no compite con jornada y expedientes.
- La app nativa Android WebView solo consume cambios web **después** de fusionar y desplegar. No se afirma un APK actualizado.

### Contrato de producto
El móvil no se limita a cuatro herramientas. Mantendrá, según rol, **Clock In, Time Tracking, Time Off, Documentos, Academia, Prisma, competencias, notificaciones, solicitudes y acciones rápidas**. Para operaciones complejas (configurar políticas, informes masivos, administración financiera, árboles corporativos, planes y permisos) escritorio ofrece la experiencia principal. **Nunca bloqueamos un derecho contratado basándonos solo en ancho de pantalla o tipo de dispositivo.**

Para la fase siguiente:
1. Desarrollar Time Off completo: políticas de ausencia y saldo por empresa/jurisdicción, solicitudes, aprobación por autoridad, calendario, auditoría e idempotencia.
2. Desarrollar Documentos laborales: expediente privado multiempresa, asignación por empleado, tipos y vencimientos, acceso RLS, subida segura y acuses sin fingir firma legal.
3. Enlazar ambas rutas reales en Móvil y PC únicamente cuando estén autorizadas y operativas, y cuando el catálogo comercial tenga contrato reconocido.
4. Certificar pantallas de empleado, Team Leader y administrador en Android y escritorio, con casos sin permiso, sin empleado y multiempresa.

**No afirmar que Time Off o Documentos son funcionales por ver sus tarjetas en la nueva pantalla.**


## M0 ampliado: decisiones progresivas y dashboards de evolución (5 de noviembre)

Dos rutas móviles de **primera clase**, autorizadas por la sesión real, se suman a la app:

### /mobile/decisiones — decisiones poco a poco
- Usa exclusivamente `personalDetroidSession`, `session.campaign()` y `session.service.attempts(session.actor,null)`; revalida la identidad y el entitlement **después de consultar** el progreso.
- Muestra el siguiente capítulo **desbloqueado** y hasta tres intentos personales guardados, con enlace para reanudar exactamente el intento original (`/detroid?attempt=<id>`).
- La progresión y los desbloqueos son los del motor Prisma existente. No se crea otro simulador, puntaje, guardado local, cuota diaria ni ruta a capítulos restringidos.
- Cuenta sin Prisma: ruta informativa a prácticas, sin abrir un permiso que no existe. Datos no verificables: estado de error, nunca "cero decisiones" inventadas.

### /mobile/progreso — dashboards personales
- `prismaAnalyticsEnabled()` y `readIndividualAnalytics(null)` son la única fuente de métricas avanzadas, siempre con ID de la propia sesión. Ningún parámetro permite leer el progreso de otro usuario u organización.
- Indicadores: capítulos completados/permitidos, decisiones simuladas incluidas en la analítica, competencias validadas con revisión humana, competencias observadas, pendientes y sin evidencia.
- Evolución mensual de competencias verificadas con gráfico semántico nativo `<progress>` y cifras reales. En estado sin evidencia se muestra estado vacío o “—”; nunca un porcentaje de éxito inferido del tiempo en pantalla.
- Si la analítica avanzada está desactivada, el usuario aún puede ver su contador de capítulos **solamente cuando el motor Prisma lo verifique**; el resto permanece sin métricas. Enlace a Pasaporte y al dashboard completo si está habilitado.
- Una simulación no se convierte automáticamente en evidencia laboral, calificación o certificación.

### Navegación actualizada
Para el área personal y con experiencia móvil activada: **Inicio · Mi día · Decisiones · Progreso** más el slot actual de Nara/soporte. Si Prisma está deshabilitado, la tercera pestaña abre las prácticas existentes; no se envía al usuario a una ruta bloqueada. Academy, Pasaporte, Notificaciones, Clock In, Time Off y Documentos siguen a un toque desde Mi día, con controles reales y estados honestos. Los espacios de team/company/platform no se alteran.

### Pruebas
`tests/mobile-prisma-progress.test.mjs` valida lecturas personales, intentos permitidos, privacidad, revalidación, ausencia de métricas artificiales, navegación y contraste. Se ejecuta junto a las dos suites previas dentro de `npm run test:pocket` → `prebuild`.

Pendientes de QA física: interacción táctil entre decisiones guardadas, back/forward Android, doble inicio de simulación, scroll del dashboard 320–412 px, permiso Prisma revocado entre lecturas, cuenta sin analítica, cuenta sin capítulos y el widget Nara/soporte. Esta fase no incluye una nueva API ni migraciones.
