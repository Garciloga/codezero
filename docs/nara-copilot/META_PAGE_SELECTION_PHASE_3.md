# Nara Copilot 0.3 · Verificación y selección de activos Meta
Corte: 4 noviembre de 2026. PR apilado sobre Nara 0.2 (PR #569) y Nara 0.1 (PR #567).

## Alcance real (NO PUBLICA)
- GET /api/admin/marketing/copilot/meta/pages: autorización por usuario propietario y sesión, límite de uso, consulta segura a Meta de /me/permissions y /me/accounts mediante HTTPS fijo y Bearer, respuesta únicamente con IDs/nombres/estado de permisos; tokens jamás se envían al navegador.
- POST /api/admin/marketing/copilot/meta/select: revalida los activos directamente en Meta; requiere elección explícita de página y redes, tarea CREATE_CONTENT o MANAGE y todos los scopes concedidos. Cifra con AES-256-GCM el token de la página seleccionada. Estado pending_publish_review.
- POST /api/admin/marketing/copilot/meta/revoke: borra claves cifradas, tokens de usuario y página, identificadores y selección local. No llama a /me/permissions de otros usuarios, no publica, no manda DMs.
- Pantalla privada accesible desde /admin/marketing/copilot. Vista móvil accesible. La desactivación de variables OAuth evita el uso.
- Se conserva canPublish:false para todas las respuestas. No se desarrolló un publicador real, jobs ni adaptadores de publicaciones.
- Solo soporta una página empresarial por cuenta propietaria y hasta Instagram vinculada a esa página; ampliar a múltiples páginas requiere nuevo diseño.

## Validación y dependencias
- Permisos Facebook: pages_show_list, pages_read_engagement, pages_manage_posts y la tarea CREATE_CONTENT/MANAGE.
- Permisos Instagram: pages_show_list, pages_read_engagement, instagram_basic, instagram_content_publish, tarea Page y profesional asociado en instagram_business_account.
- Registro de Meta App y App Review por parte del propietario, OAuth de Meta con su propio consentimiento. La autorización existente en Buffer/Metricool no se puede reutilizar.
- GET de páginas devuelve como máximo 50; si Meta tiene más, se informa lista parcial, no se muestran activos no verificados.
- Existen requisitos de expiración que pueden bloquear la selección: expiración desconocida = acceso no verificable. Renovación y token largo se implementarán por separado antes de uso real.
- El token no es mostrable; no almacenar en logs, HTML, cookies o NEXT_PUBLIC.
- La desconexión es **local**; para revocación de permisos concedidos a la aplicación en Meta, el propietario debe hacerlo en la plataforma Meta. El sistema no afirma revocación remota.

## Esquema
- docs/nara-copilot/META_OAUTH_SCHEMA_CANDIDATE.sql es una versión íntegra **candidata**, no una migración de producción.
- Supabase QA (lfbviwinvgcydgcpfezp): verificación de ejecución completa en transacción revertida. Confirmar 0 tablas permanentes nuevas después.
- Esquema con RLS activo y sin políticas de acceso para anon/authenticated, permisos exclusivos service_role, validación de columnas y borrado de tokens al revocar.
- Antes de aplicar migración definitiva: reconciliar las versiones existentes y crear migración versionada con Supabase CLI, comprobar QA y ejecutar security advisors. No aplicar a producción mientras los PR apilados estén sin integrar y falten pruebas E2E.

## Escenarios QA
1. Owner autorizado y página con todos los scopes → propuesta de selección.
2. Sin permisos de escritura, sin tarea, no vinculada a Instagram, token ausente → no elegible.
3. Página falsa o no autorizada, selección duplicada, petición de otra red → 400 sin mutación.
4. Usuario sin sesión, no owner, soporte, CSRF, rate-limit → rechazo.
5. Meta caído/timeout, token vencido/indeterminado, error de base de datos → sin selección.
6. Repetición de state, token alterado, actor incorrecto → rechazo (contratos de PR #569).
7. Disconnect → wipe de columnas de ambos tokens sin afirmar revocación remota.
8. Navegador móvil, lector de pantalla, contraste y flujo OAuth desde cuenta de prueba: pendientes.
9. Publicación real: bloqueada hasta fase de adaptadores oficiales y certificación.

## Continuidad
- Mantener Buffer + Metricool, sin cambios de canales programados.
- Siguiente: registro/validación de la app Meta, scopes efectivamente concedidos, tokens duraderos/renovación, auditoría y jobs idempotentes. Después LinkedIn y TikTok.
- Meta documentación de las cuentas vinculadas a Páginas: https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api


## QA persistente · actualización verificada 4/5 noviembre de 2026 (hora UTC)
- Proyecto Supabase QA: lfbviwinvgcydgcpfezp. Migration API success: nara_copilot_meta_oauth_assets_v1, version 20261105035518.
- Migración de la base reflejada en el repositorio como supabase/migrations/20261105035518_nara_copilot_meta_oauth_assets_v1.sql.
- Post-write readback: dos tablas creadas en QA, ambas con RLS habilitado; anon y authenticated sin privilegio SELECT; service_role con SELECT; cero políticas de cliente.
- Advisors de seguridad: únicamente aviso informativo rls_enabled_no_policy para las dos tablas; deliberado porque las tablas solo pueden consultarse mediante el backend privilegiado tras comprobación de owner. Remediación: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy.
- No se instalaron tablas en producción y no se generaron tokens reales. Falta prueba autenticada con app Meta y validación E2E de selección y desconexión.
- No ejecutar por segunda vez la misma versión en QA; reconciliar historial de migraciones antes de una integración a otros entornos.
