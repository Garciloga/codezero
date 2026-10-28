# Garciloga · QA manual P0 sin GitHub Actions

**Scope:** PR #274, branch `feat/p0-commercial-experience-20261027`. **No fusionar ni desplegar**. Detroid/Prisma PR #262 DRAFT permanece independiente. Este procedimiento no requiere runners de GitHub y nunca reemplaza la certificación E2E, SQL o facturación.

## 1. Pruebas sin dependencias externas

Desde un **checkout limpio** del PR, con Node.js compatible con el proyecto:

```bash
node scripts/p0-manual-qa.mjs > /tmp/garciloga-p0-qa.json
# Alternativa npm si ya está disponible:
npm run test:p0:offline > /tmp/garciloga-p0-qa.json
```

El comando:
- Lee el SHA y rama reales, revisa que el árbol Git esté limpio.
- Descubre y ejecuta pruebas `tests/p0-*.test.mjs` y verifica sintaxis de `lib/p0/*.mjs` y de scripts P0 sin requerir `node_modules`.
- Comprueba la presencia de los tres borradores SQL y que no haya cambios inesperados de migraciones o de rutas de pago de producción.
- Entrega JSON con PASS/FAIL/BLOCKED, fecha y SHA. El resultado `arrivalEligible` siempre es **false**. Un código de salida 2 significa **bloqueado**, no aprobado.

En una copia parcial (sin .git o sin los tres SQL DRAFT), la salida contendrá BLOCKED aunque los tests Node pasen. **No usar ese resultado para autorizar un despliegue.**

## 2. Matriz de las cinco funciones P0

| P0 | Qué se puede verificar sin Actions | Qué queda por certificar |
|---|---|---|
| Descuentos 5–80% | Validación de UUID, autorización, selección de cupón, borrador de reservas, expiración y capacidad mediante tests Node/estáticos | PGlite y PostgreSQL con múltiples conexiones, Stripe Test, firma del webhook, cobro/reembolso y cuota real |
| Starter con un capítulo Prisma | Un solo capítulo publicado, ocultamiento de etapas no publicadas, indicadores sin registros futuros/ajenos ni falsas certificaciones | Integración segura de sesiones Prisma/Detroid #262, datos reales QA, PC/Android |
| Upgrade prorrateado | Contrato de cotización Stripe Test, validación de monto/moneda, crédito mostrado como deducción, rechazo de facturas corruptas | Cotización contra una suscripción Stripe Test real, confirmación, factura y webhooks; **no hay actualización live** |
| Tickets | Plan al crear versus plan actual, historial ausente no reconstruido a partir del plan vigente | Ejecutar trigger de historial inmutable y probar SQL con permisos, ticket anterior y concurrente |
| Puestos asignados por empresa | Permisos del manager, prohibición de autoasignación, revisión restringida por equipo, aislamiento de evidencias | RPC/RLS con rol y tenant real, pruebas de bypass desde API, PC/Android |

## 3. Certificación manual con dependencias instaladas

En un checkout **sin archivos .env con secretos de producción**, cuando se disponga del registro npm:

```bash
npm ci
npm run test:p0:db
npm run typecheck
npm run build
npm run test:p0:readiness
```

`npm run test:p0:readiness` valida Node, SQL PGlite, TypeScript y build con configuraciones inertes. No conecta a Stripe Live. Para escenarios de concurrencia entre conexiones y RLS real, usar una base PostgreSQL aislada con datos ficticios. Registrar SHA, versión Node, comandos, resultado, fecha y fallos reproducibles. Las pruebas Stripe Test y Android se registran como evidencias independientes.

## 4. Situación verificada al crear este documento

- **48/48 tests Node PASS** en la copia local parcial (no es un checkout completo), 0 FAIL.
- El verificador offline ejecutado en esa copia: pruebas Node y sintaxis PASS; **4 verificaciones BLOCKED** por ausencia de Git/SQL/archivos del repositorio completo. Su `arrivalEligible` es **false**.
- 12/12 revisiones estructurales de código realizado en GitHub (autorización temprana, aislamiento, facturación, UI y gate) conformes.
- **PostgreSQL, TypeScript completo, Next.js build, Stripe Test, certificación PC/Android y GitHub Actions pendientes**. 0/5 P0 certificados para Zona de abordaje.
- Nada de esto cambia producción, Stripe Live, Supabase QA remota o PR #262.

## 5. Criterio para Zona de abordaje

Cada P0 exige sus casos de prueba ejecutados realmente, validación de acceso y tenant, cero regresiones críticas y reporte reproducible por el SHA exacto. El PR permanece DRAFT hasta obtener evidencia suficiente. Los resultados BLOCKED **no** cuentan como PASS.


## Expansión de la matriz manual: roles y cupones de producto

