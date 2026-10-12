# Garciloga · Preparación para recibir alumnos, clientes y personal interno

Fecha: 2026-10-12 · Estado: BORRADOR / sin despliegue, sin migraciones y sin cambios en Stripe Live.

## Alcance y evidencia de línea base

- Producción existente: Vercel `codezero` READY sobre `main`; el paquete 4.0 continúa separado en la PR #64 Draft. Esta rama nace de `main`, no fusiona #64 ni otras PR.
- Supabase productivo: 4 usuarios Auth confirmados en una consulta agregada (no equivale a 4 clientes activos), 214 ejercicios de la ruta base, 75 preguntas de exámenes, 35 FAQs, 0 intentos de ejercicios/exámenes/proyectos y 0 tickets en el corte.
- Stripe Live: precios mensuales Starter y Pro activos, pero 0 suscripciones. La presencia de checkout, portal y webhooks no acredita un pago ni una renovación.
- Auth: un 429 de correo en invitación de administración fue confirmado; se requiere SMTP verificado antes de adquisición comercial sostenida. El advisor indica protección de contraseñas filtradas desactivada.
- Estado de QA de Notion al corte anterior: 0/5 frentes validados integralmente. No convertir ensayos sintéticos en E2E con personas.

## Cambios incluidos en esta PR

1. Mensajes no enumerativos para recuperación: un resultado sin error no promete recepción del correo.
2. Tratamiento del 429 de Supabase Auth para registro y recuperación, sin sugerir reintentos repetidos.
3. Pantalla de nueva contraseña condicionada a enlace de recuperación PKCE / evento PASSWORD_RECOVERY y usuario autenticado: sin estos requisitos no permite actualizar contraseña.
4. Pruebas unitarias de clasificación y reglas estáticas sobre los flujos existentes de login, acceso y Stripe.
5. Matriz de aceptación operativa para posterior QA en entorno separado.

**Limitación deliberada:** no se habilita SMTP, no se cambian la configuración de Auth ni las URL permitidas, no se cambia el webhook de cobro, no se crea ningún usuario, no se ejecuta SQL, no se distribuye APK y no se concede acceso a módulos Coming soon.

## Recorrido de aceptación — todas las evidencias son obligatorias

| ID | Flujo | Esperado y evidencia | Estado |
| --- | --- | --- | --- |
| ACC-01 | Registro Free único | Cuenta creada, correo confirmado, perfil propio, sin duplicado | Pendiente E2E |
| ACC-02 | Confirmación | Correo entregado y enlace no reutilizable; no exceder cupo SMTP | Pendiente proveedor |
| ACC-03 | Acceso y sesión | Login, logout, cookie SSR, recuperación en tres navegadores | Pendiente E2E |
| ACC-04 | Contraseña | Enlace válido, inválido, expirado y reutilizado; usuario ajeno no afectado | Pendiente E2E |
| ACC-05 | Correos limitados | 429 accesible, sin retry loop ni exposición del estado del correo | Cobertura unitaria nueva; E2E pendiente |
| ACA-01 | Academia | Selección de puesto, lección, ejercicio, examen, proyecto y progreso tras reiniciar sesión | Pendiente E2E |
| ACA-02 | Aislamiento | Pruebas con dos organizaciones, múltiples roles y sesiones reales; ninguna lectura/escritura cruzada | Pendiente ambiente aislado |
| SUP-01 | Soporte | Abrir ticket, respuesta agente, cierre y reapertura, permisos y trazas | Pendiente E2E |
| BILL-01 | Checkout Test | Compra Starter/Pro, factura pagada, grant por webhook confirmado, duplicado idempotente | Pendiente Stripe Test |
| BILL-02 | Renovación mensual Test | Reloj de prueba avanza al siguiente ciclo, factura pagada, cuota correcta y acceso intacto | Pendiente Stripe Test |
| BILL-03 | Fallo y recuperación | past_due / unpaid, pago recuperado, cancelación, prorrateo y eventos desordenados | Pendiente Stripe Test |
| BILL-04 | Portal | Cambio de método de pago, cancelación a fin de periodo y retorno seguro | Pendiente Stripe Test |
| TEAM-01 | Contratación por asientos | Mínimo 5, activación tras pago, membresía e invitaciones sin duplicados | Pendiente Stripe Test y SMTP |
| STAFF-01 | Personal administrativo | Owner, soporte y finanzas solo con mínimos privilegios; bitácora y aislamiento de clientes | Pendiente esquema privado / RLS |
| OPS-01 | Recuperación | Restaurar Auth + DB + Storage en entorno aislado y verificar propiedad de fotos/archivos | Pendiente DR |
| MOB-01 | Android | Sesión, email deep link, recuperación, aprendizaje y firma release en dispositivo real | Pendiente QA/firma |
| L10N-01 | Idiomas | ES/EN/PT/FR con revisión humana en lo que se habilite | Pendiente editorial |

