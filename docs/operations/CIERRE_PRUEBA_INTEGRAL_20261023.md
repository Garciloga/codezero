# Cierre · Prueba integral · 23 de octubre de 2026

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

## C.1 a C.3 · Prueba integral por rol en QA ✅ (36/36)

`scripts/qa/role-e2e.sql` crea, dentro de un bloque que siempre se revierte, seis cuentas de prueba: Owner, Finanzas, manager, persona, par y persona de otra compañía. También crea dos compañías con jerarquía real (`rebuild_organization_access`). Después recorre las reglas de los Lotes 1 a 6 con la base y los permisos reales de QA. Al terminar se confirmó que en QA no quedó ninguna cuenta, compañía, intento ni confirmación.

- **Laboratorios y formación por puesto:**
  - un intento reintentado se guarda una sola vez;
  - una persona de otra compañía no puede registrar práctica ni ver el avance;
  - el manager sí ve el avance de su equipo.
- **Onboarding:**
  - el manager y el owner confirman hitos;
  - la persona misma, un par y alguien de otra compañía no pueden;
  - solo quien puede confirmar ve los botones;
  - cada confirmación queda auditada.
- **Diploma:** QA acepta la firma por número de bloque y exige los requisitos (`BLOCK_INCOMPLETE`).
- **Con sesión** (RLS simulado):
  - la persona solo ve sus intentos y sus hitos;
  - no puede leer el libro de Finanzas, la cola de operación ni los correos;
  - no puede escribir calificaciones ni ejecutar funciones del servidor;
  - Finanzas tampoco lee el libro directamente: lo lee el servidor según el permiso.
- **Sin sesión:** las 11 tablas sensibles responden «denegado» y las FAQ públicas siguen legibles.

**Hallazgo corregido:** el primer recorrido encontró que un *manager* de equipo podía ver a su gente, pero no confirmar sus hitos de onboarding, porque `can_manage` solo existe para owner/admin. La corrección es aditiva: `20261023160000_onboarding_managers_confirm.sql` agrega `onboarding_can_confirm`, `set_onboarding_milestone_v2` y `onboarding_state_v2`. Quedó aplicada en QA y producción y la app ya usa las funciones v2.

**Alcance:** la prueba cubre las reglas de autorización y datos con la base real de QA. Las pantallas con sesión no se recorrieron en el navegador, porque eso requiere la llave de servidor de QA en un preview. Las pantallas sí se verificaron sin sesión (login, 401 y 403) y en móvil.

## C.6 · Cierre del roadmap ✅

- Suite completa: **800/800**. Se corrigieron las 5 pruebas que fallaban desde antes en `main`:
  - **Capas de estilo (2 pruebas):** las capas públicas (#160–#162) solo estilan páginas públicas y la prueba ahora lo verifica.
  - **Bandera de Finanzas (2 pruebas):** desde #168 hay una bandera propia; ambas banderas siguen requiriendo «1».
  - **Traducciones (1 prueba):** se tradujeron 314 frases de páginas y componentes para clientes a EN/PT/FR. El centro interno (Owner y staff en México) queda marcado como solo en español, igual que los módulos de operación.
- Verificaciones de base de datos: 77 PASS.
- Inventario DAT-01: 11 hallazgos, todos informativos.

## Pendiente fuera del alcance técnico

- **Lote 7.4 a 7.6, publicación en tiendas:** necesita aprobar la compra de Google Play Console ($25 USD, pago único) y Apple Developer Program ($99 USD al año).
- **Prueba con sesión en el navegador:** se puede agregar cuando exista un preview conectado a QA con su llave de servidor.