- Ejecutar `tests/p0-position-sql-guard.test.mjs` y `scripts/p0-draft-db-check.mjs` tras instalar PGlite en checkout limpio: separar identidad empresarial de personal, denegar `p_org=null` para aprendiz con equipo y denegar destinatario suspendido. **Pendiente de ejecución SQL**.
- Ejecutar `tests/p0-stripe-test-coupon.test.mjs` (valida producto, vigencia y elegibilidad de cupón sin red); `tests/p0-stripe-coupon-route-guards.test.mjs` (verifica el orden del guard en la ruta privada). El primer archivo **4/4 PASS** en copia local; el segundo está escrito pero requiere repositorio íntegro para acceder a la ruta TypeScript.
- Previo a cualquier compra real, validar con Stripe **Test** un cupón de una factura con `applies_to.products` y el `price_id` configurado para Starter/Pro. Registrar valor, moneda, id del producto (sin secretos), resultado y SHA; verificar restricciones antes de crear cualquier grant. No usar Stripe Live.


## Bloque siguiente · exit codes y vigencia RFC3339

**Corrección de QA:** `manualGateStatus(results, unresolved)` obliga a que el comando `npm run test:p0:offline` devuelva:
- `0`: todos los controles locales PASS **y** ninguna dependencia externa pendiente (el informe continúa con `arrivalEligible:false`).
- `1`: existe al menos un FAIL, que prevalece sobre BLOCKED.
- `2`: no hay FAIL, pero hay uno o más BLOCKED o certificaciones externas sin resolver.

Si existen todos los archivos de SQL DRAFT pero falta una protección o marcador de seguridad, el control SQL ahora emite **FAIL**, no BLOCKED. Un checkout parcial sigue emitiendo BLOCKED y nunca debe confundirse con una aprobación.

**Validación de fechas:** nuevo `strict-timestamp.mjs` utilizado por `discount-authoring.mjs` y `commercial-policy.mjs`: exige zona horaria explícita, descarta calendarios imposibles y acepta microsegundos de PostgreSQL. Se añadió regresión para `Z`, `+05:30`, `-06:00`, registros de seis decimales, hora 24 y fechas inválidas.

**Referencia auditada en el entorno local aislado:** `node --test /mnt/data/p0-garciloga/tests/*.test.mjs` = **64 PASS / 0 FAIL**. `node scripts/p0-manual-qa.mjs` sobre esa copia = **2 PASS / 4 BLOCKED / 6 pendientes externos; exit 2; arrivalEligible false**. El espejo no tiene `.git` ni los SQL del repositorio completo; por tanto este informe no certifica el HEAD de GitHub.

**Próximas verificaciones obligatorias en checkout íntegro:** `npm ci`, `npm run test:p0:offline`, `npm run test:p0:db` (PGlite), `npm run typecheck`, `npm run build` y QA externa PostgreSQL concurrente, Stripe Test y PC/Android. Registrar SHA y resultados, no contabilizar BLOCKED como PASS.


## Prueba REAL de concurrencia PostgreSQL · 20 clientes independientes

Nuevo contrato en `lib/p0/disposable-postgres-target.mjs`, fixture sintética en `scripts/p0-disposable-postgres-fixture.sql` y ejecutor `scripts/p0-postgres-concurrency-check.mjs`, sin GitHub Actions ni APIs remotas. La prueba **no puede reemplazarse por PGlite**: este último sirve para probar SQL funcional en una conexión, no bloqueos concurrentes de sesiones independientes.

**Requisitos y seguridad previos:** cliente `psql` en PATH, un **clúster PostgreSQL nuevo y exclusivamente desechable** (por ejemplo, contenedor Docker independiente de Supabase local), usuario PostgreSQL superusuario de ese contenedor, contraseña local y base completamente vacía cuyo nombre empiece por `garciloga_p0_disposable_`. El ejecutor exige `GARCILOGA_P0_DISPOSABLE_CONFIRM=1` y `GARCILOGA_P0_LOCAL_PG_URL` con host exacto `localhost`, `127.0.0.1` o `::1`; rechaza parámetros de URL, bases no marcadas, tablas preexistentes y roles globales `anon/authenticated/service_role` ya presentes. No correr contra un clúster compartido, túneles SSH o bases de Supabase. La fixture crea roles en el clúster temporal; por eso **debe ser totalmente independiente**, no solamente una base aislada dentro de PostgreSQL compartido.

Ejemplo PowerShell, después de arrancar un PostgreSQL descartable que escuche en el puerto local 55432 y tenga creada la base requerida:

```powershell
$env:GARCILOGA_P0_DISPOSABLE_CONFIRM = "1"
$env:GARCILOGA_P0_LOCAL_PG_URL = "postgresql://postgres:CLAVE_LOCAL@127.0.0.1:55432/garciloga_p0_disposable_concurrency"
npm run test:p0:concurrency
```

El programa **nunca** ejecuta `DROP DATABASE`, no abre pagos, no conecta a Stripe ni modifica datos remotos. Para repetir la prueba se necesita otra base y clúster nuevos. Crea el esquema mínimo, aplica los tres SQL DRAFT **solo a ese destino local**, crea un grant de un cupo, lanza `Promise.all` sobre 20 procesos `psql` independientes, exige **1 reserva confirmada y 19 rechazos por `DISCOUNT_CAPACITY_EXHAUSTED`**, `rowsReserved = 1` y `pastRedemptions = 0`. Devuelve JSON con SHA, PASS/FAIL/BLOCKED y `arrivalEligible:false`.

