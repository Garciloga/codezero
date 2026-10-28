# Fusión del candidato P0 en Zona de abordaje · 2026-10-28

Autorización del propietario: «Haz la fusión», limitada a Zona de abordaje. No autoriza main, detroid, producción, SQL remoto ni publicación de APK.

- Destino inspeccionado: `planning/zona-de-abordaje-20261026` / PR #267, SHA `e8a4ea9ce4c33937b008f9014a50effd29be1b7d`.
- Candidato: PR #280, SHA `fcee3fb3d4632135eb1d19f41f9cf029a4b90b6f`.
- Rama temporal de reconciliación: `integration/zona-prisma-p0-20261028`.
- Se realiza un merge real con ambos padres, preservando los historiales y los cambios actuales de Zona. El SHA resultante se registra en el cierre de evidencia y PR #267.

## Conflictos resueltos

1. `app/(public)/descargas/page.tsx`: conservar verificación previa del artefacto, estado no disponible y tiendas próximas; retirar la oferta de instalar un APK debug.
2. `lib/android-approved-release.mjs`: conservar versiones, bytes, hashes y certificados históricos de 1.2.0 y 1.3.0; ambos `distributable:false`.
3. APK 1.3.0: resolver el conflicto de ubicación moviendo los bytes intactos de public/downloads a mobile/artifacts/quarantine. No se publica ni sustituye por otro APK.
4. `tests/approved-android-artifact.test.mjs`: comprobar ambos artefactos en cuarentena, integridad y ausencia pública; conservar comparación de certificados.
5. `tests/mobile-downloads.test.mjs`: ni valores predeterminados ni variables de entorno activan artefactos debug.
6. `package.json`: conservar scripts qa:zona y añadir scripts P0, sin modificar versiones de dependencias ni lockfile.
7. `docs/detroid/chat-workstreams/06-integracion.md`: preservar la evidencia y los cortes históricos de Zona; no reasignar sus PASS al nuevo merge.
8. `docs/localization-section-sizes.json`: regenerar con localization-sections.mjs desde las fuentes combinadas.

## Incompatibilidades adicionales corregidas

- Android incorpora el launcher Prisma opt-in DEBUG sobre el widget de Engagement existente, sin reemplazar su navegación. La condición reconoce la caché nueva y el resumen previo. Ambos layouts declaran widget_prisma para evitar acciones RemoteViews sobre un ID ausente en el compacto. Release continúa deshabilitado.
- Las tablas corporativas preparadas, posteriores al snapshot de permisos, reciben clasificación exacta de dueño, nivel de datos, función y retención en data-contract.ts. No se añade una excepción genérica que oculte futuras tablas; se conserva la detección de relaciones desconocidas.

## Alcance conservado

Se conservan Engagement Android, trabajo de office, cursos, contenido y recuperación de Zona. Se integra el candidato P0 con progresión versionada, academia, gestión corporativa, seguridad, soporte y descargas. Las migraciones quedan como archivos preparados; ninguna se ejecuta remotamente. Las tablas de soporte y Academia siguen siendo las canónicas.

Las 60 tareas del lote P0 no equivalen a 100% del proyecto Zona o Prisma histórico. Permanecen pendientes las traducciones de cursos ZA-01 y la recuperación real DB/Auth/Storage ZA-03, además de aprobación editorial/rúbricas, seguridad formal, E2E autenticadas, firma comercial/dispositivos y tiendas. Los capítulos 2–24 y las funciones sujetas a guardas continúan sin activación pública.

## Validaciones y rollback

Los logs anteriores de cada rama conservan sus SHA originales. La evidencia del árbol combinado se registra separadamente en ZONA_P0_MERGE_VALIDATION_20261028.json. No se atribuye certificación ni despliegue a este merge. QA/E2E no son requisitos obligatorios para la fusión autorizada.

Rollback preparado: desactivar banderas P0 afectadas; revertir el merge con `git revert -m 1 <SHA_MERGE>` mediante revisión, preservando el historial del destino. No ejecutar reset/force push ni borrar intentos, evidencia, tickets o artefactos históricos. No hay rollback remoto de base de datos que ejecutar porque no se aplicaron migraciones remotas.

## Resultado de la batería combinada

La primera ejecución completa obtuvo 3.687 PASS, 2 FAIL y 0 SKIP (3.689 comprobaciones). Uno de los fallos señaló las relaciones Prisma ausentes del clasificador; se corrigió y la ejecución posterior de 20 regresiones pasó, incluyendo la clasificación y los conflictos APK/widget. No se reetiqueta la ejecución completa fallida como PASS.

El auditor final de traducciones sigue en FAIL: 11.559 ocurrencias sin traducción entre 15.995 revisadas, cero warnings. Incluye interfaces P0 nuevas y fuentes de capítulos/rúbricas no publicados que ahora resultan alcanzables para el analizador estático. No se deshabilitó el auditor, no se añadieron excepciones ni se generaron traducciones ficticias para convertirlo en PASS. Se registra como pendiente explícito de localización del árbol combinado, además de las traducciones de cursos ya pendientes en Zona. No autoriza activar estos flujos para otros idiomas ni publicar capítulos.

La fusión continúa por autorización expresa del propietario y la directriz de que QA/E2E no son requisitos obligatorios para Zona. Build, tipos, regresiones y SQL locales se registran con su procedencia separada; no representan certificación formal ni QA integral aprobada.
