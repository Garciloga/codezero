# TALENT-03 · Sourcing, Talent Network y alianzas

- Código: `lib/talent/network/*`, UI `app/admin/talent/sourcing`, API `app/api/admin/talent/sourcing`, migración `20261105120000_talent_sourcing_network.sql`.
- Fuentes: registro con base legal, evidencia y vigencia; aprobación por una segunda persona; scraping/listas compradas rechazados (lib + CHECK SQL).
- Importación verificada: fuente aprobada y vigente, evidencia de consentimiento por fila, deduplicación solo por correo/teléfono consentido (hash con pimienta `TALENT_CONTACT_PEPPER`), suppression list, atributos protegidos descartados.
- Consentimientos por finalidad (contacto, Talent Network, reutilizar CV, reutilizar assessment, compartir con partner), caducidad (365 días por defecto, máx. 730) y retirada; reutilizar CV/assessment o compartir exige consentimiento expreso.
- Búsqueda por skills (Talent Network, Passive Talent Radar, Talent Rediscovery); filtros sobre atributos protegidos o desconocidos se rechazan.
- Partners: alcance por finalidad, skills permitidas y vigencia; solo ven ids + skills permitidas de personas que consintieron compartirse.
- Referral: sin contacto hasta que la persona referida confirme. Alumni y referidos entran como fuentes.
- Prospección humana: tareas con recordatorio; nada se envía automáticamente. La invitación genera un enlace que el reclutador envía; la persona pasa a candidata solo al aceptarlo.
- Revocación/supresión cancelan seguimientos pendientes; auditoría append-only encadenada por hash (búsquedas, vistas, partner, cambios).
- Invitación pública: `/talento/invitacion?token=…` (aceptar → candidata; rechazar → retira permisos). Partners: alta y baja en el panel.
- Producción exige `TALENT_CONTACT_PEPPER` (≥32 caracteres); sin ella la importación falla cerrada.
- Pruebas: `npm run test:talent` (incluido en `prebuild`).
