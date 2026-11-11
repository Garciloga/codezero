# P0: validación incremental del candidato #677 — 11 de noviembre

Estado actual: código consolidado, corrección comprobada de CLS en Inicio, mejora parcial de CLS en Login y QA autenticada real pendiente. No se ha fusionado este PR ni desplegado su código en producción. Este informe actualiza la aceptación anterior; no declara terminadas las cinco fases.

## Continuación: Login y comprobación de #667

Se separó `app/(public)/login/page.tsx` (servidor) de `login-form.tsx` (cliente). El servidor resuelve parámetros y conserva sus valores repetidos en orden. El formulario mantiene exactamente su lógica anterior salvo la fuente de esos parámetros: validación, consentimiento, registro, contraseña, selección de puesto y lista de destinos internos. Se elimina el fallback pequeño que provocaba un desplazamiento intermedio del pie público; no se cambian estilos, logotipo ni colores.

| Login | CLS máximo anterior | CLS máximo nuevo | LCP p75 anterior/nuevo (ms) |
| --- | ---: | ---: | ---: |
| Escritorio claro | 0,39121 | 0,17547 | 2076 / 2336 |
| Escritorio oscuro | 0,39121 | 0,17486 | 2260 / 2264 |
| Pixel 7 claro | 1,04442 | 0 | 2240 / 2348 |
| Pixel 7 oscuro | 0,00521 | 0,00521 | 2220 / 2348 |

Se repitió el protocolo de 36 muestras del laboratorio anterior. Sigue habiendo CLS de escritorio; no se declara resuelto íntegramente. LCP no mejoró y en varias combinaciones empeoró; no se oculta esa variación. El peor límite superior de Event Timing de esta pasada es 88 ms, pero la pasada previa de 208 ms se conserva y las siete vistas solicitadas siguen sin acreditarse. JavaScript observado en Login: 258563 → 258509 bytes (−54); no es una reducción material del bundle de la plataforma.

Datos: [métricas nuevas](p0-navigation-login-server.json), [fuentes de CLS anteriores](p0-login-cls-sources-before.json), [resultados de verificación](p0-login-verification.json). Son pruebas locales sintéticas, con las limitaciones de muestreo y red explicadas más abajo.

Verificación del nuevo código: build, typecheck y prebuild PASS (2085 ejecuciones reportadas, cero fallos, con repeticiones). Las 39 regresiones E2E existentes pasaron; una se omitió. Las cuatro nuevas verificaciones de escritorio/Android pasaron en una ejecución focalizada: formulario visible antes de los bundles de cliente, variantes de registro/invitación, parámetros repetidos, cambio interactivo de pestañas y rechazo de un destino externo. No se afirma una ejecución única de 43 casos: se conservan resultados de ambas pasadas.

La primera versión de la nueva prueba desactivaba todo JavaScript y falló en ambos dispositivos porque el streaming de React necesita scripts inline para mostrar segmentos; la prueba correcta bloquea bundles externos y permite esos scripts, verificando presencia antes de hidratar. En esa primera pasada dos casos posteriores no corrieron por el modo serial; ambos se ejecutaron y aprobaron después. Una prueba estática antigua buscaba el enlace de Inicio en `vivo-shell.tsx`, aunque hoy se define en `navigation-workspaces.ts`; se actualizó su referencia y pasaron las 27 pruebas de ese archivo. No se cambió la navegación para satisfacer la prueba.

**#667 en producción, solo lectura:** el historial confirma `20261109230214_company_employee_module_permissions` y `20261109230226_tt_member_permissions_restrictive_rls`. Catálogos confirman RLS activo y cuatro políticas restrictivas del módulo en cada una de 33 tablas Time Tracking, sin faltantes; las dos tablas de permisos/auditoría tienen RLS y carecen de SELECT/INSERT para usuarios autenticados. La RPC de modificación es invoker, solo service_role; los helpers privados usan search_path vacío, con EXECUTE autenticado y sin acceso anónimo. Las cuatro funciones definidas por esas migraciones, incluido `tt_my_context`, coinciden exactamente con los cuerpos de código del repositorio mediante comparación de digest; ese digest solo comprueba igualdad, no seguridad criptográfica. [Evidencia de catálogo](p0-pr667-production-catalog.json). No se leyeron filas personales, se invocaron operaciones de negocio ni se escribió en producción. Esto acredita instalación/configuración, no aceptación funcional productiva multiempresa.

