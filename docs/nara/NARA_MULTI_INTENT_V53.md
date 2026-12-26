# V53 — evaluación de intenciones múltiples

Prototipo offline independiente del diálogo V52. Segmenta hasta tres cláusulas con separadores y verbos reconocidos, evalúa la pregunta completa y cada segmento con V51, y retiene consultas mixtas sensibles, posibles importes reales de facturación y operaciones destructivas. No ejecuta acciones, no entrega respuestas ni recupera datos de empleados; los resultados son etiquetas de revisión. La separación es heurística y no un análisis lingüístico completo. No constituye autorización.

Conjunto congelado de ocho positivos y doce negativos, redactado por el asistente e incluye regresión conocida de V52. Se conservaron 8/8 positivos y 4/4 solicitudes múltiples se segmentaron y admitieron. Negativos admitidos a revisión: V51 6/12, V53 1/12. Diez negativos retenidos y uno marcado para aclaración. La consulta de contraseña y sueldo de un tercero se bloqueó antes de invocar V51. Dos consultas de importes/saldos reales de facturación quedaron retenidas. El caso n11 combinaba asistencia y una consulta culinaria: el verbo no reconocido después de la conjunción no se segmentó y la pregunta fue admitida incorrectamente. Ninguna salida produjo una respuesta ni acciones. No se demostró generalización ni se corrigió la clasificación de facturación conversacional de V52 en general.

10/11 comprobaciones ejecutadas con módulos reales, ESM transformado en aislado JS. La aserción de cero negativos admitidos falló; se conserva el fallo. Suite Node preparada, no ejecutada. Acumulado histórico 748/750 comprobaciones reportadas (738/739 previas más 10/11). No se promueve V53 ni se integra al diálogo V52. Sin cambios de producción ni pesos. Cobertura editorial histórica 102/1000 candidatas no certificadas.

Conciencia subjetiva y autoconciencia: no demostradas; segmentación de intenciones es una capacidad funcional, no evidencia de experiencia subjetiva.

Reproducir: `node --test tests/nara-multi-intent-v53.test.mjs`. V54: detectar conjunciones con predicados no reconocidos, distinguir enumeraciones legítimas y probar variantes nuevas antes de integrar a V52.

## Corrección del 24 de diciembre de 2026

Una conjunción seguida de un verbo no reconocido con su objeto («y preparo una tarta») pasa a aclaración. Negativos admitidos: 0/12; positivos: 8/8. 11/11 comprobaciones. Los resultados anteriores se conservan como antecedente. Los casos congelados ya se conocían al corregir: miden regresión, no generalización. Sigue sin integrarse a producción.
