# Garciloga 360° · Bloque 4 — Diferenciadores

**Corte:** 2026-10-22. **Estado:** primer lote programado en rama independiente; no publicado. **Fuente:** roadmap oficial de seis bloques de Garciloga en Notion. No equivale al histórico «Lote 4 académico», que ya tenía código.

## Objetivo y límites

Diferenciar la plataforma con cinco experiencias **sobre sistemas existentes**, sin duplicar cuentas, cursos, perfiles ni evidencia: Mission Control, SkillProof, Career GPS, Team Radar y Scenario Studio. Aislamiento personal/multiempresa obligatorio; los simuladores no son evaluaciones de desempeño, los cursos no conceden competencias y los análisis no garantizan empleo. El tutor IA, pagos, producción, Stripe Live y la PR de liberación #76 quedan fuera de alcance.

## Fases verificables

| Etapa | Entregable | Criterio de aceptación | Dependencia |
| --- | --- | --- | --- |
| 4.1 | Contrato compartido de evidencia y navegación | Cinco identidades de producto; revisión humana independiente y alcance por empresa; ninguna credencial inferida | motor de competencias, pasaporte y sesiones |
| 4.2 | **SkillProof** privado | Distingue demostrado/practicado/pendiente, proyectos revisados únicos; compartir solo con consentimiento | 4.1 + portafolio |
| 4.3 | **Career GPS** explicable | Perfil actual, nivel objetivo, top 3 brechas por prioridad y enlaces a práctica; sin porcentaje de contratación | 4.1 + carrera |
| 4.4 | **Mission Control** | Vista agregada personal de prioridades, rutas, avisos y misiones; estados sin cero falso | 4.2, 4.3 + avisos |
| 4.5 | **Team Radar** | Resúmenes según permisos de manager; protección de cohortes pequeñas; sin rankings de práctica ni datos cross-org | permisos empresariales y privacidad |
| 4.6 | **Scenario Studio** | Escenarios versionados en QA, rúbricas explícitas, historial propio y revisión humana; reutilizar simulador | simulador y evaluaciones |
| 4.7 | QA y release | TypeScript, permisos, RLS, regresiones, E2E autenticado, móvil 320–412 px y Android | 4.1–4.6 |

## Primer corte de implementación

- Modelo determinista de SkillProof, Career GPS y catálogo del bloque; solo resúmenes computados por servidor.
- Ruta privada /diferenciadores: datos de la sesión, no de otra organización; sin activación en menú global.
- Pruebas de conteo, duplicados, clasificación, separación multiempresa y no-inferencia.

**Este corte inicia 4.1–4.3 y un punto de entrada básico de 4.4.** No completa los cinco productos ni QA E2E. No activa cargos, tutor ni funciones públicas.

## Puertas de salida

1. Compilar la SHA exacta y ejecutar regresiones desde la rama.
2. Validar roles, sesiones, empresa y estados de error; no convertir falla en 0.
3. Probar WCAG, móvil/Android y ES/EN/PT/FR; armonizar diseño con Bloque 1.
4. Revisar consentimiento antes de compartir SkillProof y privacidad de Team Radar.
5. Llevar el candidato a Zona de abordaje solo tras QA y aprobación; no fusionar directo a producción.

## Segundo lote · 4.2 a 4.6 (código, sin migraciones ni despliegue)

- Typecheck del SHA del primer lote: PASS. Build integral de esta rama: PASS.
- **4.2 SkillProof:** desglose por competencia con evidencia de revisión humana válida (actividad, puntaje, fecha) y marca «por renovar» si tiene más de un año. Privado: sin certificados ni enlaces; para compartir remite al portafolio existente.
- **4.3 Career GPS:** sugerencias de práctica por brecha (`suggestedUnits`) y comparación con otro perfil de puesto sin cambiar el guardado.
- **4.4 Mission Control:** misiones desde las asignaciones propias (RLS), ordenadas por plazo, con vencidas visibles; un error de lectura se muestra, nunca como cero.
- **4.5 Team Radar:** `/teams/[org]/radar` para owner/admin/manager/supervisor. Personas con brecha por competencia frente a su perfil de puesto, solo con grupos de 5 o más, sin nombres, sin ranking y sin resultados de simulación. Filtro por equipo.
- **4.6 Scenario Studio:** `/diferenciadores/escenarios`, catálogo versionado sobre el simulador existente con rúbrica explícita (bandas y regla de decisión crítica). El reconocimiento como evidencia sigue requiriendo revisión humana.
- `/diferenciadores` usa el catálogo de traducciones `focus`. Textos en ES/EN/PT/FR.
- Pendiente 4.7: E2E autenticado por rol, WCAG, 320–412 px y Android físico.
