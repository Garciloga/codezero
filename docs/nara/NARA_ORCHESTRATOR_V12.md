# Nara V12 — orquestador offline y comparación con el índice de producción

Integración experimental de V8 (candidatos de fuentes internos), V9 (planificación de fuentes) y V11 (composición documental), reutilizando filtros de seguridad actuales. V7 no tiene umbral aprobado y V10 fue rechazado por regresiones, por lo que ambos quedan expresamente fuera del recorrido de respuesta. No se modifica runtime, UI, flags, bases de datos ni cron.

## Comparación con el índice
Consulta de solo lectura con Supabase de producción, 28 nov 2026 hora México: 111 páginas indexadas, 78 guías; 111 páginas con revisión dentro de 30 días. 384/392 pares FAQ exactos y adyacentes tras normalizar espacios en el índice, 74/78 guías con todas sus FAQ coincidentes. Las 8 FAQ no coincidentes quedan bloqueadas en las vistas previas: panel-principal (2), politicas-time-off (4), registrar-asistencia (1), simulador-prisma (1). No implica que estén ausentes del sitio. Snapshot ligado al SHA del artefacto V11. No es rastreo HTTP independiente, ni certificación de vigencia semántica. Cada salida conserva requiresLiveSourceCheck y productionApproved=false. Las sugerencias internas no son respuestas, no se promueven por semejanza y no deben mostrarse como respuestas de clientes.

## Resultados
Banco de 1000 preguntas: 16 vistas previas (14 de una fuente, 2 de múltiples fuentes), 984 abstenciones (827 con sugerencias internas). Cobertura de vistas previas 1.6%, no exactitud de respuesta. Regresión de guías: 110/220 incluyen fuente esperada en vista previa, 205/220 incluyen fuente esperada en vista previa o sugerencias internas. Composición: 20/22 diagnósticos. Contexto: 8/12 vista previa o sugerencia esperada; 0 vistas previas. Negativos: 6/6 se abstienen de responder, uno produce sugerencias internas irrelevantes. Los casos históricos y sintéticos se reutilizan, no son prueba independiente. Reporte por ID y categorías en orchestrator-v12-evaluation.json. Las preguntas no se almacenan allí, salvo diagnósticos sintéticos conocidos. Siete comprobaciones de humo pasaron.

## Reproducción y límites
node scripts/nara-orchestrator-v12-run.mjs
node --test tests/nara-orchestrator-v12.test.mjs

Evaluación y comprobaciones ejecutadas en JS con las funciones inspeccionadas; en la reproducción del reporte, se utilizaron las proyecciones de estado previamente verificadas de V7 y V10. El runner lee ambos artefactos completos. El conjunto de pruebas Node está escrito, pero no se ejecutó como suite Node ni CI. No se realizó revisión humana independiente. Integración a runtime y autorización de fuentes en vivo requieren revisión separada; el snapshot histórico no autoriza producción.