No usar correos de terceros, tarjetas reales ni migraciones productivas para completar estas pruebas. Registrar esperado, observado, ambiente, SHA, revisor y fecha. Las pruebas estáticas nuevas NO cierran por sí solas ACC-04/05.


## Endurecimiento B0: evidencia vinculada a SHA exacta (12/oct/2026)

- Auditoría de lectura: `node scripts/garciloga-release-readiness.mjs --json` muestra la matriz y los 0/17 casos certificados sin alterar nada.
- Auditoría de cohorte: `node scripts/garciloga-release-readiness.mjs --target=pilot --sha=<SHA_GIT_COMPLETA_DE_40_CARACTERES>`. También admite `paid`, `enterprise` y `full`. El parámetro SHA es obligatorio al pedir una cohorte.
- Una evidencia E2E de otra SHA, parcial o antigua **no cuenta** para la candidata evaluada. Si falta la evidencia o existe discrepancia, el proceso devuelve código de error y mantiene bloqueada la cohorte.
- Este control añade regresiones sintéticas para SHA coincidente, obsoleta, mixta e inválida; no realiza llamadas a Supabase, Stripe, SMTP o Vercel. En la siguiente modificación del código debe repetirse la auditoría para el nuevo HEAD.
- **No es autorización de despliegue:** incluso 17/17 evidencias estructuralmente completas solo permite revisión humana; CI, seguridad, escenario real, datos, rollback, contrato/tributación y autorización explícita siguen siendo exigibles.

## Puertas de lanzamiento

**Nivel A (interno):** entorno existente con propietarios y cuentas de prueba, sin clientes externos ni pagos nuevos.

**Nivel B (piloto privado de alumnos sin cargo):** ACC-01 a ACC-05, ACA-01/02, SUP-01, SEC-Auth y rollback aprobados; solo módulos publicados. Para empleados como usuarios especiales exigir también STAFF-01 y no habilitar permisos sensibles por defecto.

**Nivel C (clientes de pago):** nivel B + BILL-01 a BILL-04, impuestos/contratos revisados y soporte operativo; equipos requieren además TEAM-01. Facturación de la suscripción base se mantiene sin cambios hasta aprobación de release.

**Nivel D (alcance definido al 100%):** todos los IDs, traducciones y calibraciones obligatorias de los módulos que se anuncien, Android release si se comercializa, recuperación cloud integral y aprobación humana. Este 100% NO equivale al roadmap futuro ilimitado.

## Método de avance y criterios para % verificable

Contar **17 flujos de aceptación**, no líneas de código ni archivos. Cada flujo vale 1 aprobado solo cuando hay evidencia E2E idónea (excepción: revisión jurídica/documental, que exige dictamen correspondiente). Progreso = aprobados / 17; reportar aparte "código preparado" y "E2E aprobado". No subir porcentajes por crear este documento o superar pruebas unitarias. Hasta el corte actual: **ninguno de los 17 flujos está cerrado con evidencia integral**; los porcentajes predictivos son orientativos, no verificados.

## Secuencia acordada para el próximo lote

1. Fusionar solamente después de CI/Security del SHA exacto; integrar este branch a la PR #64 mediante revisión explícita, sin llevar código arriesgado directamente a `main`.
2. Cerrar primero Auth/correos con dominio verificado y una única prueba controlada, luego progreso y soporte con cuentas aisladas.
3. Habilitar Stripe Test fuera de Live; ejecutar nueve escenarios del documento vigente `docs/stripe-test-checkout-validation.md` y esta matriz. Sin cobros reales.
4. Ejecutar roles cross-tenant y recuperación real, revisión académica e idiomas; determinar subgrupo mínimo apto para piloto.
5. Solo después de firma de aceptación y autorización del propietario considerar publicación.

