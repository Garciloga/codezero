# Correo oficial de Garciloga — máximo cinco buzones Zoho

## Restricción comercial
- Dominio oficial: `garciloga.com`.
- Máximo cinco buzones de Zoho Mail; no crear más cuentas de pago.
- Zoho se utiliza para recibir y responder; Resend para correo transaccional automatizado.
- Los alias admitidos por Zoho pueden redirigir a un buzón existente sin añadir usuarios, pero requieren confirmación/configuración en Zoho Admin.
- Nunca registrar claves de Resend, Supabase ni SMTP en GitHub.

## Direcciones (cinco)
| Dirección | Función |
| --- | --- |
| `acceso@garciloga.com` | Invitaciones, confirmaciones, inicio de sesión, recuperación, alertas de seguridad |
| `soporte@garciloga.com` | Tickets, incidencias y soporte |
| `contacto@garciloga.com` | Comunicación corporativa y comercial |
| `facturacion@garciloga.com` | Pagos y facturas |
| `notificaciones@garciloga.com` | Cursos, alertas y anuncios de mantenimiento |

Se puede operar con menos de cinco buzones reales si se enrutan alias a bandejas ya existentes. Antes de activar cada dirección como Reply-To, verificar recepción de correos en Zoho.

## Lo que ya prepara este PR
- Seis plantillas HTML de autenticación en español con identidad visual Garciloga, variables Go de Supabase y enlaces seguros: invitación, confirmación, recuperación, magic link, cambio de email y reautenticación.
- `supabase/config.toml` enlaza las plantillas **solo para el entorno Supabase CLI local**. El archivo declara explícitamente que este repositorio no está enlazado a un proyecto hosted de producción.
- Este PR **no activa** SMTP remoto ni crea buzones de Zoho. No confundir archivos locales con ajustes desplegados.

## Activación controlada, primero QA y luego producción
Proyectos Supabase confirmados:
- QA: `garciloga-qa` (`lfbviwinvgcydgcpfezp`).
- Producción: `codezero` (`kwfzhpapvpdatdfwhouf`).

1. En Zoho Admin, confirmar que las direcciones usadas como Reply-To reciben mensajes, respetando el máximo de cinco usuarios.
2. En Resend, usar dominio `garciloga.com` verificado. Mantener SPF/DKIM/DMARC y el registro MX de Zoho sin cambios no comprobados.
3. En el panel de **Supabase QA → Authentication → SMTP Settings**, habilitar SMTP personalizado con:
   - Host: `smtp.resend.com`
   - Puerto: `465` (TLS) o `587` (STARTTLS, según la configuración).
   - Usuario: `resend`.
   - Contraseña: una clave de Resend con permiso de envío, **introducida como secreto solo en el panel**.
   - Nombre remitente: `Garciloga`.
   - Correo remitente: `acceso@garciloga.com`.
4. En **Supabase QA → Authentication → Email Templates**, pegar/actualizar el HTML de cada plantilla. El enlace `{{ .ConfirmationURL }}` es generado por Supabase; revisar site URL y allowlist de redirecciones.
5. Validar casos de QA E2E: invitar a un usuario autorizado; confirmar; pedir restablecimiento; completar inicio de sesión; correo malformado y enlace vencido; recuperación en móvil; comprobar remitente, SPF/DKIM, entrega y anti-enumeración.
6. Solo después de evidencia E2E satisfactoria, reproducir configuración segura en Supabase producción. No reutilizar tokens de recuperación ni contraseñas en pruebas.
7. Las comunicaciones fuera de Auth pueden usar Resend desde servidor Next.js con `RESEND_API_KEY` protegido, eligiendo de las cinco direcciones según servicio; jamás incluir la clave en `NEXT_PUBLIC_*`.

## Reglas de seguridad y coste
- Supabase Auth usa un correo remitente SMTP por proyecto. Para cinco remitentes en distintos tipos de evento, mantener Auth desde `acceso@` y enviar los otros correos de negocio mediante Resend API, o evaluar Auth Send Email Hook.
- No crear un sexto buzón para seguridad, marketing o `no-reply`.
- No enviar campañas de marketing desde el mismo flujo transaccional de autenticación.
- No activar configuraciones hosted mediante cambios locales sin revisión.
- Estado de activación remota: **PENDIENTE**. La conexión disponible de Supabase en ChatGPT no proporciona una acción de modificación de Auth SMTP/plantillas hosted.

## Sincronizador de Supabase alojado (noviembre 2026)
Se agregó `scripts/garciloga-auth-email.mjs`, que usa la API oficial de administración de Supabase; no usa la configuración local como sustituto de los ajustes alojados.

