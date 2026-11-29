# Nara V21 — razonamiento causal condicional offline

Motor determinista de escenarios con 12 reglas editoriales y 14 variables booleanas. Cada relación requiere una cita literal de una FAQ V11, anclada por V9, incluida en el índice histórico V12, con referencias de procedencia. Propaga únicamente reglas explícitas en orden topológico; rechaza ciclos, entradas desconocidas y resultados inyectados. Una condición ausente se conserva como desconocida; una condición incumplida no autoriza la conclusión opuesta. Ejemplo: entrada sin presencia validada y fallo de conexión permiten una vista previa de marca provisional y revisión RH. No afirma estados reales de usuarios ni concede permisos.

Las relaciones son interpretaciones editoriales de procedimientos, no inferencia estadística de causalidad ni predicción de comportamiento humano. La comprobación literal no certifica equivalencia semántica, vigencia ni autenticidad de datos manipulados. El modelo debe construirse desde los artefactos inspeccionados; el simulador no es un límite de seguridad frente a modelos fabricados. No se integra en runtime ni modifica pesos, permisos o producción.

24/24 diagnósticos JS ejecutados: 17 escenarios sintéticos y siete comprobaciones de integridad/límites. Node CI, revisión independiente y reverificación en vivo pendientes. La cobertura histórica del banco sigue en 69/1000 y no se incrementa mediante estas pruebas.

Reproducir: `node --test tests/nara-causal-v21.test.mjs` y `node scripts/nara-causal-v21-run.mjs`.
