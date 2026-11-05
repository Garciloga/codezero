# Fase 4 — Motor de verificación de capacidades

Fecha: 2026-11-04. Esta rama parte de `feat/matriz-planes-20261104` (Fase 3), que depende de las fases 2 y 1.

## Objetivo
Verificar con seguridad las primeras capacidades de una empresa usando **sus contratos, derechos y roles verdaderos**, sin alterar permisos, cobros o funcionalidades anteriores.

### Componentes
- `lib/capability-decision.ts`: estados explicativos y evaluación pura de capacidad, rol, dependencia y ficha de empleado. Una capacidad desconocida o sin conciliación **no se considera autorizada** por esta capa.
- `lib/capability-decision-server.ts`: lee exclusivamente de la sesión autenticada y los RPC existentes `has_module_access(p_org,p_entitlement)` y `tt_my_context(p_org)`; rechaza contexto empresarial que no coincide con el ID solicitado.
- `app/api/company-capabilities/route.ts`: `GET /api/company-capabilities?organization=<uuid>&feature=<id>` para comprobar una capacidad del propio usuario. Acceso 404 si la empresa no es visible a su sesión, sin exponer existencia de otros clientes. `Cache-Control: private, no-store`. No recibe `user_id` ni `role`.
- Vista empresarial de capacidades: presenta estado de verificación operativo por usuario y muestra botón a una de las tres rutas de Time Tracking **solo si el permiso se verificó**; las páginas y APIs destino vuelven a validar el permiso.
- `tests/capability-decision.test.mjs`: contratos unitarios y pruebas de aislamiento lógico, sin ejecutarse aún por falta de CI disponible.

### Política de roles para los 3 casos conciliados
| Capacidad | Licencia | Rol | Otra condición |
|---|---|---|---|
| `workforce.clockin.record` | `time_tracking` | cualquier rol de miembro vigente | requiere ficha de empleado activa en `tt_my_context` |
| `workforce.timecards.review` | `time_tracking` | owner, admin, manager o supervisor | NO requiere ficha propia de empleado |
| `workforce.schedule.configure` | `time_tracking` | owner, admin, manager o supervisor | acceso a la pantalla de turnos; solo owner/admin pueden cambiar políticas y catálogos, según la RLS real |

`workforce.timecards.review` y `workforce.schedule.configure` dependen funcionalmente de Clock In, pero **no heredan** su requisito de ficha de empleado. La dependencia se valida por la identidad de módulo y derecho compartido.

### Semántica de estados
- `permission_verified` indica que la licencia/rol/condiciones de preflight coinciden con el backend. **No confirma que la función esté desplegada, completa, sin bugs ni habilitada por todas las validaciones de runtime.**
- `entitlement_required`: `has_module_access` reportó false; incluye ausencia, caducidad y asiento sin asignar, sin intentar inferir el motivo.
- `verification_unavailable`: RPC ausente, error de red, evidencia incompleta o dependencia inconsistente => sin conceder.
- `role_required`, `employee_required`: verificaciones específicas basadas en `tt_my_context`.
- `planned`, `reconciliation_required`: la función todavía no tiene una regla comercial/operativa verificada. **No alteran los accesos heredados**.

### Controles de seguridad
- No consulta JWT `user_metadata`, no acepta `actorId` ni rol del cliente, no usa service-role y no introduce RPC `security definer` nuevos.
- Las comprobaciones de derecho en producción siguen en `codezero_private.org_module_access` vía `has_module_access`, y el alcance funcional en `tt_my_context` / RLS de Time Tracking.
- El endpoint nuevo solo informa; nunca es bearer token ni sustituto del guard de cada ruta.
- La organización interna Garciloga **no** recibe bypass en el motor.
- No modifica Free, Starter, Pro, Enterprise, licencias anteriores ni Talent; no se activan cobros.
- Cualquier función futura que no tenga contrato de decisión verificable queda fuera del camino de autorización de esta nueva capa.

### Validaciones requeridas
```sh
node --experimental-strip-types --test tests/capability-decision.test.mjs tests/plan-capability-matrix.test.mjs tests/feature-catalog-navigation.test.mjs tests/suite-taxonomy-navigation.test.mjs
npx tsc --noEmit
```
Ejecutar QA con tres roles operativos más un no-miembro, empresa con y sin licencia, asiento asignado/sin asignar, empleado con/sin ficha y cuenta con dos empresas. Realizar revisión visual móvil/PC y comprobar los cuatro idiomas.

## Paso siguiente
Conciliar más funciones por familias con permisos backend existentes; completar matriz de dependencias reales, ownership y estado desplegado. Solo entonces considerar habilitar un guard compartido en endpoints específicos. Antes de proteger rutas legacy con esta capa, verificar paridad para no bloquear clientes con contratos vigentes.
