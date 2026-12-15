# Nara 0.3 · Knowledge Intake

Estado: desarrollo. **No aprende en producción ni publica respuestas automáticamente.**

Se añadió una ruta de trabajo offline para convertir cambios verificados de documentación de Garciloga en **propuestas**: metadatos de evidencia (ruta y SHA), digest inmutable, fecha, categoría y palabras clave. Los datos sensibles/contactos y fuentes sin evidencia se rechazan de forma preventiva; la detección es heurística, no anonimización garantizada.

La firma de revisión editorial solo registra la intención de revisión; no autentica a nadie y no habilita el artículo en `/help`. Para publicar, una persona debe revisar el contenido, contrastarlo con el producto real, actualizar el catálogo de conocimiento verificado, probarlo y fusionar una PR de forma independiente.

No leer tickets reales, bases de datos de producción ni documentos de clientes. No generar supuestas condiciones comerciales, capacidades o fechas de respuesta.

**Validación pendiente:** `node --test tests/nara-learning-knowledge.test.mjs`, `npm run typecheck`, revisión de falsas alarmas, QA editorial, build. Sin costos extra, SQL ni proveedor IA.
