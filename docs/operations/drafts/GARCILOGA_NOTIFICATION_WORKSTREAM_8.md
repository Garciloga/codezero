# Garciloga — Frente 8 | Notificaciones y comunicaciones

## Checkpoint: 16/oct/2026

**Rama independiente:** `workstream/notification-service`. **Estado:** desarrollo, no activado ni certificado para producción. Los cambios de este frente no alteran lógica de identidad, RR. HH., CRM, soporte, facturación ni automatizaciones. Sin configuración compartida ni credenciales nuevas.

### Funcionalidad existente conservada
- Avisos in-app con ocho categorías, estados de lectura y preferencias por usuario.
- Los avisos existentes siguen resolviéndose con las políticas RLS del usuario activo.

### Funcionalidad añadida, aislada en el frente 8
- Contrato de encolado servidor `queueNotificationEmail(userId,category,eventKey,{organizationId?,deliverAt?})`; sólo para consumidores de backend autorizados, **después** de una mutación de negocio confirmada. Ninguna lógica del productor se modifica desde este frente.
- Preferencias explícitas opt-in por usuario/categoría, con verificación de correo desde Auth, cuenta activa y allowlist QA en el momento de entrega. Prohibidos correos de seguridad/recuperación: son del frente de identidad.
- Entrega de correo por adaptador Resend con `fetch` inyectable; simulación predeterminada, aprobación adicional y recipient allowlist para cualquier tráfico real de laboratorio.
- Planificación de envíos UTC estrictamente validada y acotada a 30 días; reintentos con backoff, cinco intentos máximo, lease de 15 minutos y dead-letter. No está programado un cron: el despachador es `POST /api/internal/notification-email`, protegido por secreto en cabecera.
- Esquema **SQL BORRADOR**: preferencias, outbox con `organization_id` y `scheduled_for`, plantillas por organización/categoría/idioma, historial de intentos sin direcciones de correo ni contenido; `SKIP LOCKED` y RPC transaccional de finalización/registro para evitar estados inconsistentes. Ubicación `docs/operations/drafts/garciloga-automatic-email.DRAFT.sql`, fuera de las migraciones activas.
- Validación de pertenencia activa a la organización al encolar y **de nuevo** antes de despachar. Si se revoca la membresía se suprime la entrega.
- Editor y eliminación de plantillas en texto plano por administrador/propietario de organización, con validación anti-HTML/URL/control-chars, límite de tamaño, comprobación server-side de membresía, origin, rate limit y sandbox.
- Panel empresarial de últimos 50 trabajos, con hasta 150 transiciones de esos trabajos, sin identidades ni contenido. “Aceptado por proveedor” NO equivale a entregado.
- Descubrimiento de paneles sólo para el usuario autenticado con rol propietario o administrador y organización activa.

### Verificación reproducible
- Ejecutado en un entorno local aislado: `node --test tests/notification-delivery-policy.test.mjs` **3/3 tests pasan**. SHA local de política y suite cotejado con los blobs de GitHub.
- Chequeos estáticos en GitHub: guardias de sandbox, consulta de membresía con id de sesión, filtrado por organización, historial por ids autorizados, CSRF, formularios acotados, idempotencia y contrato RPC presentes.
- El sistema completo **no** dispone de checkout ejecutable ni PostgreSQL QA en esta sesión: `npm test`, `npm run typecheck`, la ejecución real del SQL, navegador/entregabilidad y pruebas multiusuario quedan por verificar; NO deben darse por pasados.

### Pruebas pendientes / puertas de aceptación
1. Crear worktree físico desde GitHub en un ejecutor con acceso al repositorio; validar `npm ci`, `npm test`, `npm run typecheck` y `npm run build` sobre el mismo SHA.
2. Montar un PostgreSQL/Supabase local **desechable**; revisar el DRAFT y aplicar sólo allí, comprobar transiciones concurrentes, doble claim, 5 fallos, reclamación de leases, rollback y relaciones FKs.
3. E2E con dos organizaciones, owner/admin/miembro revocado, 4 idiomas, 8 eventos, 429, errores y simulador de proveedor sin envío externo.
4. Conectar productores usando contrato público por sus propietarios en PR separados; nunca editar desde frente 8 los dominios de negocio.
5. Completar panel operativo, métricas de entrega real y adaptadores adicionales; implementar recepción de webhooks firmados, entregados/rebotes, bajas, consentimiento y políticas de retención aprobadas.
6. Revisión legal y de privacidad, DNS SPF/DKIM/DMARC, verificaciones con destinatarios QA expresamente autorizados y aprobación independiente de lanzamiento.

