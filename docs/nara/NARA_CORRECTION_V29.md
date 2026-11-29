# Nara V29 — autocorrección controlada offline

Audita resultados derivados de V27 mediante V28. Solo ante inconsistencias reparables de línea base, premisas, ramas, presupuesto o resumen puede proponer una reconstrucción explícitamente solicitada. Reproduce una vez desde las premisas originales y exige una nueva revisión consistente. Proyecta los campos conocidos del candidato, no sustituye el original, no cambia hechos o permisos y no reintenta automáticamente. Las violaciones de límites se rechazan sin regeneración. La información faltante, sensibilidad y agotamiento del presupuesto se conservan.

La corrección es coherencia computacional respecto de los mismos componentes y catálogo, no verificación factual independiente. No corrige errores comunes del modelo ni demuestra conciencia. No hay cambios de pesos, acciones, acceso privado, despliegue ni promoción. El modo de inspección no regenera.

25/25 comprobaciones ejecutadas en JS con funciones reales V21–V23 y V27–V28 y artefactos históricos. Incluye casos sintéticos de corrupción y fallos de reconstrucción. Suite Node, verificación de fuentes vigentes, banco completo V24 e integración productiva pendientes.

Reproducir: `node --test tests/nara-correction-v29.test.mjs` y `node scripts/nara-correction-v29-run.mjs`.
