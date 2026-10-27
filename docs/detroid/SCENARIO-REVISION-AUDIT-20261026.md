# Detroid · Integridad de versiones de escenarios (candidato G17/E5)

Corte: 26 octubre 2026. Parte del PR auxiliar #268 dirigido a la rama detroid (PR #262). **Sin instalación, merge, API/UI, SQL remoto, Stripe, flags, Android ni producción.**

## Objetivo

Los intentos ya guardados se reconstruyen por una combinación estable de ID + versión de escenario. Editar a escondidas el contenido bajo la misma versión modificaría el significado de decisiones pasadas. Este bloque prepara una revisión editorial **sin poder publicar** y sin escribir en bases de datos.

Archivos nuevos de este bloque:
- \`lib/detroid/scenario-revision-audit.ts\`
- \`tests/detroid-scenario-revision-audit.test.mjs\`
- \`docs/detroid/SCENARIO-REVISION-AUDIT-20261026.md\`

No se modifica el auditor editorial del primer bloque del PR #268, el motor existente, el servicio, ni contratos de evidencias y competencias.

## Contrato

\`auditScenarioRevision(previous, candidate)\` comprueba ambos escenarios con \`validateScenario\` y devuelve metadatos **sin el contenido narrativo**:

- \`SCENARIO_ID_CHANGED\`: no se puede tratar otra familia de escenario como revisión.
- \`VERSION_REGRESSION\`: número de versión retrocede.
- \`VERSION_REUSE_WITH_CHANGES\`: cambió contenido, rutas, copys, métricas, campos adicionales o posición, pero se pretende conservar el número de versión.
- \`VERSION_BUMP_WITHOUT_CHANGES\`: aviso de nueva versión sin cambio real; no requiere revisión como escenario nuevo.
- Diferencias estructuradas: IDs añadidos/eliminados/modificados, cambios de trayectoria, métricas, narrativas, posición de nodos, campo inicial y metadatos desconocidos del modelo.
- Comparación canónica de objetos: cambiar el orden de claves JSON no representa una edición; cambiar el orden de opciones o nodos sí. Se rechazan valores no representables en JSON, funciones y ciclos; no se ignoran propiedades nuevas silenciosamente.

\`previewScenarioRevision(previous, candidate)\` agrega el \`auditScenarioForPublication(candidate)\` del primer bloque para bloquear anomalías editoriales como consecuencias diferidas irrealizables. \`readyForHumanReview\` solamente permite pasar a revisión humana en el **futuro sistema confiable** cuando existe una nueva versión con cambios y no hay bloqueos editoriales. Devuelve siempre \`automaticallyPublished: false\` y \`requiresHumanApproval: true\`.

**Estas funciones NO implementan la inmutabilidad real de la BD.** Codex debe garantizar atomicidad y control concurrente en el almacenamiento: clave única (tenant + escenario + versión), referencia persistente al snapshot histórico, registro inmutable tras publicar, permisos reales, verificaciones de rúbrica y aprobador humano distinto cuando aplique. Tampoco deben interpretarse los bloqueos como autorización: incluso un resultado elegible nunca sustituye revisión y aprobación.

## Pruebas y QA

Se probaron en entorno local aislado con Node 22.16.0 y \`--experimental-strip-types\`:
- 9 pruebas nuevas de revisión de escenarios: PASS.
- 6 pruebas anteriores del auditor de publicación: PASS.
- Total del conjunto aislado: **15/15 PASS**.
- \`tsc --noEmit --allowImportingTsExtensions --module nodenext --moduleResolution nodenext --target ES2022 --lib ES2022\` para los cuatro módulos TS locales: **PASS**.

Esto **no demuestra** el build/CI de CodeZero, pruebas de permisos Auth/RLS o compilación integrada. El código fue contrastado localmente con \`engine.ts\` y \`FIRST_CHAPTER\` consultados del PR #262.

Para integrar con Codex, comparar HEAD de #262/#268, evitar que otro frente edite estos archivos y ejecutar:

\`\`\`bash
node --test --test-isolation=none tests/detroid-scenario-publication-audit.test.mjs tests/detroid-scenario-revision-audit.test.mjs
npm run typecheck
node --test --test-isolation=none tests/detroid-*.test.mjs tests/competency-matrix.test.mjs
npm run build
\`\`\`

## Estado / avance

PR #268 sigue **OPEN/DRAFT**, base \`detroid\`, sin fusionar a #262. El porcentaje base **27%** se conserva hasta pruebas integradas y reconciliación. El alcance ampliado no cuenta todavía con denominador confiable (N/D).
