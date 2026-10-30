# Garciloga Evolution 2026 — estado

Base auditada: `main` @ `57c5b0b97e2738c8bb03143a101702c2f55fa83a` (merge PR #336).
Destino: Zona de abordaje. No producción. Ninguna migración nueva.

## Etapa 1 · Frente 6 — Mi evolución mensual (implementado)

- Ruta: `/mi-evolucion` (`app/mi-evolucion/page.tsx`).
- Feature flag: `CODEZERO_EVOLUTION_MONTHLY=1` (además requiere el flag existente de formación por puesto). Sin flag → 404.
- Reutiliza: `readTrainingPerson` (RLS, pertenencia, alcance canónico), `competencyEvolution` (serie canónica mensual, que ya existía sin interfaz), `competencyProvenanceCopy` (nombres de competencias en 4 idiomas), `LineIcon`.
- Nuevo: `lib/evolution/monthly-evolution.ts` (proyección pura: conteos por mes, cambios de nivel del registro canónico, resumen de 12 meses, próximo reto) y `lib/localization/monthly-evolution.ts` (es/en/pt-BR/fr).
- Garantías: solo el propietario (`owner_private`), sin porcentajes ni proyecciones, sin segundo registro de competencias, sin compartir.
- Pruebas: `npm run test:evolution`.

## Pendiente (frentes 1–5, 7–10)

No implementados en esta entrega. El motor causal de Prisma (`lib/detroid`, `lib/prisma-evolution`), Talent Map (`lib/organization-command*`), pasaporte (`lib/professional-passport.ts`, `lib/detroid/passport-projection.ts`) y evidencias validadas (`lib/validated-evidence*.ts`) son los puntos de extensión a reutilizar.
Bocetos PC/Android: pendientes. Compartir logros (Frente 6): pendiente, requiere control explícito de privacidad.
