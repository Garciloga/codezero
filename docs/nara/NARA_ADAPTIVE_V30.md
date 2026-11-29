# Nara V30 — revisión adaptativa de errores offline

Agrupa las inconsistencias reparables detectadas por V29 en casos diagnósticos identificados; prioriza por cantidad de IDs distintos. Las categorías son hipótesis de trabajo, no causas raíz confirmadas. Separa casos consistentes, no resueltos y violaciones de límites; las últimas se ponen en cuarentena. Los resultados no incluyen el contenido de las solicitudes. No regenera ni entrena automáticamente.

Evalúa propuestas mediante el control V20 sobre resultados comparativos suministrados. Rechaza solapamiento declarado de IDs de diagnóstico, entrenamiento, holdout y negativos, regresiones individuales, resultados incorrectos, violaciones de límites y ausencia de mejora. El resultado favorable solo significa candidato para revisión independiente. La separación de IDs no acredita independencia semántica, integridad de datos ni aislamiento real; las etiquetas de prueba son sintéticas. El informe de propuestas es un artefacto local confiable, no una credencial ni prueba criptográfica.

25/25 comprobaciones ejecutadas en JS con funciones reales V20–V23 y V27–V29 y artefactos históricos. No hubo entrenamiento, modificación de pesos, nuevos conocimientos certificados, acciones, acceso privado ni despliegue. La suite Node, verificación de fuentes vigentes, banco completo V24 e integración productiva permanecen pendientes.

Reproducir: `node --test tests/nara-adaptive-review-v30.test.mjs` y `node scripts/nara-adaptive-review-v30-run.mjs`.
