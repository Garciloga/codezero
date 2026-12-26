# Nara Semantic V8 — memoria semántica experimental

Grafo editorial de guías públicas declaradas en el repositorio, con metadatos, preguntas FAQ y SHA de cada archivo. No se almacena texto de respuestas ni información de clientes. Se crean enlaces temáticos, no afirmaciones de dependencias funcionales. Recuperación TF-IDF de palabras y fragmentos; reordenación limitada cuando se entrega un slug previo conocido y una pregunta que empieza por «Y». No se mantiene sesión, memoria de usuarios ni persistencia de conversaciones; el contexto lo entrega el llamador. El grafo no demuestra que las páginas estén publicadas o vigentes. No es una red neuronal nueva, se complementa con candidatas V5–V7; no integrado con ellas ni el runtime. No puede responder hechos ni autorizar acciones. Los diagnósticos de abstención son una prueba limitada, no un filtro de seguridad de producción.

Resultados ejecutados sobre casos históricos no idénticos a FAQ (no independientes), y 12 diagnósticos sintéticos de contexto congelados antes de ejecutar en 8a4af995; el mismo autor diseñó los enlaces y casos.
```json
{
  "smoke": {
    "guideCount": 78,
    "faqCount": 392,
    "edges": 95,
    "allSources": true,
    "noAnswerFields": true,
    "empty": true,
    "badPrior": true,
    "explicitSwitch": true
  },
  "historicalNonExactFAQ": {
    "total": 105,
    "top1": 82,
    "top3": 98,
    "abstain": 0
  },
  "excludedExactOrUnknown": 115,
  "contextWithoutMemory": {
    "total": 12,
    "top1": 5,
    "top3": 5,
    "abstain": 7
  },
  "contextWithMemory": {
    "total": 12,
    "top1": 5,
    "top3": 5,
    "abstain": 7
  },
  "explicitTopicSwitch": {
    "total": 2,
    "top1": 2,
    "top3": 2,
    "abstain": 0
  },
  "abstainDiagnostics": {
    "total": 6,
    "abstained": 5
  },
  "details": [
    {
      "question": "¿Y quién las aprueba?",
      "prior": "pedir-vacaciones",
      "expected": [
        "pedir-vacaciones",
        "aprobar-ausencias-del-equipo"
      ],
      "without": null,
      "with": null
    },
    {
      "question": "¿Y cómo las cancelo?",
      "prior": "pedir-vacaciones",
      "expected": [
        "pedir-vacaciones"
      ],
      "without": null,
      "with": null
    },
    {
      "question": "¿Y si no tengo conexión?",
      "prior": "registrar-asistencia",
      "expected": [
        "modo-sin-conexion",
        "registrar-asistencia"
      ],
      "without": null,
      "with": null
    },
    {
      "question": "¿Y si marqué mal?",
      "prior": "registrar-asistencia",
      "expected": [
        "corregir-asistencia",
        "registrar-asistencia"
      ],
      "without": null,
      "with": null
    },
    {
      "question": "¿Y quién las aprueba?",
      "prior": "solicitar-horas-extra",
      "expected": [
        "solicitar-horas-extra",
        "horas-extra-y-correcciones-del-equipo"
      ],
      "without": null,
      "with": null
    },
    {
      "question": "¿Y cómo lo firmo?",
      "prior": "mis-documentos",
      "expected": [
        "firmar-documentos",
        "mis-documentos"
      ],
      "without": null,
      "with": null
    },
    {
      "question": "¿Y si son muchos?",
      "prior": "invitar-personas",
      "expected": [
        "importar-invitaciones-masivas",
        "invitar-personas"
      ],
      "without": null,
      "with": null
    },
    {
      "question": "¿Y si no tienen correo?",
      "prior": "invitar-personas",
      "expected": [
        "personal-sin-correo",
        "invitar-personas"
      ],
      "without": "personal-sin-correo",
      "with": "personal-sin-correo"
    },
    {
      "question": "¿Y cómo cambio a Clásico?",
      "prior": "usar-garciloga-pocket",
      "expected": [
        "experiencia-pocket-o-clasico",
        "usar-garciloga-pocket"
      ],
      "without": "experiencia-pocket-o-clasico",
      "with": "experiencia-pocket-o-clasico"
    },
    {
      "question": "¿Y cómo comparto la simulación?",
      "prior": "simulador-prisma",
      "expected": [
        "simulaciones-compartidas-prisma",
        "simulador-prisma"
      ],
      "without": "simulaciones-compartidas-prisma",
      "with": "simulaciones-compartidas-prisma"
    },
    {
      "question": "¿Cómo recupero mi contraseña?",
      "prior": "pedir-vacaciones",
      "expected": [
        "recuperar-contrasena"
      ],
      "without": "recuperar-contrasena",
      "with": "recuperar-contrasena"
    },
    {
      "question": "¿Cómo creo una política de vacaciones?",
      "prior": "registrar-asistencia",
      "expected": [
        "politicas-time-off"
      ],
      "without": "politicas-time-off",
      "with": "politicas-time-off"
    }
  ]
}
```

