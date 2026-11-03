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