Fuentes: PR #64 (integración Draft), PR #65 (GRC Draft), `docs/stripe-test-checkout-validation.md`, Notion Garciloga HQ / Operación y control / QA real, y evidencias de Vercel, Supabase y Stripe consultadas el 2026-10-12.

## Plan de acción por lotes para el despliegue único — 12/oct/2026

**Propósito:** empaquetar la mayor cantidad de valor comprobado para alumnos, empresas y personal interno; no usar el tamaño del paquete como pretexto para habilitar cambios peligrosos. Se preservan las PR #64 y #65 como borradores y las nuevas mejoras comerciales en #66; solo integrar en una rama de release no productiva después de revisar diffs, resolución de conflictos y pruebas del SHA final. No activar Stripe Live, cambiar planes reales, editar Auth/RLS productivo, emitir certificados ni publicar anuncios en esta fase.

**Fuente de estados programática:** [manifiesto de 17 puertas](./garciloga-commercial-release-gates-20261012.json), revisado por tests de estructura en `tests/garciloga-commercial-release-gates.test.mjs`. El manifiesto es un **control documental verificable**, NO una protección instalada en Vercel ni evidencia de QA end-to-end. La revisión de las nueve rúbricas y los nueve dictámenes humanos de calibración *sintética* ya quedó aprobada y registrada por el propietario el 12/oct (A01–A09); esto NO califica alumnos reales ni valida los cuatro idiomas.

### Orden de trabajo y preparación medible

| Lote | Ventana tentativa (hábiles, CDMX) | Código y actividades | Requisito para Listo para despliegue |
| --- | --- | --- | --- |
| B01 · Identidad y correo | 13–20 oct | PR #66, errores Auth 429, enlaces únicos, recuperar contraseña y no enumeración; instrucciones de DNS/SPF/DKIM/DMARC y alternativa de SMTP. | CI/Security y recuperación E2E con proveedor autorizado; sin mandar emails hasta disponer de entorno validado. |
| B02 · Academia y permisos | 14–26 oct | Reutilizar 9 programas vigentes, elección por puesto, 15 niveles, actividades, intentos, exámenes, entregas y progreso; simular 2 tenants; pruebas de denegación RLS. | Cuentas reales aisladas, trazas de progreso después de logout y revisión de lecturas/escrituras por rol. |
| B03 · Soporte | 19–28 oct | Reutilizar /help, 35 FAQ, sugerencias, tickets, respuestas, prioridad, cierre y reapertura; ajustar textos a lo publicado. | Ticket E2E alumno→agente→alumno con permisos, recuperación y auditoría. |
| B04 · Facturación | 15–30 oct | Stripe Test: compra Starter/Pro, firma/idempotencia de webhooks, renewal con Test Clock, pago fallido, upgrade/downgrade, portal, cancelación. | BILL-01..04 aprobados en TEST, eventos y cuotas conciliados, con política de fallo firmada; cero escrituras en Stripe Live. |
| B05 · Empresas y personal | 22 oct–4 nov | Mínimo cinco asientos, aceptación de invitaciones, managers, asignaciones y roles support/finance; probar con dos organizaciones sintéticas. | TEAM-01, STAFF-01, ausencia de acceso cruzado y trazas de auditoría; finanzas no se habilita sin validación externa. |
| B06 · Resiliencia y consolidación | 26 oct–10 nov | Android real/deep links y firma release, verificación ES/EN/PT/FR, backup integral Auth+Storage, CI/a11y y prueba rollback; consolidación de PR #64/#66. | 17/17 evidencias para el alcance completo, o un corte públicamente menor con TODO módulo no validado apagado. |

*Las ventanas son metas de planificación, no trabajo automático ni fechas prometidas. Los lotes pueden desarrollarse en paralelo pero las dependencias externas mandan. La validación humana puede retrasar el cierre sin autorizar un bypass.*

### Colas de aprobación independientes

