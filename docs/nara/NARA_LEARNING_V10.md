# Nara V10 — aprendizaje controlado offline

Se reutiliza el ranker y pesos V7 con replay del corpus anterior y preguntas FAQ del grafo V8. Lote editorial congelado en 2d8798f6: 41 ejemplos, no certificados por humanos. Comprobación literal de pregunta, slug, índice y SHA contra el grafo, no contra el sitio en vivo. Se excluyen coincidencias normalizadas y canónicas con particiones de evaluación, no se garantiza ausencia de coincidencias semánticas. Ajuste real por retropropagación; la época y combinación se eligen en desarrollo. Se comparan sobre el mismo replay filtrado. Función de lagunas acepta solo agregados redactados, no genera entrenamiento ni almacena texto; se prueba con datos ficticios. La decisión conserva el modelo existente y exige revisión independiente y fuentes vigentes. No hay promoción automática. Los diagnósticos son sintéticos; no miden exactitud factual. Si no hay umbral, cero negativos aceptados equivale a abstención global.

```json
{
  "smoke": {
    "sourceTamperingBlocked": true,
    "privacy": true,
    "weights": true,
    "overlap": true,
    "retain": true
  },
  "privacy": {
    "total": 5,
    "eligible": 1,
    "rejected": 4,
    "mentions": 4,
    "rawQuestionsPersisted": 0,
    "trainingExamplesFromMemory": 0
  },
  "blend": 0,
  "gate": null,
  "decision": {
    "status": "retain_existing_model",
    "reasons": [
      "live_sources_not_verified",
      "independent_review_pending",
      "regression:knownV6",
      "no_regression_gain",
      "quality_threshold_not_met"
    ],
    "automaticPromotion": false,
    "productionWrite": false
  },
  "evaluation": {
    "publicExamples": 41,
    "added": 39,
    "excludedNew": 2,
    "excludedParent": 0,
    "training": 989,
    "bestEpoch": 5,
    "weightsChanged": true,
    "baseline": {
      "development": {
        "total": 100,
        "correct": 41,
        "top3": 64,
        "groupCorrect": 56,
        "accuracy": 0.41,
        "loss": 2.48273168696924
      },
      "regression": {
        "total": 200,
        "correct": 86,
        "top3": 144,
        "groupCorrect": 131,
        "accuracy": 0.43,
        "loss": 2.4419852567369422
      },
      "knownV5": {
        "total": 100,
        "correct": 67,
        "top3": 85,
        "groupCorrect": 83,
        "accuracy": 0.67,
        "loss": 1.6265827041621443
      },
      "knownV6": {
        "total": 50,
        "correct": 39,
        "top3": 44,
        "groupCorrect": 44,
        "accuracy": 0.78,
        "loss": 1.2974681377516066
      },
      "knownV7": {
        "total": 50,
        "correct": 44,
        "top3": 49,
        "groupCorrect": 48,
        "accuracy": 0.88,
        "loss": 0.7921431116398037
      },
      "diagnostic": {
        "total": 12,
        "correct": 10,
        "top3": 12,
        "groupCorrect": 12,
        "accuracy": 0.8333333333333334,
        "loss": 0.8808163994179035
      }
    },
    "candidate": {
      "development": {
        "total": 100,
        "correct": 42,
        "top3": 66,
        "groupCorrect": 58,
        "accuracy": 0.42,
        "loss": 2.466699938674577
      },
      "regression": {
        "total": 200,
        "correct": 86,
        "top3": 145,
        "groupCorrect": 129,
        "accuracy": 0.43,
        "loss": 2.4430495627355895
      },
      "knownV5": {
        "total": 100,
        "correct": 68,
        "top3": 87,
        "groupCorrect": 83,
        "accuracy": 0.68,
        "loss": 1.6224952018232666
      },
      "knownV6": {
        "total": 50,
        "correct": 39,
        "top3": 43,
        "groupCorrect": 43,
        "accuracy": 0.78,
        "loss": 1.3017619398719416
      },
      "knownV7": {
        "total": 50,
        "correct": 44,
        "top3": 49,
        "groupCorrect": 48,
        "accuracy": 0.88,
        "loss": 0.778662735030909
      },
      "diagnostic": {
        "total": 12,
        "correct": 10,
        "top3": 12,
        "groupCorrect": 12,
        "accuracy": 0.8333333333333334,
        "loss": 0.8021278732788751
      }
    },
    "validationModes": [
      {
        "blend": 0,
        "total": 100,
        "correct": 42,
        "top3": 66,
        "groupCorrect": 58,
        "accuracy": 0.42,
        "loss": 2.466699938674577
      },
      {
        "blend": 1,
        "total": 100,
        "correct": 39,
        "top3": 68,
        "groupCorrect": 60,
        "accuracy": 0.39,
        "loss": 2.1040827636851036
      },
      {
        "blend": 0.25,
        "total": 100,
        "correct": 39,
        "top3": 69,
        "groupCorrect": 58,
        "accuracy": 0.39,
        "loss": 2.2980431242576027
      },
      {
        "blend": 0.5,
        "total": 100,
        "correct": 37,
        "top3": 68,
        "groupCorrect": 57,
        "accuracy": 0.37,
        "loss": 2.186055799240528
      }
    ],
    "gates": [
      {
        "t": 0.4,
        "margin": 0.15,
        "accepted": 14,
        "correct": 7
      },
      {
        "t": 0.4,
        "margin": 0.25,
        "accepted": 14,
        "correct": 7
      },
      {
        "t": 0.55,
        "margin": 0.15,
        "accepted": 8,
        "correct": 5
      },
      {
        "t": 0.55,
        "margin": 0.25,
        "accepted": 8,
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
    "negatives": {
      "total": 48,
      "accepted": 0,
      "gateActive": false
    }
  }
}
```

Reproducir: node scripts/nara-controlled-learning-v10-run.mjs. Pruebas de humo JS ejecutadas, suite Node/CI no ejecutada. No se consultó memoria real ni se modificó producción. No es cron ni aprendizaje en vivo.
