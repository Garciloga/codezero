# Guía en espera: Screening Background (audiencia `administrador`)

**No publicar todavía.** `/screening` responde 404 mientras `GARCILOGA_SCREENING_BACKGROUND` no sea `1`, y el módulo `screening_background` está inactivo. Al activarlo: pasar a `lib/usage-guides/admin.ts` (slug `screening-background`), mover `screening` a `guided` y agregar las preguntas al banco. Texto tomado de `app/screening/`.

- **¿Cómo inicio la verificación de una persona candidata?** En Screening Background, en «Nuevo caso», escribe nombre, correo y puesto y pulsa «Crear caso». Copia el enlace privado que aparece (solo se muestra esa vez y vence en 14 días) y envíalo por un canal seguro. Garciloga no lo envía automáticamente.
- **¿Puedo revisar documentos antes de que la persona autorice?** No. Hasta que la persona pulse «Autorizar» en su enlace, el caso queda en «Esperando consentimiento» y no se pueden actualizar controles.
- **¿Cómo marco un control como verificado?** En el caso, pulsa «Actualizar» en el control, elige el estado «Verificado», la fuente y escribe un resumen de al menos 10 caracteres, sin copiar datos completos de documentos.
- **¿Qué pasa si la persona retira su consentimiento?** El caso se cancela, se borran los resúmenes de evidencia y el historial conserva solo los eventos.
- **¿Garciloga consulta el IMSS, la CURP o antecedentes por mí?** No. Se revisa solo lo que la persona candidata aporta o consulta por su cuenta; cada control lo valida una persona de tu equipo.
- **¿Quién puede usar Screening?** Administradores de la empresa con licencia de operador de Screening. La licencia es por operador, no por persona candidata.

Preguntas reales: «¿Cómo verifico los antecedentes de un candidato?», «¿Garciloga consulta el IMSS del candidato?», «¿Qué pasa si el candidato retira su consentimiento?».
