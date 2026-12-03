# Nara V38 — evaluación de iniciativas offline

Evalúa una propuesta observada contra una nueva generación determinista del mismo motor V37 para la solicitud original. Rechaza violaciones de límites, sustitución de objetivos o destinos, eliminación de dependencias, alteración de conteos y campos inesperados. Ante fallo de referencia retiene la evaluación. No vuelve a exponer los contenidos de las propuestas rechazadas.

Compara alternativas consistentes por cantidad de objetivos y elementos de revisión. Distingue igualdad de cobertura modelada de diferencias de alcance y carga; no elige una preferencia sin un modelo de costos y beneficios. No cuantifica riesgos reales ni acredita que la referencia V37 esté libre de errores. La regeneración es una comprobación de consistencia, no validación independiente, autorización ni evidencia actual.

28/28 comprobaciones ejecutadas en JS con funciones reales V19/V20/V36/V37 y cinco artefactos históricos. Incluye manipulaciones sintéticas. La suite Node, fuentes actuales, evaluación integral, certificación independiente e integración productiva siguen pendientes. Sin ejecución automática, entrenamiento, despliegue o conciencia demostrada.

Reproducir: `node --test tests/nara-initiative-evaluation-v38.test.mjs` y `node scripts/nara-initiative-evaluation-v38-run.mjs`.
