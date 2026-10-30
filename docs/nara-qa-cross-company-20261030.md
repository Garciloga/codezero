# Nara QA · aislamiento real entre empresas

**Fecha:** 30 de octubre de 2026. **Entorno:** Supabase \`garciloga-qa\`.

## Evidencia ejecutada
Se seleccionaron dos usuarios con perfiles activos y membresías activas en **organizaciones distintas**, sin membresía recíproca a la organización del otro. Se crearon, dentro de \`BEGIN\`, dos tickets y dos mensajes ficticios. Cada identidad con rol PostgreSQL \`authenticated\` y contexto \`request.jwt.claim.sub\` solo pudo consultar su ticket y mensaje; los de la otra empresa resultaron invisibles. Finalmente se ejecutó \`ROLLBACK\`, y las consultas de comprobación devolvieron cero tickets y cero mensajes residuales.

**Resultado: PASS**, limitado a RLS sobre tablas de soporte bajo dos identidades de dos empresas distintas.

### Archivo reproducible
\`supabase/qa/tests/nara-support-cross-company.sql\` incluye una protección por la política específica de QA \`qa_support_tickets_own\`, aborta si no encuentra dos usuarios con pertenencias disjuntas, usa datos ficticios y no contiene \`COMMIT\`.

\`tests/nara-qa-cross-company.test.mjs\` verifica que se conserve esta protección y que la prueba forme parte del prebuild.

### Qué no demuestra
No ejecutó cookies ni sesiones HTTP, la interfaz de Nara en navegador, el cliente Android, RLS de todo el organigrama ni permisos de líderes de equipo. No probó evidencia adjunta. Se requieren E2E separados y build efectivo del mismo SHA antes de una salida a producción.

**No hubo cambios de esquema ni registros persistentes en Supabase, ni cambios en producción.**
