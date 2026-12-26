# Nara V25 — memoria contextual serializable offline

Conserva exclusivamente hipótesis booleanas de 14 variables operativas, asociadas a un identificador sintético de sesión. Permite guardar, serializar, restaurar, caducar, corregir y eliminar entradas. Por defecto caducan en 30 minutos (configurable entre 1 segundo y 24 horas); la lectura no renueva su vigencia. Una contradicción exige actualización explícita; las consultas no escriben memoria. El adaptador V24 conserva las etiquetas de origen de las hipótesis, sin tratarlas como hechos verificados. No guarda mensajes libres, credenciales ni datos identificativos.

La serialización no constituye almacenamiento persistente desplegado. El ámbito es proporcionado por el llamador, no autentica usuarios ni sustituye RLS o separación de tenants. Las revisiones detectan versiones antiguas respecto del snapshot suministrado; una futura capa de almacenamiento debe implementar CAS atómico, autenticación, integridad y eliminación efectiva. Las hipótesis son datos no confiables y no habilitan permisos.

24/24 comprobaciones ejecutadas en JS con sesiones sintéticas y un fixture del contrato V24. El runner integra el núcleo V24 real, pero no se ejecutó en Node; siguen pendientes el banco completo V24, CI y producción. No se entrenó un modelo ni se midió conciencia.

Reproducir: `node --test tests/nara-context-v25.test.mjs` y `node scripts/nara-context-v25-run.mjs`.
