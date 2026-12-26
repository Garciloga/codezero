# Garciloga 360° · Bloque 3 · Núcleo empresarial B2B

**Corte:** 22-oct-2026. **Estado:** primer incremento en rama DRAFT; no es producción ni QA integral.

## Backlog por lotes

| Lote | Entregable | Base que se reutiliza | Puerta de salida |
| --- | --- | --- | --- |
| B3.1 | Cobertura de práctica por puesto y brechas con revisión humana | role-skills, RPC organization_activity_progress | Multiempresa y pruebas por rol |
| B3.2 | Planes de formación por empleado, con plazos y responsables | learning_assignments, refuerzos F7 | Escrituras atómicas y auditadas |
| B3.3 | Academias privadas con marca y catálogo por compañía | organizations, company-brand, equipos | Aislamiento de contenido y cupo |
| B3.4 | Matriz real de habilidades con evidencias independientes | competency-matrix, competency-map | No confundir práctica con evidencias validadas |
| B3.5 | Vigencia, vencimiento y renovación de credenciales internas | diplomas/certificados | Emisor, fecha, revocación, alertas |
| B3.6 | Mentorías y feedback 180°/360° | mentoring, kit manager | Consentimiento y acceso segmentado |
| B3.7 | Plan de sucesión y academia de partners | planes de carrera, membresías | Cero decisiones automáticas de empleo |
| B3.8 | Medición de impacto y ROI verificable | BI, learning_metrics | Línea base, muestra, metodología |

## B3.1 · Implementación
- Nueva función pura `trainingCoverage`, calcula cobertura de práctica sin inventar empleabilidad.
- Nueva vista `/teams/[organizationId]/readiness`, usa exclusivamente filas visibles del RPC con `p_org`/`p_actor`.
- Identificadores para consulta privilegiada de perfil derivados solo de la población devuelta por el RPC, además del filtro por compañía activa.
- Tests unitarios y estáticos de acceso; integración desde la página existente de habilidades.
- No hay migración SQL, escritura de base de datos ni cambios de cobros.

## QA/Go-No-Go
1. Node test, TypeScript, Next build en SHA exacta.
2. QA E2E: owner/admin/manager/supervisor/learner, dos organizaciones, roles cruzados, perfiles sin práctica y registros vacíos.
3. Móvil real 320/360/390/412, tableta, teclado, lector de pantalla y ambos temas.
4. Precisión semántica: cobertura formativa NO equivale a preparación laboral, certificación ni ascenso.
5. Mantener PR draft, NO tocar PR #76, Stripe Live, Supabase producción o main sin puerta de QA.

## Por decidir
- Peso de proyectos revisados vs prácticas automáticas para lectura empresarial.
- Autoridad/firma/caducidad de revisiones humanas.
- Confidencialidad, mínimo de participantes y retención del feedback 180°/360°.

## B3.2 · Planes de formación (código, sin aplicar)

- Migración `20261024130000_training_plans.sql`: `training_plans`, `training_plan_items`, `training_plan_targets` y columna `learning_assignments.training_plan_id`. Sin acceso de cliente.
- Gestionan planes owner/admin/manager/supervisor activos. Cada persona del plan debe ser gestionable por quien guarda o activa (`organization_access.can_manage`), comprobado al guardar y de nuevo al activar.
- Activar crea asignaciones normales con plazo a las 23:59 de CDMX; repetir no duplica y conserva el plazo más cercano. Cerrar no borra asignaciones ni evidencia. Todo queda en `organization_audit_log`.
- Avance por persona: evidencia completada o revisión humana (manager/admin). Es seguimiento formativo, sin ranking ni decisiones laborales.
- Pantallas `/teams/[org]/plans` y `/teams/[org]/plans/[id]`, enlazadas desde Habilidades del equipo. Traducciones EN/PT/FR, incluidas las pendientes de B3.1.

## B3.3 · Academias privadas por empresa (código, sin aplicar)

