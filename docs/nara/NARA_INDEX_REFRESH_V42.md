# Nara V42 — actualización del índice y regresión documental

Consulta SELECT de solo lectura al índice de páginas públicas nara_site_pages en codezero el 29 de noviembre de 2026 (16:00:08 UTC). 78 guías, 392 pares presentes y con last_checked_at dentro de 30 días, 392 coincidencias exactas tras normalizar espacios. Ocho discrepancias históricas resueltas: panel principal (2), políticas Time Off (4), registrar asistencia (1), simulador Prisma (1). No se modificó la base. La visita HTTP directa no estuvo disponible; la coincidencia de índice no demuestra actualidad del contenido publicado ni corrección semántica independiente.

El motor documental real V24/V13/V16/V18 se ejecutó en un aislado JS con los mismos 1000 casos, antes y después de sustituir únicamente el manifiesto de índice. 10/10 comprobaciones aprobadas; 69 candidatas conservadas, 931 abstenciones, cero rechazadas, cero pérdidas, cero cambios de respuestas anteriores, cuatro negativos abstuvieron. La cobertura de candidatas sigue 6.9% y la de categorías 54%. No hay ganancia de respuestas; actualizar el índice no basta para resolver la falta de correspondencia semántica. Certificación independiente registrada: cero. Los 599 diagnósticos acumulados son recuentos históricos, no exactitud.

La nueva fábrica V42 utiliza el índice actualizado y mantiene la base histórica V39/V41 de identidad, entorno y agenda sin sobrescribir sus informes. Las rutas de identidad y entorno aún reportan su evidencia histórica; no deben interpretarse como estado actual V42. El ejecutor nativo quedó preparado y no se ejecutó aquí. No hay entrenamiento, cambios de pesos, despliegue ni conciencia demostrada.

Reproducir: `node --test tests/nara-coverage-v42.test.mjs` y `node scripts/nara-coverage-v42-run.mjs`.

V43: revisión editorial de abstenciones, medir nuevos candidatos por caso, no alterar filtros ni entrenar con el banco de evaluación, y solicitar certificación independiente.