**Configuración segura por defecto:** `CODEZERO_NOTIFICATION_EMAIL` ausente = sin envío; requiere `CODEZERO_ENVIRONMENT=sandbox` y URL Supabase `localhost`/loopback; `VERCEL_ENV=production` denegado. No habilitar flags, dominios de producción ni claves de proveedores en esta rama. `CODEZERO_NOTIFICATION_SEND_MODE` diferente de `resend` = simulación.

**Resultado:** diseño y código guardados; no declarar `terminado` hasta certificar cada puerta de aceptación.

### Checkpoint siguiente — acuses internos QA (16/oct/2026)
- `lib/notification-receipt-policy.mjs`: política pura de normalización de identificadores opacos, tres estados `delivered`/`bounced`/`complained`, clasificación monotónica para eventos desordenados, verificación HMAC-SHA256 de **cuerpo exacto** más timestamp con tolerancia máxima 5 minutos. Firma en hexadecimal, secretos de 32 bytes o más.
- Ruta `POST /api/internal/notification-email/receipt`: **sólo** sandbox local, JSON de máximo 4096 bytes, UTF-8 estricto, headers `x-garciloga-receipt-timestamp` y `x-garciloga-receipt-signature`; secreto exclusivo `CODEZERO_NOTIFICATION_RECEIPT_SECRET`. Sin endpoint GET, no se configura ningún secreto ni se hace conexión real.
- SQL **borrador**: tabla `notification_email_receipts` protegida por RLS y sin acceso de `anon`/`authenticated`, `record_notification_email_receipt` invocable sólo por `service_role`, índice único de `provider_id`, deduplicación de `event_id`, fila bloqueada `FOR UPDATE`, transiciones monotónicas hacia entrega/rebote/queja, registro técnico del evento.
- **No confundir** este contrato interno QA con la verificación de webhooks firmados de Resend o cualquier otro proveedor. El endpoint QA **nunca** debe estar disponible para proveedores ni utilizarse en producción. Falta la integración oficial del proveedor, firma/verificación específica, DNS y pruebas E2E.
- Pruebas ejecutadas localmente con Node en archivos cuyos `git hash-object` corresponden a los blobs generados: `node --test tests/notification-delivery-policy.test.mjs tests/notification-receipt-policy.test.mjs`: **6/6 aprobadas**. Pruebas estáticas de fuente adicionales añadidas al repositorio; pendiente ejecución completa y compilación CI sobre la rama.

Sigue sin autorización de despliegue y sin modificaciones a Supabase alojado; el SQL continúa fuera de `supabase/migrations/`.

- Corrección del validador UTC: se rechazan fechas inexistentes o normalizadas automáticamente (por ejemplo, 31 de febrero y hora 24:00). Regresión con milisegundos válidos; seis pruebas puras ejecutadas y aprobadas con Node sobre blobs cotejados por SHA.

### Siguiente ciclo — cuota concurrente y exclusión tras rebote/queja
- Se detectó y corrigió en el worker una carrera: el SELECT de mensajes en 24 horas no impedía que dos trabajadores simultáneos superaran diez entregas/intentos. Nuevo RPC reserve_notification_email_quota(p_id,p_attempt) en SQL BORRADOR, usando PRIMARY KEY (user_id,quota_day) y INSERT ... ON CONFLICT DO UPDATE ... WHERE reserved_count<10, transaccional. Se reserva por intento (no por trabajo completo), con unicidad (job_id,attempt_no) para que una repetición no consuma cuota dos veces. La fecha de cuota se calcula en UTC. Cada retry constituye un nuevo intento y requiere cuota.
- Si no existe cuota, el trabajo pasa a suppressed con motivo DAILY_LIMIT; si el RPC no está accesible, se aplica un reintento limitado y no se llama al proveedor.
- Tras recibirse en QA una confirmación de bounced o complained, se registra una supresión por user_id en notification_email_suppressions (backend only, RLS, sin correo electrónico almacenado). Los eventos de queja tienen precedencia sobre rebotes. La preferencia opt-in por sí sola NO revoca la supresión. Se valida al encolar y otra vez al despachar, antes de consumir cuota. La pantalla de preferencias informa de la pausa en cuatro idiomas.
- Permanecen pendientes la política de desbloqueo acreditada, las pruebas contra PostgreSQL local con 10+ workers simultáneos, la retención aprobada y la ejecución real de tests completos y typecheck. No son controles certificados hasta esas pruebas.
- No se aplicó SQL alojado, no se modificaron las migraciones ni se habilitó correo real.

