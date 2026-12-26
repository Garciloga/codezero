# Corrección del auditor de traducciones · 2026-10-28

Base de Zona: `21c7352529a437cd63371b9f0e2998c404e99c91`. Corrige el fallo de localización registrado al fusionar #280 en #267. No publica contenido ni activa funciones.

## Cambios reales

- 216 entradas nuevas traducidas a inglés, portugués y francés: gestión corporativa, Starter, capítulos, soporte, descuentos y vista previa de facturación. Se actualiza el inventario complete-source junto con los tres diccionarios.
- Las pantallas traducen su propio render, incluidos mensajes de error y confirmación; se preservan nombres privados, texto de evidencias, valores e identificadores enviados por formularios. Fechas/importes usan el idioma seleccionado. Las páginas nuevas localizan también sus metadatos.
- Catálogo de sección Prisma para /detroid y /p0, generado desde sus dependencias y cargado mediante el mecanismo existente. Las narrativas y rúbricas completas no se copian al catálogo de cliente ni al catálogo público.
- El auditor valida los 23 paquetes narrativos EN/PT/FR ya existentes por escenario, versión, nodo, opción y placeholders. Comprueba faltantes, extras, textos vacíos e identidad de idioma. Usa lectura AST de constantes y spreads locales; no evalúa código del repositorio. Un texto nuevo fuera de la cobertura validada continúa produciendo error.
- Se evita exigir que el texto ya traducido a un idioma se vuelva a traducir como si fuera fuente española. Esta es cobertura estructural de paquetes borrador, no aprobación lingüística ni publicación de capítulos.
- Las propuestas de rúbricas salen efectivamente del grafo de imports de la aplicación. El registro runtime de rúbricas aprobadas permanece vacío para capítulos nuevos; sólo se admiten snapshots revisados en ese registro, manifiesto de publicación y bindings activos/aprobados en SQL. El escritor académico rechaza un capítulo no publicado antes de invocar cualquier RPC, sin recurrir al del primer capítulo.
- El auditor registra por separado las propuestas de rúbricas y rutas profesionales que no son alcanzables desde la aplicación. Si vuelven a importarse desde runtime, dejan de clasificarse como inéditas. La comprobación de capítulos alcanzables y el criterio cero faltantes activos se conservan.

## Lo que no representa el resultado

El PASS del auditor significa cero faltantes de traducción activos y estructura completa de los paquetes declarados; no significa que las propuestas editoriales hayan sido aprobadas por un lingüista. Los textos editoriales no publicados continúan reportándose como pendientes, no como aprobados. No se añadieron excepciones al archivo localization-audit-exceptions.json, no se convirtió el fallo anterior en PASS ni se relajó el test de cero faltantes/warnings.

Las traducciones de cursos ZA-01, recuperación externa ZA-03, aprobación de capítulos/rúbricas, QA autenticada, seguridad formal, dispositivos y publicación APK/tiendas mantienen sus estados propios. Tampoco se modifica el porcentaje histórico general de Prisma.

## Evidencia y rollback

La evidencia del código final se registra en ZONA_PRISMA_LOCALIZATION_VALIDATION_20261028.json, con SHA y hashes de logs. Los resultados del merge anterior se conservan como historia, sin atribuirlos a este cambio.

Rollback: revertir el commit de código de esta corrección mediante revisión. Regenerar localization-sections.mjs y ejecutar el auditor; al revertir reaparecería el fallo anterior. No hay SQL remoto ni migración que deshacer. No activar propuestas de rúbricas para compensar una reversión del registro runtime.

## Resultado final

- Auditor: PASS; 15.992 ocurrencias examinadas, cero faltantes activos, cero warnings.
- Batería completa: 3.696 PASS, cero FAIL y cero SKIP sobre el SHA de código 7c03d0eb.
- Pruebas específicas del harness independiente de artefactos generados: 6 PASS sobre 3a66889d; sólo difiere el archivo de tests, con todos los árboles runtime idénticos.
- TypeScript y build: PASS; 224 páginas generadas, SHA de código 7c03d0eb.
- 23 paquetes narrativos / 69 variantes de idioma con estructura completa; aprobación humana pendiente.
- Se mantienen 5.970 ocurrencias editoriales inéditas pendientes, fuera del grafo de la aplicación. No se presentan como traducciones terminadas.

Los logs completos y sus hashes se conservan en el manifiesto de validación. El auditor y el test de cero faltantes no reciben excepciones nuevas.
