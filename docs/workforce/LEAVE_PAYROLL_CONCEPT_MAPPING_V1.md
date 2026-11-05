# Time Off y nómina — clasificación documental V1

**Estado:** PR 584 en borrador. Supabase QA solamente; sin producción.

## Alcance

Un catálogo configurable por empresa registra códigos internos y etiquetas vinculadas al tipo legal exacto de ausencia y a su jurisdicción. Estos códigos NO son percepciones, deducciones, horas pagables ni códigos reconocidos automáticamente por un proveedor de nómina.

El sistema permite asignar un concepto compatible a cada comprobante incluido en un paquete previamente revisado. PostgreSQL verifica que la ausencia esté aprobada, que el comprobante corresponda al paquete y empresa y que la clasificación no mezcle categorías ni jurisdicciones. Se conservan versiones inmutables y claves de idempotencia.

## Flujo de autorización documental

1. RR. HH. prepara los comprobantes y obtiene una primera revisión documental independiente del paquete.
2. Un administrador registra los códigos propios de la empresa y clasifica cada comprobante.
3. Otra persona administradora, distinta de quien preparó el paquete y de quienes hicieron el mapeo, revisa la clasificación. Puede reconocerla o devolverla para corregir.
4. Antes de reconocerla, se comprueba que todos los comprobantes estén clasificados, el manifiesto SHA-256 siga intacto, el periodo de nómina esté disponible y las fuentes sigan vigentes.
5. Una devolución no borra el historial; se permite preparar un paquete nuevo y repetir el proceso. Una revisión aceptada no admite editar clasificaciones anteriores.
6. Si los fichajes o la fuente cambian, la conciliación anterior deja de estar vigente y requiere nueva revisión.

## Estructuras

- leave_payroll_concepts: catálogo legal por tenant, código y descripción.
- leave_payroll_concept_assignments: asignaciones inmutables por paquete y comprobante.
- leave_payroll_concept_reviews: decisión final documental de una segunda persona.

Cada tabla tiene RLS y acceso directo denegado al navegador. Las escrituras pasan únicamente por RPC protegidas con roles y límites por empresa. No se crean exportaciones ni importes.

## API administrativa

- GET /api/v1/leave/payroll/concepts?organizationId=uuid&packetId=uuid: catálogo y clasificación; packetId opcional.
- POST /api/v1/leave/payroll/concepts: código, descripción, categoría legal y jurisdicción.
- POST /api/v1/leave/payroll/packets/:id/concepts: asigna un concepto al comprobante.
- POST /api/v1/leave/payroll/packets/:id/concepts/review: segunda revisión o devolución documentada.

Interfaz: Asistencia → Ausencias → Administración → Paquetes documentales → Ver comprobantes → Conceptos documentales.

## Límites comerciales y legales

No hay proveedor externo de nómina conectado a este mapeo. No existen tarifas, importes, impuestos, cálculo de salario, IMSS, exportación salarial, firma legal o instrucciones de pago. La revisión del concepto NO es autorización de exportación ni de pago. Una futura integración exigirá seleccionar proveedor, validar su catálogo y obtener autorización de nómina independiente antes de activar una ruta externa.

## QA

Migraciones 935–938 aplicadas sólo a Supabase QA. Acumulado del módulo: 39. Las regresiones de clasificación, devoluciones, paquetes, autorización RR. HH. y permisos interiores pasaron en PostgreSQL dentro de transacciones revertidas. Scripts: supabase/tests/leave_payroll_concept_mapping.sql y leave_payroll_concept_rework.sql. Los tests Node y la compilación Next.js aún no tienen resultado confirmado.

**El PR sigue DRAFT y no fue fusionado ni desplegado.**