### Revisión de errores del proveedor (ciclo siguiente)
- El adaptador limita los ID de respuesta a formatos opacos aceptados por el contrato de recibos.
- Un HTTP 429 o 5xx queda clasificado como fallo temporal y puede reintentarse con idempotencia y máximo cinco intentos. Un HTTP 4xx distinto de 429 se convierte en falla permanente y va a dead letter, no en un ciclo inútil de reintentos.
- Tests de mock ampliados para HTTP 400/401/403/422/429/500/502/503. Falta validación con proveedor real y ejecución completa de CI.

### Ciclo QA y regresión
Se corrigió el fixture de PostgreSQL embebido para que la función de autenticación de prueba use delimitadores SQL correctos. La suite PGlite ahora contempla control de acceso de roles y vencimiento de arrendamientos de cola. Aún requiere ejecución real con dependencias instaladas.

Se añadió un módulo puro para clasificar errores HTTP y decidir reintentos. Sus tres pruebas se ejecutaron con Node localmente y aprobaron; los hashes de los archivos locales coincidieron con los objetos preparados para GitHub. Además, las plantillas de correo ahora enlazan a la página dedicada de preferencias de notificaciones. Continúan pendientes typecheck, compilación, PostgreSQL QA e integración con proveedor. No se realizaron envíos ni cambios en producción.

### Ciclo de endurecimiento: reserva con permiso vigente
Se revisó que las verificaciones hechas por la aplicación podían quedar obsoletas durante un despacho concurrente. El SQL BORRADOR ahora valida dentro de reserve_notification_email_quota la preferencia opt-in, el tipo autorizado, la condición activa del perfil, la organización y su membresía, y la ausencia de supresión. La función devuelve tres resultados inequívocos: reserved, quota_exhausted, ineligible. El worker usa DAILY_LIMIT únicamente para cuota llena y ELIGIBILITY_CHANGED cuando la cuenta revocó el permiso o dejó de estar habilitada. Ninguna entrega real está habilitada.

La suite PGlite amplía casos de rechazo por consentimiento retirado, cambios de categoría, perfil inactivo, organización suspendida, membresía inactiva y supresión tras rebote. Sigue pendiente la ejecución del SQL en un PostgreSQL desechable con dependencias instaladas; sus resultados no deben reportarse como aprobados.

Se actualizaron pruebas estáticas que aún buscaban implementaciones anteriores de límites y reintentos. Cambios confinados al frente 8. Sin migraciones activas, despliegues ni mensajes externos.

### Evidencia verificable del ciclo — 16/oct/2026
- Código nuevo en commit 7a426682: se revalida en una operación PostgreSQL transaccional el consentimiento activo, tipo de notificación autorizado, estado del usuario, membresía y organización activas y ausencia de supresión, antes de reservar cuota. La RPC devuelve reserved, quota_exhausted o ineligible. La aplicación registra ELIGIBILITY_CHANGED en lugar de atribuir falsamente a DAILY_LIMIT los permisos revocados.
- La suite QA PostgreSQL se amplió a 6 pruebas y añadió negaciones de reserva por categorías desactivadas, perfil inactivo, organización inactiva, membresía revocada y rebotes. En esta sesión no existe PGlite instalado, por lo que no se ejecutó la suite y no se afirma resultado positivo.
- Se actualizaron tres conjuntos de aserciones estáticas que tenían patrones obsoletos. Se revisaron programáticamente 111 comparaciones regex sobre fuentes recuperadas del mismo commit de GitHub: 111 coincidieron con el contrato esperado y ninguna falló. Estas verificaciones no sustituyen npm test, ni validan TypeScript, SQL ni E2E.
- Se ejecutó realmente Node v22 con los dos archivos puros del clasificador de errores, cada uno comprobado por git hash-object contra su SHA de GitHub: 3/3 pruebas aprobaron. No se modificaron archivos fuera del frente 8.
- Las migraciones alojadas, claves, configuraciones compartidas, envíos reales y producción siguen sin tocarse.

