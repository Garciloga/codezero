# SkillProof — Pasaporte Profesional V2

## Mejoras sobre la plataforma existente
El Pasaporte privado `/pasaporte` ya muestra competencias, evidencia revisada, proyectos y certificados. SkillProof `/skillproof` ya ofrece solicitudes de revisión humana independiente y enlaces verificables con fecha de caducidad y revocación voluntaria. No se duplican esos servicios ni se modifica la autoridad del SQL/RPC para aprobar.

### Nueva sección del pasaporte
- Resumen con número de **SkillProof aprobadas** y **solicitudes pendientes**, sin confundirlas con competencia demostrada por la matriz ni certificados emitidos.
- Para cada validación aprobada: nombre de competencia, cantidad de evidencias validadas y fecha de decisión. Para cada solicitud pendiente: competencia y fecha de solicitud.
- Rechazadas y revocadas no cuentan como aprobadas. Las solicitudes sin decisión no se transforman en aprobaciones.
- Desde el pasaporte el usuario puede abrir `/skillproof` para solicitar revisión y, una vez aprobada, compartir exclusivamente con su consentimiento mediante enlaces verificables que caducan y se pueden revocar.
- Diseño responsive claro/oscuro y texto ES/EN/PT/FR.

### Privacidad y permisos
- `accountNavigation` con perfil activo; Supabase de sesión del titular.
- Query explícita `.eq('organization_id',org).eq('subject_id',account.user.id)` sobre `skillproof_proofs`, con RLS ya existente.
- Nuevo motor de representación `passportProofSummary` falla cerrado cuando un registro pertenece a otra persona u organización, está malformado, tiene evidencia inválida o la consulta falla.
- No hay lectura por service-role ni cambios en validadores, roles, revisión humana, RLS, esquema o Stripe.
- Solo se renderiza esta sección cuando `CODEZERO_SKILLPROOF_LINKS=1`; no se activa el módulo por un cambio visual.

### Release
- `tests/passport-skillproof-summary.test.mjs` integrado al prebuild. Cubre cambios de estado, rechazo/revocación, privacidad multiempresa, datos faltantes, consistencia de la vista y traducciones.
- Compilación Next.js, TypeScript y Vercel Preview requeridos para pasar a Zona de abordaje.
- E2E y GitHub Actions omitidos por autorización explícita del propietario; no significa que se hayan certificado.
- No fusionar a `main` ni desplegar a producción hasta orden expresa.

## Orden de módulos solicitado
1. Mi Evolución — PR #377.
4. Logros compartibles — PR #378.
6. Misiones cooperativas — PR #379.
7. SkillProof — este PR.

Cada desarrollo se mantiene independiente y arranca desde el mismo main estable. Al fusionar en secuencia, reconciliar enlaces y resolver cualquier conflicto si aparece, sin saltar las pruebas disponibles.
