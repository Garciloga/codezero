# Delegación de la firma a Michael

Estado: **BORRADOR PARA TU MERGE · decisión del propietario del 2026-10-27 · nada activo**

## Decisión registrada

- **Dwight (alcance C):** su firma es el QA y su veto. No fusiona ni libera.
- **Michael Scott:** firma (`APPROVED`), autoriza la liberación y **ejecuta las fusiones a `main`**, en cualquier nivel, incluido el 3, sin que el propietario firme cada entregable.
- **Desplegar (`RELEASED`) NO:** Michael nunca despliega por iniciativa propia. Solo lo hace si el propietario emite una **orden de despliegue por tarea** (`office_order_release`). Fusionar no despliega: en este repo `vercel.json` tiene `git.deploymentEnabled: false`.
- **Informe de la Zona de abordaje:** Michael reporta lo aprobado y lo fusionado que espera tu orden (ver abajo).

Esto invierte la regla anterior ("solo el propietario firma"). Por eso el cambio vive en su propio PR, **"Oficina"**, y **lo fusiona solo el propietario**: ni Michael ni ningún otro agente puede aprobar un cambio a los controles de la Oficina.

## Cómo funciona (no es un permiso permanente)

Michael **sigue sin tener** ningún permiso de `FORBIDDEN_FOR_AGENTS` en su ficha. Su firma es una **delegación**: una fila firmada por el propietario, **con vencimiento (1 a 90 días)**, **revocable al instante**, y de solo-anexar.

```sql
-- Firmar por 14 días, hasta nivel 3, exigiendo CI en verde (solo el propietario puede ejecutarlo)
select public.office_sign_delegation(14, 3::smallint, true, 'piloto');
-- Interruptor de emergencia
select public.office_revoke_delegation();
```

## Estados con el nuevo reparto

| Estado | Significa | Quién lo mueve |
|---|---|---|
| `APPROVED` | Aprobada para la Zona de abordaje; **aún no fusionada** | Propietario o Michael (delegado) |
| `READY_FOR_RELEASE` | **Fusionada en `main`, NO desplegada**; espera tu orden | Propietario o Michael, con la fusión registrada (`office_record_merge`) |
| `RELEASED` | Desplegada | Propietario, o Michael **solo con tu orden de despliegue** de esa tarea |

Secuencia de Michael: firma → autoriza la liberación (evento aparte) → fusiona fuera de la base con su credencial de GitHub → registra el SHA de la fusión → la tarea queda lista. Un despliegue solo ocurre después de `office_order_release` del propietario.

## Informe de la Zona de abordaje

`boardingZoneReport()` en código y la vista `office_boarding_zone` en la base listan, ordenadas por riesgo y antigüedad: lo **aprobado pendiente de fusionar** y lo **fusionado esperando tu orden de despliegue**, con SHA, SHA de fusión y tiempo de espera en horas de oficina (`NO MEDIDO` si no hay fecha). Michael lo entrega en el reporte de cierre y en el relevo de la mañana.

## Compuertas que siguen vigentes aunque la delegación exista

| Compuerta | Código de rechazo |
|---|---|
| Delegación firmada, vigente, no revocada y de máximo 90 días | `DELEGATION_INVALID` |
| Michael no firma su propio trabajo | `DELEGATE_SELF_APPROVAL` |
| El nivel de la tarea no supera el tope firmado (hoy 3) | `DELEGATE_TIER_EXCEEDED` |
| QA = PASS de un revisor independiente. **Michael no puede anular QA**; solo el propietario | `DELEGATE_QA_NOT_PASS` |
| Código: lista de archivos cambiados declarada | `DELEGATE_FILES_REQUIRED` |
| Código: CI en éxito **para ese commit exacto**, registrado por un agente independiente con `read:ci` (no por el autor) | `DELEGATE_CI_REQUIRED` |
| Cambios a `lib/office*`, `tests/office*`, `docs/office*`, migraciones de la Oficina y `.github/workflows/` solo los firma el propietario | `DELEGATE_CONTROLS_OWNER_ONLY` |
| La autorización de liberación es un evento aparte de la aprobación | `RELEASE_AUTHORIZATION_REQUIRED` |
| Código: la fusión se registra con su SHA antes de marcar la tarea lista | `DELEGATE_MERGE_NOT_RECORDED` |
| Desplegar requiere tu orden explícita por tarea; las órdenes denegadas no cuentan | `DELEGATE_DEPLOY_NEEDS_OWNER_ORDER` |

Toda acción delegada queda en la bitácora como `DELEGATED by owner (delegation N)`.

## Lo que NO delega (y por qué)

- **Los controles de la propia Oficina y el CI.** Si Michael pudiera aprobar un cambio a sus reglas, podría ampliarse el poder a sí mismo. Es lo que ya prohibía tu prompt maestro.
- **La anulación de QA** (`OWNER OVERRIDE`).
- **Quién firma la delegación:** solo el propietario.

## Límites que debes conocer

1. **Registrar una firma o una fusión no la ejecuta.** La base controla el estado dentro de la Oficina. Fusionar en GitHub lo hace quien tenga esa credencial (Michael necesitaría una con permiso de fusión, y es una decisión tuya entregársela) y desplegar en Vercel requiere además tu orden. La base no puede comprobar que el SHA de fusión sea cierto: lo atestigua el agente.
2. **Hoy Michael no podría firmar código:** GitHub Actions no arranca por facturación, así que no hay CI en éxito que registrar (`DELEGATE_CI_REQUIRED`). Tú puedes firmar la delegación con `require_ci = false`, pero entonces los cambios de código se firman sin evidencia automática.
3. **La lista de archivos y el CI las atestigua un agente**, no un sistema externo. Dwight revisa la lista; la base no puede comprobar que sea cierta.
4. **Nivel 3 sin ojos humanos** incluye cobros, datos de clientes y producción. Un error ahí puede ser irreversible. Opciones que no cambian tu decisión: firmar con tope 2 al inicio, o delegar por pocos días y renovar.
5. **Todo esto aplica cuando la base se aplique**, y donde se aplique lo decides tú (Nivel 3). ChatGPT en el turno nocturno solo está gobernado por su prompt.

## Verificación

- `tests/office-agents.test.mjs`: 30 pruebas (10 de delegación y Zona de abordaje + 1 de coherencia código/SQL).
- Base: sintaxis validada y **35 escenarios** en Postgres embebido (18 previos + 17 de delegación, fusión, orden de despliegue y vista) que simulan al propietario y a cada agente. Se detectó y corrigió un fallo real de lógica nula en la compuerta de CI.
- **No se probó en Supabase** (PGlite es PostgreSQL 18; Supabase corre 17) ni con Auth real.