### Ciclo siguiente — cancelación segura de correo programado
- Contrato RPC en SQL DRAFT `cancel_notification_email_job(p_user,p_job)`: sólo `service_role`; actualiza a `cancelled` de forma atómica un trabajo futuro en estado `pending` con cero intentos, vinculado a `p_user`, y añade al historial un evento `cancelled` con intento 0.
- Ruta `POST /api/notifications/email-schedule`: sólo sandbox, misma procedencia, sesión real, perfil activo, prohibición de sesión de soporte, UUID validado y limitación de peticiones. Envía al SQL únicamente `session.user.id` y el UUID del trabajo. No existe GET de mutación, cancelación ajena ni posibilidad de cancelar un envío ya reclamado.
- La página de preferencias lista únicamente los próximos 20 trabajos futuros propios, sin destinatarios ni contenido sensible; permite cancelar y muestra respuesta localizada en es/en/pt/fr.
- Se añadieron una prueba PostgreSQL de cancelación, reintentos de cancelación y aislamiento de usuario, y tres pruebas de contrato estático. Ambas suites requieren ejecución real de `npm test` desde un worktree con dependencias. El SQL DRAFT no se ha aplicado y el proveedor permanece apagado.
- Hasta verificar en PostgreSQL local y ejecutar CI no se debe considerar la funcionalidad certificada. No se modificaron archivos ajenos a notificaciones ni producción.

### Ciclo: deduplicación segura entre empresas
- Problema concreto detectado: la restricción de outbox `unique(user_id,event_key)` descartaba avisos legítimos cuando un mismo usuario recibía el mismo `event_key` de dos organizaciones distintas.
- Solución dentro del SQL **borrador, sólo QA**: `unique nulls not distinct(user_id,organization_id,event_key)` (PostgreSQL >=15). Distingue avisos por empresa, pero considera `NULL` una organización válida para la deduplicación de avisos globales.
- Ampliación de `tests/notification-email-db.test.mjs`: prueba de mismo evento en dos organizaciones distintas y sin organización; duplicados de la misma empresa y de aviso global deben fallar. Se actualizó la prueba estática del contrato; no se modificaron productores de otros frentes.
- Esta prueba **no se ha ejecutado con PostgreSQL**. Faltan las mismas puertas de QA: dependencias PGlite, npm test, typecheck, compilación y pruebas E2E. Sin cambios en migraciones activas ni producción.

### Diagnóstico operativo de la cola (ciclo actual)
- Añadido un clasificador puro de sólo lectura: pendientes programados, listos, atrasados, reintentos futuros, ejecución activa, arrendamientos vencidos (umbral de 15 minutos) y estados finales; `accepted` se presenta como pendiente de acuse, nunca como `delivered`.
- El panel de administración por organización muestra diagnóstico por cada uno de los **últimos 50 trabajos** y conteos de atrasos, workers vencidos y datos incompletos. Se recalca que no representan el universo de trabajos. Sólo consume la consulta ya protegida por autorización de la organización. No muestra destinatarios ni cuerpos de correo y no modifica ningún trabajo.
- Evidencia real: `node --test tests/notification-email-health.test.mjs` con Node 22: **5 de 5 pruebas aprobadas**; los SHA blob de módulo y pruebas se contrastaron con `git hash-object` de los mismos archivos ejecutados. Los casos cubren horario, reintentos, caducidad del lease, aceptación pendiente de recibo, terminales y datos corruptos.
- Se añadió una prueba estática de integración y de correspondencia del plazo de 15 minutos con el SQL draft. **No** se afirma compilación completa, suite PostgreSQL ni CI: esas verificaciones continúan pendientes por falta del repositorio ejecutable con dependencias instaladas en el entorno de sesión.
- Sin cambios en migraciones, jobs, flujos externos ni producción.

### Ciclo de seguridad — reclamaciones caducadas antes del envío
- Se añadió una comprobación de vigencia de la reserva `locked_at` (15 minutos) a `reserve_notification_email_quota`. PostgreSQL bloquea la fila del intento exacto y responde `stale_claim` si falta el lease, venció o cambió el número del intento. El trabajador que ya perdió el lease lo omite sin llamar al proveedor, sin incrementar cuota ni modificar el estado ajeno. El mecanismo habitual de recuperación conserva la responsabilidad de volver a reclamar el trabajo.
- Se unificó el tratamiento de resultados SQL en `lib/notification-email-quota-policy.mjs`: `reserved` permite enviar; `stale_claim` omite; `quota_exhausted` y `ineligible` suprimen con códigos distintos; un resultado desconocido obliga al flujo de error sin enviar.
- La suite PostgreSQL borrador incorpora un caso de expiración y renovación de lease; se actualizaron las fixtures existentes para rellenar `locked_at` en intentos `sending`. **Todavía no se ejecutó PGlite ni SQL contra PostgreSQL**, y no se acredita concurrencia multitrabajador.
- Pruebas realmente ejecutadas: `node --test tests/notification-email-quota-policy.test.mjs` → **4/4 aprobadas** con Node v22.16.0. La política y la suite produjeron respectivamente los hashes git `16323338cad022414d66d46f8f480758daa600dc` y `884e9013670a5166ebc31db224db66d5f89cb482`, iguales a los blobs preparados para GitHub.
- Mantener cerrado el envío externo hasta validar PostgreSQL, TypeScript, CI, tests E2E y proveedores. Sin migraciones ni producción modificadas.

