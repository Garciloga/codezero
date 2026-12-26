# Nara V23 — juicio contextual y comparación multiobjetivo offline

Compara alternativas de una sola condición hipotética generadas por el planificador V22. Reevalúa los objetivos solicitados, deduplica alternativas, identifica objetivos favorecidos y perjudicados, incertidumbre, bloqueos restantes y condiciones protegidas. No recomienda alternativas con conflicto, condiciones protegidas, información pendiente o ausencia de mejora. Si hay alternativas elegibles, prioriza el número de objetivos favorecidos (todos pesan igual); un empate requiere elección humana. No representa costes, gravedad, probabilidades, optimización conjunta ni preferencias reales. Los estados de bloqueo no establecido no prueban el éxito de una operación. Las recomendaciones son revisiones condicionadas, nunca autorización o ejecución.

Requiere un planificador V22 confiable y el catálogo verificado; los controles de estructura no autentican entradas ni sustituyen seguridad de producción. No hay acceso a datos privados, integración de runtime ni modificación de pesos. Los documentos son históricos y requieren verificación vigente e independiente.

23/23 comprobaciones JS ejecutadas: 12 escenarios del catálogo y 11 comprobaciones adicionales, incluida una contradicción sintética. Se reconstruyó la proyección V22 y se contrastó con sus 17 escenarios previos. Node CI pendiente; las pruebas y el runner importan V21 y V22 reales. La cobertura documental histórica no cambia.

Reproducir: `node --test tests/nara-decision-v23.test.mjs` y `node scripts/nara-decision-v23-run.mjs`.
