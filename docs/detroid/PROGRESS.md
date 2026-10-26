# Detroid · avance de implementación

## Bloque de arranque · motor y contratos de avance
Código implementado: motor determinista de decisiones con replay, validación de escenarios, consecuencias diferidas con causa, idempotencia, proyección del nodo actual sin revelar ramas futuras y validación del nombre de empresa simulada. Incluye primer capítulo ejecutable por el motor y estructura editorial de ocho etapas/24 capítulos; los otros 23 capítulos no son jugables todavía.

Contratos de avance de campaña, exploración y plan separados. Señales preliminares basadas en casos revisados distintos; no sustituyen competency-matrix ni niveles validados. No incluye recomendaciones de promoción o aptitud laboral.

Validación local: Node v24.22.1, comando node --test tests/detroid-engine.test.mjs tests/detroid-progress.test.mjs: 13/13 pruebas aprobadas. Se recorren todas las rutas del primer capítulo. No se ha ejecutado typecheck/build del repositorio completo ni QA con base de datos o navegador.

Estado D1 parcial, D2 parcial, D4 parcial; D3 y D5–D14 pendientes. Ningún bloque D completo. Estimación inicial de desarrollo global: **3%**, aproximación de alcance, no certificación ni porcentaje de pruebas. Se actualizará al completar entregables verificables; no se calcula por cantidad de archivos o líneas.

Pendiente inmediato: repositorio local completo para compilación, persistencia transaccional y autorización del servidor; después interfaz de árbol y continuidad web/app. Las funciones puras no son un límite de seguridad: el adaptador de servidor debe comprobar contexto y permisos, cargar la versión de escenario confiable y persistir comandos con restricciones transaccionales.

No se ha desplegado ni modificado la experiencia de producción. La aprobación de contenido/QA por el propietario permite implementar; no representa pruebas técnicas ejecutadas.
