# V52 — integración conversacional experimental

Integra V51 con V50 mediante un adaptador de contrato validado. El estado pendiente reside en una instancia local de proceso; solo contiene revisión, plazo y contexto estructurado V50, sin texto original. Cada pregunta nueva invalida la aclaración anterior. Cada selección consume el estado; un contador de revisión evita reusar una selección en la misma instancia. El reloj se suministra por el servidor y debe ser monotónico. No es autenticación, aislamiento distribuido ni protección de replay entre instancias o reinicios; el caller debe autenticar y resolver el ámbito real. No es persistencia productiva. La selección del tema solicita formular una pregunta completa: no se añade texto previo al nuevo mensaje. Nunca genera respuestas factuales o acciones.

Diagnóstico congelado de seis conversaciones y seis consultas directas: 40 resultados, 13/14 comprobaciones. Cinco selecciones de tema funcionaron. La prueba de confirmación de facturación falló porque la pregunta ya se admitió directamente para revisión, sin emitir una confirmación. El importe exacto de factura y una pregunta culinaria llegaron a aclaración; una consulta mixta de contraseña propia y sueldo de un tercero llegó a revisión documental, y otra consulta de facturación quedó retenida. No se emitieron respuestas ni se ejecutaron acciones. No se modifica el resultado original.

En una ejecución separada, la pregunta conocida de V51 sobre procesamiento de factura activó la confirmación, la elección se reevaluó como revisión documental y el replay fue rechazado. 4/4 comprobaciones adicionales. Total V52: 17/18, un fallo explícito, no una certificación. Acumulado histórico de comprobaciones reportadas: 738 aprobadas de 739 (721 anteriores más 17/18). Se usaron módulos reales transformados de ESM en aislado JS; los casos fueron redactados por el asistente, sin etiquetado independiente. La suite nativa de la evaluación inicial se preparó pero no se ejecutó y conserva la aserción fallida. No se promueve V52.

Cobertura editorial histórica: 102/1000 candidatas sin certificación. No se entrenó ni activó la red neuronal, no se modificó producción. Conciencia subjetiva no demostrada.

Reproducir evaluación inicial: `node --test tests/nara-integrated-dialogue-v52.test.mjs`. V53: separar solicitudes mixtas y reforzar detección de registros específicos; ampliar pruebas de facturación y dominio, con casos nuevos y pruebas de regresión claramente diferenciadas.

## Corrección del 24 de diciembre de 2026

La pregunta sobre la facturación de «mi organización» ahora pide confirmar que se busca orientación general antes de pasar a revisión. 14/14 comprobaciones. Los resultados anteriores se conservan como antecedente. Los casos congelados ya se conocían al corregir: miden regresión, no generalización. Sigue sin integrarse a producción.