QA actualizada al código `c12f2d319e7a49cca16efe4e50cd92bc7fa19971`: preview `dpl_BsAsrmssAaLtfPdwGvieeZGovLqL`, target staging, alias `qa.garciloga.com`. Navegador comprobó HTTP 200, ID esperado en la respuesta original, campo de contraseña visible y ausencia del placeholder antiguo; no hubo autenticación real ni operaciones de negocio. El acceso temporal privado autorizado se reutilizó conservando el vencimiento original. Producción conserva `dpl_C4GqYWgVGjkJriUVL8jnERcbfnQx`. Rollback QA: reasignar el alias a `dpl_CHLXmQtgi1jN5MTDa9mB4UPnHT1q`; no hay datos ni migraciones nuevos que revertir.

Las puertas siguen en **8/12 (66,7 %)**: esta mejora parcial y la evidencia de esquema no sustituyen las sesiones reales ni el comportamiento productivo pendientes. Las cuentas QA continúan sin configurar en el entorno seguro. No hay un porcentaje global acreditado para las cinco fases.

## Diagnóstico y cambio

Se incorporó main `08ea763b4` (PR #685, cambios móviles ajenos a esta entrega) sin perder los seis bloques consolidados. En Inicio, la guía de bienvenida se insertaba tras hidratar y desplazaba el contenido. Ahora su tarjeta se renderiza en servidor; el script de apariencia existente aplica antes de pintar la preferencia de ocultación/finalización del usuario actual. El diálogo conserva su montaje posterior y su acceso manual. Se mantienen colores, tema, textos y preferencias por cuenta.

Archivos funcionales: `app/layout.tsx`, `public/theme-init.js`, `app/components/orbit-welcome-wizard.tsx` y su CSS. Las pruebas nuevas cubren almacenamiento bloqueado/corrupto, preferencias de otra cuenta, ocultación, finalización y reapertura manual. No hay caché privada compartida ni cambios de autorización.

## Evidencia de laboratorio

Runner reproducible: `scripts/p0-navigation-metrics.mjs`, restringido a `http://127.0.0.1:3295`. Next compilado, Auth/PostgREST sintéticos; escritorio y Pixel 7 emulado, claro/oscuro; tres muestras por combinación y una de calentamiento, caché desactivada, CPU ×4. CDP solicita 1,6 Mbps/750 kbps y 150 ms de latencia, pero el TTFB local menor demuestra que no está validada la latencia efectiva de cabeceras. No son métricas de campo ni Android físico. Cada revisión contiene 36 muestras, en Login/Inicio/Perfil; p75 con tres muestras equivale al máximo, sin estabilidad estadística.

| Inicio | CLS máximo antes (consolidado) | CLS máximo después | LCP p75 antes/después (ms) |
| --- | ---: | ---: | ---: |
| Escritorio claro | 0,20335 | 0,02679 | 1344 / 1528 |
| Escritorio oscuro | 0,20387 | 0,02679 | 1348 / 1508 |
| Pixel 7 claro | 0,06894 | 0 | 648 / 736 |
| Pixel 7 oscuro | 0,06894 | 0 | 796 / 676 |

La mejora de CLS no acredita una mejora general de latencia. En la revisión final el peor LCP p75 observado es 2260 ms; el límite superior de Event Timing alcanza **208 ms**, por lo que el objetivo INP ≤200 ms **no se acepta**. Las pocas interacciones de laboratorio no son INP de campo. Login conserva CLS variable de hasta **1,04442**; sigue pendiente su diagnóstico. No se repitieron muestras para eliminar valores desfavorables.

El JavaScript observado en Inicio pasó de 682740 a 682954 bytes frente al consolidado (+214); frente al main inicial, de 678809 a 682954 (+4145). No se declara reducida la carga total de JavaScript. El cambio final incluye también #685: no se atribuyen todas las diferencias a esta corrección.

Resumen estructurado de la validación: [p0-validation-20261111.json](p0-validation-20261111.json).

Datos íntegros, incluidos valores desfavorables: [main inicial](p0-navigation-baseline.json), [consolidado previo](p0-navigation-current.json), [candidato final](p0-navigation-final.json). Base inicial `fe45a310f`, consolidado previo `1314bb5ea`; final incluye merge local de main `c7cefcd15` y los cuatro archivos de la corrección.

## Pruebas

- PASS: build de Next y typecheck, con configuración local sintética.
- PASS: prebuild completo, 2085 ejecuciones reportadas, cero fallos. Incluye repeticiones entre grupos; no son 2085 casos únicos.
- PASS: E2E con Next real y autenticación sintética: 39 aprobadas, cero fallidas y una omitida (control exclusivo de escritorio en Android).
- PASS: pruebas focalizadas de primera pintura y límites de rutas Time Off. Estas últimas simulan actores y delegación de permisos: no sustituyen RLS ni sesiones reales multiempresa.
- BLOQUEADO: runner real `scripts/p0-remote-qa-readonly.mjs`, cero verificaciones, `BLOCKED_QA_ACCOUNTS_NOT_CONFIGURED`. El usuario eligió habilitar cuentas existentes; todavía no están disponibles mediante la configuración segura del entorno. Instrucciones en [P0-REAL-QA-SETUP.md](P0-REAL-QA-SETUP.md).
- BLOQUEADO: Actions por pagos/límite de gasto de GitHub, documentado en el informe consolidado. No se cambió facturación ni se desactivaron checks.

El runner real está preparado para cinco roles × dos dispositivos × dos temas, sin escrituras de negocio ni exportación de sesiones/datos personales. Verifica el ID del despliegue antes de introducir credenciales. Todavía no se ha ejecutado con cuentas reales; sus resultados no son PASS.

Para reproducir las verificaciones locales, con el build sintético ya configurado:

```sh
npm run typecheck
npm run prebuild
node --test tests/welcome-first-paint.test.mjs tests/leave-sensitive-route-boundaries.test.mjs
CODEZERO_UI_REUSE_BUILD=1 npx playwright test --config playwright.review.config.mjs
```

Para las métricas, iniciar por separado `CODEZERO_UI_REUSE_BUILD=1 node scripts/release-fixture-server.mjs` y ejecutar `node scripts/p0-navigation-metrics.mjs --origin http://127.0.0.1:3295 --out /tmp/p0-lab.json --label validation`. El servidor debe estar detenido antes de usar el runner E2E, que gestiona el suyo.

## Porcentaje verificable

**Avance de este bloque de validación P0: 8/12 puertas = 66,7 %.** Cada puerta vale lo mismo; las pendientes no reciben crédito parcial. La cifra mide este bloque, no madurez del producto ni cierre de Fase 1.

| Puerta | Estado |
| --- | --- |
| Sincronizar el candidato con main conocido | Verificada |
| Integrar los seis bloques de consultas/acciones sin perder commits | Verificada |
| Regresiones focalizadas de idempotencia y Harkat del consolidado | Verificada |
| Regresiones de límites de rutas sensibles de Time Off | Verificada |
| Corregir CLS de bienvenida y preservar preferencias por usuario | Verificada |
| Build, typecheck y prebuild del candidato | Verificada |
| Navegación sintética escritorio/Android y claro/oscuro | Verificada |
| Registrar mediciones iniciales y finales con limitaciones | Verificada |
| QA autenticada real multirol/multiempresa y Pocket obligatorio | Pendiente |
| Objetivos INP/LCP aceptados en las siete vistas solicitadas | Pendiente |
| Verificar aplicación y comportamiento de #667 en producción | Pendiente |
| Recuperación con clientes offline antiguos y datos QA reales | Pendiente |

No se asigna un porcentaje global a las cinco fases: faltan inventario y aceptación de las fases 3–5, y extrapolar estas doce puertas daría una cifra ficticia. El programa no está terminado.

## QA, riesgos y rollback

La rama del #677 tiene Preview con Supabase QA y envíos comerciales desactivados; se conserva protección de Vercel. El candidato remoto anterior, `1314bb5ea`, se creó como `dpl_5NJs7GBeXgrmb4mjh2qLSDEeZs7Z` y se asignó solo a `qa.garciloga.com`. READY prueba construcción, no operación autenticada. La corrección se construyó como `dpl_CHLXmQtgi1jN5MTDa9mB4UPnHT1q`, target staging/Preview, SHA `e31da2ea2de462a86b12cba3597795d7b1bcab30`, y se asignó solo a `qa.garciloga.com`. Se verificaron respuesta 200, formulario y el ID de ese despliegue en la respuesta HTML con navegador, sin autenticar usuarios. La hidratación puede eliminar el atributo DOM: el runner comprueba la respuesta original antes de rellenar credenciales, sin depender de esa mutación. Producción conserva `dpl_C4GqYWgVGjkJriUVL8jnERcbfnQx`. El despliegue QA anterior queda como rollback.

La revisión automática rechazó generar un enlace compartible temporal de Vercel por su posible exposición de una preview privada. Tras la autorización expresa del propietario se creó el enlace privado temporal (vencimiento 12 de noviembre, 10:17:49 UTC), sin desactivar protección. Solo se guarda en un archivo temporal 0600 y no se incorpora a reportes ni al repositorio. El acceso al formulario ya está comprobado; siguen pendientes las cuentas mediante configuración segura.

Pendientes: CLS de Login, muestra de interacción de 208 ms, mediciones de las otras vistas, latencia real de consultas con cartera representativa, pruebas completas de escritura/recuperación con QA y revisión productiva de #667. Las migraciones Harkat solo están aplicadas en QA, según el informe consolidado.

Rollback: revertir el commit de esta corrección en la rama; no requiere revertir datos ni migraciones. Para QA puede reasignarse su alias al despliegue anterior conservado. La producción no se modifica. No se fusionará ni desplegará en producción sin aprobación expresa.
