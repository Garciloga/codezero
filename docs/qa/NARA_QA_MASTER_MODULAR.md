# Nara QA Master — Fase 1: certificación por módulo

**Estado:** implementación del orquestador modular, **NO** certificado global y **NO** cuentas maestras activas. La configuración y las sesiones QA reales siguen siendo necesarias. Esto NO cambia producción, ni crea usuarios, ni envía correos, ni modifica registros.

## Decisión de diseño
Un orquestador controla sesiones independientes con permisos reales; **no existe un usuario con bypass universal**. El modo de ejecución inicial es **solo lectura**. Cada módulo recibe una ficha con contratos de código, visitas autenticadas con Chromium, evidencia requerida y dependencias externas.

El catálogo contiene 20 módulos: acceso, navegación, soporte, organizaciones, academia, Prisma, GrowthPlan, Conversation Lab, MentorMatch, onboarding, One-on-One, Learning ROI, ProjectProof, campañas, movilidad, finanzas, pagos, notificaciones, idiomas y Android.

## Cómo iniciar
```sh
npm ci
npm run qa:master -- --list
npm run qa:master -- --module=soporte
npm run qa:master -- --module=prisma
npm run qa:master -- --all
```

Un entorno sin sesiones QA no puede certificar: el resultado será **BLOCKED**, aunque sus pruebas unitarias pasen. `reports/qa-master/modular-evidence.json` es privado, ignorado por git, e incluye SHA de código, checks y motivos de bloqueo, sin cookies, contraseñas, contenido de páginas ni información personal.

Los comandos de módulos ejecutan pruebas de contrato existentes en un subproceso **sin secretos ni URL de producción**. La evidencia de navegación solo requiere GET/HEAD; la política de red bloquea orígenes y mutaciones no permitidas. No captura pantallas privadas automáticamente.

## Configuración de QA navegador real (solo en runner privado)

1. Verificar en Vercel un **Preview exacto para el SHA evaluado**, configurado explícitamente con Supabase QA `lfbviwinvgcydgcpfezp`, **no** el proyecto productivo `kwfzhpapvpdatdfwhouf`. Confirmar en Vercel el ID del deployment, SHA, environment target y el ref del proyecto Supabase usado por ese Preview. **No basta** pasar una variable de entorno con el nombre QA: la inspección real del Preview es obligatoria.
2. Preparar en QA sesiones auténticas y separadas: `learner`, `manager`, `owner` y `outsider`, todos con datos ficticios. Cada `storageState` de Playwright debe permanecer en archivo `.json` bajo ruta absoluta **fuera del repositorio**, con acceso restringido. No subir estados a GitHub, Notion o este chat.
3. Solo después de verificar el paso 1, configurar en el proceso privado del ejecutor:

```sh
GARCILOGA_QA_BASE_URL=https://<preview-validado>.vercel.app
GARCILOGA_QA_APPROVED_HOST=<preview-validado>.vercel.app
GARCILOGA_QA_PROJECT_REF=lfbviwinvgcydgcpfezp
GARCILOGA_QA_DEPLOYMENT_SHA=<sha-completo-de-git>
GARCILOGA_QA_DEPLOYMENT_ID=dpl_<deployment-validado>
GARCILOGA_QA_ENV_CONFIRMED=1
GARCILOGA_QA_STATE_LEARNER=/ruta/privada/learner.json
GARCILOGA_QA_STATE_MANAGER=/ruta/privada/manager.json
GARCILOGA_QA_STATE_OWNER=/ruta/privada/owner.json
GARCILOGA_QA_STATE_OUTSIDER=/ruta/privada/outsider.json
GARCILOGA_QA_ORG_A=<uuid-de-empresa-a-qa>
```

La variable `GARCILOGA_QA_ENV_CONFIRMED` es una **atestación del operador**, no una verificación criptográfica independiente. Los reportes la distinguen correctamente. Instalar Chromium: `npx playwright install chromium`. No iniciar sesión con cuentas de clientes ni usar aplicaciones Stripe Live.

