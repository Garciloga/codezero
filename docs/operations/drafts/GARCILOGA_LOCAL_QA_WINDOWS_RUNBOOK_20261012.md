# Garciloga · Piloto Free · Windows + Supabase local (BORRADOR)

**Fecha:** 12/oct/2026. **Alcance:** preparación para ACC-01..05, ACA-01..02, SUP-01. NO aprueba producción ni E2E. Basado en el candidato `d7ba538872ff` de PR #67. Esta rama es independiente y requiere sus propias pruebas GitHub. Cero cambios de Supabase remoto, Stripe, Vercel, perfiles o usuarios reales.

## Paso 1 · Preparar una carpeta limpia

Instala **Git, Node.js 20+**, Docker Desktop con WSL2/Linux containers y la **Supabase CLI Windows** (Scoop, siguiendo la [guía oficial](https://supabase.com/docs/guides/local-development/cli/getting-started)). Usa el ejecutable `supabase` instalado con Scoop; esta app no incluye la CLI como devDependency. No ejecutes `supabase link`, `db push`, `db pull`, `db reset --linked` ni otros comandos de base de datos remota.

En PowerShell:

```powershell
git clone -b draft/garciloga-local-qa-windows-20261012 https://github.com/Garciloga/codezero.git garciloga-qa-local
cd garciloga-qa-local
node --version
docker --version
supabase --version
npm ci
```

Nunca copies un checkout que ya tenga `.env` o credenciales de producción. El guard rechazará archivos `.env`, `.env.development` o `.env.development.local` en el repositorio. **No compartas claves, cookies, capturas de `supabase status` ni enlaces completos de correo**.

## Paso 2 · Iniciar únicamente el stack local

Comprueba las opciones de la CLI y arranca la pila de Docker con red restringida a loopback:

```powershell
supabase start --help
.\scripts\windows\garciloga-local-qa.ps1 -StartStack
supabase status
```

El script crea `garciloga-local-loopback` con la opción de binding predeterminado `127.0.0.1` y pasa la red a `supabase start --network-id`. **IMPORTANTE:** esta opción por sí sola NO garantiza el aislamiento: en Windows se observaron contenedores Supabase publicados en `0.0.0.0` y `[::]`. La versión corregida ejecuta **auditoría obligatoria de asignaciones reales** en `docker inspect`; si detecta un puerto no loopback, ejecuta `supabase stop` y falla cerrado. No vuelvas a levantar el stack hasta solucionar su binding. Puede descargar imágenes de Docker; no contrata recursos cloud. En tu PC, los servicios esperados son API `http://127.0.0.1:54321`, Studio `http://127.0.0.1:54323` y buzón Mailpit `http://127.0.0.1:54324`. Mantén la red local privada; no expongas Docker mediante puertos externos.

Si PowerShell impide ejecutar scripts por políticas corporativas, usa únicamente los comandos manuales de la documentación y ajusta la política con tu administrador; no desactives controles de seguridad para ejecutar el script.

### Incidencia real · puertos Docker abiertos (12/oct/2026)

El primer arranque Windows mostró `0.0.0.0:54321`, `0.0.0.0:54322` y `0.0.0.0:54327` (más equivalentes IPv6 `[::]`); el contenedor vector se encontraba reiniciando. Esto significa que **no se puede certificar aislamiento local aunque la red Docker tenga opción de loopback**. Detener inmediatamente desde la carpeta del proyecto:

```powershell
supabase stop
```

Sin levantar contenedores ni revelar secretos, actualizar el checkout y ejecutar las regresiones:

```powershell
git pull --ff-only
node --test tests/garciloga-local-port-audit.test.mjs
```

Para auditar un stack ya iniciado sin modificarlo, ejecutar `node scripts/garciloga-local-port-audit.mjs --run` y compartir exclusivamente el reporte sanitizado (no `supabase status` ni sus claves). Un resultado `safe_local_bindings: false` prohíbe login/registro/QA y requiere detener la pila. El script de arranque verificará automáticamente después de `supabase start` y detendrá la pila local si falla. **Nunca dar por seguro el equipo por el mero hecho de que el motor Docker tenga un bridge loopback.**

La configuración apropiada debe lograr que los puertos publicados aparezcan en `127.0.0.1` o `::1` exclusivamente. Cambiar la opción de binding predeterminado de Docker Desktop podría ayudar cuando los puertos no se fijan explícitamente; no garantiza el resultado, y solo el reporte real de Docker lo confirma. Ver [Docker Desktop networking](https://docs.docker.com/desktop/features/networking/) y [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/). No alterar firewall, daemon ni producción automáticamente.

## Paso 3 · Crear `.env.local` sin valores remotos

Extrae **solo** las claves de salida de `supabase status` LOCAL y rellena en un editor de texto:

```dotenv
GARCILOGA_LOCAL_QA=1
CODEZERO_ENVIRONMENT=sandbox
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<clave-publicable-local>
SUPABASE_SECRET_KEY=<clave-secreta-local>
NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000
```

La comprobación acepta claves nuevas con prefijos `sb_publishable_` y `sb_secret_`; si tu CLI entrega JWT legados, revisa documentación/versión en lugar de usar claves productivas. **El prefijo no prueba la procedencia:** verifica manualmente que las claves provienen de la pila que acabas de arrancar. Nunca incluyas `STRIPE_SECRET_KEY`, `DATABASE_URL`, `SUPABASE_ACCESS_TOKEN` o variables Vercel/producción en este archivo.

La configuración `supabase/config.toml` apunta a `127.0.0.1:3000`, y se permiten redirecciones solo hacia `127.0.0.1:3000` y `localhost:3000`. Abre la web usando **exactamente** `http://127.0.0.1:3000` para evitar discrepancias de cookies.

## Paso 4 · Control antes de iniciar la app

```powershell
node scripts/garciloga-local-qa-preflight.mjs
.\scripts\windows\garciloga-local-qa.ps1 -CheckApp
npm run dev
```

El resultado esperado del guard es `safe_to_prepare_auth_locally: true`, `e2e_certified: false`, `production_approved: false`, y la advertencia `MVP_BASELINE_UNAVAILABLE_LEARNING_AND_TENANTS_BLOCKED`. Si falla, **no ejecutes** `npm run dev`. El guard no accede a red, no imprime secretos ni valida que un servicio esté arrancado; las pruebas reales requieren comprobación posterior. Si Next.js intenta cambiar al puerto 3001, detente y libera 3000.

### Paso 4B · Inventario del esquema local (sin ejecutar SQL)

Antes de probar academia, organizaciones o soporte, ejecuta:

```powershell
node --test tests/garciloga-local-qa-preflight.test.mjs
node --test tests/garciloga-local-schema-inventory.test.mjs
node scripts/garciloga-local-schema-inventory.mjs
```

El inventario explora **solo archivos .sql locales** de `supabase/migrations` y `supabase/sandbox/migrations`, distingue declaraciones observadas de nombres de tabla no encontrados y no importa datos, no abre conexiones, no aplica migraciones y no cambia estados. El repositorio conserva `001_initial.sql` con perfiles y progreso inicial: **esto NO representa el esquema MVP completo actual ni demuestra que las migraciones estén instaladas**. El resultado `safe_to_apply_migrations: false` es deliberado. Un nombre no observado puede estar definido en otro archivo o mediante SQL dinámico; un nombre observado no demuestra RLS correcta ni que funcione un recorrido E2E. Conserva las puertas de academia, empresas y soporte **bloqueadas** hasta reconstrucción y pruebas en PostgreSQL local.

### Paso 4C · Inspección REAL de catálogo en la DB local (solo lectura)

Después de iniciar **únicamente** la pila Supabase local, ejecuta en PowerShell:

```powershell
node --test tests/garciloga-local-db-readiness.test.mjs
node scripts/garciloga-local-db-readiness.mjs | Set-Clipboard
```

El segundo comando **solo genera SQL de lectura de catálogos** y lo copia al portapapeles; **no se conecta a base de datos alguna**. Comprueba que la dirección de Studio sea exactamente `http://127.0.0.1:54323`, que no haya sesión de un Supabase alojado, y pega el SQL en el editor SQL de ese **Studio LOCAL**. Inspecciona 14 indicadores de tablas/Row Level Security/políticas y el trigger `on_auth_user_created`, asociados con ACC-01, ACC-05, ACA-01, ACA-02 y SUP-01. ACC-02..04 requieren además pruebas Auth/Mailpit/navegador; el SQL no las comprueba.

Lectura de resultados: `MISSING_TABLE`, `MISSING_RLS`, `NO_POLICY_FOUND` y `MISSING_TRIGGER` significan bloqueo técnico, pero `PRESENT_NEEDS_E2E` **no significa PASS**; existencia o conteo de políticas no prueba aislamiento ni corrección. El SQL nunca muestra filas de usuarios, correos ni contraseñas y siempre retorna `e2e_certified=false`, `production_approved=false`. **No apliques migraciones ni restaures datos productivos para intentar convertirlo en verde.** Comparte únicamente códigos de diagnóstico y nombres de objetos, sin credenciales. Conserva la matriz de 0/8 E2E hasta ensayos reales.

### Paso 4C.1 · Resumen por puerta del diagnóstico SQL (no crea tablas)

Cuando el SQL detallado devuelva 15 indicadores y se observen `MISSING_TABLE` o `MISSING_TRIGGER`, generar una consulta agregada equivalente desde PowerShell:

```powershell
node --test tests/garciloga-local-db-summary.test.mjs
node scripts/garciloga-local-db-summary.mjs | Set-Clipboard
```

Pegar exclusivamente en el SQL Editor del Studio **LOCAL**, comprobar `127.0.0.1:54323` y ejecutar. El resultado devuelve únicamente `gate`, `diagnostic`, `checks`, `e2e_certified=false` y `production_approved=false`. No consulta filas de personas, no ejecuta migraciones, no aplica `CREATE TABLE` ni modifica permisos. El número total de `checks` debe sumar 15; si difiere, no aprobar ninguna puerta. La consulta agrupa los mismos 14 indicadores de tablas y un trigger de Auth ya definidos; no inventa criterios nuevos.

**Diagnóstico observado en Windows 12/oct:** 15 filas devueltas; en captura son visibles cinco tablas ausentes de academia, tres de organizaciones y el trigger `auth.users:on_auth_user_created` ausente. Las seis filas restantes no eran visibles, por lo que su estado aún no está confirmado. Este sandbox no está listo para los recorridos de perfiles, progreso, empresas o soporte. `001_initial.sql` conserva definición de perfiles y trigger; `002_learning_schema.sql` conserva academia, pero los archivos en GitHub no prueban existencia ni validez de un esquema aplicado. Primero reconciliar dependencias y RLS en una base descartable; no activar `[db.migrations]` ni ejecutar SQL de esquema a mano todavía.

### Paso 4C.2 · Diagnóstico confirmado 15/15 ausentes y reconciliación segura

El propietario ejecutó el resumen desde Studio LOCAL y obtuvo exactamente:

| Gate | Diagnóstico | Comprobaciones |
|---|---|---:|
| ACA-01 | MISSING_TABLE | 5 |
| ACA-02 | MISSING_TABLE | 3 |
| ACC-01 | MISSING_TABLE | 3 |
| ACC-01 | MISSING_TRIGGER | 1 |
| ACC-05 | MISSING_TABLE | 1 |
| SUP-01 | MISSING_TABLE | 2 |
| **Total** | **Pendiente en base LOCAL** | **15** |

**No es una pérdida de tablas productivas** ni un fallo del equipo. Es el resultado esperado de una base Supabase local nueva con `[db.migrations] enabled = false`. Los 15 son 14 tablas/objetos de datos y un trigger. La consulta no autoriza aplicar SQL.

Se preparó un nuevo paso de análisis OFFLINE para vincular los objetos faltantes con la fuente histórica que *contiene su definición*:

```powershell
git pull --ff-only
node --test tests/garciloga-local-baseline-crosswalk.test.mjs
node scripts/garciloga-local-baseline-crosswalk.mjs
```

Este comando **no se conecta** a Docker, PostgreSQL ni Supabase remoto. Solo lee cinco archivos SQL versionados y `supabase/config.toml`, y comprueba que sus declaraciones se encuentren. Devuelve `ready_for_manual_reconciliation` cuando pueden revisarse los archivos, y **siempre** devuelve `safe_to_apply_migrations=false`, `e2e_certified=false` y `production_approved=false`.

Orden previsto de **revisión técnica, no de ejecución automática**: (1) cuentas, perfiles, uso y trigger mediante `001_initial.sql`; (2) academia mediante `002_learning_schema.sql`; (3) límites de solicitudes mediante `034_add_api_rate_limits.sql`; (4) soporte mediante `040_add_support_system_s1.sql`; (5) organizaciones y accesos mediante `20261007170319_production_workspace_activation.sql`. **Este último nombre incluye 'production', pero NO debe ejecutarse en ninguna base remota ni aplicarse ciegamente al sandbox**. Son migraciones históricas, con dependencias, datos de referencia, RLS y potenciales cambios acumulativos; antes de reconstruir habrá que establecer baseline íntegro, probar compatibilidad SQL, permisos efectivos y un rollback en base local descartable.

Requisitos obligatorios previos a crear tablas: confirmar conexión a `127.0.0.1:54323`, archivo de migraciones deshabilitado, sin variables de producción, sin datos de clientes, auditoría de puertos `safe_local_bindings=true`; preparar fixtures sintéticos y contrato de restauración con pruebas de RLS cruzadas. Ningún gate pasa a APPROVED_E2E por la presencia de una declaración histórica.

### Paso 4C.3 · Bloqueo de privilegios en migración histórica de perfiles

La revisión de `supabase/migrations/001_initial.sql` detectó una **posible condición de permisos demasiado amplios EN ESA VERSIÓN HISTÓRICA**: `grant select,update on public.profiles to authenticated` aparece junto con la política de UPDATE para la fila propia y columnas sensibles (`role`, `status`, `plan_name`, `stripe_customer_id` y `stripe_subscription_id`). Una política RLS que comprueba el identificador de fila **no protege, por sí sola, esas columnas** contra actualización; el privilegio por columna y la ruta de actualización final también requieren revisión. **No implica que ese comportamiento esté presente en producción**: existen migraciones posteriores, código de servidor y ajustes de permisos aún por reconciliar.

Sin conectarse a ninguna base, ejecutar solo en la copia local:

```powershell
git pull --ff-only
node --test tests/garciloga-local-security-review.test.mjs
node scripts/garciloga-local-security-review.mjs
```

`manual_privilege_review_required=true` significa que esta migración histórica **NO puede usarse de forma aislada** como baseline de registro. No imprime emails/contraseñas ni ejecuta SQL; siempre devuelve `safe_to_apply_migrations=false`. Antes de elaborar el baseline local deben verificarse los **privilegios efectivos finales de UPDATE por columna**, las políticas RLS finales, los triggers/funciones `security definer`, las restricciones del rol autenticado y las rutas de API, utilizando identidades sintéticas y una base descartable.

Mantener `[db.migrations] enabled = false` hasta completar esa revisión. Si hay un hallazgo de seguridad, no aprobar ACC-01 y no desplegar nada.

### Paso 4C.4 · Privilegios EFECTIVOS sobre perfil, de solo lectura

La migración histórica `001_initial.sql` entrega un permiso de UPDATE amplio sobre `public.profiles`. Esto exige revisión, pero **no es evidencia de que producción siga vulnerable**. Se añadió un generador de SQL de catálogo exclusivamente LOCAL para contrastar los permisos efectivos del rol `authenticated` sobre cinco columnas sensibles (rol, estado, plan y dos referencias de Stripe):

```powershell
node --test tests/garciloga-local-effective-privileges.test.mjs
node scripts/garciloga-local-effective-privileges.mjs | Set-Clipboard
```

Abrir **solo** Supabase Studio local en `http://127.0.0.1:54323` y pegar la consulta en SQL Editor después de comprobar el origen. Nunca pegarla en una base remota; el generador no abre conexiones, no lee tablas de personas y no cambia permisos. La consulta devuelve **cinco filas** con flags de tabla, columna, rol, RLS y permiso UPDATE efectivo; incluye `e2e_certified=false` y `production_approved=false` incondicionalmente. No contiene valores de usuarios ni claves.

- `SENSITIVE_COLUMN_UPDATE_EXPOSED`: continuar bloqueado y diseñar corrección de privilegios en **borrador**, sin ejecutar SQL productivo.
- `MISSING_*` o `RLS_DISABLED`: infraestructura local incompleta/insegura, no pasar ACC-01.
- `NO_DIRECT_UPDATE_GRANT_NEEDS_E2E`: solo se descartó una vía directa; faltan SECURITY DEFINER, políticas RLS, triggers, aislamiento de tenants y ensayo de escritura con usuarios sintéticos.

**Política:** no habilitar migraciones en `supabase/config.toml`, no aplicar correcciones ni crear usuarios sin el baseline local validado; conservar piloto 0/8 y comercial 0/17 E2E. Este es un desarrollo de QA en PR #68, no una validación comercial.

### Paso 4C.4a · Inventario Data API y permisos explícitos (30/oct/2026)

**Cambio de Supabase verificado:** desde el 30 de octubre de 2026, los proyectos existentes adoptan el modelo de **no exposición automática de nuevas tablas `public`**. Las tablas ya existentes conservan sus permisos previos; nuevas tablas requieren `GRANT` deliberado antes de acceder por Data API. Ver [changelog oficial](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically). El archivo histórico `002_learning_schema.sql` no establece por sí solo todos los GRANT del flujo académico: conciliar con migraciones posteriores y privilegios **efectivos** locales antes de inferir rutas accesibles. No conceder `ALL` a clientes por conveniencia.

Se incorporó generador **sin conexión** `scripts/garciloga-local-data-api-access.mjs` y su contrato de regresión. Inspecciona las **13 tablas públicas** del conjunto de 15 indicadores original, tres roles (`anon`, `authenticated`, `service_role`) y cuatro verbos (SELECT, INSERT, UPDATE, DELETE). La tabla `codezero_private.organization_access` queda excluida expresamente porque no forma parte del esquema `public` expuesto en el sandbox. Son **39 filas del catálogo** cuando existen roles/objetos, y cada fila mantiene banderas de no certificación.

En PowerShell, desde una copia limpia y únicamente para **generar SQL**:

```powershell
git pull --ff-only
node --test tests/garciloga-local-data-api-access.test.mjs
node scripts/garciloga-local-data-api-access.mjs | Set-Clipboard
```

Verificar manualmente el origen del SQL Editor **127.0.0.1:54323**, nunca dashboard remoto, y pegar exclusivamente allí. La consulta solo inspecciona `pg_catalog` y permisos PostgreSQL. **No hace grants, no altera RLS, no lee filas personales y no migra esquemas.**

- `MISSING_LOCAL_TABLE` / `MISSING_LOCAL_ROLE`: infraestructura incompleta; no aprobar el caso.
- `RLS_DISABLED_REVIEW`: bloquear cualquier operación client-side antes de revisión.
- `EFFECTIVE_ACCESS_NEEDS_REVIEW`: el permiso efectivo está observado, pero NO se sabe si existe `GRANT` explícito en todas las migraciones, si la política es correcta o si los flujos funcionan.

**Importante:** el repositorio puede contener GRANT en otros archivos y el inventario no demuestra procedencia histórica ni ejecución del esquema. No aplicar migraciones ni alterar permisos en esta fase, y mantener `safe_to_apply_migrations=false`, 0/8 E2E piloto y 0/17 E2E comercial hasta pruebas con identidades ficticias y revisión separada.

### Paso 4C.5 · Fase A: primeras pruebas reales en Windows, sin usuarios

Después de confirmar `safe_local_bindings=true` con Docker Desktop en `Localhost only`, la base de pruebas local activa y `[db.migrations] enabled=false`, ejecutar desde la carpeta de Garciloga:

```powershell
git pull --ff-only
node --test tests/garciloga-local-phase-a.test.mjs
node scripts/garciloga-local-phase-a.mjs --run
```

Los tests de Node son de regresión sintética. El último comando realiza **pruebas de transporte reales, de solo lectura**, sin claves: primero revisa los puertos Docker y detiene el diagnóstico si no son solo loopback; luego hace GET a Auth health (`127.0.0.1:54321/auth/v1/health`), correo (`127.0.0.1:54324/`) y Studio (`127.0.0.1:54323/`). Solo sigue la primera redirección de Studio si apunta a la misma dirección y `/project/`. **No crea usuarios ni ejecuta SQL** y no modifica Docker.

Resultado esperado `phase_a_transport_pass=true` con tres checks `pass=true`. Aunque pase, `e2e_certified=false`, `account_flows_certified=false` y `production_approved=false` deben permanecer falsos. Es legítimo que `blocked_gates` enumere `LOCAL_MVP_SCHEMA_MISSING_15_CHECKS` y `VECTOR_HEALTH_UNVERIFIED` hasta completar baseline/permisos. Un fallo `LOCAL_SERVICE_UNREACHABLE` o `UNSAFE_REDIRECT` obliga a revisar y no iniciar pruebas de cuentas.

**Alcance crucial:** Auth HTTP 200 prueba solo disponibilidad del servicio. El registro completo, trigger de perfil, confirmación, login, reset, políticas RLS, academy, tenants y soporte **siguen sin certificarse**. No introducir credenciales reales. La prueba no necesita `.env.local`, `npm ci` ni la web de Next.js, por lo que es apropiada como primera tanda en Lenovo.

### Paso 4C.6 · Auditoría COMPLETA de UPDATE y remediación propuesta (sin ejecución)

**Complemento del Paso 4C.4, no sustitución:** `garciloga-local-effective-privileges.mjs` comprueba cinco campos sensibles y el estado RLS; el nuevo `garciloga-local-profile-privileges.mjs` comprueba la capacidad efectiva de UPDATE de `authenticated` y `anon` sobre **todas** las columnas existentes. Ambos generan únicamente SQL SELECT y jamás lo ejecutan.

```powershell
git pull --ff-only
node --test tests/garciloga-local-profile-privileges.test.mjs tests/garciloga-local-profile-remediation-draft.test.mjs
node scripts/garciloga-local-profile-privileges.mjs | Set-Clipboard
```

Pegar la consulta **solo** en Supabase Studio local después de pasar la auditoría de puertos Docker `safe_local_bindings=true` y verificar `127.0.0.1:54323`. Si los puertos están expuestos, detener Supabase: no abrir Studio. `CLIENT_UPDATE_REQUIRES_REVIEW` indica que el cliente puede modificar una columna y **bloquea ACC-01**; `MISSING_LOCAL_ROLE`, `MISSING_PROFILE_COLUMNS` y `MISSING_PROFILE_TABLE` indican infraestructura insuficiente. `CLIENT_UPDATE_DENIED` no equivale a QA aprobado.

[Propuesta de remediación `garciloga-profile-client-update-remediation.DRAFT.sql`](./garciloga-profile-client-update-remediation.DRAFT.sql): permanece deliberadamente en `docs/operations/drafts`, **NO** en `supabase/migrations`. Retiraría UPDATE directo de clientes y dejaría escrituras autorizadas al servidor. **NO ejecutarla** sin reconstruir el esquema completo en base descartable, comprobar las rutas legítimas de nombre/foto/planes, obtener aprobación humana y asegurar rollback. No hay evidencia de vulnerabilidad productiva. Puertas invariables: 0/8 piloto y 0/17 comercial E2E.

### Paso 4D · Smoke real de servicios LOCAL (opcional; sin usuarios ni contraseñas)

Una vez terminado el Paso 4 y con `npm run dev` ya funcionando en **otra ventana PowerShell**, abre una segunda ventana en la misma carpeta. Repite el preflight y comprueba respuestas de los tres servicios, sin iniciar sesión, alterar datos o activar migraciones:

```powershell
node --test tests/garciloga-local-smoke.test.mjs
.\scripts\windows\garciloga-local-qa.ps1 -Smoke
```

También puedes ejecutar directamente `node scripts/garciloga-local-smoke.mjs --run`. La bandera `--run` es obligatoria para acceder a red. El script vuelve a ejecutar el guard de `.env.local` (sin imprimir secretos), rechaza modo proxy de Node y **únicamente** hace tres GET sin credenciales, sin cuerpos y con redirecciones externas denegadas:

- `127.0.0.1:54321/auth/v1/health` (Auth local).
- `127.0.0.1:54324/` (buzón local).
- `127.0.0.1:3000/login` (pantalla de acceso local).

El resultado `transport_ready: true` solo significa que respondieron los tres servicios en loopback. Si sale `LOCAL_SERVICE_UNREACHABLE`, arranca o revisa el servicio local; `UNEXPECTED_REDIRECT` o `LOCAL_SERVICE_NOT_READY` requieren diagnóstico antes de probar flujos. **No equivale a cuenta registrada, mensaje entregado, migración instalada, aislamiento empresarial ni E2E.** Permanece **0/8 piloto y 0/17 comercial** hasta realizar las pruebas manuales con evidencias; no cambiar flags ni pagos. Esta herramienta nunca contacta Vercel, Stripe o Supabase cloud.

## Paso 5 · Orden de los ocho recorridos con datos ficticios

| Gate | Qué probar personalmente | Resultado que debe observarse |
|---|---|---|
| ACC-01 | Registro de dos alumnos inventados | Auth funciona, un único perfil por usuario, no duplica. **Bloqueado si no existe esquema MVP.** |
| ACC-02 | Confirmación local de correo en Mailpit; segundo uso del enlace | Primer enlace funciona; repetición denegada, sin exposición de token. |
| ACC-03 | Login, logout, reabrir navegador en Chromium/Firefox/WebKit | La sesión es persistente o se invalida según la acción, sin identidad cruzada. |
| ACC-04 | Restablecimiento válido, caducado, reutilizado, PKCE de otro tipo y sesión cambiada | Sólo el usuario dueño del recovery puede cambiar contraseña. |
| ACC-05 | Cuenta desconocida, límites 429, entradas incorrectas | Mensajes neutros, no enumeración ni reintentos sin control. |
| ACA-01 | Alumno realiza lección, ejercicio, examen, proyecto y vuelve a entrar | Progreso persistente. **Bloqueado hasta reconstruir baseline MVP local.** |
| ACA-02 | Dos organizaciones y varios roles; accesos SELECT/UPDATE entre empresas | Lecturas y escrituras cruzadas negadas. **Bloqueado hasta reconstruir baseline MVP local.** |
| SUP-01 | Alumno crea caso, soporte responde, alumno cierra y reabre; otro alumno intenta ver | Acceso propio, auditoría atómica, permisos mínimos. **Bloqueado hasta migración QA aislada.** |

**Advertencia crítica:** `supabase/config.toml` tiene `[db.migrations] enabled = false`, porque el checkout no contiene el esquema MVP original completo. `supabase start` puede levantar Auth y Mailpit, pero **no** crea por sí mismo las tablas, RLS, triggers y datos del aprendizaje. No cambies `enabled = false` para forzar migraciones. Si falla ACC-01 por ausencia de `profiles`, registra BLOQUEADO POR ESQUEMA, no aprobado. El siguiente trabajo técnico es reconstruir baseline y fixtures **locales y sintéticos** con revisión antes de habilitarlo.

Mailpit solo valida correo capturado localmente, no entrega SMTP real. Pago, asientos empresariales y Stripe Test quedan fuera de este piloto Free.

## Paso 6 · Evidencia y cierre

Para cada gate guarda en **Preparación comercial de Notion** el SHA, fecha, tipo de entorno, actor ficticio, resultado observado, evidencia sin secretos, criterio, revisor y rollback. Usa `PENDING`, `IN_TEST` o `APPROVED_E2E` únicamente cuando corresponde; un PASS de preflight no aprueba ningún gate. Revisa errores en el navegador y reporta únicamente el texto del error sin tokens/keys/correos.

Para detener el stack local: `supabase stop` (consulta `supabase stop --help` antes de usar opciones que eliminen datos). No hay despliegue ni activación pública.
