# Cierre · Prueba integral · avance al 23 de octubre de 2026

## C.5 · Permisos `anon` sobre datos personales: revocados ✅

- **Antes:** `anon` conservaba permisos sobre nueve tablas con datos personales: `support_tickets`, `support_ticket_messages`, `lesson_progress`, `exam_attempts`, `exercise_attempts`, `project_submissions`, `certificates`, `account_addons` y `support_suggestions`. RLS ya devolvía 0 filas sin sesión, pero era la única barrera.
- **Revisión de código:** ninguna página las lee sin sesión.
  - Las lecturas públicas (`/verify`, el portafolio público y las sugerencias) usan `service_role`.
  - Las páginas con sesión usan `authenticated`.
- **QA:** ya funcionaba sin esos permisos. Se recorrieron sin sesión las 104 rutas estáticas de un build de producción conectado a QA:
  - 11 respondieron 200, 32 redirigieron al login y 59 devolvieron 404 por banderas apagadas en local;
  - el único 500 es la propia página de error (`/_global-error`);
  - el registro no tiene ningún `permission denied`.
- **Producción:** se aplicó la migración `20261023150000_revoke_anon_personal_data.sql`, que solo contiene `revoke`. Después:
  - se comprobó que `anon` ya no tiene permisos sobre las 9 tablas y que `authenticated` conserva los suyos;
  - inicio, preguntas frecuentes y sugerencias siguen respondiendo 200.
- **Inventario DAT-01:** pasó de 20 a 11 hallazgos, todos informativos; no quedan advertencias ni críticos. La prueba de contrato ahora falla si vuelve a aparecer un permiso `anon` sobre datos personales.
- **Reversión:** volver a dar con `grant select on ... to anon`. No hace falta, porque ninguna ruta lo usa.

## C.4 · Móvil (parcial) ✅

En Chromium con vista móvil (390 px) contra un build de producción:
- el service worker se instala y la caché no guarda páginas privadas;
- con el servidor caído se muestra «Sin conexión»;
- no hay desbordamiento horizontal.

Falta probarlo en dispositivos reales con Android e iPhone.

## Comprobaciones sin sesión de las rutas nuevas ✅

| Ruta | Sin sesión | Desde otro origen |
|---|---|---|
| `/api/tool-labs/attempt` | 401 | 403 |
| `/api/onboarding/milestone` | 401 | 403 |
| `/api/diplomas/1/pdf` | 401 | — |
| `/api/internal/finance/finops/export` | 403 | — |

`/growth`, `/role-skills`, `/tool-labs` y `/teams/<id>/onboarding` redirigen al login.

## C.1 a C.3 · Recorrido con sesión por rol: pendiente

Hace falta un ambiente de vista previa conectado a QA con su llave de servidor (`SUPABASE_SECRET_KEY` de QA) y cuentas de prueba por rol: Owner, Finanzas, manager, persona y sin sesión. La llave está guardada como «sensitive» en otras ramas de vista previa; no se descifró ni se copió.

## C.6 · Reporte final: pendiente de C.1 a C.3
