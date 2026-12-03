# Nara V22 — planificación y anticipación condicional offline

Planificador de siete objetivos editoriales que deriva requisitos y trazas desde el modelo V21, con 12 relaciones disponibles. Distingue bloqueo documentado, requisito desconocido y condición de bloqueo no establecida. Explora únicamente alternativas hipotéticas declaradas en el catálogo de objetivos; no modifica las premisas del usuario, concede permisos, ejecuta acciones ni garantiza el éxito. Las alternativas son indicaciones de revisión autorizada, no instrucciones de cambio automático. Los requisitos no modelados pueden seguir bloqueando el objetivo.

La construcción depende del catálogo y del modelo V21 confiables; no es un límite de seguridad para modelos o catálogos manipulados. No hay planificación general sobre metas libres, acceso a datos de usuarios, integración con runtime, entrenamiento neuronal ni producción. Las fuentes son históricas; requieren comprobación actual e independiente.

26/26 comprobaciones ejecutadas en JS: 17 escenarios sintéticos y nueve pruebas de integridad/límites. Se reconstruyó la proyección V21 desde sus reglas y se contrastaron citas y coincidencias históricas. Node CI no ejecutado; el runner y las pruebas reproducibles construyen el modelo mediante V21. La cobertura documental del banco no aumentó.

Reproducir: `node --test tests/nara-planning-v22.test.mjs` y `node scripts/nara-planning-v22-run.mjs`.