## Lo que mide hoy la Fase 1

- **UNIT / CONTRACT:** prueba código y reglas locales por módulo.
- **BROWSER / READ-ONLY:** abre páginas autenticadas en el Preview QA; comprueba acceso correcto o denegación y, en soporte, que la bandeja existe. Requiere todas las identidades y el origen validado.
- **BLOCKED — CERTIFICACIÓN:** sin pruebas reales de crear/editar/releer/eliminar datos, aislamiento RLS confirmado, fuente de deployment verificada y aceptación por módulo, **no se declara certificado**. Una pantalla 200, simulación o Vercel READY no reemplaza esos recorridos.
- **EXTERNAL:** Stripe Test con webhook firmado, correo sink, Android físico, etc., según el módulo. Mantenerlas como aceptaciones independientes.

El reporte distingue **PASS (check ejecutado), FAIL (check ejecutado pero erróneo) y BLOCKED (faltan condiciones/evidencia)**. Aunque todas las visitas estén en PASS, el módulo permanecerá BLOCKED para certificación hasta completar la prueba transaccional real con rollback/teardown. Un error real en el producto puede dar FAIL al check, pero un entorno sin sesiones da BLOCKED.

## Siguiente implementación antes de conceder certificaciones
- Provisionador autorizado y limitado al proyecto Supabase QA para crear/rotar las cuatro cuentas y dos empresas ficticias, sin permisos en producción.
- Suites Playwright de flujos **con escritura** por módulo: ejecutar bajo permisos del usuario, verificar efectos y limpiar por IDs exclusivos de la corrida (incluido rollback o teardown con evidencia).
- Comprobaciones reales de RLS entre organización A, B y outsider sobre lectura/escritura.
- Stripe Test, correo sink, dispositivos reales y certificación externa de flujos no simulables.
- Control de acceso a reportes y consola interna, sin exponer identidades ni tokens.

**Política:** E2E no es requisito de cada despliegue por instrucción del propietario. Solo es obligatorio para declarar que un módulo **está certificado**, y las evidencias deben corresponder al mismo commit y entorno.


## Fase 2 implementada: Acceso E2E real + preparación reproducible de identidades QA

**Código implementado, sin ejecución remota autenticada todavía.** El laboratorio QA tenía 9 usuarios activos en 4 organizaciones pero **0 líderes de equipo**, de modo que faltaban los fixtures para las rutas manager. Se creó un provisionador que opera únicamente sobre `https://lfbviwinvgcydgcpfezp.supabase.co` y se niega a utilizar otra URL/proyecto.

### Preparación segura de cuentas

El flujo es automático una vez que un ejecutor autorizado tiene el secreto del **proyecto QA**, nunca una clave de producción ni una contraseña copiada al chat. Instala dependencias, verifica que el directorio privado esté **fuera** del checkout y no sea accesible por otros usuarios:

```sh
npm ci
npm run qa:master:fixtures -- --plan
# En el entorno privado del ejecutor (no subir variables a GitHub):
# GARCILOGA_QA_PROJECT_REF=lfbviwinvgcydgcpfezp
# GARCILOGA_QA_SUPABASE_URL=https://lfbviwinvgcydgcpfezp.supabase.co
# GARCILOGA_QA_SETUP_ALLOW=1
# GARCILOGA_QA_SERVICE_ROLE_KEY=<secreto QA gestionado fuera del repositorio>
# GARCILOGA_QA_PRIVATE_DIR=<directorio absoluto restringido fuera del checkout>
npm run qa:master:fixtures -- --create
```

El provisionador crea **cuatro usuarios nuevos e irrepetibles** (learner, manager, platform owner y outsider) y **dos organizaciones propias A/B**: A tiene owner → manager → learner; el outsider posee únicamente la organización B. Las cuentas son ficticias con dominio `example.invalid`; se crean con email confirmado sin envío de invitaciones. El resultado guarda IDs y claves aleatorias en el directorio privado con permisos restrictivos (no se imprimen).

