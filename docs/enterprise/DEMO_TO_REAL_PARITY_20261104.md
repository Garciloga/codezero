# Garciloga · Conversión de demo empresarial a producción

Actualización: 2026-11-04. Entrega incremental de paridad.

## Principio
Las demos de clientes y de Harkat son simulaciones. La producción debe utilizar exclusivamente los datos autorizados por organización, permisos de equipo y consentimiento. Nunca rellenar indicadores faltantes con datos sintéticos.

## Implementado en este PR
- Suite empresarial 360 (owner, admin, manager y supervisor): red operativa navegable con organización, equipos, personas autorizadas, jefaturas y competencias con al menos 3 evidencias revisadas.
- Inspector con procedencia, zoom, filtro de evidencia y enlaces a expediente real, atlas individual y decisiones compartidas solo cuando estén habilitadas.
- Enlace directo a red operativa desde el hub empresarial y sección inicial validada en el servidor.
- Mi trayectoria 360 (todos los roles): puesto, formación, tareas y evaluaciones de práctica personales, avance, meta y enlaces reales a Detroid y decisiones.
- Sin ampliar permisos ni introducir cuentas, candidatos o datos de prueba en producción.
- Pruebas de separación, umbral de evidencia, límite de visualización y control de accesos.
- Sin migraciones SQL.

## Disponible en los módulos reales preexistentes
- Organigrama y expedientes autorizados.
- Mapa de competencias, evidencia académica y progreso.
- Reportes agregados longitudinales con umbrales de privacidad.
- Atlas individual de procedencia y decisiones PRISMA compartidas.
- Árbol de decisiones reales dentro de Suite 360: selección de persona autorizada, listado de intentos voluntariamente compartidos y visualización de elecciones jugadas y efectos documentados, vía RPC de consentimiento.
- Asignaciones, formación, mentoría, sucesión, BI y Talent, cuando el módulo y los permisos están habilitados.

## Pendiente para paridad COMPLETA con la demo
1. Profundizar la experiencia de árbol por posición: el panel ya muestra intentos jugados y compartidos, pero faltan escenarios históricos más extensos, efectos diferidos y equivalencia visual con las redes amplias de la demo; nunca mostrar decisiones futuras como hechas.
2. Historial personal de hasta 24 meses con evidencia verificable, consentimiento y nivel de acceso adecuados.
3. Operaciones integradas dentro de Suite 360 que persistan en los módulos de origen con autorización, CSRF y auditoría; por ahora varias se abren como enlaces reales.
4. Homologación visual exacta de pantallas de propietario empresarial, Team Leader y empleado con los recorridos privados de demo, verificada con cada rol.
5. E2E autenticadas y pruebas de acceso cruzado. Son opcionales para el despliegue por la instrucción actual, pero no pueden darse por superadas.

## Condiciones de aceptación
- Cero filtraciones entre empresas o equipos.
- Sin datos ficticios en flujos de operación real.
- No atribuir rendimiento laboral o causalidad a puntuaciones formativas.
- Errores y faltantes declarados, no estimados.
- Build y TypeScript verificados.

Esta entrega es un avance real y no debe describirse como paridad total.

## Entrega siguiente: rastreo de efectos registrados de PRISMA
- Visor de decisiones compartidas: filtros de todas las conexiones, cadena del paso y efectos entre meses.
- Cada decisión presenta enlaces previos y posteriores registrados; se puede navegar entre meses y volver al detalle sin exponer rutas no jugadas.
- El cálculo es derivado únicamente de la proyección autorizada `observed_cause`, excluye enlaces meramente cronológicos, bloquea referencias inválidas y no reclama efectos en desempeño laboral.
- Contratos unitarios añadidos al conjunto `test:prisma-team-map` (prebuild).
- No agrega datos sintéticos, tablas, permisos, pagos o cambios de RLS. Aún falta paridad completa con las operaciones narrativas de la demo y E2E autenticada.

