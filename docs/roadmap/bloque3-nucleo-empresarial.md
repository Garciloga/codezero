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
