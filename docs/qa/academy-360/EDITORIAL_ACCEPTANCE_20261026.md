# Aprobación editorial y validación técnica · 26 octubre 2026

## Aprobación del propietario
Mensaje explícito: «Validación integral y revisión editorial correcta y aprobada».

Se registró la aprobación editorial de las **19 versiones / 351 unidades actuales** en QA y producción mediante `approve_draft_course_version`. Cada versión y hash se comprobó y bloqueó antes de actualizar; cualquier cambio de contenido abortaba la transacción completa. `academic_review=approved_by_owner`, nota de origen y fecha quedaron persistidos. La fixture anterior de QA no se modificó.

La aprobación corresponde al contenido existente. No crea las traducciones faltantes de 12 cursos / 246 unidades ni acredita una revisión por hablantes nativos sin evidencia adicional. La aceptación expresada por el propietario queda registrada separadamente de los resultados de pruebas ejecutadas por el agente.

## Comprobaciones ejecutadas
- **49 comprobaciones locales de base de pruebas**: importación, práctica, instalación de la migración, asignación, actividad académica y desarrollo de personas. Los seis scripts finalizaron correctamente.
- **34 casos de navegador**, cero fallos, sobre la aplicación real con backend sintético; escritorio y emulación Android. No son E2E de GoTrue/Storage reales del despliegue.
- **15 comprobaciones SQL en PostgreSQL real de QA**: asignación por manager, bloqueo sin publicación, publicación permitida tras aprobación dentro de la transacción, prerrequisitos, rechazo de entrega ajena, cinco prácticas, prohibición de autoevaluación y revisión entre empresas, devolución por error crítico, nueva entrega y aprobación independiente, desbloqueo de unidad siguiente, lectura de 15 unidades asignadas, claves privadas, RPC de cliente denegada y aislamiento de lecturas.
- El ensayo real usa roles PostgreSQL y claims locales de una fixture sintética, no sesiones GoTrue. Se encuentra en `scripts/qa/draft-course-editorial-acceptance.sql`; requiere la versión indicada aprobada y sin publicar. No ejecutarlo sin revisar sus precondiciones.
- El ensayo terminó con **ROLLBACK**. Comprobación independiente: usuarios QA 7, cero usuarios/organizaciones de fixture, cero nuevas versiones publicadas.
- Auditoría técnica de Academia: 393 fuentes / 1.179 valores, sin problemas. Calidad de localización aprobada. El indicador de evidencia editorial nativa permanece false.
- Salud productiva posterior: HTTP 200, `ok:true, database:true`.

La primera preparación de la fixture omitía display_name; se completó. La prueba de borrador se trasladó de QBR, que ya tenía una versión QA publicada, a ai_at_work, sin versiones publicadas. Se incorporó la llamada normal a rebuild_organization_access y la unión correcta de revisiones con asignaciones. Estos cambios solo afectan al arnés: no se alteraron permisos ni lógica del producto para hacer pasar pruebas. Todas las transacciones fallidas se revirtieron.

## Estado de salida
**Editorial aprobada; validación integral técnica todavía pendiente.** Los 19 cursos permanecen aprobados y sin publicar en ambos entornos; Academia y eco.daily siguen apagados. No se modificaron finanzas, correo ni iOS.

Falta acreditar E2E real de la aplicación desplegada con sus roles, datos y archivos, además de corregir la credencial administrativa del preview QA. También continúan la recuperación integral Auth/Storage y la aceptación Android física. No se presenta la aprobación humana como si esos ensayos ya hubieran ocurrido.

Este documento actualiza el pendiente editorial de RECONCILIATION_20261026; conserva sus límites de activación, traducciones y recuperación.
