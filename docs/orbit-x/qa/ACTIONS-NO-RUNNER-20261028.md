# Orbit X — Diagnóstico de GitHub Actions sin runner (28/10/2026)

**Corte analizado:** PR #284, SHA `24ffba12d8f7174d33372ec84371568f925e4834`.
**Tipo de lectura:** únicamente metadatos de ejecuciones, trabajos y check-runs obtenidos mediante la API oficial de GitHub. **No se cambió la configuración ni se lanzaron workflows.**

## Evidencia

| Workflow | Run ID | Trabajos con fallo | Runner name | Pasos informados | Inicio / fin (UTC) |
| --- | --- | ---: | --- | ---: | --- |
| CodeZero CI | 40771539465 | 4 (build + 3 navegadores) | vacío | 0 por job | 21:23:27–21:23:31 |
| CodeZero Security | 40771539308 | 1 | vacío | 0 | 21:23:27–21:23:30 |
| Release certification evidence | 40771539162 | 1 | vacío | 0 | 21:23:27–21:23:30 |

Los seis trabajos se registraron como **failure**, completados aproximadamente 2–3 segundos después de comenzar, sin runner asignado ni pasos disponibles en la API. Los endpoints de logs no devolvieron una evidencia de error utilizable.

El check independiente **GitGuardian Security Checks** devolvió **success** para ese mismo SHA y resumió **121 commits analizados sin secretos detectados**. Es una comprobación separada; no certifica Semgrep, dependencias ni CI.

## Interpretación conservadora

La evidencia **no acredita que `npm test`, `next build`, Semgrep o las pruebas de navegador se hayan ejecutado**. Es compatible con una interrupción previa a la asignación/ejecución del trabajo, pero **NO identifica la causa**. No afirmar que se deba a facturación, Actions deshabilitado, políticas, permisos o runner agotado sin verificar el mensaje real en la interfaz de Actions.

Posibles comprobaciones **de solo lectura** para la persona con acceso de administración:

1. Abrir el run fallido en Actions y verificar si aparece un error en el nivel de workflow/job o un banner explicativo anterior al runner.
2. Revisar `Settings → Actions → General`, las políticas de ejecución de workflows y el acceso de `ubuntu-latest`.
3. Comprobar límites y presupuestos de GitHub Actions en Billing, **sin configurar cargos ni aumentar presupuesto automáticamente**.
4. Revisar el estado y disponibilidad de runners en GitHub y si la cuenta tiene la ejecución restringida.
5. Una vez conocido el bloqueo, resolverlo con autorización específica; solo entonces evaluar un rerun de diagnóstico (sujeto a los límites/costos aprobados).

Fuentes públicas oficiales:
- https://docs.github.com/en/actions/how-tos/troubleshoot-workflows
- https://docs.github.com/en/actions/concepts/about-actions-policies
- https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository

**Decisión del maestro:** no modificar CI, seguridad, permisos, billing, GitHub Actions ni producción a ciegas. Los tres workflows continúan `FAIL`; estado de integración `BLOCKED` hasta disponer de una comprobación realmente ejecutada. Los análisis estáticos de ramas de Orbit X son preparatorios, no certificación.
