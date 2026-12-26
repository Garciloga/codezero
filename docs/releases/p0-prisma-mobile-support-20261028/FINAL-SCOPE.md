# Cierre del código pendiente · 2026-10-28

Continuación desde `b3b13d3b80977e508c1ec6473d14982cdc61d3f2`. Se cierran cinco celdas de integración y tres de desarrollo que figuraban pendientes en tasks.json; se conserva el denominador de 60 tareas. No se modifica el 27% histórico general de Prisma.

## Progresión y narrativa

`minimumMetrics` es una precondición determinista del motor, comprobada antes de aceptar la decisión y antes de ofrecerla al alumno. `chapter-runtime.ts` conserva los 24 originales v1 y prepara v2 para los 23 capítulos posteriores, aplicando las puertas editoriales de evidencia. Nunca reinterpreta un historial v1 como v2.

`campaign-progress.ts` reconstruye finalizaciones desde journeys propios persistidos y con revisión consistente. Abre únicamente el siguiente capítulo publicado; una etapa requiere sus tres capítulos, sin certificado. `/api/detroid/campaign`, `/detroid/capitulos` y el inicio con `chapter` integran esa progresión. No se admite un escenario arbitrario en el POST. Starter sigue limitado a capítulo 1 desde servidor, UI y proyecciones. La paginación omite metadata restringida y completa páginas válidas tras un downgrade.

El manifiesto mantiene sólo capítulo 1 publicado. Los otros 23 están implementados como candidatos v2 pendientes de aprobación humana. Ningún plan, query o variable de entorno los publica. El primer caso conserva su presentación ES/EN/PT/FR; los casos nuevos tienen fuente ES y requieren revisión editorial y decisión de traducciones antes de publicar en otros idiomas.

## Academia

23 rúbricas propuestas cubren todos los nodos de decisión y usan etiquetas canónicas existentes. No se inventan resultados de alumnos: los criterios proceden de fuentes editoriales ficticias y siguen pendientes de revisión. El hash une el escenario v2 y el contenido exacto de la rúbrica; se comprueba en runtime y en el RPC. `scripts/build-prisma-chapter-rubrics.mjs` es una herramienta de autoría, nunca de aprobación.

La migración nueva crea un registro privado de bindings, actividades inactivas y un RPC privado que reutiliza `submit_training_practice` y los source links existentes. La escritura exige aprobación en código y base de datos, actividad activa/versionada, perfil y propietario vigentes, finalización persistida, revisión CAS e idempotencia. No hay tablas paralelas de intentos, soporte o certificaciones. El historial de evidencia conserva la versión de rúbrica tanto en entrega como en revisión humana; las entregas iniciales tienen puntuaciones cero y no conceden capacidades.

## Gestión corporativa

`/detroid/gestion` y `/api/detroid/management` añaden formularios de empresa ficticia, diseño avanzado de escenarios basado en plantilla, revisión/publicación/archivo/versionado, asignación y cierre de equipos, decisiones propias, entregables y devolución humana. Reutilizan companyLibraryService, editorialService, corporateTeamService y corporateEvaluationService, sus repositorios y SQL canónico.

El operador selecciona identificadores y consulta su revisión actual; los enlaces de asignación permiten al participante abrir su propio recurso. El facilitador obtiene sólo estado/revisión al consultar una asignación; el participante obtiene exclusivamente sus decisiones y las opciones de su turno. No se entrega el agregado privado completo al navegador. El diseño de escenarios es un formulario avanzado con grafo JSON validado; no se añade un editor visual drag-and-drop ni gestión general de altas de organizaciones/miembros, que conserva sus módulos existentes.

Las mutaciones exigen sesión, origen confiable, JSON limitado, contrato exacto, tasa, permisos por ámbito y CAS. El servidor fija actor y scope; no admite aprobación, puntuación, identidad ni grants autoafirmados. Tras respuesta perdida, el navegador conserva en memoria el mismo cuerpo/requestId para reintentar; no guarda evidencia privada en localStorage. Cambiar recurso/organización cancela lecturas y limpia el estado previo. Revocación tras una escritura produce estado desconocido, nunca una falsa confirmación de rollback.

Activación sólo en sandbox con `CODEZERO_DETROID=1`, `CODEZERO_DETROID_LABORATORY=1` y `CODEZERO_DETROID_LABORATORY_WRITE=1`, además de las guardas existentes de entorno/proyecto. Por defecto 404; no se activó ninguna variable ni función pública.

## Reconciliación actualizada

`main`: `0f99ac02f44683f386f011ec92c0a5c0e815c876`. `detroid`: `616b58be362b22cdba9400e3757fc87427ab0dbe`. La fuente 06 / Sala avanzó a `6939e3e286bb62291e7452314c95e33ed12957b1`; sus 105 archivos de delta incluyen engagement Android, office, páginas públicas y otro APK. Se inspeccionaron y se mantienen fuera de esta rama para preservar trabajo ajeno y la cuarentena de artefactos. No se fusiona #267 ni se sustituye el APK por uno no comprobado. No hay resolución automática de esas diferencias ajenas al lote P0.

## Límites de la entrega

100% de las 60 tareas de implementación/preparación definidas no equivale a publicación, certificación, pruebas en dispositivo ni seguridad multiempresa formalmente validada. QA/E2E, PostgreSQL remoto/Auth real, revisión DBA, aprobación editorial/rúbricas, APK release firmado y tiendas siguen pendientes externos. Ninguna migración fue aplicada remotamente. Evidencia de ejecución y SHA exacto: `scope-validation.json` y `evidence/scope-*` del cierre documental.
