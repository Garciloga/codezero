# Nara Neural V5 — corpus ampliado y abstención experimental

250 ejemplos temáticos sintéticos adicionales, 100 nuevos casos de desafío y 10 consultas fuera del dominio, congelados en el commit 80cf2b37 antes de entrenar. El mismo autor generó los ejemplos y el desafío: no es evaluación independiente ni representativa de usuarios reales. Se excluyen coincidencias normalizadas exactas de desarrollo/regresión/desafío del entrenamiento. Las 200 preguntas históricas son regresión conocida. Se usa desarrollo para seleccionar época, combinación con centroides y umbral; no se usa desafío para seleccionarlos. Los scores no son probabilidades calibradas de acierto. No se entrenan respuestas verificadas ni datos privados. Si ningún umbral de desarrollo satisface 90% con mínimo 10 aceptaciones, el candidato se abstiene de todo. No se afirma seguridad fuera de estos 10 ejemplos.

Red residual MLP con vocabulario explícito, regularización y dropout. Resultados ejecutados:
```json
{
  "training": 950,
  "development": 100,
  "regression": 200,
  "newChallenge": 100,
  "excludedOverlap": 0,
  "bestEpoch": 23,
  "validationBlends": [
    {
      "blend": 0.5,
      "total": 100,
      "correct": 38,
      "top3": 66,
      "accuracy": 0.38,
      "loss": 2.5303530577502733
    },
    {
      "blend": 0.25,
      "total": 100,
      "correct": 38,
      "top3": 66,
      "accuracy": 0.38,
      "loss": 2.614801500768077
    },
    {
      "blend": 0,
      "total": 100,
      "correct": 37,
      "top3": 64,
      "accuracy": 0.37,
      "loss": 2.7239651494216797
    },
    {
      "blend": 1,
      "total": 100,
      "correct": 36,
      "top3": 69,
      "accuracy": 0.36,
      "loss": 2.4424245861213323
    }
  ],
  "thresholdSelection": [
    {
      "t": 0.35,
      "n": 59,
      "c": 26
    },
    {
      "t": 0.5,
      "n": 40,
      "c": 20
    },
    {
      "t": 0.65,
      "n": 32,
      "c": 16
    },
    {
      "t": 0.8,
      "n": 18,
      "c": 9
    }
  ],
  "baselineRegression": {
    "total": 200,
    "correct": 88,
    "top3": 134,
    "accuracy": 0.44,
    "loss": 2.3715436384935735
  },
  "neuralRegression": {
    "total": 200,
    "correct": 91,
    "top3": 133,
    "accuracy": 0.455,
    "loss": 2.277485822432219
  },
  "selectedRegression": {
    "total": 200,
    "correct": 94,
    "top3": 136,
    "accuracy": 0.47,
    "loss": 2.274317362545962
  },
  "baselineNew": {
    "total": 100,
    "correct": 55,
    "top3": 78,
    "accuracy": 0.55,
    "loss": 1.8380646317578455
  },
  "neuralNew": {
    "total": 100,
    "correct": 61,
    "top3": 80,
    "accuracy": 0.61,
    "loss": 1.6189002378398463
  },
  "selectedNew": {
    "total": 100,
    "correct": 60,
    "top3": 78,
    "accuracy": 0.6,
    "loss": 1.6892858650468754
  },
  "selectiveNew": {
    "accepted": 0,
    "correct": 0,
    "total": 100
  },
  "outOfScope": {
    "total": 10,
    "accepted": 0
  },
  "selectedBlend": 0.5,
  "threshold": null
}
```

Pruebas de humo ejecutadas en JS: dimensiones/validez, separación exacta, entrada vacía, artefacto inválido. Suite Node escrita, CI no ejecutada. No integrado en runtime. Reproducir: node scripts/nara-neural-intents-v5-train.mjs. No desplegar sin evaluación independiente, seguridad y verificación de fuentes.
