# Nara · 1000 preguntas · ejecución real del Bloque 2 (2026-11-19)

Ejecutado offline con `node --experimental-strip-types scripts/nara-customer-question-coverage.mjs` sobre las guías públicas del código (rama `ccr-3e5be5e2-wh9qeg`). **No** es evidencia de garciloga.com en vivo ni certificación.

| Métrica | Resultado |
|---|---|
| Preguntas ejecutadas | 1000 |
| Respuesta con extracto citado de una guía (`grounded_excerpt`) | 98 |
| Abstención «Sin evidencia» (`insufficient_evidence`) | 902 |
| Problemas de integridad de fuente | 0 |
| FAQ exactas recuperadas correctamente | 14/14 |
| Fuente curada distinta a la esperada (a revisar) | 87 |
| Revisadas por una persona / verificadas correctas | 0 / 0 |
| Diferencias contra `origin/main` (pregunta por pregunta) | 0 |

Señales de riesgo en el banco: política laboral 201, ventas/externo 120, privacidad/seguridad 83, datos comerciales 43, capacidades de IA 20.

Gate de certificación (`scripts/nara-customer-certification-gate.mjs`, solo lectura): 0/1000 revisadas de forma independiente, 0/7 controles globales con evidencia. **Nara no está certificada**; las 902 abstenciones son el comportamiento esperado mientras no exista guía pública verificada.

Las guías redactadas en este bloque (`docs/nara/drafts/ciclos-360-equipo.md`, `docs/nara/drafts/screening-background.md`) no cuentan: sus pantallas siguen apagadas en producción y publicarlas describiría funciones no disponibles.

Siguiente paso real: revisión humana de las 98 respuestas citadas y de las 87 fuentes discrepantes, y guías nuevas para las preguntas de mayor frecuencia que hoy se abstienen.