### Ciclo — integridad de finalización tras vencimiento de reserva
- Detectado en revisión de la rama: la RPC `finish_notification_email_attempt` verificaba estado e intento, pero no la antigüedad de `locked_at`; un trabajador ya caducado podría finalizar antes de que otro reclamase el trabajo, o competir con esa recuperación.
- El SQL borrador ahora exige `q.locked_at > now() - interval '15 minutes'` también al finalizar. Una reclamación caducada no puede cerrar un correo como enviado, suprimido, pendiente o fallido. La comparación del contador `attempts=p_attempt` sigue impidiendo que el intento anterior modifique uno recién reclamado.
- Se añadió prueba PostgreSQL de vencimiento, recuperación al intento número 2, imposibilidad de finalizar desde intento número 1 y única finalización exitosa del nuevo intento, incluyendo verificación del historial.
- La verificación local del módulo puro de decisiones de cuota volvió a dar **4/4 PASS**. Las pruebas SQL completas y de carrera multiconexión no se ejecutaron: PGlite/PostgreSQL y el checkout íntegro no están disponibles en este entorno.
- Sin cambios de esquema activo, envíos externos, producción ni otros frentes. Este cambio sigue siendo exclusivamente DRAFT hasta QA.

### Ciclo de integridad del proveedor — contrato único de identificadores
- Defecto comprobado mediante revisión de código: el adaptador exigía identificadores de correo del proveedor con el patrón `^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$`, pero la tabla aceptaba cualquier cadena de 1 a 200 caracteres y la función de finalización también podía aceptar cadenas que no fueran reconocibles en el flujo de acuses.
- Corregido el esquema **DRAFT** de `notification_email_outbox.provider_id`: validación en la columna y en `finish_notification_email_attempt` usando exactamente el contrato de los recibos y el adaptador, sin relajar los controles de identidad.
- Añadida prueba PGlite para rechazar escrituras directas y confirmaciones con ID cortos o caracteres inválidos, además de aceptar y conservar un ID correcto. La suite PGlite queda en **11 pruebas definidas, 0 verificadas en ejecución**.
- Verificación de contrato realizada sobre blobs GitHub: mismo patrón en tabla, RPC y adaptador; las entradas válidas/inválidas de ejemplo cumplen la expresión. Estos chequeos estáticos **no sustituyen** una ejecución de SQL ni garantizan que todo el checkout compile.
- Este entorno no tiene `@electric-sql/pglite`, PostgreSQL, `psql` ni checkout instalados; por ello no se ejecutaron `npm ci`, `npm test`, `npm run typecheck` ni `npm run build`. Sigue pendiente la validación de un runtime integrado autorizado. No se activó envío real, ni se modificaron migraciones o producción.

### Ciclo — pruebas de permisos SQL sin falsos positivos
- Se confirmó que el fixture PGlite permitía evaluar el acceso a tablas sin otorgar explícitamente al rol `authenticated` acceso al esquema `public`. Esa omisión podía hacer que una prueba de denegación pasara por motivo incorrecto (privilegio de esquema y no privilegio de tabla).
- El fixture declara ahora `GRANT USAGE ON SCHEMA public TO authenticated,service_role` y las pruebas comprueban explícitamente privilegio de esquema, lectura RLS permitida sólo sobre preferencias, acceso denegado a outbox/recibos y `EXECUTE` denegado a RPC privadas para `authenticated` y `anon`.
- Se comprueban asimismo las concesiones explícitas de `EXECUTE` y lectura de tablas backend a `service_role`. La suite PostgreSQL ahora define **12 casos**.
- Tres funciones privadas SQL (`record_notification_email_receipt`, `reserve_notification_email_quota` y `cancel_notification_email_job`) usan comparación de roles a prueba de NULL (`IS DISTINCT FROM 'service_role'`) en su guardia defensiva.
- Verificado estructuralmente contra blobs GitHub: las 3 guardias actualizadas están presentes, 0 versiones antiguas, y las aserciones estáticas de rol fueron sincronizadas. No pudo ejecutarse PostgreSQL QA: ni PGlite ni servidor PostgreSQL están instalados, y la consulta a npm falla por resolución DNS. **No declarar pruebas SQL aprobadas ni despliegue certificado.**
- No hay cambios fuera del frente 8, ni migraciones activas, ni tráfico de correo real.

