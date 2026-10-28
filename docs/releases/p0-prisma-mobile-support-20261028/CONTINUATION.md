# Continuación P0 · academia y preparación nativa

Partida: a9d360a9e09d06aca757813246264c65a20964b1, PR DRAFT #280, rama integration/p0-prisma-mobile-support-20261028. La relectura confirmó detroid en 616b58be362b22cdba9400e3757fc87427ab0dbe; Frente 06 avanzó a 829e9389 sólo en dos documentos del piloto. Se preservó ese avance mediante merge documental, sin copiar configuración ni modificar despliegues.

## Desarrollo entregado

- Academia personal D/E conectada al catálogo activo de learning_activity_catalog y las fuentes publicadas del mismo motor de formación. Sólo se incluyen versiones/metadatos compatibles; Starter conserva acceso a prácticas comunes. No se infiere publicación por el plan.
- Historial completo paginado de metadatos de learning_practice_submissions, unido a evidencia canónica por submission_id. No se consultan borradores ni self_scores. Self review no se trata como revisión humana; no se inventan eventos de inicio o permisos de corrección que el sistema no registre.
- Seis meses de evolución con el motor competencyEvolution existente, fortalezas sólo con evidencia suficiente y brechas sólo cuando el lector canónico puede sostenerlas. Falta de datos no equivale a fallo.
- /api/detroid/academy y /detroid/academia, con navegación desde experiencia. Bandera opt-in sandbox CODEZERO_DETROID_ACADEMY=1 más Detroid y role training; todos los flags quedan sin activar. DTO por allowlist sin identidad, respuestas, notas privadas ni IDs de evidencia. GET rechaza contexto/identidad del cliente y limita frecuencia por usuario verificado.
- Empleados con rol learner o puesto asignado no reciben recomendaciones genéricas que el escritor existente rechazaría: conservan /positions. La vista personal no incorpora evidencias de su empresa ni de otras personas. Se vuelve a comprobar la asignación y la identidad/plan/rol tras las lecturas.
- Launchers Prisma en widgets existentes Android/iOS: sólo ruta fija /detroid/experiencia y acceso web autenticado. Android preview debug opt-in; release explícitamente false. Swift requiere DEBUG y PRISMA_WIDGET_PREVIEW en ambos targets; flag ausente por defecto. URI exacta y apertura en frío protegidas por el origen existente. No se amplía el token del widget, ni se leen nuevas métricas privadas desde él.

## Límites y código pendiente

No se construyó un motor adaptativo corporativo nuevo: la formación organizacional continúa por el puesto asignado. No se agregaron planes personales persistentes, cursos automáticamente inscritos, correcciones de entregas sin permiso ni certificados automáticos.

Siguen pendientes progresión transversal/gates versionados entre capítulos, rúbricas/mapeos adicionales y gestión corporativa HTTP/UI. Son pendientes de código. El candidato continúa parcial.

No hay migración nueva en esta continuación, aplicación SQL remota, cambios de producción, pagos, APK construido o publicación. La cuarentena del APK debug permanece intacta.

## Validación

60 tests focales PASS y TypeScript/build web PASS antes de fijar el commit. La batería integrada y el build sobre el SHA de código se registran en continuation-validation.json y evidence/continuation-*; no atribuir la evidencia histórica de 660818ec a este código.

Los tests móviles son contratos de fuente, más sintaxis de XML. NO se ejecutaron Gradle/Kotlin, Swift/Xcode, dispositivos físicos, firma, E2E o Auth/RLS remoto. No hay certificación nativa ni habilitación pública.

## Instalación y rollback

API/UI: en sandbox aislado con las migraciones existentes instaladas, establecer explícitamente CODEZERO_DETROID_ACADEMY=1 además de los flags existentes de Prisma/formación. Reversión: retirar ese flag; los datos no cambian.

Android: preview sólo con build debug y -PprismaWidgetPreview=true, URL sandbox autorizada y token privado ya optado. No distribuir ese build. Release siempre conserva el launcher Prisma desactivado.

iOS: previsualización local mediante compilación DEBUG y PRISMA_WIDGET_PREVIEW en app y extensión, tras configurar un origen aislado autorizado por el responsable de la base iOS. El código de este lote no cambia el dominio de WebOrigin ni activa esos flags. Retirarlos revierte el launcher sin borrar datos.

## Evidencia fijada

SHA de código: `e769dfebd1be1bc971d97ef3854842a14d73c5c9`. 1923/1923 pruebas Node PASS, 0 fallos/omisiones; build Next.js PASS, TypeScript PASS y 224 páginas generadas. Sintaxis de 21 recursos XML PASS; no es compilación de recursos Android. `p0:boarding` termina con exit 2 por código/integración/contratos restantes. Logs y hashes en continuation-validation.json. El cierre documental posterior conserva los mismos árboles de ejecución.
