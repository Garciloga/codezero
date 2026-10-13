# Garciloga QA Windows · Corrección de compatibilidad de perfil existente

Fecha: 13 de octubre de 2026. **Exclusivamente** PostgreSQL del contenedor local `supabase_db_codezero-workspace-sandbox`. Nunca Supabase Cloud, Vercel ni Stripe.

## Evidencia SQL recibida

El usuario ficticio creado en la Lenovo pasó **7/7 indicadores** de consulta de solo lectura:

| Comprobación | Resultado |
|---|---|
| `auth_user_exists` | true |
| `profile_exists` | true |
| `monthly_usage_exists` | true |
| `name_saved` | true |
| `free_plan` | true |
| `active_status` | true |
| `email_confirmed` | true |

Las columnas ausentes en `public.profiles` son **exactamente cuatro**: `avatar_version`, `billing_status`, `learning_position_key`, `stripe_cancel_at_period_end`. No volver a registrar ni modificar la contraseña.

`app/profile/page.tsx`, `app/dashboard/page.tsx` y `lib/organization-server.ts` solicitan columnas que no existen en la base local; PostgREST puede rechazar toda la selección. Por eso el panel mostró valores vacíos a pesar de existir el perfil.

## Solución en la rama Draft

- `supabase/local_qa_drafts/060_profile_parity_additive.sql` **no es una migración de producción**. Añade únicamente las columnas faltantes, con tipos derivados de la fuente: `avatar_version uuid`, `billing_status text`, `learning_position_key text`, `stripe_cancel_at_period_end boolean not null default false`.
- Protección preflight dentro de una sola transacción: guard explícito, PostgreSQL `postgres`, tablas `auth.users`/`public.profiles`/`public.usage_monthly`, usuario existente, trigger local, RLS y grants seguros; exige que las **cuatro** columnas estén ausentes. Una reparación parcial no es automática.
- Protección postflight: confirma tipos, RLS, permiso de editar `full_name`, inexistencia de nuevos grants de `UPDATE` en cuatro columnas, restricción de SELECT para `anon`, perfil y nombre persistentes. Una excepción revierte toda la transacción; se recarga caché PostgREST con `NOTIFY pgrst, 'reload schema'`.
- `scripts/garciloga-local-profile-parity.mjs`: requiere **bandera explícita**, rama exacta, checkout limpio, migraciones deshabilitadas, sin variables cloud/productivas, puertos Docker solo loopback y contenedor con **nombre exacto**. `--check-local-only` inspecciona sin cambios; `--apply-local-only` aplica únicamente al Docker local. No imprime registros o credenciales.
- `tests/garciloga-local-profile-parity.test.mjs`: contratos offline; adicionalmente `scripts/qa-account-postgres-ci.sh` ensaya el SQL sobre PostgreSQL 17 desechable con un usuario sintético, verifica conservación de nombre/plan/estado/consumo, grants y rechazo de segunda ejecución.
- **No** volver a correr `--apply-local-foundation`, `db reset`, `db push` ni otras migraciones. No usar Supabase Studio para aplicar este archivo ni ejecutarlo en la nube.

## Pasos en Lenovo (solo después de CI aprobado)

En la ventana donde se ejecuta Next.js, presionar `Ctrl+C` para detener **únicamente** la web, sin cerrar Docker.

```powershell
Set-Location (Join-Path ([Environment]::GetFolderPath('Desktop')) 'garciloga-qa-local')
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Detener: Git no actualizado' }
node --test tests/garciloga-local-profile-parity.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Detener: prueba de seguridad fallida' }
node scripts/garciloga-local-profile-parity.mjs --check-local-only
if ($LASTEXITCODE -ne 0) { throw 'Detener: preflight local no aprobado' }
```

Resultado esperado: `LOCAL_PROFILE_PARITY_MISSING_4`. En ese caso, **únicamente**:

```powershell
node scripts/garciloga-local-profile-parity.mjs --apply-local-only
if ($LASTEXITCODE -ne 0) { throw 'Detener: conciliación no aprobada' }
node scripts/garciloga-local-profile-parity.mjs --check-local-only
```

Esperar `LOCAL_PROFILE_PARITY_APPLIED` y después `LOCAL_PROFILE_PARITY_ALREADY_PRESENT`. Si el primer chequeo ya muestra `ALREADY_PRESENT`, omitir `--apply-local-only`.

Reiniciar solo la aplicación:

```powershell
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Con `Ready`, abrir `http://127.0.0.1:3000/profile`, refrescar. Deben reaparecer nombre sintético, rol, plan `free` y estado `active`; el falso `Estado de facturación: pendiente` debe desaparecer para cuentas gratuitas. Verificar dashboard y no declarar finalizada una ruta con 0 % (corrección de frontend separada ya en Draft).

## Resultado real: aplicado y verificado en Lenovo (13/oct/2026)

**Evidencia directa del usuario (captura PowerShell):**

