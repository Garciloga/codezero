# Frente 1 — Identidad y acceso — checkpoint 2026-10-16

**Rama:** `workstream/identity-access`. Base inicial `main` (`c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`). Sin cambios a producción, Supabase QA, migraciones, archivos compartidos, otros PR ni Zona de abordaje.

## Implementado y conservado

1. Contrato de permisos autenticados por empresa en `GET /api/identity-access/permissions?organization_id=UUID` (usuario, membresía y organización activos, grants de team limitados, fallo cerrado, consulta con RLS y sin service_role). El contrato **no sustituye** permisos por fila ni RLS del resto de Garciloga.
2. Estado de sesión en `GET /api/identity-access/sessions` y revocación global de refresh sessions en `POST /api/identity-access/sessions`, restringido a mismo origen y usuario verificado. Los access tokens existentes pueden seguir vigentes hasta su vencimiento.
3. Recuperados **por SHA exacto** los archivos ya desarrollados en `gpt-work/fast-track-auth-integration-20261015`: registro con `emailRedirectTo`, callback de confirmación PKCE, solicitud neutra de recuperación, enlace saneado y cambio de contraseña con captura de sesión. También se recuperaron los tests de ese dominio. No se arrastraron cambios de entrenamiento, `proxy.ts`, `vercel.json` ni scripts globales.

## Evidencia

- Checkpoint inicial `0786b4c6c5341adfd5624a86286098ffac29573a`: **7/7** pruebas locales aisladas PASS (`node --test tests/identity-access.test.mjs`, Node 22). Los Git blob SHA en GitHub coincidieron exactamente con los archivos ejecutados.
- Archivos de recuperación: su código fue recuperado de la rama fuente sin rehacer implementaciones; sus tests **aún no se han ejecutado en esta rama integrada**.
- No hay certificación de CI para el nuevo HEAD y no se ha ejecutado Auth SMTP, navegador E2E ni RLS PostgreSQL real.

## Pendiente antes del 100%

1. Ejecutar `npm test`, `npm run typecheck`, `npm run build` y revisar CI contra el HEAD exacto.
2. Validar email real en sandbox (duplicados, vencidos, reintentos, fallos SMTP, cuotas), login, cierre de sesión y cambio de contraseña real de punta a punta.
3. Revisar compatibilidad del flujo PKCE con proxies/cookies/redirects sin modificar configuraciones globales unilateralmente; preparar contrato de integración.
4. Validar autorización por fila con dos empresas, cinco roles y grants en Postgres local aislado; recuperar y revisar el borrador `draft/garciloga-tenant-authorization-20261013`, **sin aplicar** migración al QA compartido.
5. Completar y verificar administración de organizaciones, invitaciones, roles, revocación y último owner sin escalar privilegios, más auditoría.
6. Validar rutas protegidas, sesión caducada y E2E de seguridad antes de despliegues autorizados.

**Estado: parcial. No finalizado.**