### Ciclo QA — aislamiento real de preferencias RLS
- Se amplió el fixture PostgreSQL/PGlite para representar la identidad autenticada mediante `auth.uid()`, obtenida del ajuste local `request.jwt.claim.sub`; cuando no existe una identidad válida, devuelve NULL. Esto sólo afecta a **pruebas locales**, no a la función real de autenticación de Supabase.
- Nueva prueba: dos perfiles con preferencias distintas, lectura filtrada por RLS para cada identidad bajo el mismo rol `authenticated`, denegación de UPDATE/DELETE directo y ausencia de filas sin identidad JWT.
- Nueva prueba: rol `anon` con permiso de uso del esquema `public`, pero sin lectura de preferencias/outbox ni ejecución de la RPC privada de cancelación. Se evitaron falsos positivos causados por denegación previa de acceso al esquema.
- La suite PostgreSQL del frente 8 comprende ahora **14 tests definidos**. **NO ejecutados** en esta sesión: se verificó localmente que no hay PGlite ni `psql` y que la resolución DNS a registry.npmjs.org falla. No puede atribuirse un porcentaje de aprobación a estos 14 casos.
- Se mantiene el borrador SQL sin aplicar; ninguna migración compartida, correo real, producción o dominio de otro frente fue modificado. Próximas puertas: ejecutar PGlite y tests de integración sobre el mismo SHA, corregir errores efectivos, realizar `typecheck` y `build`, validar QA E2E en sandbox.

### Ciclo de entrega segura — prevenir duplicados tras respuestas inciertas
- Se identificó un riesgo real de seguridad operativa: si un proveedor externo acepta el correo pero falla la confirmación local en PostgreSQL, el antiguo flujo podía marcar la entrega como fallida y reencolarla para otro envío. Una red lenta también podía vencer la reserva después de comenzar el envío.
- En el SQL **borrador**, se añadió `provider_call_started_at` y la RPC privada `begin_notification_email_provider_call(job,attempt)`. Sólo puede ejecutarla `service_role` sobre la reclamación vigente y **después de reservar cuota**. Sólo un inicio por intento; no se solicita una segunda llamada al proveedor sin nueva transición de estado.
- Tras 15 minutos sin finalizar, una reclamación que ya inició envío externo se envía a dead-letter con `SEND_OUTCOME_UNKNOWN` en vez de reenviarse automáticamente. El panel existente muestra `last_error_code` para la reconciliación manual. Un fallo conocido y reintentable puede pasar a `pending`, liberando el marcador y respetando backoff.
- El worker registra la intención de envío antes de llamar a Resend. Si el registro de inicio es incierto no llama al proveedor. Tras respuesta explícita de aceptación, un fallo de persistencia no pasa a `markFailed`; el trabajo aguarda conciliación si vence. `PROVIDER_UNCERTAIN` se clasifica terminal, no se reintenta automáticamente. HTTP 429/5xx siguen tratados como temporales con clave idempotente del proveedor, por lo que aún requieren QA de deduplicación del proveedor; no se garantiza exactamente una entrega en red.
- **Verificación Node real:** `node --test tests/notification-email-failures.test.mjs` -> **3/3 PASS**, Node 22.16.0. `git hash-object` de ambos archivos ejecutados coincide con los blobs preparados: política `19642bf5395fdb0d9d9603d2b0b6ce737d421fb5`, pruebas `befe950c889f42f49735053c9c15df65633591fd`.
- Se añadieron tres tests PostgreSQL para intento único, reserva de cuota obligatoria, cuarentena al vencer y reintento sólo con rechazo conocido: **17 casos PostgreSQL en total, NO ejecutados**. Requiere PGlite, Postgres y CI antes de certificar este diseño. Ningún envío externo ni despliegue habilitado.

