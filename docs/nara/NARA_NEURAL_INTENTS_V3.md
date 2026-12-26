# Nara: red neuronal de intenciones v3

Candidate offline only. Trained from scratch with the 1,000 synthetic Garciloga customer questions; topic labels are not verified answers. No external models or private data.

Architecture: signed-free hashed word/character/bigram TF-IDF (768 inputs), 32 tanh hidden units, 50 softmax outputs, 26258 trainable parameters. Seed 717; SGD with decaying learning rate. Holdout: last four questions per category, removed exact normalized overlap from training. Not an independent or blind real-user evaluation; topic classification is not factual accuracy. No production activation or automatic learning from personal data.

Results (actual execution in JavaScript):
```json
{
  "split": "last_four_per_category; exact normalized overlap excluded from training",
  "training": 800,
  "heldOut": 200,
  "excludedOverlap": 0,
  "before": {
    "total": 200,
    "correct": 2,
    "top3": 9,
    "accuracy": 0.01,
    "loss": 3.9107078500103
  },
  "after": {
    "total": 200,
    "correct": 66,
    "top3": 107,
    "accuracy": 0.33,
    "loss": 3.035974233032147
  },
  "trainingBefore": {
    "total": 800,
    "correct": 17,
    "top3": 41,
    "accuracy": 0.02125,
    "loss": 3.915003309166472
  },
  "trainingAfter": {
    "total": 800,
    "correct": 800,
    "top3": 800,
    "accuracy": 1,
    "loss": 0.03944989133572213
  }
}
```

Reproduce: `node scripts/nara-neural-intents-v3-train.mjs`; test: `node --test tests/nara-neural-intents-v3.test.mjs`. Candidate is not imported by production Nara. Future integration must pass privacy and public-source guards; predictions cannot grant access, invent sources or turn an abstention into an answer. Production evaluation and owner approval are separate.
