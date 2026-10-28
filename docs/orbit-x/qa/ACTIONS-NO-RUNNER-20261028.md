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


## Reevaluación posterior al calendario semanal

**Corte de lectura:** 28/10/2026, SHA de maestro `191b931afd8f751f362ab4d3a6bff5e913515a1c` (posterior a los primeros refuerzos del heatmap, previo al ajuste semanal).

| Workflow | Run ID | Job examinado | Job ID | Resultado del log |
| --- | --- | --- | --- | --- |
| CodeZero CI | 40783790632 | build | 123151790252 | 404 `BlobNotFound` |
| CodeZero Security | 40783790444 | Security checks | 123151789506 | 404 `BlobNotFound` |
| Release certification evidence | 40783790319 | evidence | 123151787621 | 404 `BlobNotFound` |

Los tres workflows reportaron `failure`; CI contiene otros tres trabajos de navegadores también fallidos. Los registros de los tres jobs consultados no estaban disponibles mediante el endpoint de GitHub, y su respuesta no permite identificar si el problema es presupuesto, política, permisos, infraestructura o una configuración. No se ejecutó ninguna instrucción de CI reconocible en la evidencia disponible.

**Mitigación sin gastos nuevos:** se añadió `scripts/orbit-x-local-analytics-check.mjs`, lanzador opcional que ejecuta **dos suites Node reales** (comparativa BI y mapa empresarial), tras comprobar que existen los archivos, sin instalar dependencias, sin datos remotos ni usar GitHub Actions. Comando:

```sh
node scripts/orbit-x-local-analytics-check.mjs
```

Devuelve `PASS` (ambas suites realmente ejecutadas), `FAIL` (tests fallidos) o `BLOCKED` (entorno inexistente/incompatible). Se revisaron los contratos del script, pero **aún no se ha ejecutado desde un checkout de este repo**; no presentar como resultado PASS. No es criterio de aceptación obligatorio para P0 ni autoriza producción. El script no cambia secretos, runners, billing, workflows ni ramas.