- Migración `20261024140000_company_academies.sql`: `organization_academies` (título, bienvenida, acento, publicada) y `organization_academy_items` (actividades del catálogo, recursos https y notas, por sección y opcionalmente por puesto).
- Leen solo personas activas de la organización y solo si está publicada (RLS). Editan owner/admin o quien tenga `can_brand`, comprobado también en SQL. Todo cambio queda en la bitácora.
- Reutiliza el logo y la portada existentes; Garciloga siempre visible («con Garciloga»). El acento se rechaza si no deja leer texto blanco (contraste < 4.5:1).
- Editor en texto (`# Sección`, `- actividad:`, `- recurso:`, `- nota:`, `[puestos: …]`) para que funcione en el celular; los errores señalan la línea.
- Cursos propios de la empresa: se conectarán con el editor de cursos de AC-07 (PR #194) cuando ambas ramas estén integradas.

## B3.4 · Matriz por competencia con evidencia validada (código, sin migración)

- Ya existía la matriz por persona (`CompetencyMap`) con niveles que exigen revisión humana para pasar de 2. No se duplicó.
- Nueva vista `/teams/[org]/evidence`: personas por nivel oficial en cada competencia, cuántas tienen nivel provisional por encima (candidatas a revisión humana) y, por competencia, la evidencia validada con actividad, puntaje, quién revisó y fecha.
- Exportación CSV `/teams/[org]/evidence/export` para auditoría, con celdas tipo fórmula neutralizadas y sin caché.
- Lectura con el cliente RLS del propio manager (`organizationView`), así solo aparecen personas que puede ver. No requiere migración.

## B3.5 · Credenciales internas con vencimiento y renovación (código, sin aplicar)

- Migración `20261024150000_internal_credentials.sql`: `organization_credentials` (nombre, qué acredita, vigencia en meses, actividades de renovación) y `organization_credential_awards` (historial completo: otorgada, renovada, revocada).
- Definen owner/admin. Otorgan o renuevan owner/admin/manager/supervisor que puedan gestionar a la persona; nadie se otorga a sí mismo y siempre con evidencia escrita. Revocar exige motivo. Todo en la bitácora.
- Renovar reemplaza al otorgamiento vigente (índice único de «uno vigente») y conserva el historial.
- Tarea diaria `credentials.reminders` en el ejecutor existente: aviso en la app 30 días antes, una vez por otorgamiento, y asignación de las actividades de renovación con fecha igual al vencimiento.
- `/teams/[org]/credentials`: cada persona ve las suyas; gestores ven su equipo ordenado por vencimiento. No son certificados de Garciloga ni cambian puesto, sueldo o permisos.

## B3.6 · Mentorías internas y feedback 180°/360° con consentimiento (código, sin aplicar)

- Migración `20261024160000_feedback_and_mentoring.sql`: `feedback_requests`, `feedback_reviewers` y `mentoring_pairs`. Sin acceso directo del cliente: todo pasa por funciones con la identidad verificada en el servidor.
- Consentimiento: solo la persona evaluada inicia su feedback y elige a quién invita. 180°: ella y su manager directo. 360°: además 3 a 12 colegas reales (mismo manager, reportes o mismo equipo), validados en SQL; no se abre el directorio completo.
- Anonimato en SQL (`feedback_results`): colegas y reportes solo se muestran con 3+ respuestas del grupo, sin nombre y en orden aleatorio. Su manager solo ve resultados si ella los comparte (y puede dejar de compartir).
- Sin puntajes: fortalezas, mejoras y ejemplo. No se usa para desempeño, sueldo ni ascensos.
- Mentorías internas: cualquiera propone a un colega, la otra parte acepta, cualquiera termina. Avisos en la app al invitar y al proponer.
- `/teams/[org]/feedback`, enlazada desde Habilidades del equipo; los avisos llevan ahí a cualquier persona.

## B3.7 · Sucesión y academia de partners (código, sin aplicar)

- Migración `20261024170000_succession_and_partners.sql`.
- Sucesión: owner/admin definen puestos clave (por qué son críticos, quién los ocupa, puesto de referencia) y nominan candidatos con preparación estimada por una persona y motivo visible para la persona. La persona candidata acepta, rechaza o deja de participar; la banca solo cuenta a quienes aceptaron. Nadie se nomina a sí mismo y quien ocupa el puesto no es candidato. Puede enlazarse un plan de formación (B3.2). La brecha frente al perfil de referencia es informativa. Sin decisiones automáticas.
- Partners: `organization_memberships.member_kind` (`employee`/`partner`), lo cambian owner/admin (no a sí mismos ni a otros owner/admin). La academia admite `[para: partners]` y `[para: empleados]`; los partners ven su contenido y quedan fuera de colegas para feedback/mentoría y de la sucesión.
- `/teams/[org]/succession` y sección «Partners externos» en el editor de la academia.

## B3.8 · Impacto y retorno con línea base (código, sin aplicar)

- Migración `20261024180000_impact_studies.sql`: `impact_studies` (métrica, unidad, dirección, plan evaluado, periodos, costo, valor por unidad, notas de método) e `impact_measurements` (promedio, tamaño de muestra y fuente por grupo y periodo). Sin datos por persona; solo owner/admin.
- Cálculo (`lib/impact-study.ts`): con grupo de comparación, diferencia en diferencias; sin él, antes y después. Beneficio = mejora × valor por unidad × casos medidos; retorno = (beneficio − costo) ÷ costo, solo si ambos existen.
- El resultado muestra el método con los números usados y sus límites: sin comparación, muestras < 10, y «correlación no es causalidad».
- `/teams/[org]/impact`, enlazado desde Habilidades del equipo.

## Estado del Bloque 3

B3.1 a B3.8 con código, pruebas y build en esta rama. Nada aplicado en Supabase ni desplegado.
