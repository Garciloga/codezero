# Perfiles móviles por empresa · Garciloga (5 noviembre 2026)

## Requerimiento
Conservar **dos experiencias móviles completas**:
- **Clásico:** la versión móvil actual, su inicio y navegación conocidos.
- **Pocket:** la experiencia nueva, con Mi día y Clock In/Time Tracking, Time Off y Documentos laborales como áreas principales, Decisiones progresivas y Mi progreso, más Pulso como herramienta complementaria.

**El propietario o administrador de cada empresa elige cuál se ofrece a sus empleados desde su Perfil y los Ajustes de esa empresa.** No hay borrado, migración de datos personales ni cambio de plan al alternar.

## Regla de producto y precedencia
1. Si `GARCILOGA_MOBILE_PAUSED=1`, se muestra la experiencia Clásica como opción de emergencia sin cambiar la preferencia almacenada.
2. Si el usuario tiene seleccionada una organización activa y esa organización guardó `pocket`, la barra personal móvil muestra Inicio/Mi día/Decisiones/Progreso. Si guardó `classic` o no hay un registro o la consulta falla, permanece **Clásico**.
3. Si el usuario **no pertenece a ninguna organización**, su Pocket personal previo permanece activo cuando no está pausado. La preferencia de una empresa no altera otras empresas ni cuentas personales.
4. Se selecciona la organización desde el contexto de `accountNavigation()` (membresía validada), no desde un ID escogido en la URL de la barra. Cambiar de compañía refresca el perfil aplicable.
5. Los espacios team/company/platform y los permisos originales continúan intactos. Los caminos de navegación cambian, **no** la autorización del endpoint. Ninguna empresa puede conceder Time Off, Documentos, Prisma u otros derechos que no tenga su contrato.

## Implementación
- `supabase/migrations/20261105081000_company_mobile_experience.sql`: tabla `organization_mobile_experience` con una fila por organización, check `classic|pocket`, predeterminado `classic`, `updated_by` y `updated_at`.
- RLS: lectura restringida a miembros activos de la misma organización y perfiles activos; inserción/actualización exclusivamente por owner/admin de esa organización. Se revocan privilegios indiscriminados de anon/authenticated; authenticated recibe solo SELECT/INSERT/UPDATE y nunca DELETE.
- `organization_mobile_experience_audit`: historial append-only de cambios de modo, consultable solo por owner/admin, sin INSERT/UPDATE/DELETE para usuarios. Trigger registra anterior/nuevo/actor/fecha; se prohíbe cambiar el `organization_id` de la fila existente.
- `lib/company-mobile-experience.ts`: resolución de selección con fallback clásico para empresas sin registro/migración. No usa service-role.
- `app/api/company/mobile-experience/route.ts`: POST con protección de origen/CSRF, formulario acotado, UUID, lista de modos cerrada, `companyContext` owner/admin, perfil activo y rate limit; `upsert` con la **sesión autenticada** para volver a validar RLS en DB. El destino de retorno es fijo (`/profile` o `/teams/:org/settings`).
- `app/profile/page.tsx`: muestra únicamente las organizaciones en las que el usuario es owner/admin; ofrece el selector con respuesta por compañía.
- `app/teams/[organizationId]/settings/page.tsx`: el mismo selector para owner/admin; empleados y managers sin rol admin no ven el control. La UI muestra el modo elegido, dos alternativas y una nota sobre controles de acceso.
- `app/layout.tsx`: consulta el modo de la organización seleccionada, pasa `pocketEnabled` a `VivoShell`, expone `data-mobile-experience` para ocultar el enlace redundante desde el inicio Clásico. No se cambia la experiencia PC.
- Las cuatro funciones principales Pocket y sus dashboards siguen en el PR #583, **dependencia obligatoria** de esta rama.

## Pruebas y despliegue
```sh
npm run test:pocket
npm run typecheck
npm run build
```
`tests/company-mobile-experience.test.mjs` cubre RLS, defaults, rutas de guardado, perfil/admin, preservación del móvil Clásico y pausa global. La prueba está incluida en `prebuild`.

QA funcional pendiente: selección Clásico/Pocket para empresa A y B con el mismo usuario, empleado sin privilegios, owner/admin, usuario inactivo, eliminación de membresía, sin organización, Android WebView y navegador, cambio de sesión y tema claro/oscuro. Verificar las reglas RLS con usuario autenticado real, no únicamente tests estáticos.

### Migración y release
- Se debe aplicar **primero en QA** y comprobar tablas, políticas y grants.
- Producción solo tras aprobación, validación de migración y compilación de Preview. Hasta ese momento el fallback es Clásico, por lo que no se cambia el móvil de ningún empleado por haber fusionado el código solamente.
- El PR es apilado sobre #583: fusionar #583 y luego este PR en orden tras pruebas; nunca mezclar los cambios de app con una base de datos sin migración.

**No se crean dos cuentas/perfiles de identidad.** Son dos **presentaciones del mismo perfil autorizado y sus mismos datos**, elegidas por la empresa. Time Off y Documentos permanecen planeados/no operativos hasta su desarrollo efectivo.
