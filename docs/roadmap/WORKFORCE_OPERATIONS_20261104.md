# Garciloga · Operaciones de personas

Corte verificado: 16 noviembre 2026. Repo y Vercel producción `7505cbf456abfc2e604d0b5d92ee78e87e8a859b`, READY. Metadatos Supabase leídos sin SQL remoto. E2E autenticadas nuevas: NOT RUN.

| Capacidad | Estado y evidencia | Límites |
| --- | --- | --- |
| Asistencia y horarios | Implementado: `time_tracking_module`, `presence_shield_*`, `/asistencia` y configuración | Según licencia/Free básico, rol y políticas; no es tiempo por proyecto ni nómina |
| Time Off | Implementado: migraciones `leave_pto_*`, `/time-off` | Solicitudes, políticas, saldos y aprobaciones según organización; no certificación legal |
| Archivero | Implementado #695, migración `employee_documents_20261113` aplicada | Miembros activos de todos los planes; líder solo equipo directo, admin su empresa |
| Acuse y firma simple | Implementado #696, migración `employee_document_signatures_20261113` aplicada | Titular confirma versión/hash; no e.firma avanzada ni NOM-151 |
| Onboarding | Implementado en Operaciones y 30/60/90 | Reutilizar checklist existente |
| Offboarding | Implementado #696, `offboarding_checklists_20261113` aplicada | Cierre exige tareas; no ejecuta baja de asiento/pago automáticamente |
| Reforma de jornada MX | En desarrollo: código #692/#694 fusionado, migración `mx_labor_limit_schedule` ausente | Calendario técnico 2027:46h, 2028:44h, 2029:42h, 2030:40h; revisión laboral pendiente. No certificar cumplimiento |
| Android | Web instalable y beta APK 1.3.0 Debug | Canal comercial desactivado, Play/iOS pendientes; QA física N/D |
| Retención física automática / firma avanzada / antivirus | Coming soon | Sin implementación productiva ni ETA |

## Fábrica de Willy

PR #423 abierto, rama `incubator/fabrica-de-willy-20261102`, HEAD `6af2b445`. Nara QA: QA_BLOCKED. El registro mantiene Desempeño en desarrollo, pero `main` y las migraciones productivas muestran su extracción por #536/#540. No confundir el estado de la incubadora con cada módulo extraído ni fusionar toda la Fábrica.

## Comunicación y trazabilidad

Actualizar las fuentes existentes en Notion; no duplicar módulos o checklists. Disponibilidad depende del rol, membresía, contrato y configuración. Avance global y ETA: N/D, falta un denominador de aceptación comparable. No usar datos ficticios como métricas reales. Planes anuales vigentes. Esta revisión no ejecutó merge, despliegue, SQL remoto, Stripe Live ni comunicaciones externas.

## Archivo: definición original del 4 de noviembre (superada por el corte anterior)

# Garciloga · Nuevos módulos de operaciones de personas
**Corte editorial:** 4 de noviembre de 2026  
**Estado:** Próximamente — definición de producto. **No desarrollados ni activos en producción.** Sin fecha comercial ni compra habilitada.

## 1. Clock In · Registro de asistencia
- Inicio y fin de jornada y pausas; registro de hora local, zona horaria y sello de tiempo del servidor.
- Historial propio, solicitud de corrección justificada y decisión del supervisor con auditoría.
- Turnos configurables y prevención de entradas o salidas duplicadas.
- Geolocalización **no requerida** para el MVP. Cualquier implementación futura deberá documentar base legal, consentimiento cuando corresponda, finalidad, minimización y conservación.
- **Criterios de salida:** aislamiento por empresa; no se pueden modificar registros de otras personas; visibilidad por rol; aprobaciones idempotentes; pruebas de husos horarios y dispositivos.

## 2. Time Tracking · Seguimiento del tiempo
- Cronómetro y entradas manuales asociadas a proyecto, actividad y centro de costos opcional.
- Detección de intervalos solapados; pausas y correcciones auditadas.
- Vista personal, revisión por líderes autorizados, cierres de período y exportación con permisos.
- Separa registro operativo del cómputo de nómina y de la calificación de desempeño.
- **Criterios de salida:** consistencia ante red intermitente, sin doble conteo, permisos por organización, fuentes y edición trazables.

## 3. Time Off · Vacaciones, permisos y ausencias
- Solicitudes de vacaciones, permisos y ausencias; estados borrador, solicitada, aprobada, rechazada y cancelada.
- Calendario por equipo según permisos, sustituciones/delegaciones y notificaciones.
- Políticas y saldos configurables por entidad, país y situación contractual, con ajustes auditados.
- No usar una regla global de acumulación ni ejecutar cálculo de nómina sin revisión legal por jurisdicción.
- **Criterios de salida:** no aprobar saldo o fechas inválidas; permisos de aprobación separados; concurrencia e idempotencia; evidencia de reglas vigentes.

## 4. Documentos · Expediente de colaboradores
- Expediente personal con archivos, plantillas, contratos y políticas por empresa.
- Versionado, clasificación, vencimientos, lectura/acuse y flujos de solicitud y revisión.
- Almacenamiento privado, enlaces temporales, auditoría de descargas, retención y eliminación configurables según obligaciones.
- Una casilla de acuse no debe presentarse como firma electrónica legalmente válida; evaluar proveedor y normativa antes de anunciar firma.
- **Criterios de salida:** RLS por empresa, empleado y rol, seguridad de subida, cifrado, trazabilidad y controles de privacidad.

## Principios transversales
1. Navegación clara para empleados, Team Leaders, RR. HH. y administradores; ningún empleado puede ver expedientes privados ajenos.
2. Módulos contratables por empresa **solo después** de definir entitlements, aprobación de precios, términos y procesos de pago si corresponden.
3. Implementación por etapas: discovery → UX → modelo de datos y RLS → APIs → pantallas → QA → activación por flag → validación real en producción.
4. No publicar como «Disponible» por existir una rama, demo, prototipo o migración QA. Confirmar despliegue, permisos, flujos operativos y autorización comercial.
5. E2E no bloquean automáticamente por sí solas el despliegue, pero no se declara una certificación que no se ejecutó ni se omiten controles de seguridad, datos o cobros.

## Otros módulos en preparación a 2026-11-04
- Talent On Demand / HeadHunting On Demand: PR #532 y candidata #549.
- Business Operations + Intelligence: PR #420, consolidación #549.
- Suite modular 2026 y licencias: PR #482, consolidación #549.
- Fábrica de Willy: incubadora PR #423, **no equivale a producto publicado**.
- Nara 0.2: preparación y validación antes de clientes.

La actualización de información institucional ya fue fusionada por PR #529. La publicación visible de cualquier texto nuevo requiere un despliegue listo de la rama correspondiente.
