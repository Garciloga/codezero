# B0 focal · fuentes y consumidores canónicos

26 octubre 2026 · Referencias fijadas: main `f180d12e5f82db9bd58bc4ab7e40c28c6e1ca0a2`, Detroid `c9f602d36e3e2985e9b7af0c602ffc2cfd1eee9a`, ancestro común `65540705506a2a143b3fb2779e53dfcddd9c86fd`.

## Inventario reproducible

Ejecutar `node scripts/detroid-integration-inventory.mjs`. Produce B0-INVENTORY-20261026.json con 33 archivos, hashes SHA-256/Git, diez claves canónicas y clasificación de cinco epics. No consulta servicios, no puntúa progreso y falla si falta una fuente requerida. Los pins de main y el catálogo QA son observaciones fechadas, no lecturas remotas nuevas al ejecutar el script.

De las doce fuentes fijadas contra main, ocho conservan el mismo blob. Las cuatro diferencias explícitas son competency-matrix (exclusión de entregables Detroid pendientes de revisión, cambio concurrente), role-training-server (lector concurrente) y las superficies competencies/pasaporte (consumo de procedencia). passportStatus, planes, preferencias de carrera, política de activación y API de revisión académica conservan sus fuentes de main. No se cambió la fórmula de niveles; se preserva el filtro concurrente de entregables Detroid aún sin revisión.

Main contiene ocho commits exclusivos; en el punto de comparación Detroid contiene diecisiete. B0-MAIN-PINS-20261026.json enumera los 18 archivos exclusivos de main, incluidas dos migraciones de Academia. **No se fusionaron main ni sus migraciones.** Esta es una reconciliación focal, no el cierre completo de B0 ni una declaración de compatibilidad de todo el producto.

| Área | Reutilización comprobada | Límite |
| --- | --- | --- |
| G3 | COMPETENCIES, competencyProfile, lector con sesión/RLS y vista canónica | No nuevo catálogo de niveles ni revisión de rúbricas completa |
| G2 | Contenido/planes/rutas existentes | No recomendador ni nueva asignación |
| G6 | /pasaporte, certificados y portafolio existentes | No nueva exportación, firma ni enlace público |
| G13 | home-insights, organización y contexto del lector | No cobertura de equipo ni simulación laboral |
| G17 | Motor/servicio Detroid y correspondencias pendientes de revisión | No editor corporativo ni colaboración |

## Observación remota solo de metadatos

Se consultó `pg_class`/`pg_attribute`/`pg_policies` en **garciloga-qa** (`lfbviwinvgcydgcpfezp`), sin filas de personas ni escrituras. El resultado saneado de metadatos está en B0-QA-CATALOG-20261026.json.

Se observan RLS habilitada en learning_evidence_history, learning_job_profiles, organization_memberships y codezero_private.organization_access. La lectura de historial conserva auth.uid/organization_access; acceso y membresías tienen restricciones de cuenta activa/alcance y salida programada. El historial dispone de reviewed_by y rubric_version; el lector actual no consume todavía todos los metadatos de rúbrica, que siguen pendientes de reconciliación.

No aparece la tabla candidata detroid_attempts en public/codezero_private de esta QA. La persistencia continúa en SQL DRAFT; no se instaló ni activó. Inspeccionar políticas como administrador **no** prueba JWT/RLS real, revocación entre dos empresas o consistencia transaccional entre páginas. No se inspeccionó ni modificó producción. El changelog por shell siguió inaccesible al proxy; se consultó documentación mediante Supabase search_docs y no se introdujeron APIs nuevas del SDK.

## Consumo en las superficies existentes

CompetencyProvenance es un componente de servidor, sin consultas ni caché propias. /competencies y /pasaporte reciben training.competencyView desde el mismo trainingPerson existente. Se muestran contexto, fecha de lectura, versión del perfil, nivel validado, señal provisional, expectativa, observaciones, diversidad y última revisión humana. Los null se presentan como evidencia insuficiente, no 0/4 de capacidad.

Los enlaces apuntan al historial privado ya existente: #evidence-ID en /competencies o /competencies#evidence-ID desde el pasaporte. Los IDs se codifican en la URL y no se imprimen como contenido técnico; no se habilita compartir ni se omite la autorización de destino. Al cambiar de contexto el destino vuelve a resolver el contexto activo y no expone datos del anterior.

El panel de competencias anterior admite summary opcional. /competencies le entrega el resumen ya leído en servidor, evitando recalcular con otra fecha. Se conserva el fallback para consumidores aún no migrados. El detalle del pasaporte deja de presentar un nivel validado 0/4 si la vista canónica devuelve null. Las certificaciones, los niveles y las revisiones no se recalculan en este componente.

## Build

Next 16.4.2 documenta experimental.useTypeScriptCli=false para usar la API JavaScript de TypeScript. Con TypeScript 5.9.3 instalado, esta opción evita la captura vacía de tsc --showConfig y **mantiene** la comprobación de tipos. No se activó ignoreBuildErrors ni se alteraron tsconfig o paquetes. Se conservó el ajuste condicional de cpus.

El primer build completo pasó: compilación 49 s, TypeScript 99 s y 225/225 páginas estáticas. La repetición con los candidatos de evidencia concurrentes también completó tipos y 225/225 páginas. El resultado conjunto se registra en VALIDATION-20261026.md. Una actualización futura a TypeScript sin API compatible requiere revisar esta opción.

## Pendiente para cerrar B0/B1

Reconciliar los 18 cambios de main, inventariar publicación/planes por actividad, probar sesión real y dos empresas con permisos vigentes, verificar lectura de una ventana transaccional si se requiere, instalar persistencia dedicada y completar metadatos/rúbricas de evidencia. Se preservan lector, candidatos y enlace académico B2 concurrentes. Los candidatos no son filas de nivel validado; el enlace académico usa una entrega real pendiente de revisión y mantiene su SQL en DRAFT. No hay instalación remota ni competencias concedidas por simulación.

Avance base D1–D14 al cierre de los consumidores y build: **22% estimado**. El inventario por sí solo conserva el 20% anterior; no añade puntos por archivos o pruebas. Alcance ampliado G3/G2/G6/G13/G17: **N/D**, sin denominador aprobado y sin epics completos. Sin merge, despliegue, cambios de flags, SQL remoto, Stripe ni APK.