Reproducir: node scripts/nara-semantic-v8-build.mjs. Pruebas Node escritas, CI no ejecutada. La comparación mide candidatos a guía, no exactitud de respuesta. No publicar ni activar sin revisión independiente, verificación del sitio y controles existentes de Nara.

## Ajuste V8.1 — posterior al diagnóstico

Se observó que el mínimo de dos palabras descartaba continuaciones legítimas y que los fragmentos sin palabras reconocidas podían producir candidatos fuera de alcance. Se permite una palabra significativa únicamente con antecedente explícito conocido y evidencia léxica en una guía relacionada; se exige cobertura de palabras. Los mismos casos pasan a ser datos de desarrollo, no validación independiente. Métricas originales arriba; nuevo resultado:
```json
{
  "historicalNonExactFAQ": {
    "total": 105,
    "top1": 81,
    "top3": 97,
    "abstain": 1
  },
  "excludedExactOrUnknown": 115,
  "contextWithoutMemory": {
    "total": 12,
    "top1": 5,
    "top3": 5,
    "abstain": 7
  },
  "contextWithMemory": {
    "total": 12,
    "top1": 9,
    "top3": 9,
    "abstain": 2
  },
  "explicitTopicSwitch": {
    "total": 2,
    "top1": 2,
    "top3": 2,
    "abstain": 0
  },
  "abstainDiagnostics": {
    "total": 6,
    "abstained": 5
  },
  "details": [
    {
      "question": "¿Y quién las aprueba?",
      "prior": "pedir-vacaciones",
      "expected": [
        "pedir-vacaciones",
        "aprobar-ausencias-del-equipo"
      ],
      "without": null,
      "with": "pedir-vacaciones"
    },
    {
      "question": "¿Y cómo las cancelo?",
      "prior": "pedir-vacaciones",
      "expected": [
        "pedir-vacaciones"
      ],
      "without": null,
      "with": "pedir-vacaciones"
    },
    {
      "question": "¿Y si no tengo conexión?",
      "prior": "registrar-asistencia",
      "expected": [
        "modo-sin-conexion",
        "registrar-asistencia"
      ],
      "without": null,
      "with": "modo-sin-conexion"
    },
    {
      "question": "¿Y si marqué mal?",
      "prior": "registrar-asistencia",
      "expected": [
        "corregir-asistencia",
        "registrar-asistencia"
      ],
      "without": null,
      "with": null
    },
    {
      "question": "¿Y quién las aprueba?",
      "prior": "solicitar-horas-extra",
      "expected": [
        "solicitar-horas-extra",
        "horas-extra-y-correcciones-del-equipo"
      ],
      "without": null,
      "with": "configurar-asistencia-y-horas-extra"
    },
    {
      "question": "¿Y cómo lo firmo?",
      "prior": "mis-documentos",
      "expected": [
        "firmar-documentos",
        "mis-documentos"
      ],
      "without": null,
      "with": "firmar-documentos"
    },
    {
      "question": "¿Y si son muchos?",
      "prior": "invitar-personas",
      "expected": [
        "importar-invitaciones-masivas",
        "invitar-personas"
      ],
      "without": null,
      "with": null
    },
    {
      "question": "¿Y si no tienen correo?",
      "prior": "invitar-personas",
      "expected": [
        "personal-sin-correo",
        "invitar-personas"
      ],
      "without": "personal-sin-correo",
      "with": "personal-sin-correo"
    },
    {
      "question": "¿Y cómo cambio a Clásico?",
      "prior": "usar-garciloga-pocket",
      "expected": [
        "experiencia-pocket-o-clasico",
        "usar-garciloga-pocket"
      ],
      "without": "experiencia-pocket-o-clasico",
      "with": "experiencia-pocket-o-clasico"
    },
    {
      "question": "¿Y cómo comparto la simulación?",
      "prior": "simulador-prisma",
      "expected": [
        "simulaciones-compartidas-prisma",
        "simulador-prisma"
      ],
      "without": "simulaciones-compartidas-prisma",
      "with": "simulaciones-compartidas-prisma"
    },
    {
      "question": "¿Cómo recupero mi contraseña?",
      "prior": "pedir-vacaciones",
      "expected": [
        "recuperar-contrasena"
      ],
      "without": "recuperar-contrasena",
      "with": "recuperar-contrasena"
    },
    {
      "question": "¿Cómo creo una política de vacaciones?",
      "prior": "registrar-asistencia",
      "expected": [
        "politicas-time-off"
      ],
      "without": "politicas-time-off",
      "with": "politicas-time-off"
    }
  ]
}
```