No utiliza cuentas existentes, no cambia permisos de clientes y tiene limpieza automática en errores de provisión. Para eliminar solo un conjunto creado por este sistema, tras validar identidades y nombres remotamente, ejecuta `npm run qa:master:fixtures -- --teardown` con `GARCILOGA_QA_RUN_ID` correspondiente. Si falla la limpieza, informa BLOCKED y requiere inspección; no afirma éxito. Cuando la limpieza pasa, elimina el archivo de credenciales y los estados de navegador de esa ejecución; conserva únicamente un recibo privado sin secretos ni cookies.

### Capturar sesiones reales sin contraseñas en el chat

Tras **verificar independientemente en Vercel** que un Preview del mismo SHA apunta a Supabase QA (no prod), configurar `GARCILOGA_QA_BASE_URL`, `GARCILOGA_QA_APPROVED_HOST`, `GARCILOGA_QA_DEPLOYMENT_ID`, `GARCILOGA_QA_DEPLOYMENT_SHA`, `GARCILOGA_QA_PROJECT_REF`, `GARCILOGA_QA_ENV_CONFIRMED=1` y `GARCILOGA_QA_RUN_ID`:

```sh
npm run qa:master:capture -- --capture
npm run qa:master -- --module=acceso
```

El primer comando entra en el **formulario real de Garciloga** con cada usuario ficticio, verifica el perfil y guarda cuatro `storageState` privados. El segundo realiza el recorrido E2E de acceso: dos perfiles distintos, owner permitido en administración, learner/outsider denegados, cerrar la sesión del learner y confirmar que la sesión del owner no se invalida.

**Evidencia:** si faltan las identidades, el entorno QA verificado, las sesiones privadas o el navegador, la prueba se marca **BLOCKED**. Si el sistema se ejecuta y contradice sus garantías, da **FAIL**. La fase de `role-and-rls` independiente entre empresas y la aceptación de deployment seguirán BLOCKED hasta aportar evidencia verificable. Un formulario, un build READY, un fixture sintético o una atestación manual de variables **no certifican** el módulo.

El navegador de captura solo permite GET/HEAD al origen exacto y POST a `/api/auth/login`; el de certificación añade exclusivamente `/api/auth/signout` para el caso de cierre de sesión. Ningún script carga Stripe Live, envía correos, toca Supabase producción ni publica la rama en `main`.


### Comprobación independiente del entorno Preview

Desde esta fase, **no se envía ninguna credencial** hasta que el servidor de la propia Preview confirme `GET /api/qa-master/attestation` con el SHA del commit y el proyecto QA exacto. Este endpoint está deshabilitado (HTTP 404) por defecto. Solo responde cuando todas estas condiciones son verdaderas:

- `VERCEL_ENV=preview`, `CODEZERO_ENVIRONMENT=sandbox`.
- `NEXT_PUBLIC_SUPABASE_URL=https://lfbviwinvgcydgcpfezp.supabase.co`.
- `GARCILOGA_QA_MASTER_ATTEST=1` configurado **solo en la rama de QA**.
- `VERCEL_GIT_COMMIT_SHA` completo y coincidente con el runner.

La URL de Supabase y el flag deben configurarse en Vercel para la **rama QA** sin reutilizar ningún secreto productivo. El endpoint solo devuelve la identificación del entorno y SHA, sin claves, sesiones ni datos de usuarios. Si Vercel Authentication bloquea la solicitud o la firma no coincide, el proceso queda **BLOCKED**. No basta con establecer `GARCILOGA_QA_ENV_CONFIRMED=1` localmente.

**Configuración comprobada el 31/oct:** la rama `feat/nara-qa-master-modular-certification-20261031` ya tiene 11 variables exclusivas de Preview. La URL y la clave pública coinciden exactamente con el proyecto Supabase QA; `CODEZERO_SANDBOX_PROJECT_REF` también apunta a QA. `SUPABASE_SECRET_KEY` usa una **cadena bloqueante sin privilegios**, no una clave real ni un secreto productivo. El token de almacenamiento está igualmente deshabilitado; no se envían campañas externas.

