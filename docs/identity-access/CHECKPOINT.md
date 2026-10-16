# Frente 1 — Identidad y acceso — checkpoint 2026-10-16

**Rama aislada:** `workstream/identity-access`. Base verificada: `main` a `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`. No se modifica producción, Supabase QA, configuraciones globales, PR #76 ni la Zona de abordaje.

## Alcance implementado en este checkpoint

- `GET /api/identity-access/permissions?organization_id=UUID`: resuelve las capacidades **propias** del usuario autenticado con perfil activo, membresía activa y organización activa; consulta únicamente al usuario y empresa verificados mediante cliente Supabase con RLS, sin `service_role`. Las capacidades son información de interfaz/contrato; **nunca** sustituyen la autorización final por fila en RPC/RLS.
- `GET /api/identity-access/sessions`: informa únicamente si la sesión actual se verifica correctamente, sin entregar tokens.
- `POST /api/identity-access/sessions`: petición del mismo origen, sesión verificada y `signOut({scope:'global'})`; invalida las sesiones de refresh. Los access tokens existentes pueden seguir vigentes hasta expirar.
- `tests/identity-access.test.mjs`: seguridad multiempresa, roles, delegaciones, expiración por suspensión, fallos de consulta, guardias de origen, sesión verificada.

## Pruebas y límites de evidencia

Ejecución **local de funciones aisladas**: `node --test tests/identity-access.test.mjs` — 7/7 casos PASS el 2026-10-16 con Node 22. Las pruebas usan dobles Supabase: **no** comprueban conexión real, compilación del proyecto, builds de Next.js, RLS PostgreSQL ni recuperación de correo. Verificar CI del commit remoto antes de cambiar el estado.

## Dependencias pendientes dentro del frente

1. Reunir sin duplicar las implementaciones de recuperación, confirmación de email y cookies SSR presentes en `gpt-work/fast-track-auth-integration-20261015` y `gpt-work/auth-recovery-session-20261015`; revisar conflictos antes de integrar.
2. Hacer pasar registro/confirmación/recuperación/cierre de sesión mediante usuarios y buzones sintéticos; probar sesión vencida y tokens inválidos, sin tocar servicios productivos.
3. Validar con PostgreSQL de pruebas **aislado** el borrador `supabase/drafts/2026-10/tenant_workspace_access_remediation.DRAFT.sql` de la rama `draft/garciloga-tenant-authorization-20261013`; no ejecutarlo en QA compartido.
4. Reforzar operaciones reales de altas/bajas/cambio de rol para que los permisos puedan revocarse con auditoría y protecciones de último owner; la autorización final debe estar en RPC y RLS.
5. Ejecutar typecheck, build, pruebas E2E Auth/RLS y revisión de seguridad de los endpoints añadidos antes de afirmar integración al 100%.

**Estatus: trabajo parcial. No finalizado.**