### Ciclo — revocación de consentimiento entre reserva de cuota e inicio de proveedor
- Riesgo observado: `reserve_notification_email_quota` validaba consentimiento, membresía y perfil activo, pero una revocación posterior y anterior al `begin_notification_email_provider_call` podía pasar inadvertida. Se agregó una **segunda verificación transaccional** en el último paso previo a autorizar la llamada externa: preferencias y categoría permitida, perfil activo, supresión por rebote/queja, membresía y organización activa.
- La función `begin_notification_email_provider_call` sigue siendo privada de `service_role` y exige reserva de cuota y lease válidos. Ahora devuelve `started`, `ineligible` o `stale_claim` en lugar de booleano. Sólo `started` autoriza al adaptador a llamar al proveedor. `ineligible` suprime el intento con `ELIGIBILITY_CHANGED`; `stale_claim` lo omite sin alterar el estado de otro trabajador. Respuestas desconocidas fallan cerradas.
- Nuevo módulo puro `lib/notification-email-call-policy.mjs` con contrato TypeScript y tres tests reales, ejecutados con Node 22: **3/3 PASS**. Sus hashes `c2a1b098465c555b7f6dbcffbd583951ae8bd579` (módulo) y `2a8633d5087c7550b02a3ecff24517e929338301` (pruebas) coinciden entre archivo ejecutado y blob GitHub.
- La suite SQL PGlite se actualizó al contrato textual y añadió seis escenarios de revocación posteriores a la reserva (opt-out, categoría deshabilitada, usuario inactivo, membresía revocada, organización inactiva y rebote). **18 casos PostgreSQL definidos; no ejecutados**. La suite estática añade cobertura de la correspondencia de políticas.
- Límite explícito: la nueva validación reduce la ventana de revocación, **no** promete evitar cambios concurrentes después de que la transacción `begin` haya confirmado. Continúan pendientes PGlite, compilación, E2E y validación real de entrega. SQL sólo en borrador, sin producción ni envíos reales.

### Ciclo — transiciones de proveedor verificadas contra el marcador previo al envío
- Defecto revisado: `finish_notification_email_attempt` validaba el número de intento, el estado `sending` y la edad del lease, pero permitía `accepted` sin que hubiera ocurrido `begin_notification_email_provider_call`. Un componente privilegiado mal integrado podía registrar como aceptado un correo sin inicio de llamada.
- El SQL **borrador** exige ahora que `accepted` tenga `provider_call_started_at IS NOT NULL` y que `simulated` tenga `provider_call_started_at IS NULL`. Conserva el control del mismo número de intento y un lease menor de 15 minutos. Esto NO garantiza la entrega en el proveedor: sólo coherencia del estado local.
- La prueba PostgreSQL que valida el ID del proveedor ahora exige primero respuesta `false` al intentar aceptar sin marcador; luego reserva cuota, inicia la llamada de forma autorizada y confirma con un identificador válido. Añadida prueba independiente que prohíbe registrar como `simulated` un intento que ya inició contacto externo, pero permite `accepted` sobre ese mismo intento.
- Contadores: **19 casos SQL definidos, no ejecutados**. Añadida una prueba de contrato estático. Verificación de 90 aserciones regexp de `tests/notification-email-isolation.test.mjs` contra blobs del repositorio: 90 coincidencias y 0 discrepancias; 15 no pudieron evaluarse con el analizador parcial, por lo que no se presentan como aprobadas. No equivalen a ejecutar Node ni a ejecutar PostgreSQL.
- La ejecución PGlite, suite Node global, TypeScript, build y E2E sigue bloqueada por falta de checkout con dependencias y acceso a paquetes. SQL fuera de migraciones activas; sin cambios de producción ni tráfico real.

### Ciclo — coherencia de intentos en la bitácora de envíos
- Se corrigió el CHECK del borrador SQL para `notification_email_events`: el intento `0` sólo se permite cuando `status='cancelled'`; cualquier otra situación debe tener intento `1..5` y no puede registrar cancelaciones con números de envío. Esto impide fabricar estados de envío de intento cero en la bitácora aun cuando se escriba desde un proceso backend privilegiado.
- Test PostgreSQL añadido para rechazar `sending` y `accepted` con intento cero, `cancelled` con intento uno e intentos mayores de cinco, y aceptar el intento válido uno. Contrato estático de cancelación actualizado.
- Suite PostgreSQL: **20 casos definidos, aún no ejecutados** por falta de PGlite. Verificación Node efectivamente ejecutada en entorno desechable: 10/10 PASS en las tres suites `notification-email-call-policy`, `notification-email-failures` y `notification-email-quota-policy`. Se comprobó que los seis archivos ejecutados tienen hashes idénticos a sus blobs del repositorio remoto.
- La corrección sólo modifica SQL DRAFT, pruebas y documentación del frente 8. No modifica migraciones activas ni producción.

