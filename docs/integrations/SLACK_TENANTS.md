# Slack por empresa — fase 1 (issue #367)

Una empresa de Garciloga instala su propio Slack Workspace. No se usa Slack para administrar internamente Garciloga.

## Estado
Código de conexión/desconexión en una rama aislada; **sin habilitación en producción**. No hay envío de mensajes ni Nara dentro de Slack en esta fase. No basta con un deploy READY: hacen falta migración, configuración, aislamiento probado y un ciclo OAuth completo.

## Prerrequisitos del operador
- Crear app de Slack con distribución para instalaciones externas y permisos BOT chat:write, channels:read y commands.
- Configurar en Slack el redirect exacto: https://garciloga.com/api/integrations/slack/callback (ajustar a la URL canónica vigente).
- Definir exclusivamente en Vercel server-side:
  - SLACK_CLIENT_ID
  - SLACK_CLIENT_SECRET
  - SLACK_REDIRECT_URI
  - SLACK_ENCRYPTION_KEY: 32 bytes aleatorios codificados en 64 caracteres hexadecimales.
  - NEXT_PUBLIC_APP_URL: URL canónica HTTPS.
  - GARCILOGA_SLACK_INSTALLATIONS_ENABLED=1, **solo después de QA**.
- No colocar tokens en variables NEXT_PUBLIC_ o en la app Android.
- Aplicar migración 20261104150000_slack_tenant_oauth.sql en QA primero y verificar permisos; producción solo con autorización y validación.
- Las instalaciones con rotación de tokens activada expirarán si no se implementa el refresco periódico. **No activar token rotation ni mensajería** antes de completar y ensayar la renovación.

## Garantías incluidas
- POST de inicio con Origin confiable y comprobación de perfil activo y rol owner/admin actual de la empresa.
- Estado aleatorio de 256 bits, SHA-256 solo en DB, vence a los 10 minutos, consumo atómico de un solo uso y enlazado a usuario + empresa.
- Callback intercambia el code solo del lado servidor, revalida membresía y exige instalación bot de workspace (no org-wide).
- Tokens cifrados con AES-256-GCM en servidor; tabla con RLS y sin grants al usuario autenticado. Índice único impide que un workspace activo pertenezca a dos empresas.
- Desconectar elimina los tokens locales y la autorización de Garciloga; **no desinstala la aplicación del workspace Slack**. Slack Admin debe retirarla si quiere quitarla de Slack.
- El scope chat:write por sí solo no habilita leer mensajes, tickets ni datos académicos.

## Antes de lanzar
- Tests reales: OAuth CSRF/replay/caducidad, cuentas A y B, workspaces duplicados, sesión caducada, revocación, token rotation, auditoría y RLS.
- Seguridad adicional para P2: firma X-Slack-Signature + timestamp de requests entrantes; no se requiere en fase OAuth (callback lo envía el navegador del instalador).
- Eventos salientes: outbox, entrega idempotente, política de datos mínimos, 429/reintentos. Nara requerirá vinculación de identidad y validación de permisos por mensaje.
- Registrar instalaciones/desinstalaciones y errores sin imprimir tokens ni codes.


## Fase 1.1 — canales y comprobación
- Scopes del bot: chat:write, channels:read y commands. No solicita historial de conversaciones.
- El administrador configura un canal público por ID. El servidor exige conversations.info: bot miembro, no archivado, no privado y sin Slack Connect externo.
- Preferencias por empresa: canal, cinco categorías y bandera opt-in. Aún no generan envíos automáticos.
- El botón de prueba requiere GARCILOGA_SLACK_TEST_SEND_ENABLED=1 y una acción explícita del admin; máximo 3 intentos cada 10 minutos por empresa. Mensaje de diagnóstico sin datos personales.
- Se comprueba auth.test y que team_id del token coincide con el workspace guardado antes del envío.
- Tokens rotativos: renovación por oauth.v2.access y actualización compare-and-swap. No enviar tokens a cliente, logs o GitHub.
- Slack app_uninstalled firmado limpia credenciales locales y preferencias del canal.
- Nara en Slack y el outbox automático quedan pendientes de la siguiente fase.


## Fase 2 — asignaciones y outbox
- Migración: 20261104160000_slack_assignment_outbox.sql. Aplicar primero en QA.
- Al crear una asignación nueva de curso publicado, un trigger encola una referencia UUID solo si hay Slack conectado, canal autorizado, notifications_enabled=true y categoría assignment. UPSERT no crea otro aviso.
- Sin nombres, correos, evaluaciones ni resultados en el mensaje o en la cola.
- Worker GET /api/cron/slack, protegido por CRON_SECRET. Apagado salvo GARCILOGA_SLACK_DISPATCH_ENABLED=1. Sin cron de Vercel antes de QA.
- Claim con SKIP LOCKED, un mensaje por organización por ejecución, lease de 90 segundos, reintentos y dead letter. Revalidación al entregar de conexión, preferencias, canal, bot, workspace y asignación no revocada.
- chat.postMessage usa client_msg_id estable. No se garantiza exactamente una entrega: un fallo después de aceptar Slack y antes de guardar el resultado puede producir duplicado.
- Slack 429: respetar Retry-After. Fallos permanentes no reintentables.
- Enlace autenticado al área de cursos de la empresa, sin datos académicos privados en Slack.
- Nara dentro de Slack exige vinculación individual Slack-Garciloga y permisos para tickets; aún no habilitada.
- Sin despliegues ni envíos en producción.


## Nara modo guía
- Comando /nara: solo orientación y enlaces a Garciloga, con respuesta efímera y firmas verificadas. No vincula identidad ni accede a tickets o notas.
- Disponible únicamente si GARCILOGA_SLACK_NARA_GUIDANCE_ENABLED=1. Para consultas reales de Nara se requiere vinculación OAuth individual, permisos empresariales y nuevas pruebas de aislamiento.
