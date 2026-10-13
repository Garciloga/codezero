# Garciloga · Administración de empresas y empleados
Fecha: 13 de octubre de 2026. Estado: borrador de código; no desplegado.

## Funcionalidad existente reutilizada
- Contratos, empresas, límites de asientos y validez.
- Invitación por correo verificado, reintento, aceptación y revocación.
- Dueño, administrador, gerente, supervisor y colaborador.
- Jerarquía, equipos, permisos, marca y auditoría.
- Cambios individuales de rol, puesto y estado mediante la RPC existente update_workspace_member_details.

## Este lote
- Vista /teams/{organizationId}/employees: dueño/admin activo dentro de la empresa, sin concesión de acceso a un administrador global que no sea miembro.
- Búsqueda por nombre, filtros de rol y estado, paginación (25), personal activo e inactivo.
- Edición de estado/puesto/rol, sin borrar la cuenta global o los progresos académicos.
- Resumen del contrato: asientos usados y reservados, cupos, invitaciones pendientes.
- Exportación CSV filtrada (hasta 5000 filas), escape de fórmulas, UTF-8 y sin caché.
- Enlace desde configuración de la compañía y retorno tras edición.
- Pruebas unitarias y controles de seguridad de ruta.

## Protección
Los datos de cada solicitud se limitan a organization_id comprobado después de verificar membresía activa owner/admin con companyContext. Las mutaciones pasan por la ruta existente /api/teams/manage: origen, sesión validada, membresía, permisos y RPC de base de datos. La BD protege al último dueño, a las jerarquías y al cupo durante reactivaciones. Suspender una membresía no suspende los demás tenants de la persona.

No se modifican Supabase cloud, Stripe, SMTP, Vercel ni los datos de clientes. No se ejecutan nuevas migraciones; el módulo utiliza el esquema/RPC existentes.

## Aceptación pendiente en QA aislado
1. Usuarios de empresas A/B; comprobar que búsqueda, CSV y mutaciones no atraviesan límites de empresa.
2. Learner, supervisor, gerente y administrador de plataforma no miembro: vista y CSV denegados.
3. Suspensión y reactivación; comprobar inmediatamente permisos de lectura, contrato, auditoría y cupo.
4. Intento de suspender al último dueño; administrador modificando al dueño; ciclos en jerarquía: rechazo atómico.
5. Invitaciones expiradas, duplicadas o revocadas: capacidad y acceso correctos.
6. CSV adversarial, >5000 filas, UTF-8; paginación con filtros.
7. ES/EN/PT/FR y Android físico/navegadores; accesibilidad con teclado.
8. node --test tests/company-employee-roster.test.mjs, npm run typecheck, build, Security de SHA exacta.

Los 17 recorridos E2E comerciales siguen sin certificarse. Sin fusionar a main ni desplegar a producción; no se facturan servicios nuevos.
