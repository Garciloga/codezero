# Garciloga 360° · ciclo 4 de 8 · Command

Incremento local de Command sobre `/teams/[organizationId]/organization`. Al cerrar este ciclo quedan **4 ciclos planificados (5–8)**; no es una garantía de salida productiva al octavo ciclo.

## Implementación

- Reutiliza `requireOrganization`, directorio autorizado, membresías activas y `loadHomeInsights`. Proyecta la intersección del directorio y las filas visibles por RLS. No amplía el alcance mediante service role.
- Lista inicial accesible y mapas 2D/espacial 3D bajo demanda, con conexiones exclusivamente `reports_to` entre personas presentes en la página. No reordena la jerarquía persistente. Los ciclos se señalan para revisión; no se reparan en silencio.
- Búsqueda, equipo, puesto y periodo; comparación tabular de equipos y detalle individual. Los enlaces adicionales respetan propietario/admin, cuenta propia, subordinado directo o concesión explícita de equipo. Ser descendiente visible no concede acceso a la ficha completa.
- Actividades, avance y competencias provienen del cálculo existente. Las brechas requieren evidencia suficiente y nivel esperado definido. Las fuentes caídas permanecen desconocidas; cero conserva su significado real. El periodo corresponde a creación de asignaciones; competencias son acumuladas, sin pretender tendencia laboral.
- Sin departamentos inventados: el modelo inspeccionado contiene equipos. Sin relaciones artificiales entre compañeros. No se serializan feedback, borradores, correos privados ni IDs de responsables fuera del alcance en el DTO del mapa.
- Paginación de 24 nodos por escena, sin WebGL, nuevas dependencias, bucle de animación o renderizado en segundo plano. CSS perspective, arrastre, zoom, teclado, controles explícitos y lista alternativa. La escena se desmonta al regresar a lista; se ofrece 2D cuando CSS 3D no está disponible.
- Textos EN/PT/FR incorporados al catálogo por sección sin ampliar presupuestos. Revisión React: consultas independientes paralelas, proyección mínima, cliente sin lecturas adicionales ni efectos globales y selección sin mutaciones.

## Colaboración e integración

PR #220 confirmado fusionado. Durante este ciclo apareció `origin/main` **2532f81d** (PR #231 de otro colaborador, cursos de práctica). Se incorporó mediante merge **local** `dbcb0a8c`; se conciliaron los catálogos por unión de claves y se regeneraron tamaños, conservando cursos y traducciones. No se activaron los interruptores de producción ni se aplicaron sus migraciones a servicios externos.

Zona de abordaje **#76** sigue abierta/Draft, HEAD `c88bb9ea`, no fusionable según GitHub. No se modificó, publicó PR duplicado, hizo push, merge remoto o despliegue. La incorporación final a esa Zona exige resolver su árbol combinado y repetir QA.

## Matriz local de Command

Diez entregables con igual peso; los primeros ocho corresponden a este incremento:

1. Jerarquía real, proyección autorizada y responsables externos ocultos.
2. Permisos diferenciados para vista y ficha adicional.
3. Equipos, búsqueda, puesto, periodo y selección funcionales.
4. Competencias/asignaciones canónicas, comparación y errores honestos.
5. Lista, 2D y espacial 3D con relaciones reales.
6. Escena diferida, controles, gestos y teclado sin escrituras.
7. Traducciones y adaptación web a los cinco anchos verificados.
8. Verificación local de dominio, cargador, SQL y navegador por rol.
9. Rendimiento sobre organizaciones grandes y conciliación de capacidades/departamentos si se incorpora un modelo autorizado.
10. Aceptación con Supabase remoto, lectores de pantalla y dispositivos físicos.

**80% local (8/10), 20% restante** al aprobar las comprobaciones detalladas en evidencias. No representa certificación productiva, Android nativo o porcentaje total del proyecto.

## Verificación y límites

Resultados finales en `evidence/`. La suite general incluye autenticación, pagos y protección de datos heredados; no se eliminan pruebas. `lint` en este repositorio es alias de TypeScript, no ESLint independiente.

