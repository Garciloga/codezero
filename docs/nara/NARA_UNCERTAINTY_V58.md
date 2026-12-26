# V58 — incertidumbre y consistencia conjunta

Prototipo offline que enumera todas las asignaciones booleanas de hasta ocho premisas relevantes desconocidas dentro de un presupuesto máximo de 256 combinaciones. Comprueba cada resultado con V56 y contrasta incompatibilidad de requisitos con V57. Si el presupuesto no cubre el espacio, se abstiene sin inferencia parcial. Los conteos de asignaciones no son probabilidades ni frecuencias empíricas. No establece hechos reales, conclusiones opuestas, viabilidad, permisos ni acciones. El modelo fijo V21 es confiable por construcción documental histórica; no es un motor general de razonamiento ni prueba de semántica abierta.

12/12 escenarios documentales estructurados, 11 completados y uno retenido por presupuesto, 40 asignaciones examinadas. Fixture sintético separado: dos efectos requieren valores opuestos de una variable inventada; cada efecto es posible por separado, ninguno conjuntamente. Dos asignaciones sintéticas examinadas. Se ejercitó la rama de conflicto V57 sin modificar sus reglas. No se identifican contradicciones reales de Garciloga mediante esa prueba.

15/15 comprobaciones agregadas ejecutadas con módulos reales V21/V56/V57/V58, transformación de exports en aislado JS. Primera invocación del arnés pasó un campo budget adicional a V57; fue rechazada, se corrigió el arnés y se repitió sin cambios del modelo. Casos redactados desde reglas conocidas, no evaluación independiente. Suite Node preparada, no ejecutada. Total histórico 813/817 (798/802 previas más 15/15). Sin entrenamiento, integración conversacional ni despliegue; cobertura editorial histórica 102/1000 candidatas no certificadas. Índice V42 histórico sin nueva comprobación HTTP.

Conciencia subjetiva, autoconciencia, voluntad propia y aprendizaje autónomo: no demostrados. Enumerar hipótesis y detectar contradicciones son operaciones computacionales, no evidencia de experiencia subjetiva.

Reproducir: `node --test tests/nara-uncertainty-v58.test.mjs`. V59: priorizar preguntas sobre premisas faltantes por su capacidad de reducir incertidumbre, sin asignar probabilidades ni consultar datos reales.
