# Evidencia y validaciones pendientes

QA/E2E no son requisito obligatorio para preparar Sala de abordaje. La ausencia de pruebas no se convierte en fallo de desarrollo ni en certificación.

Ver validation.json y logs asociados cuando estén registrados. Sólo las ejecuciones sobre este checkout corresponden a este lote; números históricos de PR 262/272/274/276 no se suman.

Ejecuciones locales realizadas: TypeScript, build Next.js, tests Node, SQL del laboratorio PGlite y SQL snapshot de soporte; inspección binaria de APK. Los resultados exactos y la identidad del árbol se registran al cerrar CHECKPOINT.

Primera batería conjunta encontró fallos de fixture SQL histórica, mocks de página desactualizados y exec Git restringido. Se restauró la fixture DBA, se actualizaron los mocks sin retirar los controles de acceso y se ejecutaron pruebas con permisos de proceso disponibles. No se presentan aquellas ejecuciones fallidas como PASS.

No realizadas: JWT/Auth/RLS con Supabase real, transacciones/revocación con conexiones PostgreSQL independientes, E2E navegador, dispositivos Android físicos, firma/certificado del APK final, Xcode/iOS, tiendas, recuperación de CI ni certificación formal. La inspección del APK no verifica firma.

Código pendiente (no confundir con QA): progresión y publicación de los otros capítulos, gates narrativos finales versionados, mapeos académicos adicionales y gestión corporativa HTTP/UI completa. Ver tasks.json. Mientras existan, el PR es candidato parcial de desarrollo y no acredita cumplimiento integral del prompt.

Resultados de cierre: 1868/1868 tests Node PASS, 37 checks SQL lab PASS, TypeScript PASS y build PASS (224 páginas). Fuente fijada y logs: validation.json/evidence. La evaluación de Sala sigue pendiente por código restante, no por esas validaciones externas.

## Actualización de la continuación

Actualización de pendientes de código: la academia/evolución personal y los launchers nativos quedaron conectados en esta continuación. Siguen pendientes progresión transversal/gates versionados, rúbricas adicionales y gestión corporativa HTTP/UI. Validación nativa real (Gradle/Xcode/dispositivos), remota y E2E permanece NOT RUN; no impide desarrollo ni suma certificación.

## Cierre de código de la continuación

Referencia actual: FINAL-SCOPE.md, CHECKPOINT.md y scope-validation.json. Se conservan los estados externos pendientes (aprobaciones, dispositivos, certificación y publicación) separados del porcentaje de implementación. No se activaron funciones públicas, pagos ni artefactos nuevos.

## Evidencia del cierre de código

`scope-validation.json` fija el SHA de código y los logs verificables: 1.955 tests Node PASS, 37 comprobaciones locales SQL PASS, TypeScript PASS y build con 224 páginas PASS (árboles de entrada equivalentes registrados). El chequeo de Sala permite revisión del candidato y conserva productionApproved=false. No se ejecutó QA/E2E de navegador, compilación nativa, dispositivo físico, instalación remota ni certificación. Los resultados anteriores permanecen históricos.