El fixture `PM4_COMMAND_QA=1` usa Auth/REST organizacional y reglas de directorio **sintéticas**, con dos empresas y cinco roles. El marcador privado se inyecta solo en el directorio para comprobar la proyección. Las pruebas SQL separadas ejecutan políticas reales en PGlite local; ninguna certifica RLS remota. Las capturas contienen exclusivamente datos ficticios.

No hay migraciones nuevas de este incremento ni cambios de Stripe/CFDI/facturación. La migración recibida de #231 se prueba en esquema local descartable; no se aplica en producción. No se compilan APK/IPA ni se afirma validación de TalkBack/VoiceOver, dispositivos físicos o grandes plantillas.

## Continuación y reversión

Siguiente: **ciclo 5, Immersive**, reutilizando simulaciones/rúbricas y las nuevas prácticas de #231 cuando corresponda. Permanecen los pendientes de consolidación y QA final; no hay ejecución futura autónoma programada.

Revertir el incremento `555182fa` y sus ajustes de cierre restaura Organigrama en la ruta de organización; no modifica jerarquías, evidencia o datos remotos. El merge local de #231 es independiente y debe conservarse. Las demás rutas del Organigrama previo y el Command financiero interno permanecen funcionales.

## Resultados finales

- Suite combinada con main #231: **1.192 PASS / 0 FAIL / 0 SKIP**. Incluye nueve pruebas nuevas de Command: jerarquía profunda de 12.000 personas, ciclos, privacidad, permisos, errores, equipos, escenas, alcance HomeInsights y cargador autorizado.
- Build completo con TypeScript y **216 páginas**, aprobado. Sin incremento de presupuesto de catálogos por sección.
- Navegador Chromium: **8/8 comprobaciones**, cinco anchos 320/360/390/412/1280, montaje diferido, vínculos reales, teclado, arrastre, zoom, selección, búsqueda, comparación, periodo, ausencia de escrituras, roles diferenciados, separación de dos organizaciones y avería de evidencia. Capturas móvil/lista/espacial revisadas. Los gestos de dos dedos están implementados; su aceptación táctil física permanece pendiente.
- SQL local: **26/26** controles de workspace/RLS; **4/4** comprobaciones adicionales de la migración recibida de #231 sobre esquema descartable. No se contactó base remota.
- Advertencias heredadas de Node sobre package module type no impidieron las pruebas; no se cambió el modo de módulos del proyecto para ocultarlas.

## Tabla de cierre · ciclo 4 de 8 previstos · restan 4

| Bloque | Avance real | Restante | Estado | Bloqueos / restante |
|---|---|---|---|---|
| Glass Enterprise | N/D | N/D | Base conservada | Aceptación visual global |
| Dashboard 360° | 80% (8/10) | 20% | Validado localmente | Conciliación global, escala y QA remota/física |
| Skills Universe 3D | 60% (6/10) | 40% | Incremento conservado | Gestos/relaciones y QA |
| Rutas inmersivas | 70% (7/10) | 30% | Incremento conservado | Hitos/certificaciones, gestos y QA |
| Command 3D | 80% (8/10) | 20% | Implementado y validado localmente | Escala, modelo de departamentos si procede y QA remota/asistiva/física |
| Simuladores | N/D | N/D | Siguiente ciclo previsto | Reutilizar prácticas #231, rúbricas y evidencias |
| Android | N/D | N/D | Web verificada en cinco anchos | Teléfono físico y APK |
| iOS | N/D | N/D | Código existente conservado | macOS/Xcode/iPhone |
| Soporte flotante | 80% (8/10) | 20% | Incremento conservado | Accesibilidad y físico |
| Integración y QA | N/D | N/D | Main #231 conciliado localmente | Zona #76 y aceptación final |

Porcentajes sobre matrices locales de entregables; N/D no significa cero. Cuatro ciclos de ocho no equivalen a 50% del producto terminado.

## Reproducción

`PM4_COMMAND_QA=1 node scripts/qa/academy-browser-fixture.mjs`, luego `node scripts/qa/garciloga-360-cycle4-browser.mjs` con el servidor listo. El fixture es descartable y no debe publicarse. Host localhost para mantener CSP de formularios/redirecciones. Pruebas SQL: `node scripts/workspace-db-check.mjs` y `node scripts/draft-course-production-migration-db-check.mjs`, ambas locales. Evidencias en `evidence/`.
