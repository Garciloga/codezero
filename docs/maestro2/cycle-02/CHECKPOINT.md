# Prompt Maestro 2 · checkpoint ciclo 02

Fecha de reporte: 23 octubre 2026 (America/Mexico_City). Repositorio Garciloga/codezero.

- PR: [#228](https://github.com/Garciloga/codezero/pull/228), DRAFT.
- Rama: feat/maestro2-academy-validation. Base main: 5d32b5ff7db984462839063bf32b60b30e4a2384.
- Último commit funcional: fdccf79a7f1df8c79721d14b9750293092051249.
- PR anterior #227 continúa abierto DRAFT, head verificado 0d6636d4. No se mezcló su código iOS con el incremento académico. Los criterios y pesos originales quedan en ese SHA; estas observaciones no alteran el denominador.
- Entorno sufrió desconexión temporal; GitHub accesible por conector. Checkout recuperado. Fetch inicial interrumpido: se usó origin/main 5d32b5ff, también observado como base de #227/#228 por el conector. Antes de integrar hay que volver a contrastar main.

## Implementado

modulesFromForm rechaza duraciones ambiguas, campos sin pareja, preámbulos que antes descartaba y exceso de módulos/lecciones. moduleToForm escapa encabezados del cuerpo; el parser los restaura. Los títulos con barras verticales se conservan y los saltos Windows se normalizan. Ambos endpoints existentes pasan null al validador y rechazan contenido inválido antes de persistir. Sin cambios de API, SQL, permisos o flags.

## Pruebas

- node tests/course-editorial.test.mjs: 8/8 PASS.
- node tests/playbooks-and-league.test.mjs: 6/6 PASS.
- node tests/published-courses.test.mjs: 4/4 PASS.
- npm run typecheck: PASS.
- npm test: 1135/1135 PASS, evidence/tests.txt. Baseline main 1132 + 3 pruebas nuevas; las 7 iOS de #227 no están en esta rama.
- npm run build restringido: FAIL al interpretar TypeScript --showConfig; evidence/build-restricted-failed.txt. No se asigna causa definitiva.
- Repetición build con red habilitada: PASS, evidence/build-network-enabled.txt.
- git diff --check: PASS antes del commit funcional.
- E2E autenticado, SQL dedicado, iOS/Xcode y carga: NO EJECUTADOS en este ciclo.

## Progreso

Reporte de 42 filas: REPORT.md. Registros incompletos de las 42 áreas: INCOMPLETE.md. Hallazgos de los ocho requisitos del Builder: academy-findings.json. M2-05 en desarrollo; M2-03 bloqueada por Mac; 40 áreas pendientes de evaluación integral. Cero módulos integrales certificados o listos para despliegue en estos ciclos. Desarrollo/QA/preparación/restante y global permanecen N/D por falta de aceptación integral: no convertir presencia de código en aprobación.

## Siguiente acción exacta

1. Recuperar este checkpoint (más reciente que ciclo 01), contrastar #228/#227 con main y conservar trabajo de ambas ramas.
2. Completar aceptación autenticada de #228: editar curso y playbook con título «Pregunta | respuesta», cuerpo con «##» escapado, duración válida y luego inválida; comprobar contenido almacenado sin pérdida y que inválido no modifica versión/historial.
3. Desarrollo independiente siguiente: prerrequisitos versionados de Academy Builder. Leer lib/course-editorial.ts, lib/published-courses-server.ts, supabase/migrations/20261024110000_course_editorial.sql y migraciones posteriores de publicación. Definir aceptación para ciclos, curso inaccesible/ajeno, bloqueo antes de completar prerrequisito y desbloqueo por progreso válido. Reutilizar progreso y permisos existentes antes de crear esquema; probar en base descartable, sin aplicar a producción.
4. Adjuntos privados y programas siguen abiertos. No asumir que texto audience valida prerrequisitos ni que competencias de asignación son competencias curriculares.

Sin merge/despliegue ni activación productiva. No se contrataron servicios. Autorización humana pendiente solo para distribución Apple, proveedores/PAC, gastos y futuras activaciones según alcance. No hay ejecución en segundo plano.