1. **Cola de código seguro e inerte**: scripts, UI accesible, ayuda fiel a producción, tests, detección de errores, documentación. Puede quedar `BORRADOR_LISTO_PARA_PAQUETE_INERTE` tras CI/Security y revisión de conflictos; **sin encender flags**.
2. **Cola con riesgo de clientes**: Auth/SMTP, RLS/tenants, pagos, renovaciones, cambios de plan, cuotas, asientos, capacidades de staff, notificaciones. Solo `LISTO_PARA_DESPLIEGUE` tras evidencia E2E aislada, QA de seguridad, plan de rollback y validación pertinente.
3. **Cola académica**: los nueve dictámenes sintéticos A01–A09 **aprobados**, con revisión de progresión real/idiomas pendientes. Capstones y certificados permanecen protegidos hasta examen humano y QA de competencias reales.
4. **Cola pos-lanzamiento**: 12 programas Coming soon, finanzas México con cálculo fiscal individualizado, certificación nueva, IA externa y add-ons inactivos, iOS, marketing público, sin arrastrarlos a `main` por accidente.

### Qué se podrá publicar según el cierre de pruebas

- **Piloto privado gratuito**: solo alumnos invitados y lecciones/evaluaciones realmente verificadas. Condiciones mínimas ACC-01..05, ACA-01/02, SUP-01, control de Auth/RLS y rollback. Las rutas pendientes y certificados permanecen apagados.
- **Primeros clientes que pagan individualmente**: piloto privado exitoso + BILL-01..04 en Stripe Test, alertas y atención al cliente verificadas, textos legales y tratamiento fiscal revisados. Nunca se activa por promedio %.
- **Empresas y empleados de clientes**: además TEAM-01, Staff/manager y permisos segmentados, contrato de asientos y correo de invitación verificado. Personal interno con rol sensible exige STAFF-01 por separado.
- **Alcance comercial completo definido**: 17/17 puertas aplicables, revisión por módulo/idioma, Android comercial solo si está incluido en la oferta, restauración de datos e intervención humana de release. No equivale a desarrollar un roadmap indefinido.

### Gestión de dependencias externas y responsabilidades

- **Puede ejecutar ingeniería sin credenciales externas:** ampliar tests sintéticos, corregir UX, documentar aceptación, inspeccionar las PR, endurecer RLS en migraciones sandbox y mantener la matriz y manifiesto sincronizados.
- **Necesita aprobación/intervención del propietario:** proveedor DNS/SMTP y prueba controlada con dirección autorizada; acceso separado a Stripe Test y precios de prueba; crear/autorizar entorno Supabase aislado si no está disponible; instalar y probar APK firmado en dispositivo; indicar régimen fiscal y revisión por contador.
- **Necesita especialistas humanos:** pruebas de estudiantes y managers con consentimiento, auditoría de traducciones, revisión de capstones/calibración no sintética, seguridad y políticas fiscales/legales.
- **Nunca copiar claves:** tokens Stripe, SMTP, Supabase secretos y firmas se almacenan solo en gestores/secret stores, no en PR/Notion/chat.

### Reutilización del roadmap existente (no abrir fichas duplicadas)

- `Probar el recorrido completo del alumno` y `Formación por puesto · validar piloto CS y manager v1` cubren B02.
- `Probar compra, cancelación y pago fallido` cubre B04; conservarlo hasta Stripe Test.
- `Enterprise: equipos y jerarquía · validación real` cubre B05.
- `Guardar migración base y confirmar respaldos` cubre recuperación parcial; el componente integral Auth/Storage sigue pendiente.
- `Activar protección contra contraseñas filtradas` está `Borrador/On Hold` y depende de un plan Supabase superior aún no autorizado: no marcar hecho ni comprar automáticamente.
- `Beta cerrada con 10 a 20 alumnos`, `Aplicación Garciloga para Android`, `Rutas adicionales y liderazgo · revisión editorial` y LR-01/02/03/04/05/06/07 conservan sus fichas existentes; actualizar estado cuando exista evidencia exacta.

### Ritual de control del lote (sin tareas recurrentes automáticas)

