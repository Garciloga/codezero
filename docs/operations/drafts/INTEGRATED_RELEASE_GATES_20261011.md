# Garciloga — candidato integrado y bloqueos de salida (11 octubre 2026)
**Estado:** borrador, sin merge ni despliegue. Partes integradas: PR #43, #44, #46 y PR #45. Migración interna renombrada a `20261011121000_internal_rbac_finance_mx_draft.sql` para no duplicar el número `20261011120000` ya reservado para índice de PR #44. Todos los módulos /internal y su API están apagados a menos que `GARCILOGA_INTERNAL_CENTER_ENABLED=1`, y siguen sujetos a permisos owner/staff.
## Gates
- [ ] CI/Security/E2E de esta combinación; pruebas de SQL PGlite y permisos negativos.
- [ ] DBA: ejecución de migraciones de borrador y recuperación/rollback comprobadas en una base aislada; no aplicar a Supabase producción antes.
- [ ] QA real en Android: Avisos, selector de idioma, guardado de preferencias, roles y navegación.
- [ ] Separación de colaboradores y clientes y rutas legacy, invitación Auth, suspensión/auditoría y multicuentas probadas.
- [ ] Revisión fiscal profesional, régimen/CFDI real, conciliación Stripe Test y banco antes de anuncios financieros.
- [ ] Traducciones nativas y 9 proyectos finales evaluados por revisor académico; 12 rutas Coming soon con progresión segura; mantenerlas apagadas por ahora.
- [ ] Respaldo restaurado y verificado; SMTP y cobro comercial autorizado; APK release firmado y distribuido seguro.
- [ ] Liberación: un único merge, verificación Vercel READY y smoke, luego actualización de Notion y marketing.
No activar Tutor IA, Stripe Live, contenido Coming soon ni novedades públicas de APK por simples merges.