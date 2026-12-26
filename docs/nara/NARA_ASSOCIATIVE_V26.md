# Nara V26 — recuperación asociativa de hipótesis

Deriva las dependencias de los siete objetivos V22 a partir de las reglas causales V21 y recupera únicamente las hipótesis vigentes V25 necesarias para dichos objetivos. Reconoce dependencias transitivas, claves compartidas, contradicciones relevantes e información faltante. Excluye valores ajenos tanto del contexto anterior como del actual; rechaza restricciones protegidas ajenas al objetivo en lugar de ignorarlas. No modifica el snapshot ni conserva mensajes libres. Las referencias a condiciones desconocidas de otros módulos todavía pueden aparecer en el resultado causal V21; no representan recuerdos recuperados ni hechos. La asociación es por catálogo, no una búsqueda semántica general.

27/27 comprobaciones JS finales ejecutadas con las funciones reales V21–V23 y V25, artefactos históricos y sesiones sintéticas. Se utilizó un adaptador del contrato V24 que llama a los motores reales de decisión y causalidad. La inicialización completa V24 y la suite Node siguen pendientes. No hay persistencia desplegada, autorización por sesión, acceso privado, cambios neuronales ni producción. La separación depende de snapshots y catálogos confiables; no sustituye autenticación ni RLS.

Reproducir: `node --test tests/nara-associative-v26.test.mjs` y `node scripts/nara-associative-v26-run.mjs` (este último usa el núcleo V24 completo).
