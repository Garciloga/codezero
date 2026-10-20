# Garciloga G3 · Aislamiento multiempresa A/B · QA (19/oct/2026)

## Alcance verificable
- Entorno exclusivo: `garciloga-qa` ref `lfbviwinvgcydgcpfezp`.
- App probada al crear el arnés: Preview Vercel `codezero-po1vvatip-codezerov1.vercel.app`, deployment `dpl_5US64SfThmqpVqzgRe1cZzQSPns2`, SHA de aplicación `cdf2b5c7310453e26dbb657e7a4657a3237b8880`. La rama de scripts cambia sin redesplegar la app.
- Solo QA en Windows, `GET/HEAD` y origen Vercel fijo, nunca `POST/PUT/PATCH/DELETE` ni tráfico a producción/Stripe.
- Suites E2E empresariales G3 **0/35 certificadas a la fecha de crear el arnés**. El arnés nuevo solo comprueba la parte read-only de X-01/X-02; NO acredita completos X-01/X-02 sin escrituras, denegaciones HTTP de endpoints mutables y teardown.

## Cinco identidades de QA
- Empresa A owner: fixture QA03, nuevo archivo local `a-owner.json`.
- Empresa A learner: fixture QA04, nuevo archivo local `a-learner.json`.
- Empresa B owner: fixture QA05, reaprovecha archivo F6 `finance.json`.
- Empresa B learner: fixture QA06, reaprovecha archivo F6 `staff.json`.
- Usuario outsider: fixture QA08, reaprovecha archivo F6 `outsider.json`.
- El archivo F6 `owner.json` corresponde a la plataforma, **no** al fixture de propietario A; no reutilizarlo para ese actor.

El arnés valida nombres de cookies de `garciloga-qa` y la pertenencia a la empresa esperada mediante navegación real. Nunca transmite ni imprime cookies, credenciales o `storageState`. Las dos sesiones adicionales se capturan mediante navegador Chromium interactivo en la PC y se guardan solo bajo `%LOCALAPPDATA%\Garciloga-QA-Sessions\codezero-po1vvatip-codezerov1.vercel.app`.

## Ejecución local autorizada

Desde PowerShell, en la copia local de `Garciloga/codezero`:

```powershell
git fetch origin
git switch --detach origin/draft/g3-tenant-e2e-readonly-20261019
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-g3-tenant-browser-qa.ps1
```

El launcher detecta `finance/staff/outsider`, solicita solo la captura interactiva de `a-owner/a-learner` si faltan, ejecuta pruebas de contrato y luego Playwright autenticado. Para superar SSO requiere `VERCEL_OIDC_TOKEN` vigente en el entorno local o en `.env.local` (no imprimirlo). Si caduca, renovarlo localmente mediante Vercel CLI autenticado.

**Aserciones reales**: listados de equipos por cada actor, página propia según rol, negación de enlaces o acceso directo a la otra empresa, visitante sin empresas y ausencia de excepciones JS. Salida `PASS/FAIL/BLOCKED` sin datos sensibles.

## SQL QA realmente ejecutado antes de incorporar el arnés
- 8/8 intentos ilegítimos de funciones `create_workspace_invitation`, `configure_company_team`, `update_workspace_member` devolvieron `FORBIDDEN` para actor sin el rol o empresa apropiados; se ejecutaron exclusivamente en Supabase QA y se abortaron/revirtieron.
- 2/2 propietarios pudieron crear un equipo de prueba y registrar la correspondiente auditoría en la misma transacción, posteriormente `ROLLBACK`. No se conservaron esos equipos.
- 2 intentos positivos de invitación de los propietarios fallaron con `SEAT_LIMIT_NOT_CONFIGURED`: las empresas A/B ficticias carecen de contrato/cupos. Este es un gate empresarial pendiente; no desactivar límites ni crear contratos comerciales ficticios para falsear una certificación.
- SQL bajo `SET LOCAL ROLE service_role` comprueba reglas de función, **no** que un usuario real pueda invocar esos RPC directamente; el navegador nuevo prueba lecturas/roles con sesiones Auth auténticas sin mutaciones.

## Compuertas restantes antes de certificar 35/35
Las pruebas reales de creación/edición/baja/invitación con éxito, cupos válidos, rollback/limpieza, JWT HTTP para A/B, flujos HR/CRM/BI/notificaciones/soporte, Stripe **Test** y SMTP de pruebas requieren arneses E2E separados, precondiciones y evidencia por ID. Las 18/18 F6 de permisos internos son otra matriz y no se suman a los 35 G3.

**Gobernanza:** GitHub Actions #85 es recomendación no bloqueante. PR #76, `main`, Supabase producción, Stripe Live, mail real y despliegue productivo no se modifican. PR asociado exclusivamente a scripts/documentación QA en Draft.
