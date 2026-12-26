# Nara V20 — aprendizaje adaptativo supervisado offline

Planifica lotes de revisión por categoría y gravedad documental a partir de V19. Mantiene aparte los casos protegidos por seguridad y los candidatos pendientes de revisión. El banco histórico es de diagnóstico; no genera ejemplos de entrenamiento ni modifica pesos. El comparador por ID bloquea pérdidas individuales, resultados incorrectos, fallos de seguridad, aceptación de negativos y ausencia de mejora. Comprueba disyunción declarada de IDs, no similitud semántica ni autenticidad de los manifiestos; no certifica independencia de datos. Una mejora solo habilita revisión independiente, nunca promoción. No hay integración de runtime.

18/18 comprobaciones JS ejecutadas: planificación sobre proyección histórica de V19, puerta de regresión sobre datos sintéticos. No se entrenó un modelo, no se verificaron fuentes en vivo ni se ejecutó Node CI. Cobertura previa 69/1000, sin cambio. El lote de 30 casos (26 deriva y 4 fuentes) es una cola de revisión, no conocimiento adquirido.

Reproducción: `node --test tests/nara-supervised-learning-v20.test.mjs` y `node scripts/nara-supervised-learning-v20-run.mjs`. El runner reconstruye V19 desde los artefactos originales y genera el plan en .cache.
