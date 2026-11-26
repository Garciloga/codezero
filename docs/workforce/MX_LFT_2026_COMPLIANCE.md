# Garciloga | Registro electrónico de asistencia y transición laboral MX (2026–2030)

## Marco normativo de implementación
Fuente primaria: [DOF, 1 de mayo de 2026, decreto LFT](https://dof.gob.mx/nota_detalle_popup.php?codigo=5786537).
- Art. 132, fracción XXXIV: registrar electrónicamente inicio y fin de jornada y suministrar información cuando la autoridad la requiera.
- Art. 132: valor probatorio reforzado condicionado a acreditar acuerdo entre empleador y trabajador.
- Art. 59/transitorio segundo: 48, 46, 44, 42, 40 horas semanales máximas ordinarias en 2026–2030.
- Art. 66/transitorio cuarto: 9, 9, 10, 11, 12 horas extra semanales (tramo de prima doble) en 2026–2030; reglas diarias del artículo 66 en vigor desde la reforma.
- Disposiciones generales de STPS vinculadas al artículo 132 XXXIV: eficacia desde 2027. **Pendiente integrar los detalles que publique STPS.**

## Conservación y privacidad

El artículo 804, fracción III, incluye los controles de asistencia que se lleven en el centro de trabajo. El párrafo final dispone conservar los documentos de las fracciones II, III y IV durante el último año y un año después de que termine la relación laboral. La política operativa debe confirmar su alcance y contemplar contratos, sector, litigios y otros supuestos aplicables antes de eliminar evidencia. [LFT, texto vigente](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf#page=340).

La geolocalización vinculada a una persona requiere definir y revisar finalidades, aviso, proporcionalidad, accesos, seguridad y conservación conforme al tratamiento real. Las descargas individuales excluyen coordenadas. La revisión de la asesoría laboral y de privacidad debe quedar registrada por jurisdicción. [LFPDPPP](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf) · [STPS](https://www.gob.mx/stps/documentos/reduccion-de-la-jornada-laboral-a-40-horas-preguntas-frecuentes).

## Rutas y funciones
- \`/asistencia/cumplimiento?empresa=<org>\`: panel de lectura para empleados y administradores con políticas, avisos y aceptación voluntaria explícita.
- Administrador publica nueva versión del aviso; aceptaciones de versiones previas **no se heredan**.
- El empleado vinculado acepta exclusivamente el aviso vigente para su propia empresa. El administrador no puede aceptar por el empleado.
- Administrador exporta máximo 93 días por solicitud: CSV de marcas originales, hora registrada y recibida, fuente, estado, correcciones, tarjetas calculadas, auditoría y estado del aviso **a la fecha del periodo**; excluye GPS, IP y biometría.
- PDF resumen identifica la organización, el periodo y el SHA-256 del CSV. El **detalle** debe consultarse en el CSV.
- Exportaciones almacenadas en \`tt_mx_inspection_exports\`, de solo adición. Recuperación verifica SHA-256 de ambos archivos.
- Indicadores preventivos de las últimas cinco semanas: excesos sobre jornada ordinaria, tarjetas que requieren revisión, correcciones pendientes y empleados sin aceptación.
- \`lib/time-tracking/mx-compliance.ts\`: límites por fecha local con tramos independientes y protección de políticas no mexicanas.
- El motor y el contexto del empleado aplican reglas efectivas tanto en cálculos como en estados y verificaciones.

## Seguridad / límites
- \`ttActor\` autoriza por empresa y rol en cada acción. Publicación, exportación y recuperación: owner/admin. Aceptación: persona empleada vinculada a su propia sesión autenticada.
- RLS con políticas de lectura específicas y sin INSERT/UPDATE/DELETE para clientes autenticados.
- Migraciones: \`20261110100000_mx_attendance_compliance.sql\`, \`20261110100500_mx_attendance_truncate_guards.sql\`.
- Los avisos, acuses y expedientes no permiten UPDATE/DELETE/TRUNCATE, aun por operaciones ordinarias del backend. La protección de la base no sustituye respaldos o custodia de evidencias.
- Exportaciones limitadas a 20,000 filas y 8 MB; si exceden se rechazan sin truncamiento silencioso. Deben dividirse por periodo.
- Se requiere revisión laboral de la redacción del acuerdo, tratamiento de datos, políticas por convenio/sector y un procedimiento validado de inspección.
- El registro no garantiza cumplimiento integral, no se presenta como certificación STPS y **no implementa nómina**.

## Evidencia de verificación (no equivale a E2E)
- La consulta de catálogo del 26-11-2026 encontró objetos de cumplimiento tanto en QA como en producción. El historial de migraciones consultado no basta para validar la trazabilidad del despliegue.
- Verificado allí: RLS activo, políticas de lectura y triggers de UPDATE/DELETE/TRUNCATE en las tres tablas.
- Suite añadida a \`npm run test:time-tracking\`: \`tests/mx-attendance-compliance.test.mjs\`.
- Pendientes antes de afirmar operación comercial: \`npm run typecheck\`, \`npm run test:time-tracking\`, prueba autenticada con distintos roles y empresas, exportación y lectura/reproducción de CSV/PDF reales, aceptación con una cuenta empleado y recuperación tras incidencia.
- Pruebas E2E no bloquean otros despliegues de Garciloga; **sí impiden afirmar certificación legal sin evidencia suficiente**.
