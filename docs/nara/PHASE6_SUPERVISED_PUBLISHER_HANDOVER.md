# Nara Copilot — Fase 6 · Traspaso controlado del publicador

Estado: **PREPARACIÓN; SIN ACTIVACIÓN** (6 de noviembre de 2026).

## Objetivo y autoridad

Tras completar la Fase 5, permitir que Nara publique orgánicamente sin aprobación por publicación **solo después** de que el propietario autorice expresamente un traspaso único, acotado por cuentas, tiempo y presupuesto. Nunca funcionan dos publicadores al mismo tiempo.

Mientras falte una prueba, ChatGPT permanece como **único publicador**, las dos automatizaciones existentes conservan su configuración y el backend queda **sin poder programar ni enviar**. Gasto pagado siempre cero.

## Condiciones de entrada (todas obligatorias para el traspaso)

1. Confirmar en Vercel la ejecución **automática real** del cron de borradores, cotejada con el recibo inmutable del endpoint. Una invocación manual autenticada no prueba el origen del planificador.
2. Inventario directo de Buffer completo, paginado, fresco (máx. 15 minutos), para el **ID exacto del canal LinkedIn** en la allowlist, con horarios, estados, contenido y posibles publicaciones sin fecha.
3. Inventario independiente de Metricool con cobertura completa para cada cuenta habilitada. Observaciones del conector ChatGPT **no acreditan** esta cobertura.
4. Conciliar en ambas plataformas contenido normalizado, cuenta, semana, ventana de horario y estado más reciente. Todo dato truncado, ausente, antiguo o inconcluso es bloqueo, no aprobación tácita.
5. Comprobar que el publicador de ChatGPT se ha detenido **realmente** antes de dar autoridad al backend: comparar estado de las automatizaciones con la agenda remota y una lectura repetida después de la pausa. No inferir exclusividad de una bandera interna.
6. Verificar accesos autenticados de propietario y rechazo de administradores, empleados y otras empresas; revisar permisos RLS y RPC, integridad de comprobantes, rate limits, idempotencia, los secretos exclusivamente de servidor y capacidad de reversión.
7. Confirmar política orgánica de **$0 MXN**, cupos por red, cuentas autorizadas, sin autorización de anuncios, y propietario como único responsable de aprobar o revocar el traspaso.
8. Emitir constancia temporal de traspaso vinculada al propietario, cuentas exactas, hora, inventarios, versiones y hashes. No renovarla automáticamente ni considerarla válida si cambia el calendario remoto.

## Secuencia de transición supervisada

- **Etapa A: sombra.** Leer, preparar, simular y comparar sin cambiar ChatGPT ni proveedores.
- **Etapa B: preflight.** Revalidar todos los controles; si existe un solo bloqueo, **NO** detener el ejecutor vigente ni habilitar el segundo.
- **Etapa C: autorización.** El propietario aprueba el cambio único. Verificar pausa efectiva del ejecutor anterior con evidencia externa; no confiar solamente en solicitud de pausa. La ventana entre parar uno y activar otro debe cerrar en fallo, no mantener a ambos activos.
- **Etapa D: canario LinkedIn.** Autorizar solamente la cuenta LinkedIn aprobada y una publicación idempotente, dentro del cupo y sin gasto, con comprobante del proveedor, lectura posterior y registro de auditoría. Facebook, Instagram y TikTok siguen bloqueados.
- **Etapa E: expansión.** Solo si el canario y la reconciliación se mantienen correctos; avanzar red por red tras nueva comprobación de identidad y agenda.
- **Etapa F: vigilancia.** Verificar recibos, errores, duplicados, límites y exclusividad. Ante evidencia insuficiente, detener el backend sin reintentos ciegos.

## Protocolo de reversión

1. Bloquear nuevas reivindicaciones de trabajos; dejar los envíos en tránsito en conciliación hasta conocer su estado real.
2. Comprobar de nuevo proveedor y cola para evitar recrear o reenviar una publicación ya enviada.
3. Revocar autorización y constancia temporal; conservar registro inmutable del motivo.
4. Restaurar ChatGPT como único ejecutor **solo después de verificar** que el backend cesó y que no quedan envíos ambiguos. Exigir decisión del propietario en fallos que no se pueden conciliar.

## Situación observada el 6 de noviembre de 2026

- Fase 4: PR #614 fusionado; el backend incorpora recibos de cron autenticado.
- Fase 5: PR #616 fusionado en `main` con revisión de sombra solo de lectura; producción sujeta a comprobación de despliegue.
- Consulta de producción: **3 borradores**, **0 trabajos internos pendientes de envío**, **0 recibos de cron autenticado** y **16 observaciones de conectores** (instantánea, no certificación de inventario total).
- **No existe autorización para la Etapa C.** No se modifica el publicador actual.

## Criterio de terminación

Fase 6 no se considera completa por un build READY, un endpoint 200, la aparición de un registro interno ni por la ausencia de colisiones en una muestra. Requiere evidencia de exclusividad externa, un canario exitoso con recibo remoto, auditoría, control de costos y recuperación segura. Las E2E generales pueden permanecer en backlog sin ser un bloqueo automático de despliegue, pero las verificaciones de autorización y exclusividad para encender un publicador son obligatorias antes de su activación.