## Siguiente incremento · Asignaciones operativas desde Suite 360
- El panel de acciones usa el módulo real de cursos publicados; se corrige el enlace roto `/assign` a `/courses`.
- Formulario de asignación dentro de Suite 360: curso, competencia, intensidad, fecha y una persona/equipo, con comprobación en el RPC `assign_published_course` y retorno a la misma sección.
- Selector y tabla de asignaciones se filtran en el servidor por la intersección de personas gestionables (RLS del módulo) y expedientes autorizados de Suite 360; estados y lectura son datos persistidos.
- Sin nuevas migraciones, cambios de permisos, valoración de desempeño ni datos de demostración.
- Validación unitaria, privacidad, redirección fija y prebuild. E2E autenticadas todavía pendientes; no certificadas.

## Entrega · Desarrollo real integrado en Suite 360
- Reuniones 1:1: formulario de propuesta, historial privado, enlaces opcionales de Google Meet/Teams/Zoom/Webex/Jitsi/otro HTTPS, y edición de URL por cualquiera de los dos participantes antes del cierre. Las revisiones siguen usando versión optimista y comprobación de jerarquía.
- Mentorías: propone sesiones exclusivamente para una pareja de mentoría vigente, consentida y activa; el proceso de aceptación, resumen y validación sigue en su módulo.
- Planes: permite guardar borradores formativos con responsable, actividad, destinatario y vencimiento; la asignación real ocurre únicamente después de activar el plan en el módulo correspondiente.
- Los tres formularios reutilizan rutas productivas; sólo aceptan retorno fijo a la Suite para evitar redirecciones externas. Las listas empresariales usan lecturas RLS o se restringen a registros propios y al alcance del gerente.
- Migración aditiva para meeting_url, sin eliminar RLS ni ampliar grants. Primero QA, luego producción, después el despliegue de UI.
- Pendiente: pruebas E2E con sesiones reales y verificación de habilitación de módulos en cada tenant.

## Incremento · expediente integral 360 por persona (04/11/2026)
- La ficha de persona existente incorpora un dossier read-only, 24 meses de revisiones humanas válidas, estado y fechas de planes, y únicamente las reuniones 1:1 y mentorías donde el viewer realmente participa.
- Fuente de la cronología: `learning_evidence_history`, JWT/RLS, `organization_id` y `user_id`. Solo evidencia de manager/admin, sin errores críticos, con competencia y tipo válido. No promedia desempeño laboral ni inserta valores.
- Los meses históricos se generan como eje temporal; cero visible significa ninguna revisión registrada dentro de una consulta completa. Si la fuente falla, muestra no disponible; si se alcanza el límite de paginación, parcial.
- Permisos de reunión: participante manager/employee, igualdad explícita con el viewer y tenant. Mentoría: acuerdo mutuo activo y ambas IDs exactas; historial limitado a esos pair_id autorizados. Enlaces de reunión validados antes de renderizar.
- PRISMA y grafo del Atlas siguen requiriendo RPC de consentimiento y permisos al abrir; nunca se copian contenidos privados al expediente.
- Pendientes: PR #533 en borrador, QA autenticada por rol y tenant, pruebas de calendario externo, paridad visual final con demo.

## Integración de desempeño 360° y carrera · feature gated
- El expediente empresarial y Suite 360 enlazan la operación de desempeño solo si `GARCILOGA_PERFORMANCE_REVIEWS=1` y hay registros autorizados. Al apagarlo, no se consulta ninguna tabla `perf_*` ni se exponen enlaces.
- Lectura RLS de `perf_review_cycles`, `perf_reviews` solo `self/manager` enviadas (sin comentarios, scores ni IDs de revisores), `perf_development_plans`, `perf_plan_key_results` e invocación explícitamente agregada `perf_skills_gap`.
- La revisión de pares/direct reports no se lee por expediente; el procedimiento de aggregate 360° conserva umbral de 2. Nunca usar las revisiones académicas para calcular resultados laborales.
- Esta integración no trae el PR #533 a producción: requiere primero su liberación con cuatro migraciones y pruebas E2E autenticadas, según la propia política de rollout. Mientras `GARCILOGA_PERFORMANCE_REVIEWS` esté apagado en producción, no cambia el comportamiento visible.
- QA: revisar actor owner/manager/learner, sujeto de otra empresa, salida, datos parciales y RLS efectivo. Sin E2E autenticada verificada no declarar "listo para clientes".


