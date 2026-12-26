# Nara V28 — regulación cognitiva offline

Supervisa la consistencia de V22/V23/V27. Reconstruye el conjunto de premisas relevantes, las ramas contrafactuales individuales y el presupuesto; reproduce cada rama con el mismo planificador y contrasta estados, fuentes y resúmenes. Ante discrepancias o errores del componente se abstiene. Ante falta de premisas, sensibilidad o presupuesto agotado, devuelve una solicitud de verificación o abstención. Nunca emite una recomendación operativa, ejecuta acciones, modifica hipótesis o reintenta automáticamente.

La revisión es redundancia de cálculo, no verificación humana independiente: comparte el planificador y el catálogo de reglas y no detecta todos los defectos comunes ni garantiza fuentes vigentes. Contrasta la línea base de V23, no certifica su ranking completo. El presupuesto limita ramas individuales (hasta 64), no tiempo de ejecución total. Cero ramas por protección no prueban robustez. No demuestra conciencia.

24/24 comprobaciones ejecutadas en JS con funciones reales V21–V23 y V27 y artefactos históricos. Incluye salidas manipuladas sintéticamente y casos de abstención. Node CI, banco completo V24 e integración de producción siguen pendientes. No hay cambios de pesos neuronales ni permisos.

Reproducir: `node --test tests/nara-regulation-v28.test.mjs` y `node scripts/nara-regulation-v28-run.mjs`.
