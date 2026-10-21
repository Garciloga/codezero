# Plataforma y lanzamiento · puerta de salida F10–F14

Puerta de lanzamiento local, verificable por SHA y sin depender de GitHub Actions (#85 es opcional por decisión del propietario del 19/oct/2026). No despliega, no fusiona, no hace push y no contacta Stripe ni Supabase.

## Piezas

| Archivo | Función |
|---|---|
| `lib/launch-readiness.ts` | Catálogo de 20 puertas (19 obligatorias + #85 opcional) y evaluador puro GO/NO-GO. |
| `scripts/launch-static-checks.mjs` | Comprobaciones estáticas: cabeceras/CSP y previews de Vercel (F10), fuente Android release (F12), páginas legales y sitemap (F13). |
| `scripts/launch-gate.mjs` | Runner local: ejecuta las puertas locales sobre `HEAD`, guarda logs con SHA-256, fusiona evidencia QA/humana y escribe el reporte. |
| `tests/launch-readiness.test.mjs` | 15 pruebas: reglas, regresiones estáticas, textos en 4 idiomas y protección de la vista. |
| `app/internal/launch/page.tsx` | Vista interna de solo lectura `/internal/launch` (permiso `engineering.view`, apagada sin `GARCILOGA_INTERNAL_CENTER_ENABLED=1`). |
| `lib/localization/launch.ts` | Textos de la vista en español, inglés, portugués y francés. |
| `lib/launch-evidence-server.ts` | Lee la SHA desplegada (`VERCEL_GIT_COMMIT_SHA`, `LAUNCH_GATE_SHA` o `.git` local) y la evidencia: de Supabase con `LAUNCH_EVIDENCE_STORE=supabase`, si no del archivo local. Sin evidencia o con error = todo pendiente. |
| `supabase/drafts/2026-10/20261021120000_launch_gate_evidence_draft.sql` | **Borrador** de la tabla `launch_gate_evidence`: solo inserción, sin edición ni borrado, sin acceso de clientes. |
| `tests/launch-evidence-postgres.test.mjs` | Prueba la tabla en PostgreSQL en memoria (PGlite): permisos, inmutabilidad, restricciones, duplicados e ida y vuelta GO. |

## Puertas

| Frente | Locales (las ejecuta el runner) | QA / humanas / propietario (evidencia externa) |
|---|---|---|
| F10 Infraestructura | checkout limpio, `npm audit` alto, typecheck, `next build`, configuración de plataforma | GitHub Actions #85 (**opcional**, fuera del denominador) |
| F11 Academia y GRC | `npm run audit:curriculum` | contrato curso/nivel #86 en QA; revisión editorial GRC |
| F12 Android | fuente release sin depuración, HTTP ni secretos | firma comercial; QA en dispositivo físico |
| F13 Legal y comercial | términos, privacidad y reembolsos publicados | revisión jurídica; revisión fiscal/CFDI |
| F14 QA y lanzamiento | `npm test` (suite total de rama, un solo registro) | 35/35 E2E empresariales; Stripe Test; simulacro de rollback; autorización del propietario |

## Reglas (fail-closed)

1. La evidencia solo cuenta para la SHA exacta de 40 caracteres; la de otra SHA queda `STALE`.
2. `skipped` nunca es PASS. Las puertas con conteo exigen `passed === total ≥ mínimo` (E2E: 35).
3. Revisiones humanas y autorización requieren `reviewer` con nombre.
4. Un mismo `artifactSha256` en dos puertas invalida ambas.
5. Gana el registro más reciente; si hay evidencia obligatoria posterior a la autorización del propietario, la autorización se invalida y debe repetirse.
6. Un archivo manual no puede sobrescribir puertas locales: solo las produce el runner.
7. GO = todas las obligatorias en PASS. Cualquier otra cosa es NO-GO (exit 1).

## Uso

```bash
npm run launch:gate                          # todas las puertas locales sobre HEAD
npm run launch:gate -- --skip-build          # sin next build (F10-BUILD queda pendiente)
npm run launch:gate -- --evidence qa.json    # añade evidencia QA/humana de esta SHA
npm run launch:gate -- --report-only         # solo reevalúa la evidencia guardada
npm run launch:gate -- --publish             # además la añade a Supabase (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY)
```

Salida en `.launch-evidence/<sha>/` (ignorada por git): un `.log` por puerta, `evidence.json` y `report.json`.

Formato de evidencia externa:

```json
[{"gateId":"F14-E2E-ENTERPRISE","sha":"<40 hex>","status":"pass","recordedAt":"2026-10-21T18:00:00Z",
  "source":"QA Preview · runner multiempresa","passed":35,"total":35,"artifactSha256":"<64 hex>"},
 {"gateId":"F13-LEGAL-REVIEW","sha":"<40 hex>","status":"pass","recordedAt":"2026-10-21T18:10:00Z",
  "source":"Dictamen jurídico","reviewer":"Nombre de la persona revisora"}]
```

## Vista interna

`/internal/launch` muestra la decisión, el avance por frente y cada puerta con su estado. En local (`npm run dev`) lee `.launch-evidence/<sha>/evidence.json`; en Vercel esa carpeta no se despliega (está en `.gitignore`), así que en servidor la evidencia se guarda en Supabase. Nunca muestra un GO sin evidencia.

## Registro de evidencia en Supabase (preparado, no aplicado)

Tabla `public.launch_gate_evidence`, solo inserción: una corrección es un registro nuevo. `service_role` puede insertar y leer; `anon` y `authenticated` no tienen acceso; un trigger impide editar o borrar incluso al dueño de la tabla. Un mismo registro publicado dos veces se ignora.

Activación, en este orden y con autorización del propietario:

1. Aplicar el borrador en **Supabase QA** y correr el Security Advisor.
2. En QA: `npm run launch:gate -- --publish` con las claves de QA y `LAUNCH_EVIDENCE_STORE=supabase` en el entorno de Preview; comprobar `/internal/launch`.
3. Mover el archivo a `supabase/migrations/` (la prueba que lo impide se actualiza en el mismo cambio), aplicarlo en producción y activar `LAUNCH_EVIDENCE_STORE=supabase` en Vercel.

Mientras la variable no esté activa, la vista sigue leyendo solo el archivo local. Si está activa pero la tabla no existe o falla la lectura, muestra un aviso y todas las puertas pendientes.

## Límites

Las comprobaciones estáticas prueban configuración en el repositorio, no comportamiento en producción, en un dispositivo o ante un tribunal. Un GO de esta herramienta es condición necesaria para entrar a la Zona de abordaje (PR #76), no autorización de despliegue por sí mismo.