**Resultados de este bloque:** 3/3 pruebas de política del destino PostgreSQL PASS en copia aislada local; 67/67 tests Node sobre espejo parcial PASS, 0 FAIL. Las 3 comprobaciones estáticas del nuevo ejecutor y la prueba multiproceso completa se han añadido al PR, pero **aún no se ejecutaron contra PostgreSQL**; el entorno del asistente no tiene `psql` ni servidor PostgreSQL. Quedan pendientes PGlite de checkout completo, RLS SQL de entorno real, TypeScript/build, Stripe Test y E2E PC/Android. **0/5 P0 certificados**.


## Ruta simplificada: Docker Desktop, sin instalar psql en Windows

Se agregó `scripts/p0-docker-concurrency-check.mjs` y `npm run test:p0:concurrency:docker`. Esta ruta crea un **contenedor PostgreSQL 17 Alpine nuevo** con nombre aleatorio y contraseña efímera; requiere Docker Desktop con motor Linux, pero no necesita `psql`, PostgreSQL ni extensiones instaladas en el host Windows.

**Ejecución PowerShell desde el checkout completo de la rama P0 #274 (DRAFT):**

```powershell
npm run test:p0:concurrency:docker
```

El ejecutor inspecciona el contexto de Docker y rechaza configuraciones remotas (TCP/SSH), variables de conexión Docker heredadas, e imágenes no aprobadas. Arranca `postgres:17-alpine` con `--network none` y **sin ningún puerto publicado**; usa datos sintéticos y aplica los tres SQL DRAFT exclusivamente al contenedor nuevo. A continuación, crea una autorización de un cupo y lanza **20 sesiones independientes** con `docker exec ... psql`, exigiendo exactamente **1 reserva exitosa, 19 errores de capacidad, 1 reserva activa y 0 redenciones**.

Siempre que termina de forma ordinaria, verifica la etiqueta de propiedad del contenedor antes de ejecutar `docker stop`; `--rm` elimina automáticamente el contenedor al detenerlo. Devuelve JSON `PASS`, `FAIL` o `BLOCKED`, además del estado de eliminación. Una interrupción abrupta del proceso podría dejar un contenedor temporal; buscar únicamente contenedores con nombre `garciloga-p0-qa-` y etiqueta `garciloga.p0.temporary` antes de limpiarlo manualmente. **No usar esta prueba con Docker Context remoto ni clúster compartido.**

**Estado verificado en esta sesión:** se creó y registró el ejecutor y su conjunto de 5 tests estáticos `tests/p0-docker-concurrency-contract.test.mjs`, incluidos ahora en los gates offline/readiness. No se ha ejecutado el test de 20 sesiones porque el entorno actual del asistente **no tiene Docker ni `psql`**. Mantener **BLOCKED** y `0/5` P0 certificados hasta obtener evidencia de ejecución (SHA, JSON, Docker cleanup REMOVED, y registros SQL).


## Bloque siguiente · Compatibilidad Windows npm-cli en readiness (28/oct)

**Diagnóstico verificado mediante captura PowerShell del responsable:** en el worktree desechable del PR #274, SHA `42b3257d`, `npm run test:p0:readiness` ejecutó correctamente el test suite de **104/104 PASS**, PGlite **47/47 PASS**, y la matriz informó **3 PASS, 0 FAIL, 3 BLOCKED**. Los checks `TypeScript project` y `Next.js production build` resultaron **BLOCKED** con `Error: spawnSync npm ENOENT`. Eso **no demuestra** un error TypeScript ni un fallo de compilación.

**Corrección:** `scripts/p0-readiness-check.mjs` ya no usa `spawnSync('npm', ...)` directamente. Si npm suministra `npm_execpath`, ejecuta `process.execPath` con el CLI JavaScript de npm, compatible con Windows; de lo contrario, en Windows usa `cmd.exe /d /s /c npm run typecheck|build` con una lista fija de scripts permitidos. Se mantienen las defensas contra archivos `.env` reales para build y el entorno de prueba inerte. `tests/p0-readiness-windows-npm.test.mjs` añade 3 regresiones en los gates offline y readiness.

**Evidencia a recolectar:** desde el worktree `garciloga-p0-concurrencia-274`, ejecutar `git fetch origin` y, con árbol limpio, `git switch --detach origin/feat/p0-commercial-experience-20261027` para actualizar el commit aislado sin tocar la carpeta principal. Ejecutar `npm run typecheck` y `npm run test:p0:readiness` nuevamente; registrar el SHA exacto y los estados `TypeScript project` y `Next.js production build`. Hasta esa ejecución no afirmar PASS de build o TypeScript; **0/5 P0 certificados**. El script de readiness aún enumera subcontroles externos pendientes porque no consume automáticamente las capturas previamente aportadas.
