# Nara Copilot · Fase 1 — preflight de publicación directa
Fecha: 2026-11-04. Repositorio: Garciloga/codezero.

## Objetivo
Crear una capacidad propia para publicar orgánicamente desde Garciloga en Meta (Facebook/Instagram), LinkedIn y TikTok, manteniendo Buffer/Metricool operativos mientras se tramitan permisos oficiales.

### Entrega de esta rama (no es un publicador real)
- Consola privada del propietario en /admin/marketing/copilot.
- Contrato puro lib/nara-copilot/direct-publishing.mjs que valida red, longitud del copy, secretos evidentes, formato y procedencia de medios, y ventana horaria ISO con offset.
- API POST /api/admin/marketing/copilot/preflight exclusivamente para DRY RUN. Controles: sesión Supabase verificada, rol owner, bloqueo de sesión soporte, origin, límite de tamaño y tasa; Cache-Control private no-store.
- Informe de requisitos de cada API y errores de campos. Nunca hace fetch a redes, OAuth, upload, guardado, encolado, publicaciones, borrado o pagos.
- Bloqueo absoluto de canPublish: false, persisted: false, published: false incluso para borradores válidos. La validación de URL de medios es sintáctica, no prueba que el archivo sea realmente accesible.

## Requisitos antes de conectar
- Facebook: Meta app, Page token y permiso de publicación de páginas; controlar Page IDs.
- Instagram: cuenta profesional, autorización y contenedores de medios con revisión de estado.
- LinkedIn: Posts API versionada, w_organization_social, rol correcto en la organización y carga previa de multimedia.
- TikTok: Content Posting API con alcance video.publish, consentimiento, opciones de privacidad del creador y auditoría para publicar al público; medios bajo dominio verificado y políticas de creatividad.

Fuentes oficiales:
- https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
- https://developers.tiktok.com/docs/en/content-posting-api-get-started
- https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api

## Siguientes fases
2. Apps registradas y OAuth con state/PKCE, expiración/refresh/revocación. Credenciales cifradas server-only. Nunca secretos en cliente o repositorio. Scope mínimo por tenant.
3. Base de datos con migraciones versionadas y RLS: social_connections, publication_drafts, publication_jobs, publication_attempts, audit. Estados draft → approved → queued → publishing → published/failed. Idempotencia por tenant/canal/versión.
4. Adaptadores de plataforma con permisos, media, límites, polling/webhooks firmados y reconciliación.
5. QA de roles, permisos y cross-tenant, filtración de secretos, seguridad de enlaces, jobs duplicados, reintentos y E2E en cuentas de prueba; activación por flags por proveedor.
6. Retirar gradualmente Buffer/Metricool solo tras paridad y continuidad comprobadas. No interrumpir campañas programadas.

## Verificación
- node --test tests/nara-copilot-direct.test.mjs
- npm run typecheck y npm run build en Vercel preview.
- Abrir /admin/marketing/copilot como owner, validar borrador y comprobar respuesta canPublish:false.
- Confirmar 401/403 con rol no autorizado y origen inválido (QA autenticada pendiente).
- Sin SQL, env vars nuevas, flags globales ni cobros.

## Estado
Fase 1 de preflight. Conexión directa y autopublicación pendientes. La autorización de Buffer/Metricool no concede permisos directos a Garciloga.
