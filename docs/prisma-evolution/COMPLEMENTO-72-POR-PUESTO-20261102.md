# Prisma Evolution 2.0 · Complemento de núcleo + especialidad

Fecha editorial: 2026-11-02. Aprobación explícita del propietario de Garciloga para los 576 capítulos específicos en es-MX.

## Regla curricular

**NO reemplazar ni renumerar los 36 capítulos compartidos publicados.** Se suman 36 capítulos propios por puesto sin copiar el núcleo 16 veces ni migrar/reescribir intentos.

| Concepto | Capítulos |
| --- | ---: |
| Núcleo transversal común | 36 |
| Especialidad por cada una de las 16 posiciones | 36 |
| Un recorrido de una persona con una posición | **72** |
| Meses | **12** |
| Capítulos por mes | **6 (3 transversales + 3 especializados)** |
| Inventario exclusivo de contenido, deduplicado | **612 (36 + 576)** |
| Plazas curriculares en 16 recorridos | 1,152 (72 × 16; 36 transversales reaprovechados) |

Los 36 capítulos del núcleo siguen narrando Lumen/Orión/Nexo y mantienen su motor F2, sus versiones, su auditoría, estado `published` y su historial. Los 36 del puesto son simulaciones específicas de sus decisiones, consecuencias y recuperaciones a lo largo de doce meses.

**No deben mezclarse los motores por concatenación en una sola temporada.** Cada intento conserva su propio repositorio y mundo causal; el combinado es una proyección de lectura, no una reescritura. Esto evita:
- duplicar capítulos o resetear progreso al cambiar el puesto;
- atribuir a un puesto decisiones de otra disciplina;
- falsificar consecuencias de una historia que no fueron causadas por las decisiones de esa persona;
- perder compatibilidad con intentos previos, incluidos capítulos versionados;
- sumar 36 transversales 16 veces como si fueran textos únicos;
- revelar títulos/ramas futuras en el árbol del participante.

## Entregables

- `complementary-curriculum.ts`: inventario de 72 capítulos por puesto y seis por mes; el manifest completo está destinado a procesos editoriales autorizados únicamente.
- `editorial-approval.ts`: aprobación de contenido original es-MX con candado SHA a 27 archivos fuente; cambios requieren una nueva aprobación explícita.
- `complementary-history.ts`: proyección de progreso derivada de replay real de dos intentos del mismo propietario. Relaciones causales separadas por carril, sin invención de vínculos entre historias.
- `qa-server.ts`: usa intento especializado propio y rescata el intento transversal del mismo actor mediante listOwned verificado; sin migración de datos ni escritura.
- `/api/prisma-evolution/positions-qa?id=...&view=complementary`: vista de lectura autenticada solo en Supabase QA. No está disponible en producción.
- `position-complementary.tsx`: panel accesible con avance de 72, historial de 12 meses y las dos perspectivas.
- `tests/prisma-position-complementary.test.mjs`: 16 posiciones, 612 títulos únicos, 72 por puesto, contrato 6/mes, candado de fuentes, antiespoilers, conservación de eventos y reconstrucción de 100% con dos intentos.

## Publicación y QA

La aprobación editorial del usuario NO equivale a completar E2E autenticado ni a ofrecer automáticamente estos nuevos 576 capítulos a clientes. Permanece `DRAFT/OFF` hasta que se prueben de forma autónoma en el entorno QA, se revalide privacidad por tenant, se confirmen traducciones y se habiliten rutas de usuario con permisos reales.

El recorrido transversal sigue publicado según su catálogo anterior; el nuevo complemento se visualizará en QA privada cuando su flag sea activada por configuración. Esta entrega no altera el almacenamiento de Supabase ni necesita una migración de datos para reconocer intentos anteriores del mismo entorno.

Cuando se despliegue al público, el contador será `72 capítulos / posición`, con desglose `36 compartidos + 36 específicos`, nunca una afirmación de `1,152 capítulos únicos`.

## Evolución posterior

Si se requiere que decisiones del núcleo transversal creen causas directamente vinculadas a decisiones de la especialidad, primero debe diseñarse una capa de eventos compartidos versionada con pruebas y consentimiento. No se representarán enlaces causales inventados como hechos.

Las certificaciones profesionales requieren evidencias y revisión humana propias; completar decisiones simuladas no genera credenciales automáticamente.
