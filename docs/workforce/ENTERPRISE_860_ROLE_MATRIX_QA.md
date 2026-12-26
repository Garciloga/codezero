# Enterprise 860 · Matriz de roles probada en QA (bloques 13 y 16)

Fecha: 28 nov 2026. Proyecto QA `garciloga-qa`. Todo corrió en una sola transacción revertida al final (`raise exception 'QA_RESULT…'`): la empresa, las 6 cuentas, la sucursal y la ficha de prueba no quedaron guardadas.

Se creó una empresa con el módulo de asistencia activo y una cuenta real por rol (`auth.users`, `profiles`, `organization_memberships`), más un administrador con membresía inactiva. Cada cuenta llamó a las funciones del plan con su propio `p_actor`.

| Rol | Rotación (`hr_workforce_rotation`) | Puede dar de baja a un colaborador (`company_can_offboard`) | Fichas sin correo (`tt_import_staff_without_email`) | Importar altas (`stage_company_import`) | Política de presencia (`tt_clear_presence_policy`) | Solicitar transferencia (`tt_request_transfers`) |
| --- | --- | --- | --- | --- | --- | --- |
| Dueño | OK | sí | OK | OK | autorizado (`NOT_FOUND`: no había política) | autorizado (`REASON_REQUIRED`: motivo corto) |
| Administrador | OK | sí | OK | OK | autorizado (`NOT_FOUND`) | autorizado (`REASON_REQUIRED`) |
| Gerente | `FORBIDDEN` | no | `FORBIDDEN` | `FORBIDDEN` (sin equipo a su cargo) | `FORBIDDEN` | autorizado (`REASON_REQUIRED`) |
| Supervisor | `FORBIDDEN` | no | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` |
| Colaborador | `FORBIDDEN` | no | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` |
| Administrador con membresía inactiva | `FORBIDDEN` | no | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` |

«Autorizado» significa que la función pasó el control de rol y se detuvo después, en una validación de datos (sin política previa o motivo demasiado corto). La última fila prueba la revocación: al quedar inactiva la membresía se pierden todos los permisos.

Además, en el mismo día:

- Ninguna función RPC del plan es ejecutable por `anon` ni `authenticated` en producción. Solo las llama el servidor con `service_role`.
- Suite integral local: 53/53 PASS. Incluye SQL en PGlite, la concurrencia real en PostgreSQL 16, seguridad, exportación de 5000 tarjetas, recuperación sin conexión, Pocket y Nara.

## Pendiente

- QA de interfaz con estas cuentas en navegador y celular (Pocket y Clásico): NOT RUN.
