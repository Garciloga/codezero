# Nara V18 — metacognición funcional offline

Revisa estructuralmente la salida V16 frente a los fragmentos literales y al índice histórico V12, conserva abstenciones y rechaza respuestas modificadas, fuentes inconsistentes y violaciones de los límites. Las recomendaciones son códigos diagnósticos para revisión humana, nunca acciones ejecutables ni autocorrección factual. No mide equivalencia semántica entre pregunta y respuesta, actualidad de fuentes, conciencia subjetiva ni inteligencia. No sustituye los filtros de V12/V13/V16 y no se integra al runtime.

15/15 comprobaciones sintéticas ejecutadas en JavaScript (14 casos y un índice inválido). Suite Node y ejecución del banco completo pendientes; los 69/1000 candidatos V16 siguen sin certificación independiente. No se autorizó producción.

Reproducir: `node --test tests/nara-metacognition-v18.test.mjs` y `node scripts/nara-metacognition-v18-run.mjs`. El runner exige 69 candidatos consistentes y 931 abstenciones si el baseline V16 permanece igual; la cobertura no aumenta por esta revisión. El informe local queda en .cache, sin datos privados.