**Evidencia de aislamiento:** Preview `dpl_2zGL7vJdFuHPKqtJJ5JbhZCZjEua` del commit `294ff874512e776ae5019a726485ab2fdb93b82e` compiló y quedó `READY`. El endpoint de atestación devolvió **404 y `Cache-Control: private, no-store`**, el comportamiento seguro esperado mientras falta la clave de servicio de QA. `/login` respondió 200. Ninguna cuenta real fue creada ni se realizaron transacciones autenticadas.

**Único bloqueo de conexión real:** agregar en las variables de Vercel la clave **secret de Supabase QA** como `SUPABASE_SECRET_KEY` con target Preview y Git Branch exactamente `feat/nara-qa-master-modular-certification-20261031`, sustituyendo la cadena bloqueante de esta misma rama. Encontrar la clave en Supabase QA → Settings → API Keys. No copiarla al chat, no cambiar `SUPABASE_SECRET_KEY` global ni el de producción. Tras un nuevo despliegue, el endpoint exigirá que la clave funcione realmente en la API de administración de **ese proyecto QA**, antes de declarar válida la atestación.

Para la provisión de identidades, el ejecutor protegido necesitará la misma credencial QA, proporcionada allí mediante `GARCILOGA_QA_SERVICE_ROLE_KEY`; el flujo continúa denegando `kwfzhpapvpdatdfwhouf` y cualquier origen no validado.

**No fusionar a `main` ni liberar certificados** hasta completar y registrar los flujos reales con limpieza verificada.


### Validación de la clave posterior a su configuración — 31 de octubre

- Se detectó una actualización de `SUPABASE_SECRET_KEY` limitada a la rama QA en Vercel.
- Despliegue `dpl_9aoJBMvYyTLD4qNrG4paB8bdnDUo`, commit `d350095a52589ce5d256dbd458addec2791dd20d`: **READY**, pruebas automáticas, Next.js y TypeScript aprobados.
- Peticiones al endpoint `/api/qa-master/attestation`: **HTTP 404** (bloqueo previsto, respuesta sin datos sensibles). Registro privado: `NARA_QA_ADMIN_REJECTION_CLASS 401 OTHER`, seguido de `NARA_QA_ATTEST_BLOCKED QA_ADMIN_REJECTED`.
- Interpretación: el endpoint llegó a la comprobación administrativa, pero la API `auth.admin.listUsers` de Supabase QA devolvió **401**. El valor actual no fue aceptado como credencial administrativa en QA. No se puede inferir del 401 si es la clave de otro proyecto, un valor incompleto o un tipo incorrecto. **Ninguna identidad E2E fue creada**.
- Acción de configuración: revisar **Supabase proyecto `lfbviwinvgcydgcpfezp` → Settings → API Keys → Secret keys**, obtener la clave del proyecto que comienza con `sb_secret_` o la clave heredada `service_role` de **QA únicamente**; reemplazar únicamente la variable de Vercel `SUPABASE_SECRET_KEY` para la rama `feat/nara-qa-master-modular-certification-20261031` en Preview. No usar `anon`, `sb_publishable_` ni una clave de producción; no compartir la clave por el chat.
- Después del cambio, volver a desplegar exactamente el SHA validado y comprobar la respuesta `200` con proyecto QA, SHA y la llamada de administración exitosa, antes de permitir captura de sesiones.

## Fase 3 — Playwright real en GitHub Actions (runner protegido)

Implementado: scripts/qa-master-browser-smoke.mjs (login con formulario real, perfil, roles owner/learner/outsider, aislamiento de empresas A/B, logout, otra sesión intacta, teardown siempre en finally). Prueba de seguridad: tests/qa-master-browser-smoke.test.mjs.