- **Por cambio de código:** issue/ficha existente → rama Draft → commits/tests → CI+Security en SHA exacto → evidencia de QA → revisar conflictos con PR #64 → actualización Notion. No cambiar estado por mera propuesta.
- **Antes del bloque de despliegue:** congelar el manifest de 17 puertas, inventariar flags, revisar migraciones, secretos, usuarios, dinero, datos externos, test de restauración y SHA. Acordar la lista blanca de funcionalidades a PUBLICAR vs INERTES vs BLOQUEADAS.
- **Después de una eventual autorización futura:** un solo despliegue promovido de build probado y verificado; smoke autenticado, pagos test en entorno no real, soporte, rollback documentado y actualización de misión/visión/precios/marketing exclusivamente con lo efectivamente público.

### Porcentaje y ETA transparentes

**No modificar porcentaje verificado por agregar planes o tests estáticos.** Base de 17 recorridos: `0/17 certificados E2E` hasta nuevas pruebas, aunque el producto técnico comercial tiene una estimación orientativa histórica de 60–70 %. La seguridad CI verde de una PR solo acredita ese SHA/flujo, no actividad de clientes.

- Ventana objetivo de **piloto privado**, condicionada a P0 y QA: 26/oct–6/nov/2026.
- Ventana objetivo de **primeros clientes de pago**, condicionada a Stripe Test, soporte, fiscalidad y permisos: 9–27/nov/2026.
- Ventana tentativo de **cierre completo del alcance definido**, si se aprueban los 17 recorridos y Android/idiomas/backup: 30/nov–18/dic/2026.
- **Nunca usar 80 % o 95 % como sustituto de un flujo crítico NO aprobado.** Las fechas se posponen si SMTP, Stripe Test, Supabase aislado o QA humana siguen bloqueados.

## Automatización de evidencia B0 · 12/oct/2026

Se agregó un validador **solo lectura** de la matriz de aceptación comercial para detectar declaraciones de QA incompletas y preparar cohortes diferenciadas sin desplegar. Código: `lib/garciloga-release-readiness.mjs`; CLI: `scripts/garciloga-release-readiness.mjs`; regresiones: `tests/garciloga-release-readiness.test.mjs`.

Ejecutar desde la raíz del repositorio:
- `node scripts/garciloga-release-readiness.mjs`: resumen del estado y faltantes por cohorte (salida informativa).
- `node scripts/garciloga-release-readiness.mjs --json`: misma información en JSON, sin datos personales.
- `node scripts/garciloga-release-readiness.mjs --target=pilot --sha=<SHA_COMPLETA_40_HEX>`: falla si faltan evidencias del piloto; análogo para `paid`, `enterprise`, `full`.
- `node --test tests/garciloga-release-readiness.test.mjs`: valida casos positivos y negativos del motor.

Cohortes: piloto gratuito **8 controles**; individual con pago **12**; empresas/personal **14**; alcance comercial definido **17**. La cadena es acumulativa; un contador o estado `APPROVED_E2E` sin enlaces de evidencia, SHA completa, ambiente no productivo, resultado y revisor causa error. Los enlaces **deben validarse manualmente**: el programa comprueba forma y coherencia documental, no la autenticidad ni ejecución remota de una prueba. El programa fija `authorized_for_release=false`: jamás autoriza publicación, cobro, certificados ni cambios a producción. La firma humana, la política de release y los ensayos reales siguen siendo puertas externas.

**Estado al crear el control:** 0/17 QA E2E certificados; las suites CI/Security pasaron para SHA `4f1fa811` previa. La nueva SHA con este validador necesita su propia CI/Security completa y revisión. No cambiar estado de los 17 gates solo por estas pruebas.

### B0 · Comprobación de checkout Git limpio y SHA de auditoría (12/oct/2026)

Se añadió un control a la CLI de auditoría comercial: al solicitar una cohorte con `--target=pilot|paid|enterprise|full`, `--sha` debe coincidir con la SHA completa de `git rev-parse HEAD` del checkout local y `git status --porcelain` debe estar vacío. Sin repositorio Git, con archivos modificados/no rastreados, SHA parcial o divergente, se deniega el reporte de completitud (exit 2), sin cambiar el manifiesto. El modo informativo `--json` continúa disponible sin exigir checkout limpio. Se añadió regresión para candidato idéntico, otra SHA, SHA parcial y worktree sucio. **Solo asegura correspondencia local, NO certifica que CI/Security o pruebas E2E hayan ocurrido, ni autentica los enlaces de evidencias.** Se requiere inspección humana y autorización posterior, sin merge ni producción.

