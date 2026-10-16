# Frente 8 — servicio de notificaciones (implementación aislada)

**Alcance:** sólo notificaciones. Rama `workstream/notification-service` basada en `main`. El centro in-app con ocho categorías, estados leídos y preferencias se conserva sin modificar la lógica de negocio.

**Añadido al frente:** adaptador transaccional de correo por Resend protegido por flags de sandbox local, consentimiento opt-in por usuario y categoría, plantillas seguras y localizadas ES/EN/PT/FR, cola durable SQL *borrador*, deduplicación por usuario+clave de evento, toma concurrente `SKIP LOCKED`, reintentos con backoff exponencial hasta cinco intentos, supresión al revocar consentimiento, límite diario y trazabilidad de estado. La cola NO se aplica automáticamente a bases alojadas.

**Contrato para otros frentes:** en un backend autorizado, tras confirmar una mutación, llamar a `queueNotificationEmail(userId, category, eventKey)` desde `lib/notification-email-server.ts`. Sólo registra la solicitud, no crea eventos de negocio. Para cualquier ambiente distinto a sandbox local retorna `disabled`. Es idempotente por la clave estable de evento. Los equipos propietarios deben comprobar autorización y destinatario antes de invocar; nunca usar un valor de cliente sin validación.

**Modo seguro predeterminado:** no se configuran credenciales ni se envía correo real. El handler POST `/api/internal/notification-email` exige secreto de >=32 caracteres y flags de sandbox local. `CODEZERO_NOTIFICATION_SEND_MODE` diferente de `resend` simula entregas. Incluso en modo Resend requiere `CODEZERO_NOTIFICATION_SENDING_APPROVED=1` y lista explícita de direcciones autorizadas; no habilitar sin un ciclo de QA autorizado.

**Verificación:** `node --test tests/notification-email-isolation.test.mjs`. Es cobertura unitario/estática sobre políticas, RLS y contratos, NO confirma una prueba real de SQL ni de envío SMTP. Deben probarse en Supabase efímero los locks concurrentes, rollback, aislamiento multitenant, intentos, opt-out y límites antes de publicar.

**Pendiente para 100%:** aplicar y certificar esquema en QA, panel de seguimiento administrativo con roles y filtros, historial in-app persistido, personalización tenant y editor de plantillas por organización, entregas programadas, integraciones con otro proveedor, webhooks de entrega/rebote y bajas verificables, pruebas end-to-end y cumplimiento de privacidad y retención. Integración de productores de otros módulos sólo mediante PR separado de sus propietarios; no modificarlo desde este frente.

**Estado:** funcionalidad aislada / no activa en producción / sin correos externos / no certificada para uso comercial.
