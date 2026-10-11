# Idiomas · calidad editorial · Borrador 11 octubre 2026

[Centro de Idiomas con matriz, checklist y plantilla de hallazgos en Notion](https://app.notion.com/p/3f652732bf9481858c29c1d598a6dc36).

Español es la base; EN/PT/FR permanecen BETA. El selector y reporte de errores por lección ya existen en SUG-33, sin duplicar funciones. El módulo de idiomas profesionales por puesto sigue en borrador separado.

lib/localization-review-draft.mjs es una política **no integrada**: compara SHA-256 de contenido y traducción, exige revisor lingüístico distinto del autor, fecha, equivalencia semántica y pedagógica, accesibilidad, integridad de preguntas y cero bloqueantes. Devuelve beta o verified_draft, no «publicado». draftTranslationCoverage requiere manifiesto no vacío, sin duplicados y con todas sus revisiones presentes.

Falta generar el inventario real versionado por clave y locale, agregar guardado/autorización para revisiones en editor privado, obtener revisores nativos, ejecutar validación de usuarios y accesibilidad en navegadores/dispositivos, y verificar el deployment antes de quitar cualquier beta. Sin cambios en cuotas, Stripe, progreso ni certificados.
