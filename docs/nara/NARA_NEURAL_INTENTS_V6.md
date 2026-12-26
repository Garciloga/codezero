# Nara Neural V6 — jerarquía temática experimental

8 áreas editoriales propuestas, 50 temas, MLP compartida con dos salidas entrenadas mediante pérdida de clasificación de área y tema. Distribución jerárquica P(área) × P(tema|área), comparada con clasificación plana y centroides. Mezcla y umbral seleccionados solo con 100 preguntas de desarrollo. Las 50 preguntas nuevas y diez fuera de dominio fueron escritas por el mismo asistente y congeladas en 62644ebc antes de entrenar; no constituyen evaluación humana independiente. Las 200 preguntas y 100 del desafío V5 son regresiones conocidas. Exclusión de duplicados normalizados exactos; no prueba ausencia de solapamiento semántico. Etiquetas no son respuestas verificadas. Sin datos privados, modelos externos, permisos ni cambios en producción.

Resultados ejecutados:
```json
{
  "training": 950,
  "development": 100,
  "regression": 200,
  "knownChallenge": 100,
  "newChallenge": 50,
  "removedOverlap": 0,
  "bestEpoch": 21,
  "validationModes": [
    {
      "mode": 0.25,
      "total": 100,
      "groupCorrect": 55,
      "correct": 38,
      "top3": 65,
      "accuracy": 0.38,
      "loss": 2.3705871427289527
    },
    {
      "mode": 0,
      "total": 100,
      "groupCorrect": 55,
      "correct": 38,
      "top3": 65,
      "accuracy": 0.38,
      "loss": 2.386428665404295
    },
    {
      "mode": 0.5,
      "total": 100,
      "groupCorrect": 55,
      "correct": 37,
      "top3": 66,
      "accuracy": 0.37,
      "loss": 2.3767657643559486
    },
    {
      "mode": 0.75,
      "total": 100,
      "groupCorrect": 55,
      "correct": 37,
      "top3": 62,
      "accuracy": 0.37,
      "loss": 2.4023958303431443
    },
    {
      "mode": 1,
      "total": 100,
      "groupCorrect": 55,
      "correct": 35,
      "top3": 60,
      "accuracy": 0.35,
      "loss": 2.4582043711025694
    }
  ],
  "thresholds": [
    {
      "t": 0.4,
      "accepted": 42,
      "correct": 23
    },
    {
      "t": 0.55,
      "accepted": 24,
      "correct": 15
    },
    {
      "t": 0.7,
      "accepted": 11,
      "correct": 6
    },
    {
      "t": 0.85,
      "accepted": 7,
      "correct": 5
    }
  ],
  "prototypeRegression": {
    "total": 200,
    "groupCorrect": 115,
    "correct": 79,
    "top3": 129,
    "accuracy": 0.395,
    "loss": 2.440851329345781
  },
  "flatRegression": {
    "total": 200,
    "groupCorrect": 118,
    "correct": 86,
    "top3": 134,
    "accuracy": 0.43,
    "loss": 2.220978933261558
  },
  "hierarchicalRegression": {
    "total": 200,
    "groupCorrect": 118,
    "correct": 81,
    "top3": 123,
    "accuracy": 0.405,
    "loss": 2.3249760278988942
  },
  "selectedRegression": {
    "total": 200,
    "groupCorrect": 118,
    "correct": 89,
    "top3": 131,
    "accuracy": 0.445,
    "loss": 2.2196780313236526
  },
  "selectedKnown": {
    "total": 100,
    "groupCorrect": 74,
    "correct": 55,
    "top3": 76,
    "accuracy": 0.55,
    "loss": 1.6548430437621213
  },
  "prototypeNew": {
    "total": 50,
    "groupCorrect": 40,
    "correct": 38,
    "top3": 42,
    "accuracy": 0.76,
    "loss": 1.3529840843572587
  },
  "flatNew": {
    "total": 50,
    "groupCorrect": 43,
    "correct": 40,
    "top3": 46,
    "accuracy": 0.8,
    "loss": 0.9854460900722485
  },
  "hierarchicalNew": {
    "total": 50,
    "groupCorrect": 43,
    "correct": 39,
    "top3": 44,
    "accuracy": 0.78,
    "loss": 1.0055580413758691
  },
  "selectedNew": {
    "total": 50,
    "groupCorrect": 43,
    "correct": 40,
    "top3": 44,
    "accuracy": 0.8,
    "loss": 0.9696363212112865
  },
  "selectiveNew": {
    "accepted": 0,
    "correct": 0,
    "total": 50
  },
  "outOfScope": {
    "total": 10,
    "accepted": 0
  },
  "mode": 0.25,
  "threshold": null,
  "smoke": {
    "valid": true,
    "empty": true,
    "invalid": true,
    "hierarchyComplete": true,
    "partitions": true
  }
}
```

Si el umbral no alcanza 90% en desarrollo con al menos diez aceptaciones, el candidato se abstiene de todo. Los scores no son probabilidades calibradas de acierto. El modelo no está integrado al runtime ni es fuente factual. Reproducir: node scripts/nara-neural-intents-v6-train.mjs. Pruebas Node escritas, no ejecutadas en CI. No activar sin evidencia independiente.