## Incremento · Centro de Misiones Reales en Suite 360 (04/11/2026)
- Nueva pestaña «Misiones reales» y enlace desde el hub de Team Leader; solo para owner/admin/manager/supervisor, usando la autorización ya existente de la organización.
- Cinco etapas de un mismo recorrido: diagnosticar, conocer una persona del alcance, inspeccionar árbol compartido y atlas, ejecutar cursos/1:1/mentorías/planes con los formularios de producción y verificar el histórico de evidencias.
- El inspector usa exclusivamente la proyección OrganizationCommand y expone expedientes únicamente cuando CommandPerson.href fue autorizado en el servidor. El filtro por equipo no amplía permisos.
- Los formularios son exactamente los componentes operativos existentes, que llaman rutas persistentes y verifican servidor; los resultados vuelven a «Acciones reales» para mostrar confirmación. Sin API nueva, credenciales privilegiadas ni inventar estados de operación.
- Las decisiones PRISMA se abren solo si la funcionalidad está habilitada y vuelven a comprobar consentimiento del intento; no se generan elecciones ni consecuencias ficticias.
- El histórico agregado reutiliza exclusivamente EvidenceTimeline y su mínimo de cinco expedientes; si la cohorte es pequeña o no está disponible no se muestran los datos.
- Nuevos tests de privacidad, autenticación, navegación, datos reales, acciones y estilos responsive integrados al prebuild de Vercel.
- Alcance pendiente de paridad completa: representación del árbol operativo por cada posición, selección y persistencia de decisiones en contexto empresarial, flujo visual equivalente para todos los roles, E2E autenticada y comparación de UI real/demo.


## Incremento · Trayectoria real de PRISMA por contexto de puesto (04/11/2026)
- Nueva página de gestión autorizada \`/teams/[organizationId]/suite-360/trayectoria?integrante=...\` vinculada desde Suite Empresarial 360 (perfil, decisiones) y desde la misión «Decidir».
- La página muestra el **puesto actual real** y la **ruta de aprendizaje actual** como contexto de la persona, sin afirmar falsamente que los intentos transversales sean contenido específico de esa profesión.
- Se reutiliza \`requireOrganization\` y la proyección de miembros con \`p.href\` autorizada; nunca se eleva el alcance por parámetros URL.
- Se listan hasta cuatro intentos realmente compartidos y se vuelven a validar los consentimientos mediante \`prisma_season_team_share_read\` (antes y después de leer cada intento) dentro de \`readSharedSeasonMap\`.
- Los efectos diferidos se derivan únicamente de \`realEdges.kind='observed_cause'\` del motor ya jugado. No se interpretan vínculos \`chosen/chronological\` como causalidad y nunca se unen causalmente intentos independientes.
- Un filtro de seguridad rechaza fuentes \`synthetic_preview_v1\`, meses inconsistentes, referencias inexistentes, eventos en reversa, intentos duplicados y cargas excesivas.
- La vista por persona incluye niveles formativos con al menos tres evidencias y brechas sólo cuando existe el nivel esperado por puesto. No infiere idoneidad, potencial, desempeño ni empleo.
- Gráficos de decisiones y evolución con el componente original productivo de PRISMA; la vista está preparada para modos claro/oscuro y móviles.
- Sin migraciones SQL, sin cuentas o eventos de prueba, sin publicar capítulos \`status='draft'\`.
- Nuevos tests de privacidad, consistencia y acceso incorporados al prebuild. E2E autenticadas siguen pendientes y no bloqueantes.
- **No es paridad total** con las 24 situaciones simuladas ni con los árboles profesionales todavía en borrador. Falta autorizar y publicar capítulos especialistas verificables y conectar sus consecuencias reales de práctica por puesto sin reinterpretar las historias transversales.
