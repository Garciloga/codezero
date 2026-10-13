# Garciloga · correos automáticos y notificaciones · 13/oct/2026 (BORRADOR)

## Alcance
- Centro de avisos **existente**: ocho categorías con lectura y preferencias in-app.
- Propuesta adicional: preferencias de correo independientes, consentimiento opt-in por defecto desactivado, ES/EN/PT/FR, plantilla mínima sin datos personales, dirección verificada desde Supabase Auth, estado activo, lista explícita de destinatarios QA.
- Cola Postgres: deduplicación por (usuario, evento), claiming concurrente con SKIP LOCKED, máximo 5 intentos, recuperación de locks de 15 min, backoff exponencial, registro de aceptación de proveedor ≠ entrega a inbox, estados de simulación y supresión.
- API interna POST protegida con secreto de al menos 32 bytes enviado en encabezado, no en query string. Frecuencia del worker queda a cargo de un programador **futuro**, no configurado.
- Integraciones iniciales de correo: actualizaciones de tickets por administrador; asignaciones semanales y refuerzos al alumno; revisiones de entregas al alumno; cambios verificados de mentoría y mensajes de compañía a una audiencia acotada y activa (máximo 50, sin el remitente; no se incluye el contenido del mensaje). El procesador sólo encola tras mutaciones RPC autorizadas; la entrega permanece apagada. Los productores de noticias, mensajes de equipos y otros eventos aún necesitan conectarse; *no* se declara cobertura completa de todos los eventos.
- Registro, verificación de correo, restablecimiento de contraseña y contraseñas pertenecen a Supabase Auth; no se duplican con esta cola. El envío de invitaciones existente conserva su protección/flujo independiente.

## Protección efectiva
- La implementación exige \`CODEZERO_NOTIFICATION_EMAIL=1\`, \`CODEZERO_ENVIRONMENT=sandbox\`, base de datos 127.0.0.1 / localhost y nunca \`VERCEL_ENV=production\`. **Ninguna variable debe configurarse en producción**.
- El SQL está en \`docs/operations/drafts/garciloga-automatic-email.DRAFT.sql\`, **fuera de migraciones activas**. No aplicarlo a Supabase alojado.
- \`CODEZERO_NOTIFICATION_SEND_MODE=dry_run\` por defecto. Sólo se contempla envío externo posterior y manualmente aprobado con \`resend\` **más** \`CODEZERO_NOTIFICATION_SENDING_APPROVED=1\`, \`RESEND_API_KEY\`, \`CODEZERO_NOTIFICATION_FROM\` y \`CODEZERO_NOTIFICATION_ALLOWED_EMAILS\` limitado a cuentas QA. NO activar ahora.
- El endpoint jamás se debe abrir al navegador. Usar cabecera \`x-garciloga-job-secret\`; \`CODEZERO_NOTIFICATION_JOB_SECRET\` debe tener 32+ caracteres aleatorios.
- La recepción real, webhook de entregas/rebotes, configuración DNS SPF/DKIM/DMARC, baja por enlace firmado, cron de producción, pruebas reales de spam/deliverability y verificación legal siguen **pendientes**. No afirmar completitud 100% ni activación comercial antes de ello.

## QA reproducible sin correos reales
1. Revisar flags y que entorno Supabase local sea efímero; NO usar variables Vercel, Stripe Live ni credenciales de Supabase alojado.
2. Ejecutar \`node --test tests/notification-email-pipeline.test.mjs\` y \`npm run typecheck\`. La suite valida guardias y contratos, NO entregabilidad.
3. En una base *desechable* con tablas de perfiles existentes, aplicar manualmente el SQL DRAFT de la cola sólo tras validación de seguridad local.
4. Sin activar proveedor real, habilitar en la QA local el flag con allowlist de direcciones ficticias, el modo \`dry_run\` y el secreto de trabajo. Comprobar los permisos RLS, preferencias, cola/dedupe, reintentos y supresión tras opt-out.
5. Probar la ruta de actualización de ticket de un admin ficticio al usuario ficticio; comprobar en la base que se encoló exactamente un evento y la simulación no generó entrega real.
6. Comprobar dos usuarios/tenants, 8 tipos, 4 idiomas, 429, cuenta sin verificar, opt-out, 5 fallos consecutivos, expiración de lock, simultaneidad, silencio por lista no autorizada, rechazo del secreto, HTML/URL injection y ninguna entrega externa.

## Puertas de lanzamiento
- [ ] Código revisado / unitarias y TypeScript / compilación y Security en el **SHA exacto**.
- [ ] Migración ensayada en Supabase local con rollback; RLS probado multiusuario.
- [ ] Producers de eventos completos, QA navegador y 8/8 recorridos piloto comprobados.
- [ ] Entrega de proveedor, procesamiento de rebotes, baja segura, consentimiento y cumplimiento de privacidad.
- [ ] SMTP/Auth, SPF, DKIM, DMARC y plantillas verificadas con buzones QA reales (sólo previa autorización).
- [ ] Aprobación de lanzamiento separada, revisión de costos de correo, sin tocar Stripe Live.

Estado: SOLO BORRADOR, \`production_approved=false\`, \`e2e_certified=false\`. No merge, no deploy, no correo externo, no cambios de base alojada.