- `node scripts/garciloga-local-profile-parity.mjs --apply-local-only` devolvió `code=LOCAL_PROFILE_PARITY_APPLIED`, `local_schema_modified=true`, `personal_values_displayed=false`, `e2e_certified=false`, `production_approved=false`.
- La comprobación inmediatamente posterior `node scripts/garciloga-local-profile-parity.mjs --check-local-only` devolvió `code=LOCAL_PROFILE_PARITY_ALREADY_PRESENT`, `local_schema_modified=false`, `personal_values_displayed=false`, `e2e_certified=false`, `production_approved=false`.
- Los dos guards de PowerShell que verifican `$LASTEXITCODE` pasaron sin detener el flujo.
- **Dictamen:** paridad de cuatro columnas **APLICADA Y VERIFICADA en Supabase Docker local**, no aplicar una segunda vez. El `local_schema_modified=false` del segundo comando es correcto porque solo consultó.
- Todavía no hay evidencia de la pantalla `/profile` posterior ni de sesión después de un cierre/reinicio de navegador; conservar ambos como pendientes. El plan Free debe mostrar nombre, rol, estado y plan tras recuperar la consulta. Según `app/profile/page.tsx`, «Estado de facturación: pendiente» solo aparece cuando `profile?.plan_name !== "free"`, por lo que debería desaparecer al recuperar el plan verdadero; esto debe confirmarse en navegador.

**Siguiente comprobación humana:** Si la web local ya responde en `http://127.0.0.1:3000`, simplemente refrescar `http://127.0.0.1:3000/profile` y luego `/dashboard`; no abrir otro servidor que provoque `EADDRINUSE`. Si la web está detenida, iniciar una sola instancia: `npm run dev -- --hostname 127.0.0.1 --port 3000`, esperar `Ready`, abrir esas dos páginas y ocultar email y tokens en capturas. Si aparecen advertencias sobre archivos generados (`next-env.d.ts`, `docs/localization-section-sizes.json`), no hacer `reset` ni eliminar el stash previamente guardado sin examinarlo.

## Validación visual de perfil: APROBADA (Lenovo, 13/oct/2026)

**Evidencia directa: captura aportada por el propietario en `http://127.0.0.1:3000/profile`.** Tras aplicar paridad, el panel muestra el usuario de pruebas de forma coherente: `Nombre: Prueba Garciloga 01`, `Rol: user`, `Plan: Free`, `Estado de cuenta: Activo`, campo de nombre precargado, avatar iniciales PG y Free en menú lateral. El anterior mensaje engañoso `Estado de facturación: pendiente` ya no aparece. **Dictamen: recuperación visual de perfil APROBADA.** Los datos del perfil permanecían guardados desde el registro original; el desajuste de columnas impedía mostrarlos.

**No certificado todavía:** guardado de cambios de perfil, carga de avatar, logout/login, persistencia después de cerrar sesión, recuperación de contraseña, controles de acceso cross-user, ruta de aprendizaje post-actualización ni cobros. El enlace para administrar seats está visible para `role=user`, pero no implica que esa persona tenga permisos para completar operaciones. No concluir riesgo/seguridad sin recorrer autorización y RLS. `e2e_certified=false`, `production_approved=false`. No repetir migración local.

**Siguiente comprobación segura:** abrir `http://127.0.0.1:3000/dashboard`, verificar saludo con el nombre correcto y que no se muestre ruta completada con progreso 0 %. Posteriormente, con contraseña QA disponible y sin compartirla, usar botón Salir, revisar redirección de ruta protegida e ingresar otra vez como el mismo usuario sintético.

## Reingreso reportado y dashboard restaurado · evidencia humana posterior

El propietario informó **«Lo logramos»** tras la instrucción de cerrar sesión y volver a entrar; aportó captura del dashboard `http://127.0.0.1:3000/dashboard` donde aparecen el nombre sintético `Prueba Garciloga 01`, plan `free`, navegación, `0` niveles, `0h`, `0%` y el mensaje corregido **«Aún no hay actividades disponibles»**. **Aprobado:** renderizado del dashboard y consulta del perfil/plan en sesión autenticada, con reingreso reportado por el responsable. La imagen no demuestra por sí sola que la ruta estuviera bloqueada al cerrar sesión; ese control y el flujo de recuperación de contraseña requieren ensayos explícitos antes de certificación.

**No listo todavía para clientes:** catálogo de lecciones local aparece sin actividades publicadas/asignadas; hay que diagnosticar si faltan datos o permisos (sin extrapolar a producción). `e2e_certified=false`, `production_approved=false`.

## Límites de certificación

La existencia del usuario, confirmación de correo y sesión local están sustentadas; **no** se ha comprobado aún un cierre de sesión seguido de nuevo acceso, recuperación de contraseña, aislamiento entre dos identidades ni los recorridos completos. Se conserva `e2e_certified=false`, `production_approved=false`; sin despliegue ni permisos de pago. La compatibilidad del conjunto de módulos del producto sigue incompleta.
