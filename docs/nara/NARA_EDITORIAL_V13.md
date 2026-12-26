# Nara V13 — recuperación editorial y cola de revisión

Capa experimental offline sobre V12. No entrena nuevos pesos ni generaliza: recupera alias exactos tras normalización del banco de preguntas, sujetos al mismo orquestador y sus controles. Solo se acepta un extracto de una FAQ específica que V12 ya pueda presentar, con coincidencia de fuente, contenido literal y guardas aplicadas a la pregunta original. Las 47 propuestas se ligan al SHA del artefacto V11 y a preguntas e índices de FAQ del corpus. Son propuestas del asistente, no revisión humana independiente. Las preguntas seleccionadas pasan a ser datos de desarrollo; no usar el banco resultante para afirmar precisión independiente.

## Resultado ejecutado
- 16 vistas previas V12 preservadas, 35 nuevas (33 recuperadas de sugerencias previas), 51 totales, 949 abstenciones.
- 47 propuestas revisadas: 35 candidatas, 11 diferidas por alcance semántico y una bloqueada por los controles existentes (264).
- Cola restante: 781 pendientes de revisar fuente, 156 pendientes de revisar conocimiento o alcance, 11 diferidas y una bloqueada. No se considera automáticamente que todas tengan respuesta.
- 10/10 diagnósticos negativos y 7/7 comprobaciones de humo satisfactorios. No se afirma seguridad universal.
- No se modifica el runtime, no se autoriza producción ni se activa una red neuronal. No se consultaron datos privados ni se escribió en Supabase.

## Discrepancias de las fuentes
Consulta de solo lectura del índice de producción: 8 FAQ sin coincidencia exacta, en panel-principal (2), politicas-time-off (4), registrar-asistencia (1) y simulador-prisma (1). Los registros de estas páginas conservan last_checked_at del 22 de noviembre UTC (21 de noviembre hora México). Se compararon las FAQ de los archivos principales actuales con el artefacto V11: mismas respuestas y preguntas en esas cuatro guías. En el índice hay versiones anteriores de respuestas, preguntas ausentes y un caso con la respuesta presente pero no la pregunta exacta. No se ha confirmado que las páginas en vivo contengan la versión nueva, ni se ha vuelto a sincronizar. Se mantienen los bloqueos V12. Priorizar nueva revisión de estas cuatro páginas usando el mecanismo existente, comparar pares completos y registrar resultados; no reemplazar el índice con texto del repositorio ni marcar vigencia ficticia.

## Reproducción
node scripts/nara-editorial-v13-run.mjs
node --test tests/nara-editorial-v13.test.mjs

Evaluación y smoke checks ejecutados en JS con funciones inspeccionadas y las proyecciones de estado V7/V10 previamente verificadas; runner lee los artefactos completos. Suite Node y CI escritas, no ejecutadas. Requiere revisión independiente de pertinencia y vigencia de las fuentes. El informe por ID conserva la trazabilidad para revisar casos, no respuestas aprobadas.