**Evidencia 31/oct:** Vercel Build logra instalar Chromium, pero el host no tiene bibliotecas nativas: AFTER_INSTALL_HOST_LIBRARIES_MISSING. E2E navegador = BLOCKED; NO_FIXTURE_CREATED. Se desactivó GARCILOGA_QA_BROWSER_E2E=0 exclusivamente en la rama Preview para que el build vuelva a READY; el PASS backend Auth/RLS continúa en QA.

### Ejecutor dedicado y configuración segura

Workflow añadido: .github/workflows/nara-qa-master-browser.yml. Ejecuta Ubuntu y npx playwright install --with-deps chromium; sólo admite manual label nara-qa-e2e en el PR desde la rama exacta o workflow_dispatch autorizado (éste se habilita al existir el workflow en la rama por defecto). Requiere el entorno GitHub protegido qa-master con required reviewers, restricciones de rama y secretos limitados a QA.

Configurar una sola vez en GitHub → Garciloga/codezero → Settings → Environments → qa-master: secrets GARCILOGA_QA_SERVICE_ROLE_KEY (Supabase QA, jamás producción), GARCILOGA_QA_PUBLISHABLE_KEY (QA), GARCILOGA_QA_BROWSER_SHARE_TOKEN (acceso temporal a Preview QA protegida, obtenido de Vercel Share; nunca pegar en chat). No incluir cookies, secretos o sesiones en artefactos; únicamente se publica browser-evidence.json, saneado y retenido siete días.

En el mismo entorno GitHub, agregar variables GARCILOGA_QA_BROWSER_TARGET_URL=https://codezero-mdrb1xcyy-codezerov1.vercel.app; GARCILOGA_QA_BROWSER_TARGET_HOST=codezero-mdrb1xcyy-codezerov1.vercel.app; GARCILOGA_QA_BROWSER_TARGET_SHA=0ba37ab5d3d728e10bb3d328395771a0c3c05500; GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID=dpl_5QUdgNLSkdFs4dwArkjAkEpT3xW8. Son evidencias de una Preview YA validada contra Supabase QA; no usar dominios de producción.

Para solicitar una ejecución antes de fusionar, colocar en el PR #385 la etiqueta nara-qa-e2e y aprobar el job en el entorno qa-master. El runner se detiene si faltan secretos, atestación, SHA, un navegador válido o la limpieza; no envía credenciales a otros orígenes. El PR continúa draft, sin merge ni despliegue de producción.

**Criterio de aceptación:** no declarar Acceso certificado hasta obtener PASS real de navegador y pruebas adicionales del módulo, con evidencia por commit y teardown PASS.


## Corrección del disparador — GitHub environment qa-master

**Causa del primer fallo de Actions #1 (31/oct/2026):** la etiqueta nara-qa-e2e disparó `pull_request` bajo `refs/pull/385/merge`; el entorno qa-master restringido a la rama `feat/nara-qa-master-modular-certification-20261031` rechazó ese ref **antes de iniciar cualquier step**. No fue un fallo de Playwright, credenciales ni facturación.

**Solución:** el workflow `.github/workflows/nara-qa-master-browser.yml` acepta push SOLO a la rama QA, y su job corre únicamente si el mensaje del commit contiene `[nara-qa-e2e]`, o si se despacha manualmente el workflow desde esa misma rama cuando GitHub lo permita. Ya no se activa con etiquetas de PR. Conserva `environment: qa-master`, restricciones de rama, permisos mínimos y aislamiento QA. No modificar los secretos ni aflojar reglas.

**Para reactivar puntualmente:** un commit con `[nara-qa-e2e]` en el mensaje empuja a la rama permitida y solicita una ejecución. Los demás commits tienen el job SKIPPED. Evaluar el nuevo run en GitHub Actions por su SHA y solo informar PASS si la ejecución y el teardown están completos. Un run BLOCKED/FAIL no certifica el módulo.

Ejecución específica de verificación solicitada por el propietario: el marcador de commit `[nara-qa-e2e]` activa solamente una ejecución del workflow en la rama QA, nunca un despliegue a producción. El resultado real se consulta en GitHub Actions y no se presupone aprobado.


### Corrección E2E de cierre de sesión — 31/oct/2026

