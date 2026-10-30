# Prisma — Mapa de decisiones de equipo · PR #334 (DRAFT)

Issue: #333. **No publicar, fusionar ni habilitar banderas de producción sin verificación.**

## Entregado
- Proyección pura `lib/detroid/team-decision-map.ts`: camino tomado, efectos realmente observados y *solo opciones inmediatas elegibles* como siluetas sin datos.
- Ejemplo de **36 decisiones ficticias, una por capítulo del catálogo implementado, distribuidas en 12 meses** (noviembre de 2025 a octubre de 2026). Las cifras de competencias o porcentaje del boceto original no se fabrican.
- Lienzo Orbit X adaptable a PC/Android, agrupación por mes, navegación por etapa y mes, resumen mensual, zoom y panel lateral.
- La lógica `team-decision-layout.ts` ubica decisiones en columnas por mes y apila etapas, evitando una línea interminable; navegación por ventanas de seis meses y resumen de todos los meses registrados, sin un límite artificial de siete meses.
- Rutas de visualización: `/analytics/prisma/equipo/decisiones` en modo sintético, o con `?empresa=UUID&equipo=UUID&actividad=ID&integrante=UUID` para aportaciones en un laboratorio corporativo compartido.
- Endpoint de lectura `/api/detroid/management/team-decision-map` con los parámetros `organizationId`, `teamId`, `assignmentId`, `memberId`.
- Acceso contextual desde la revisión de entregables del laboratorio cuando la bandera corporativa está habilitada.

## Aislamiento y semántica
- Los intentos personales siguen siendo **owner-only**; no se habilitó acceso cruzado ni se consultó el almacén personal de otro empleado.
- La lectura corporativa usa **el laboratorio compartido existente**: únicamente las decisiones aportadas por la persona dentro de la asignación, no la totalidad de elecciones que tomó el equipo.
- Las conexiones entre sus aportaciones son cronológicas (verde discontinuo) y **NO** se presentan como transiciones directas si otros integrantes actuaron entre ambas. Las relaciones causales diferidas se muestran solo si están observadas y ambos extremos pertenecen al integrante.
- Antes y después de leer: sesión, acceso `read` al laboratorio para el equipo exacto, perfil/membresía/organización/equipo activos, asiento participante vigente, versión de escenario publicada/revisada, hash de contenido coherente, revisión vigente del registro de decisiones y auditoría atribuida.
- Datos de escenarios, condiciones, opciones descartadas, comandos originales, textos libres, razones, puntuaciones, otros empleados y consecuencias pendientes nunca se serializan en el DTO.
- Se usa JWT/RLS para el diario y las versiones editoriales; no se amplió el alcance del registro personal mediante `service_role`.
- Cabeceras API: `Cache-Control: private, no-store`, noindex; límite de solicitudes; parámetros estrictos y `404` ante falta de acceso.

## Cobertura editorial completa (no equivale a acceso empresarial general)
- `lib/prisma-evolution/narrative/catalog.ts` declara **12 meses implementados** con **tres capítulos cada uno (36)**. Las 12 temporadas en `season-01.ts` a `season-12.ts` contienen narrativa jugable; el mapa de demostración deriva su cantidad de meses/capítulos de ese manifiesto, sin enviar los textos de escenas futuras a líderes.
- `lib/detroid/campaign.ts` preserva por separado **8 etapas y 24 capítulos** de formación. Es otro catálogo, no sumar automáticamente 24 + 36 para inventar 60 meses.
- El renderizado no está limitado a 12 meses: al existir años posteriores **efectivamente registrados y autorizados**, también los mostrará por ventanas de seis meses. No fabrica ni revela meses todavía no jugados.

## Banderas (ninguna activada)
Vista sintética: `CODEZERO_PRISMA_ANALYTICS=1` y `CODEZERO_PRISMA_TEAM_DECISION_MAP_PREVIEW=1`.

Lectura de laboratorio compartido: `CODEZERO_PRISMA_ANALYTICS=1`, `CODEZERO_PRISMA_TEAM_DECISION_MAP_CORPORATE=1` y requisitos existentes de `prismaManagementEnabled` (`CODEZERO_DETROID_LABORATORY_WRITE=1` más habilitación previa del laboratorio/Prisma).

**No activar en producción:** la compatibilidad, RLS y migraciones del laboratorio requieren una prueba real de alcance y revocación.

## Pruebas agregadas
- `node --test tests/prisma-team-decision-map.test.mjs`: 36 decisiones, 12 meses, solo alternativas elegibles, no filtración por DTO, fechas.
- `node --test tests/prisma-team-decision-layout.test.mjs`: columnas, apilamiento, ventanas de seis meses, continuidad de doce meses, prueba sintética de 30 meses y rechazo de siluetas sin ancla.
- `node --test tests/prisma-team-corporate-map.test.mjs`: atribución individual dentro de una simulación compartida, causalidad y errores de auditoría.
- Pendientes de ejecución local/CI confirmada: `npm run typecheck`, estos tests, pantalla móvil y pruebas de acceso real en QA.

## Observación de CI
Al revisar el SHA del PR, las comprobaciones automáticas estaban fallando; las comprobaciones equivalentes de `main` también mostraban fallos. No hay evidencia suficiente para atribuirlos al PR ni para certificar su compilación. Mantener DRAFT y resolver el estado de las comprobaciones antes de integrar.

## Próxima fase
1. QA con usuarios Owner, manager/supervisor, Staff y Outsider, con revocación durante la lectura, scopes transversales y aislamiento multiempresa.
2. Afinar el componente en Android, accesibilidad y traducciones es/en/pt/fr.
3. Diseñar un vínculo empresarial explícito para **recorridos individuales** de Prisma (diferentes del laboratorio compartido), con aviso claro de qué historial puede ver un líder y retención; sin abrir el registro personal preexistente.
4. Crear PR de integración solo después de cumplir la revisión de seguridad. Este PR #334 sigue siendo un borrador.
