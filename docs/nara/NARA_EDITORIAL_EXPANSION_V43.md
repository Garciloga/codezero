# Nara V43 — expansión editorial controlada

Se inspeccionaron preguntas seleccionadas del banco conocido y se propusieron 35 correspondencias literales con FAQs del compositor V11 y el índice V42. El motor real conservó sus filtros V12/V13/V16/V18: 33 nuevas candidatas, dos propuestas no aceptadas (261 y 266), ninguna modificación de respuestas anteriores. El lote final se incorpora al conjunto de alias editorial V13 sin alterar los 18 alias V16. Total de alias: 98 de máximo 100. La prueba comparativa procesó el banco completo antes y después en un aislado JS con módulos reales y transformación de importaciones ESM. No se reentrenó ningún modelo, ni se ejecutó Node nativo aquí.

Resultado: 69 a 102 candidatas (6.9% a 10.2%, +3.3 puntos porcentuales; +47.8% relativo), 898 abstenciones, cero pérdidas, cero cambios de respuestas anteriores y cero rechazos estructurales. Cobertura de categorías: 27 a 37 de 50 (54% a 74%). 13/13 comprobaciones de V43 y 4/4 negativos adicionales. Recuento acumulado: 612 comprobaciones históricas. El banco conocido se utilizó para elegir los alias; estos resultados no son una evaluación independiente de generalización ni garantía de exactitud semántica. Algunas respuestas pueden ser parciales; requieren revisión editorial independiente. No hay nuevas certificaciones independientes, fuentes HTTP revalidadas ni cambios de producción.

El ensamblaje V43 conserva la identidad, el entorno y la agenda histórica V39; sus métricas históricas no se sustituyen por datos V43. La ruta editorial usa el nuevo lote y el índice V42, fijados por SHA. Los ejecutores nativos se dejan preparados, no ejecutados en este entorno. No demuestra conciencia subjetiva.

Reproducir: `node --test tests/nara-coverage-v43.test.mjs` y `node scripts/nara-coverage-v43-run.mjs`.

V44: diseñar y ejecutar evaluación neuronal con conjunto verdaderamente separado del entrenamiento y del banco utilizado en la selección editorial. No promover pesos sin pruebas y revisión independiente.
