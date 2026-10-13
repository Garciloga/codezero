# Garciloga · Roles, permisos y aislamiento multiempresa · borrador 2026-10-13

**Estado:** desarrollo en rama Draft, sin merge, migraciones cloud, Stripe, Auth productiva ni publicación. Esta entrega NO certifica producción ni los recorridos comerciales.

## Hallazgo corregido en aplicación

Antes, organizationView consultaba el RPC workspace_directory con service_role; el RPC original podía devolver **todos** los empleados activos de la misma empresa incluso cuando la jerarquía de quien consultaba solo permitía parte del directorio. Al tratarse de service_role, las políticas RLS no podían proteger esa respuesta.

Ahora el directorio enviado a las vistas proviene del SELECT de organization_memberships con el cliente autenticado y las políticas RLS existentes. También se oculta la navegación corporativa a cuentas con perfil distinto de active.

## Matriz explícita de capacidades

- owner / admin empresarial: organización, miembros, invitaciones, equipos, aprendizaje, marca y auditoría.
- manager / supervisor: consulta y asignación de aprendizaje **solo para personas visibles según RLS**. No administran miembros, equipos ni auditorías.
- learner: lectura de su información y avance conforme a RLS; no administra.
- canViewTeam, canInvite, canBrand: excepciones expresas, estrechas y verificadas en servidor por organización.
- Roles desconocidos, argumentos malformados o grants ausentes: denegación por defecto.
- El dueño de la plataforma y el personal interno siguen regidos por internal-access.ts: **nunca** se convierten automáticamente en propietarios de todas las empresas.

**La matriz no sustituye RLS, ni las comprobaciones de organización, actor y objetivo.** La autorización final usa el usuario obtenido de Supabase Auth, membresía activa, empresa activa y alcance del objetivo; jamás un rol o user_id recibido desde un formulario.

## Corrección de la base (no aplicada)

Archivo: supabase/drafts/2026-10/tenant_workspace_access_remediation.DRAFT.sql

- Conserva las firmas públicas de workspace_directory y workspace_current_levels.
- Restringe los resultados a codezero_private.organization_access para el par organización + actor + objetivo.
- Rechaza cuentas suspendidas, miembros dados de baja y empresas inactivas aunque existan filas de acceso desactualizadas.
- Ambas funciones siguen SECURITY INVOKER y service_role-only; no añade grants al frontend.
- Bloqueo de sesión explícito local QA y fuera de supabase/migrations.
- No cambia Stripe, suscripciones, precios, cuotas, Auth, políticas RLS productivas ni storage.
- Requiere revisión de migraciones, paridad del esquema y prueba real local **antes** de considerar activación de base; no ejecutar en cloud.

## Evidencia de pruebas preparadas

1. tests/garciloga-tenant-authorization-draft.test.mjs: matriz completa de cinco roles, grants, usuarios con múltiples empresas, jerarquía, suspensión, contratos SQL y lectura de aplicación.
2. tests/garciloga-tenant-rpc-pg.test.mjs: PostgreSQL embebido PGlite con empresas A/B, miembros sintéticos, propietario, gerencia, colaboradores, suspensión, baja, empresa desactivada y prohibición de ejecutar RPC mediante anon/authenticated. No usa conexión cloud.
3. Ejecutar en CI del commit exacto: npm test, npm run typecheck y npm run build. No atribuir PASS sin consultar GitHub Actions.
4. Prueba E2E local completa pendiente: dos organizaciones con usuarios Auth reales, al menos un owner/admin, manager, supervisor y learner; cambiar de sesión y de tenant; verificar SELECT y escrituras prohibidas mediante cliente real, no solo UI.

## Criterios para aceptar el frente

- Ningún usuario de empresa A puede leer, modificar o inferir empleados, avances, invitaciones o archivos privados de empresa B.
- Gerencia: descendientes autorizados; supervisor: reportes directos; colaborador: solo su propio aprendizaje, con la excepción de los equipos expresamente delegados.
- Cambiar la cookie de organización o mandar un ID de otra empresa nunca amplía privilegios.
- Los accesos se revocan al suspender usuario, membresía, empresa o grant; especial atención a filas materializadas antiguas.
- No se delega mediante JWT user_metadata. La service key nunca sale al cliente.
- Nada se marca certificado antes de verificar CI verde, RLS real, roles impersonados, pruebas negativas de los RPCs, cobertura E2E y revisión de seguridad.
- Acciones de administrador, invitaciones, cambios de rol/organigrama y acceso delegado mantienen auditoría trazable.

## Riesgos pendientes

- La propuesta SQL todavía no está aplicada a una base de QA con esquema Enterprise completo.
- Integrar CI del HEAD y pruebas Windows Docker de Supabase Auth/RLS; revisar cambios concurrentes de otras ramas Draft.
- Revisar privilegios efectivos a nivel de columnas para tablas del piloto Free y nuevas tablas Enterprise, así como el aviso de secretos de pruebas reportado por GitGuardian en otra rama.
- Validar matriz de diez funciones **internas** por separado de los cinco roles **empresariales**.
- Sin autorización para producción, merge ni consumos pagados.

## Relación con trabajos previos

Se reutilizan organization_memberships, codezero_private.organization_access, organization_team_grants, RLS, platform_staff y el piloto QA Windows. Sin tablas empresariales paralelas, sin nuevos productos y sin migraciones automáticas.
