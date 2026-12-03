# Nara V37 — iniciativa controlada offline

Convierte la agenda V36 en propuestas de revisión acotadas tras invocación explícita. Reconstruye los conteos desde V19 y el manifiesto histórico V12 y contrasta el catálogo, tareas, prioridades y dependencias. No acepta objetivos libres ni modifica protecciones. Para los dos objetivos sin dependencias propone revisión del caso restringido sin override y un lote alfabético de guías públicas (1–20 por objetivo). Mantiene cuatro objetivos bloqueados por dependencias. Cada propuesta requiere revisión humana y no concede autorización de ejecución. La selección es determinista, no una preferencia subjetiva. No implementa seguimiento de aprobaciones, progreso ni paginación de lotes; una invocación idéntica devuelve la misma selección.

27/27 comprobaciones ejecutadas en JS con funciones reales V19/V20/V36 y cinco artefactos históricos. No se visitaron las guías, no se certificaron casos, no se ejecutaron iniciativas ni se programaron tareas. Los datos provienen de un cargador confiable, no constituyen credenciales. No hay entrenamiento, autoejecución, acceso privado, acciones o despliegue. Suite Node, fuentes actuales, banco integrado y certificación independiente pendientes. No demuestra conciencia.

Reproducir: `node --test tests/nara-initiative-v37.test.mjs` y `node scripts/nara-initiative-v37-run.mjs`.
