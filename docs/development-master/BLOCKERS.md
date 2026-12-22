# Bloqueos
- Pruebas: AGENTS.md pide correr las pruebas de guías de Nara al cambiar una guía; el propietario prohibió ejecutar pruebas en esta misión. NO se ejecutaron. Deben correrse antes de integrar (`node --test tests/nara-usage-guides*.test.mjs tests/nara-guide-coverage.test.mjs`).
- Migración nueva no aplicada a ningún entorno Supabase (no se modifica producción).
- B9 Inventory 360° en Pocket: no se verificó si el módulo está integrado en main; pendiente de revisión.
- B1-difficulty-variation: variar los capítulos de temporada según la experiencia (nuevo / con experiencia / senior) modifica texto es-MX aprobado con huella en `lib/prisma-evolution/narrative/editorial-approvals.ts`. Se necesita aprobación editorial explícita del propietario para nuevas versiones de capítulo. No se alteró contenido publicado.
