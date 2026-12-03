# Nara Neural V7 — ranking de similitud y tolerancia lingüística

Candidato offline: combina recuperación por ejemplos y centroides por tema/área con una red neuronal compartida 8→12→1 sin sesgo de salida (120 parámetros). Integra conceptos de V5/V6, no sus pesos ni un ensemble de sus artefactos. Diccionario editorial de sinónimos y corrección de una edición solo para palabras desconocidas con coincidencia única; términos genéricos excluidos. Excluye duplicados normalizados y canónicos de entrenamiento, incluido el desafío congelado en 6b4802e4; no garantiza ausencia de coincidencia semántica. Selección de época, peso neuronal y umbral solo con desarrollo. Los casos nuevos son sintéticos, del mismo autor, no prueba humana independiente. Las preguntas ambiguas son diagnósticas, no etiquetas únicas verificadas. La abstención global por falta de umbral no demuestra detección de dominio. No se entrenan respuestas ni datos privados. No se activa producción.

Resultados ejecutados:
```json
{
  "training": 950,
  "development": 100,
  "regression": 200,
  "knownV5": 100,
  "knownV6": 50,
  "fresh": 50,
  "removedOverlap": 0,
  "bestEpoch": 25,
  "validationModes": [
    {
      "blend": 0,
      "total": 100,
      "correct": 41,
      "top3": 64,
      "groupCorrect": 56,
      "accuracy": 0.41,
      "loss": 2.48273168696924
    },
    {
      "blend": 0.5,
      "total": 100,
      "correct": 38,
      "top3": 65,
      "groupCorrect": 57,
      "accuracy": 0.38,
      "loss": 2.194996651109079
    },
    {
      "blend": 0.25,
      "total": 100,
      "correct": 38,
      "top3": 66,
      "groupCorrect": 55,
      "accuracy": 0.38,
      "loss": 2.3086742935129068
    },
    {
      "blend": 1,
      "total": 100,
      "correct": 37,
      "top3": 67,
      "groupCorrect": 58,
      "accuracy": 0.37,
      "loss": 2.119210406311255
    }
  ],
  "gateCandidates": [
    {
      "t": 0.4,
      "margin": 0.15,
      "accepted": 13,
      "correct": 8
    },
    {
      "t": 0.4,
      "margin": 0.25,
      "accepted": 13,
      "correct": 8
    },
    {
      "t": 0.55,
      "margin": 0.15,
      "accepted": 7,
      "correct": 5
    },
    {
      "t": 0.55,
      "margin": 0.25,
      "accepted": 7,
      "correct": 5
    },
    {
      "t": 0.7,
      "margin": 0.15,
      "accepted": 3,
      "correct": 2
    },
    {
      "t": 0.7,
      "margin": 0.25,
      "accepted": 3,
      "correct": 2
    },
    {
      "t": 0.85,
      "margin": 0.15,
      "accepted": 0,
      "correct": 0
    },
    {
      "t": 0.85,
      "margin": 0.25,
      "accepted": 0,
      "correct": 0
    }
  ],
  "baselineRegression": {
    "total": 200,
    "correct": 86,
    "top3": 144,
    "groupCorrect": 131,
    "accuracy": 0.43,
    "loss": 2.4419852567369422
  },
  "neuralRegression": {
    "total": 200,
    "correct": 98,
    "top3": 153,
    "groupCorrect": 138,
    "accuracy": 0.49,
    "loss": 1.9238189955248197
  },
  "selectedRegression": {
    "total": 200,
    "correct": 86,
    "top3": 144,
    "groupCorrect": 131,
    "accuracy": 0.43,
    "loss": 2.4419852567369422
  },
  "selectedV5": {
    "total": 100,
    "correct": 67,
    "top3": 85,
    "groupCorrect": 83,
    "accuracy": 0.67,
    "loss": 1.6265827041621443
  },
  "selectedV6": {
    "total": 50,
    "correct": 39,
    "top3": 44,
    "groupCorrect": 44,
    "accuracy": 0.78,
    "loss": 1.2974681377516066
  },
  "baselineFresh": {
    "total": 50,
    "correct": 44,
    "top3": 49,
    "groupCorrect": 48,
    "accuracy": 0.88,
    "loss": 0.7921431116398037
  },
  "neuralFresh": {
    "total": 50,
    "correct": 44,
    "top3": 49,
    "groupCorrect": 48,
    "accuracy": 0.88,
    "loss": 0.4901163143216882
  },
  "selectedFresh": {
    "total": 50,
    "correct": 44,
    "top3": 49,
    "groupCorrect": 48,
    "accuracy": 0.88,
    "loss": 0.7921431116398037
  },
  "withoutTypoCorrectionFresh": {
    "total": 50,
    "correct": 44,
    "top3": 49,
    "groupCorrect": 48,
    "accuracy": 0.88,
    "loss": 0.7979503846268737
  },
  "correctedTokensFresh": 10,
  "selectiveFresh": {
    "total": 50,
    "accepted": 0,
    "correct": 0
  },
  "ood": {
    "total": 10,
    "accepted": 0
  },
  "ambiguous": {
    "total": 10,
    "accepted": 0
  },
  "blend": 0,
  "gate": null,
  "smoke": {
    "valid": true,
    "badModel": true,
    "empty": true,
    "typo": true,
    "separation": true
  }
}
```

Reproducir: node scripts/nara-neural-intents-v7-train.mjs. Pruebas Node escritas, comprobaciones de humo ejecutadas en JS; CI no ejecutada. El ranking no autoriza acciones ni aporta hechos. Requiere validación humana y técnica antes de activarse.
