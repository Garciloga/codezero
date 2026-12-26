# Nara Neural V4 — generalización experimental

Modelo híbrido offline: vocabulario explícito de palabras y caracteres, centroides temáticos con nombres de las 50 categorías, y MLP residual entrenada con dropout y regularización. Los ejemplos de entrenamiento se excluyen de su propio centroide durante el entrenamiento. La selección de época usa solo las 100 preguntas de desarrollo. Las 200 preguntas previamente usadas para V3 son una regresión conocida, no una prueba independiente. No se entrenan respuestas ni se utiliza información privada.

Resultados reales del experimento:
```json
{
  "training": 700,
  "development": 100,
  "regressionHoldout": 200,
  "removedOverlap": 0,
  "checkpoint": 40,
  "prototypeOnly": {
    "total": 200,
    "correct": 78,
    "top3": 128,
    "accuracy": 0.39,
    "loss": 2.5278887423564336
  },
  "trainingMetrics": {
    "total": 700,
    "correct": 370,
    "top3": 541,
    "accuracy": 0.5285714285714286,
    "loss": 1.8519087424049803
  },
  "developmentMetrics": {
    "total": 100,
    "correct": 37,
    "top3": 58,
    "accuracy": 0.37,
    "loss": 2.652112122872331
  },
  "regressionMetrics": {
    "total": 200,
    "correct": 77,
    "top3": 119,
    "accuracy": 0.385,
    "loss": 2.503231540446803
  }
}
```

V3: 66/200 top-1 y 107/200 top-3 (800 ejemplos). V4 usa 700 ejemplos y 100 de desarrollo. Comparación no controlada por tamaño de entrenamiento. Los centroides y nombres de categorías son un baseline; la red residual debe demostrar valor frente a él. No activar con estos resultados sin evaluación independiente, calibración y control de alcance. El artefacto es experimental, no un motor de respuestas. 

Reproducir: node scripts/nara-neural-intents-v4-train.mjs. Las pruebas Node están escritas; no se afirma ejecución CI.
