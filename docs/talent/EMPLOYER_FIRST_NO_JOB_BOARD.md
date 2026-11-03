# Garciloga Talent — headhunting gestionado exclusivamente por el propietario

## Decisión de producto (3 de noviembre de 2026)

Talent **NO es una bolsa de trabajo ni un marketplace de candidatos**. El cliente empresarial compra el **servicio de headhunting de Garciloga**. El propietario de Garciloga controla personalmente el sourcing, los filtros, entrevistas, roleplays, evaluaciones y selección de candidatos. La empresa no navega por un directorio de personas ni puede solicitar/contactar a un perfil particular antes de contratar el servicio. Ninguna persona se registra voluntariamente para aparecer en un directorio público o empresarial.

## Flujo comercial real

1. Empresa registrada abre `/talent/empresa`, selecciona su organización y la posición oficial de `lib/position-curricula/published.json`. No aparecen perfiles personales, CV, posiciones ajenas ni datos de otros clientes.
2. Empresa indica número de contrataciones, competencias, responsabilidades, criterios medibles y servicio (headhunting integral, búsqueda + shortlist o evaluación complementaria).
3. La solicitud se registra como **draft privado** en Talent Operaciones y CRM. **No inicia servicio facturable ni se genera una factura de inmediato**.
4. El propietario recibe la oportunidad, califica el cliente, define los alcances, propone **honorarios, hitos, anticipo, condiciones de sustitución y vigencia**, y solicita aceptación del acuerdo comercial. Los importes son los aceptados para cada cliente, nunca precios inventados en UI.
5. La empresa **paga a Garciloga** según el acuerdo: por ejemplo un anticipo al inicio y un honorario por shortlist o colocación. El cobro, IVA, factura y conciliación se realizan mediante CRM/Finanzas y la integración Stripe disponible **cuando se configuren y certifiquen**; no se dispara un cargo automático con esta solicitud.
6. Únicamente el propietario usa `/admin/talent/sourcing` para seleccionar fuentes legítimas, prospectar y filtrar personalmente candidatos. Puede registrar prospectos obtenidos legalmente; debe acreditar la base aplicable y la autorización antes de compartir CV o resultados.
7. El candidato recibe **una invitación individual** al proceso específico, acepta/rechaza el tratamiento y qué información se compartirá con la empresa; nunca aparece por defecto en un directorio. Solo ese candidato ve su espacio de entrevistas, evidencias y ofertas. El formulario `enroll` del candidato y `apply` espontáneo responden HTTP **410**.
8. El propietario realiza entrevistas/roleplays/assessment a través de Interview OS, revisa evidencia autorizada y presenta la shortlist en Hiring Room con permisos delimitados por organización y proceso.
9. Se registra la colocación, seguimiento postcontratación, facturación según hitos y posibles servicios posteriores de desarrollo/Academia.

## Permisos y aislamiento

| Actor | Puestos Garciloga | Solicitud de servicio | Sourcing y búsqueda humana | Datos de candidatos | Cobros |
| --- | --- | --- | --- | --- | --- |
| Empresa | Sus posiciones ofrecidas | Sí, con rol y CRM autorizado | No | Solo shortlist consentida para su proceso | Paga a Garciloga |
| Propietario Garciloga | Sí | Gestiona todas sus solicitudes autorizadas | **Exclusivo del propietario** | Solo para el servicio, con permisos y consentimiento | Administra honorarios y facturación |
| Candidato invitado | Su propio proceso | No | No | Solo sus datos y autorizaciones | No se le cobra por estar en Talent |
| Visitante | Marketing comercial | Solicita cotización vía lead | No | No | No |

## Eliminar bolsa y registro voluntario

- Se retiraron del PR las rutas `/talent/participar`, todo el directorio opt-in `/api/talent/directory` y `/api/talent/empresa/[organizationId]/directory`, tarjetas empresariales de candidatos, registro por especialidad y bandeja de solicitudes de perfiles.
- Se eliminó la migración de esos componentes antes de producción. En **Supabase QA** se revirtió la estructura temporal de directorio después de verificar **0 registros**.
- Se conserva el consentimiento **por invitación/proceso** y la red de prospección interna al propietario; no se utiliza como una base navegable por clientes.
- La bolsa laboral anterior queda retirada de la interfaz y el `apply` responde HTTP 410. La política `supabase/manual/20261103_talent_job_board_shutdown.sql` ya se validó en QA; producción exige gate de permisos y pruebas.
- `talent_candidate_enroll_v1` puede seguir existiendo como primitiva de base de datos para el flujo de invitación existente; antes de producción hay que comprobar que no permita crear participación espontánea mediante otro canal directo. **El bloqueo de la API web no prueba por sí solo este cierre SQL**.

## Verificaciones requeridas antes de producción

- Compilación/typecheck y suite de regresión; navegación móvil y escritorio.
- No existe ninguna ruta de registro voluntario o búsqueda de personas empresariales.
- La empresa solo ve sus solicitudes y el catálogo; nunca identidades antes del proceso consentido.
- `/admin/talent/sourcing` y su POST están reservados a `profiles.role = owner`.
- Invitación privada válida, aceptación/rechazo, efecto de revocación, E2E de evaluaciones, shortlist y permisos multiempresa.
- Confirmar el circuito de propuesta → aprobación → Stripe/Finanzas/IVA → hitos. **No afirmar que el pago está automatizado sin certificarlo.**
- Certificar revocación del RPC `apply` e inserciones directas en QA antes de producción.
- Mantener PR sin fusionar mientras no estén claros el build, E2E y la compatibilidad con otras funciones.

## Nota de implementación

El formulario empresarial actual crea un borrador de proceso en Talent Operaciones y funciona como solicitud de cotización. El contrato y el cobro automático por hito de headhunting requieren integración adicional con Finanzas/Stripe y aprobación del propietario; **no están implantados por este PR**.