### Ciclo de seguridad — respuestas HTTP ambiguas del proveedor
- Detectado riesgo: la clasificación anterior reintentaba automáticamente los estados 408, 425 y 5xx, a pesar de que una respuesta HTTP de error no demuestra que el proveedor no haya aceptado el mensaje. Estos intentos pueden provocar correos duplicados.
- La política pura distingue `429` (rechazo explícito por límite; reintento bajo el mismo ID idempotente) de `408/425/5xx` (resultado incierto, conciliación manual, sin reenvío automático). La clasificación permanente de 4xx se conserva. Un fallo de red tras comenzar la llamada también queda sujeto a la cuarentena existente.
- La función SQL **DRAFT** `finish_notification_email_attempt` ahora impide poner en `pending` un intento que inició llamada externa, salvo un error `PROVIDER_TEMPORARY` explícito. Las pruebas locales de Node de clasificación aprobaron **4/4**; verificadas mediante hash Git de los blobs usados. La prueba integrada del adaptador se actualizó para comprobar este comportamiento mediante un `fetch` simulado, sin tráfico real.
- Se añadieron pruebas PostgreSQL para rechazar reintentos después de resultados ambiguos y aceptar sólo el rechazo temporal explícito. **21 pruebas PostgreSQL definidas, aún no ejecutadas** por falta de PGlite/PostgreSQL y sin acceso a npm. Sin cambios en migraciones ni producción.

### Ciclo — ejecución real del borrador y QA transaccional de PostgreSQL
- Se verificó el proyecto aislado **garciloga-qa** mediante consulta de sólo lectura: PostgreSQL **17.11**, tablas base presentes y `public.notification_email_outbox` ausente.
- Se ejecutó el borrador SQL de este frente íntegro dentro de `BEGIN ... ROLLBACK` en QA; la consulta posterior confirmó que la tabla no quedó creada. Esto valida la ejecución sintáctica y DDL del borrador en PostgreSQL real sin aplicar migraciones.
- Posteriormente se ejecutaron pruebas funcionales en un **esquema aislado dentro de una transacción revertida**. Pasaron reclamación, reserva de cuota, inicio autorizado del proveedor, aceptación, recibo y deduplicación de recibo, y cancelación de correos futuros. Se ejecutó otro bloque que comprobó resultado incierto en dead-letter, recuperación de reserva nunca enviada, revocación de consentimiento posterior a la cuota, denegación de reintento con resultado incierto, reintento permitido tras rechazo temporal y aislamiento RLS de preferencias frente a la lectura privada de outbox.
- La primera ejecución del segundo bloque falló por una variable del propio script de prueba con el nombre de una columna; la transacción se revirtió y se verificó la ausencia del esquema. Tras corregir el script, **el bloque aprobó**.
- Para evitar tener que reconstruir el proceso, se añadió `tests/notification-email-qa-rollback.mjs`: generador sin credenciales ni red que toma el SQL DRAFT actual, reemplaza referencias a `public` por un esquema de prueba aislado, crea datos sintéticos, ejecuta aserciones SQL y termina con `ROLLBACK`. Se reejecutó exactamente el SQL obtenido del blob del generador en **garciloga-qa** con resultado `isolated_schema_removed=true`. Se añadió la comprobación automática `tests/notification-email-qa-rollback.test.mjs` para vigilar el límite de transacción, las rutas esenciales y ausencia de tráfico externo.
- **Alcance de la certificación:** estos son controles funcionales reales de PostgreSQL, **no** ejecución de la suite completa `tests/notification-email-db.test.mjs` de **21 pruebas PGlite**. Quedan pendientes PGlite, TypeScript, build, CI, pruebas E2E integradas, concurrencia multiconexión y el proveedor real. No afirmar 21/21 aprobadas.
- El SQL generado se debe ejecutar **sólo en un entorno QA autorizado**. Nunca ejecutarlo contra producción; nunca retirar `ROLLBACK` ni aplicar el borrador como migración sin aprobaciones y pruebas restantes. Ni los datos sintéticos ni las tablas de QA persistieron.