El primer recorrido real de navegador en Windows completó Chromium, fixtures QA, login, permisos de administración, aislamiento entre empresas y teardown en **PASS**. La única comprobación en **FAIL** fue `logout-ui`. Investigando el origen se comprobó que la variable de Preview `NEXT_PUBLIC_APP_URL` apuntaba a un host distinto del despliegue `0ba37ab5d...`; la ruta `app/api/auth/signout/route.ts` la utilizaba como destino de redirección HTTP 303. Como el navegador QA solo permite el host exacto atestado, ese salto podía ser bloqueado.

El endpoint ahora redirige a `new URL('/login',req.url)`, usando el origen ya validado por `isTrustedBrowserRequest`. El runner verifica que la respuesta de cierre de sesión sea 303, exige que Location conserve el origen exacto, verifica sesión revocada y que otra sesión no sea invalidada. El diagnóstico informa únicamente códigos de etapa/HTTP, sin URLs externas, secretos o cookies. Se agregaron pruebas de regresión para este contrato.

**La Preview anterior (`0ba37ab...`) no incluye la corrección.** El próximo test de navegador deberá apuntar a una nueva Preview QA del commit `33c618e156b34aa5bd306deee4317d0e71bcf0f0` (solo cuando aparezca READY y el endpoint ateste ese SHA). El runner local debe estar en otro SHA posterior de la misma rama para satisfacer el requisito de SHA distinto y mantener trazabilidad. Cambiar solo las cuatro variables `GARCILOGA_QA_BROWSER_TARGET_*`, renovar el Share temporal para esa Preview si fuera necesario; no reutilizar el host antiguo. La ejecución completa de Playwright continúa **PENDIENTE**, sin certificación.


### Laboratorio remoto autónomo, sin PC ni exportar el secreto administrativo

El motor Playwright E2E se ejecuta en un **Vercel Sandbox efímero** de 2 vCPU y 4 GB, con Chromium y dependencias Ubuntu, política de red restringida a Supabase QA, Preview QA y proveedores de paquetes. Primera comprobación autónoma: **CHROMIUM_LAUNCH_PASS** en sandbox `nara-qa-browser-20261031`, detenido tras verificar; no intervino una computadora personal.

Para conservar `SUPABASE_SECRET_KEY` como **sensitive** e ilegible para herramientas externas, se añadió `POST /api/qa-master/fixtures`, disponible exclusivamente bajo Vercel Preview en la rama QA, aislada mediante `CODEZERO_ENVIRONMENT=sandbox`, ref de Supabase QA, secret administrativo QA y la bandera `GARCILOGA_QA_AUTONOMOUS_FIXTURES=1`. Exige Authorization Bearer con clave independiente `GARCILOGA_QA_FIXTURE_AGENT_KEY`, cifrada y restringida a la misma rama Preview. El endpoint crea cuatro usuarios QA y dos organizaciones, devuelve credenciales efímeras para el navegador remoto, y solo limpia el manifiesto intacto firmado con HMAC, dentro de una hora. Nunca muestra ni envía la clave administrativa fuera del servidor.

El navegador remoto confirma primero la atestación SHA y proyecto del deployment; usa un Vercel Share temporal para acceder a la Preview protegida, llama al broker desde su propio contexto de API y guarda exclusivamente evidencia resumida. Su `finally` llama al broker para limpieza incluso tras FAIL. En caso de fallo de cleanup, el resultado se bloquea; nunca se declara certificado.

**Distinción obligatoria:** `CHROMIUM_LAUNCH_PASS` demuestra que el navegador funciona en Sandbox, **no** que todas las E2E se hayan ejecutado desde Sandbox. No certificar el nuevo flujo hasta una ejecución remota completa con teardown PASS y SHA de Preview posterior al broker, distinta del SHA del runner.

**Costos:** Vercel Sandbox consume la cuota incluida en el plan; configurar límite de gasto, timeout corto y detener cada instancia. No activar ejecución continua ni producción sin autorización explícita.
