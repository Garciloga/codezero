# Nara V16 — aprendizaje especializado (offline)
18 propuestas editoriales para seis categorías que no tenían vistas previas V13. Cada propuesta referencia una FAQ del corpus V11 y un índice presente en la comparación histórica V12. No se afirma pertinencia certificada ni actualización viva. El runner incorpora los alias a V13 y vuelve a evaluar todo el banco, verifica conservación del baseline, abstención en los negativos y ausencia de acciones o aprobación. No se cambian pesos, runtime ni datos de producción. Los casos seleccionados son desarrollo, no evaluación independiente.
Estado: propuestas, módulo, runner y test preparados. Evaluación integral pendiente: el entorno de ejecución alcanzó su límite de llamadas; no reportar incremento de cobertura hasta ejecutar y comprobar el resultado. Baseline V13: 51/1000 (5.1%); 21/50 categorías (42%); snapshot 384/392 (97.96%); 0 certificaciones independientes. Ejecutar:
`node --test tests/nara-specialist-v16.test.mjs`
`node scripts/nara-specialist-v16-run.mjs`
La aut supervisión funcional no demuestra conciencia subjetiva; no existe un porcentaje científico de conciencia.
