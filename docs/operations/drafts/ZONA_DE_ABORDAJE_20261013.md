# Zona de abordaje · criterio de entrada ESTRICTO
Fecha de revisión: 2026-10-13
PR exclusivo: #76 — `release/zona-de-abordaje-20261013` → `main`

## Instrucción expresa del propietario — prevalece sobre cualquier plan previo

**Zona de abordaje es exclusivamente el lote técnico del PRÓXIMO DESPLIEGUE REAL, no el inventario general de pendientes, no un contenedor de código experimental y no una lista de lo que algún día se integrará.**

- **No se admite código por estar «terminado», «en Draft», «con CI de su rama», «listo para paquete inerte», «bajo feature flag» ni por estar documentado en Notion.**
- **Solo entra código que se puede desplegar en el lote actual de manera segura, con los gates de lanzamiento correspondientes cumplidos y evidencia concreta.**
- La verificación se hace en la combinación **exacta** que se publicaría: mismo HEAD/SHA, sin tests fallidos, TypeScript/build/seguridad, sin conflictos, sin dependencias faltantes, revisión de permisos/RLS según superficie y E2E de los recorridos pertinentes.
- Verificar objetivo Vercel, entorno de datos, banderas, aislamiento QA, migraciones y plan de rollback. Un Preview en otra SHA **no** certifica el lote.
- Prohibido incluir «solo por avanzar el inventario» cambios de alto riesgo o de aprobación pendiente. No dar por listo el código solo porque está detrás de un flag: su incorporación al binario también necesita QA.
- Si un cambio pendiente impide la liberación, **sale de Zona** y se conserva en su PR/rama fuente, SIN borrarlo allí, hasta cerrar y repetir sus pruebas. No llenar Zona con candidatos no aprobados.
- Si **ninguna** funcionalidad nueva supera los gates, la Zona permanece vacía de código de producto, explícitamente **SIN PAQUETE DESPLEGABLE**. Jamás declarar un release preparado por tener solo un manifiesto.
- Solo aprobar el release con autorización expresa posterior del propietario. No hacer merge a `main`, deployment, cambios cloud, pagos reales o envío de emails por documentar esta regla.
- Cuando se autorice una incorporación, se documenta: fuente PR + commit, diff frente a `main`, prueba en SHA integrada, seguridad y UX/E2E, efecto sobre usuarios, reversión y aprobación. Ante cualquier commit nuevo se revalida el HEAD final.
- Documentación de lo que *aún no puede desplegarse* permanece en sus PR fuente y Notion; **no se fusiona con el contenido técnico de Zona**.

## Limpieza correctiva del 13/oct/2026

**Estado de Zona: SIN CAMBIOS DE PRODUCTO CERTIFICADOS PARA DESPLEGAR.**
Se retiraron del árbol efectivo de #76 todos los 41 archivos de aplicación, código, pruebas, datos académicos y documentación anexa que se habían trasladado desde #58 y #64 sin evidencia de liberación integrada suficiente. En particular:
- Inicio por rol #58: CI/preview de rama fuente ≠ E2E final del lote, navegación y acceso por cada rol pendientes.
- Lista blanca inerte #64: nunca fue autorización para publicar ni activar módulos; integración provocó fallo real de calidad de traducciones.
- Auditoría GitHub Actions previa en `03bc3b68645d8dbfcc176befa83d3d0f420e4d63`: **443 tests PASS, 1 FAIL** (`tests/localization-quality.test.mjs`), con Build y comprobaciones posteriores omitidas. Security PASS histórica solo en esa SHA; Preview de Vercel de SHA final ausente por límite de compilaciones.

**No hay pérdida de trabajo:** #58, #64, #67 y los demás PR originales conservan su código. Git history preserva los commits originales de Zona, pero **su diff con `main` vuelve a ser exclusivamente ESTE MANIFIESTO**; esos archivos no están presentes en el árbol propuesto para el próximo merge.

**Ya publicado aparte, no constituye un nuevo despliegue:** `main` ya contiene #57 (lote protegido, UX táctil/fuente Android 1.0.3, con banderas OFF). No copiarlo a Zona ni contarlo otra vez.

## Puertas para reabrir el abordaje (actualmente todas sin certificado)

- [ ] Candidato de funcionalidad y sus dependencias completas listo en la rama fuente.
- [ ] QA real del módulo y seguridad/permisos según la superficie.
- [ ] Incorporación exacta sin cambios colaterales en Zona.
- [ ] CI/test/typecheck/build/Security en la SHA final, con **0 fallos**.
- [ ] Verificación de frontend y recorridos reales, bandera OFF/ON y reversión cuando corresponda.
- [ ] Verificación de Vercel y entorno objetivo sin asumir resultados de otra SHA.
- [ ] Aprobación expresa del propietario para el siguiente merge/despliegue.

**Indicadores del corte actual:** productos nuevos desplegables = **0**; código de producto pendiente dentro de Zona = **0**; PR de release = **DRAFT**, **NO MERGE**, **NO DEPLOY**. El único archivo diferente de `main` es este contrato documental y tampoco constituye autorización de lanzamiento.