- Comprobación local sin enviar mensajes ni modificar proyectos: `node scripts/garciloga-auth-email.mjs --target qa --check`.
- Aplicación a **QA únicamente**, en un entorno confiable con secretos introducidos directamente en un gestor de secretos: `node scripts/garciloga-auth-email.mjs --target qa --apply`.
- Variables secretas requeridas en ese entorno: `SUPABASE_ACCESS_TOKEN` (token de la Management API) y `RESEND_API_KEY` (clave con permiso de envío para garciloga.com).
- No guardar claves en repositorio, PR, archivos de log, tickets ni chat.
- El script hace GET previo, PATCH y GET posterior; valida remitente, SMTP y seis plantillas sin mostrar credenciales. Esto comprueba configuración, **no** entrega real ni E2E de aceptación/recuperación.
- Para producción, el script requiere además `GARCILOGA_EMAIL_PRODUCTION_E2E_APPROVED=yes`. Este indicador es una salvaguarda operativa, **no** sustituye evidencia de pruebas.
- El HTML `invite.html` se conserva para el flujo sandbox `/auth/invite` con `.RedirectTo` y `.TokenHash`; el sincronizador aloja `invite_hosted.html` con `.ConfirmationURL` para evitar interferir con el sandbox.
- `tests/garciloga-auth-email-config.test.mjs` valida seis plantillas y cinco direcciones, y debe ejecutarse como `node --test tests/garciloga-auth-email-config.test.mjs`.

### Estado real y limitaciones de la sesión
- Verificado en Resend: garciloga.com, envío habilitado, registros DKIM y SPF verificados.
- Detectado en Vercel preview: existe una variable `RESEND_API_KEY` protegida; no se extrajo ni se copió su valor.
- La conexión actual de Supabase permite administrar DB y funciones, pero no modificar Auth SMTP/plantillas hospedadas ni invocar de forma arbitraria su Management API.
- El repositorio aún no tiene un ejecutor verificado con ambos secretos para hacer el PATCH remoto. **No se ha aplicado a QA ni producción**.
- Los tres workflows iniciales del PR #498 reportaron fallo; no se pudo descargar sus logs con el conector. Deben revisarse antes de certificación.
- No afirmar que cinco cuentas Zoho existen: solo está definido el esquema de direcciones.

## Alternativa sin acceso de Management API: recuperación vía Garciloga
Hay una nueva implementación en este PR que **no necesita configurar SMTP en Supabase** para recuperar contraseña:
- `app/api/auth/recovery/route.ts`: servidor protegido que genera el token de recuperación de Supabase (`auth.admin.generateLink`) y envía un correo de marca Garciloga mediante Resend API.
- `app/api/auth/recovery/confirm/route.ts`: el enlace abre primero una página de confirmación sin consumir el token por GET; al confirmar mediante POST verifica el token y conduce a `/reset-password`.
- `lib/garciloga-auth-recovery.ts`: renderizado HTML y texto con `acceso@garciloga.com`; no se crean buzones.
- `app/(public)/login/page.tsx`: solicita recuperación desde Garciloga, preservando el mecanismo anterior mientras la función esté deshabilitada o sin credenciales.
- `tests/garciloga-auth-recovery.test.mjs`: comprobaciones de rutas, protección y contenido; requiere ejecución real antes de dar por certificado.

Activación controlada: bandera `GARCILOGA_AUTH_EMAIL_RESEND=1` solo en preview de la rama `chore/garciloga-email-branding-five-mailboxes-20261103`.
También se añadieron **solo en esa rama** valores no sensibles para QA: URL y clave pública de Supabase QA, origen HTTPS de preview, `CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_WORKSPACE_SANDBOX=1` y `CODEZERO_SANDBOX_PROJECT_REF` apuntando a QA.

**Bloqueo pendiente de QA**: no se copiaron las variables secretas `RESEND_API_KEY` y `SUPABASE_SECRET_KEY` porque las existentes están restringidas a otras ramas. Deben provisionarse por el administrador en las variables protegidas de Vercel para este preview; no pegarlas en chat ni registrar sus valores. El endpoint responde 503 si no tiene las credenciales, y la UI conserva el mecanismo anterior. La mera presencia de variables públicas no verifica envíos.

Esta alternativa cubre recuperación personalizada. **No sustituye por sí sola** el SMTP o Auth Hook de Supabase para los emails generados directamente por el servicio (como confirmación de registro y cambios de correo). Para cubrir absolutamente todos, sigue siendo necesaria la conexión Resend ↔ Supabase Auth y las plantillas hospedadas (se pueden configurar con la integración oficial de Resend).
