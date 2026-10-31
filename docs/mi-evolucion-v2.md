# Mi Evolución V2 — mejora incremental, no módulo duplicado

## Situación encontrada
Mi Evolución ya existía en `/mi-evolucion`: modelo `competencyEvolution`, agregador `monthlyEvolution`, selector de 12 meses, traducciones ES/EN/PT/FR y enlaces compartibles con revocación voluntaria. Este cambio conserva íntegramente esos contratos y permisos.

## Nuevas capacidades
1. Vista de doce meses con número de competencias que cumplen los requisitos de evidencia revisada (mínimo 3 independientes y nivel 1–4). No promedia niveles entre personas, ni da un porcentaje de "empleabilidad".
2. Distinción explícita entre **competencia recién demostrada** (pasa de sin evidencia suficiente a medida) y **mejora de nivel** (pasa de un nivel medido a otro mayor).
3. Sugerencias para reforzar únicamente competencias medidas por debajo del perfil formativo vigente. La ausencia de evidencia NO es una brecha.
4. Enlace directo al Radar de Futuro Profesional, conservando los enlaces a prácticas, pasaporte, Prisma y consentimiento para compartir.
5. Acceso desde Inicio individual solo si `CODEZERO_EVOLUTION_MONTHLY=1` (respetando el feature flag existente). Sin cambios en entornos ni activación encubierta.

## Fuentes y controles
- Cuenta autenticada y activa `accountNavigation`, `roleTrainingSession` y `readTrainingPerson(session, account.user.id, org, now)`, con RLS.
- Los niveles mensuales se obtienen exclusivamente de los checkpoints ya construidos por `lib/detroid/competency-evolution.ts`; un nuevo módulo de presentación `lib/evolution/monthly-highlights.ts` no calcula puntuaciones nuevas.
- Las gráficas usan un máximo fijo de las 10 competencias del catálogo; no interpolan, proyectan ni inventan meses sin datos.
- El resumen de enero (o primer mes del rango) no atribuye un aumento sin un checkpoint anterior.
- El cálculo histórico se reproduce con la metodología y registros hoy disponibles, y los targets del perfil son actuales, no garantía de desarrollo continuo en la fecha pasada.
- La página continúa siendo privada; las tarjetas públicas son un flujo separado por voluntad del usuario.
- No hay migraciones, escrituras nuevas, service role, AI API adicional ni cambios en Stripe.

## Pruebas
`tests/garciloga-evolution-highlights.test.mjs`: umbral de evidencia, cambios mensuales, foco sin inferencia de datos faltantes, coherencia del período y navegación bajo permisos existentes. Incluidas tanto en `prebuild` como en `test:evolution`.

Las pruebas E2E y GitHub Actions siguen omitidas por decisión del usuario. La compilación de Vercel Preview debe alcanzar READY antes de habilitar el PR para revisión.

## Próximos módulos de la secuencia
- #4 Logros compartibles: fortalecer flujos existentes de evolución compartible y certificados, sin publicar contenido privado por defecto.
- #6 Misiones cooperativas: ampliar las misiones del estudio/Detroid existentes, con alcance por equipos y consentimiento.
- #7 SkillProof: reforzar el SkillProof ya presente, manteniendo validación, revocación y antigüedad de evidencias.

Cada uno tendrá PR, pruebas y preview independientes. No se fusionan con este PR.