### B01_AUTH · endurecimiento de recuperación de cuenta (12/oct/2026)

Se endureció `app/reset-password/page.tsx`: el mero éxito de `exchangeCodeForSession(code)` y `getUser()` no abre el formulario, porque PKCE también autentica enlaces de otras clases. La ruta PKCE requiere observar el evento `PASSWORD_RECOVERY` de Supabase Auth; adicionalmente, el formulario admite `token_hash` verificado por `verifyOtp({ token_hash, type: "recovery" })` y la identidad validada por `getUser()`. Se rechazan explícitamente token hashes de otro tipo y se limpia la URL después de una verificación con token hash. Regresiones estructurales en `tests/commercial-account-access.test.mjs`.

**Compatibilidad por validar en sandbox antes de publicar:** el email de recuperación actual puede entregar un código PKCE según plantilla; verificar que `PASSWORD_RECOVERY` efectivamente se emita en navegador y WebView de Android. El enlace `token_hash` requiere plantilla de correo de recuperación configurada y URL permitida; NO se cambiaron plantillas, Auth, SMTP ni cuentas en producción. Si el flujo PKCE no emite el evento en el entorno real, mantener el gate `ACC-04` bloqueado y adoptar callback de recuperación con `verifyOtp` de tipo explícito en sandbox. No se reclamará un E2E certificado a partir de estas pruebas de código.


### B03_SUPPORT · cierre y reapertura por cliente · borrador 12/oct/2026
Se desarrollaron controles de UI para cerrar y reabrir casos propios, con mensajes accesibles de confirmación y error; una ruta POST comprueba origen, autenticación real, rate limit, ID y acción antes de llamar a RPC usando actor del servidor.
El SQL en `docs/operations/drafts/garciloga-support-customer-state.DRAFT.sql` NO es migración ni se ejecuta en Supabase: está reservado para revisión, conversión con Supabase CLI y aplicación solo en entorno de pruebas separado. Exige cuenta activa y propiedad del ticket, serializa cambios con FOR UPDATE, cierre idempotente, reapertura desde cerrado/resuelto y auditoría de cambios. Solo service_role puede invocar la RPC.
Las verificaciones incluyen contratos de código y casos adicionales PGlite con datos ficticios para dos usuarios, doble cierre, reapertura, mensajes y ejecución directa denegada. No hay tickets, mensajes ni usuarios reales creados.
Estado SUP-01: código en BORRADOR, ensayo sintético sujeto a CI del commit, **0/17 E2E certificados** y 0 módulos adicionales publicados. Falta migración formal y QA real aislada antes de considerarlo listo para despliegue.

**Flag de seguridad complementario:** la UI y la nueva ruta POST se mantienen DESACTIVADAS salvo `CODEZERO_ENVIRONMENT=sandbox` y `GARCILOGA_SUPPORT_CUSTOMER_STATE=1` simultáneamente. Nunca se permite el recorrido en producción en esta revisión. No se configuraron variables de entorno en Vercel ni se creó migración o evento real. La prueba de UI sigue pendiente en un entorno aislado.


### SUP-01 · Evidencia sintética complementaria y mensajes no falsificables · 12/oct/2026
Se refuerza el flujo de cierre/reapertura de tickets en la misma PR Draft: la UI no muestra confirmaciones de éxito por la mera presencia de parámetros `?state=closed|reopened`; exige también que el estado del ticket leído desde BD coincida y que el flag sandbox esté activo. Se añaden pruebas de regresión estructural. En PGlite se incorpora inyección de fallo del registro de auditoría para demostrar rollback completo de la operación, reapertura desde resuelto, denegación para otro usuario y denegación a usuarios suspendidos. Solo datos ficticios, cero cambio en Supabase.
**El resultado de los tests en el nuevo SHA debe comprobarse en CI.** Estas verificaciones técnicas no reemplazan el escenario real de dos usuarios y staff en Supabase aislado: `SUP-01=PENDING`, `0/17` comerciales E2E certificados. Sin migración productiva ni publicación.
