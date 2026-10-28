# Garciloga · Prisma: resolución de bloqueos del integrador

## Reconciliación cerrada en 06

Corte origen `detroid`: `616b58be362b22cdba9400e3757fc87427ab0dbe`. Se seleccionaron y reconciliaron 40 archivos pendientes de competencias, laboratorio y sus pruebas; se incorporaron cronología de auditorías, cobertura por rol, validación estricta de snapshots, precisión UTC, biblioteca empresarial y contratos/adaptador del laboratorio. `package.json` incorpora el comando local `test:detroid-db`; no cambia dependencias ni lockfile.

Commit de selección: `664a2bfaf7131ef86cd0409dc865a9351a643e9d`. Después se calculó un árbol de fusión: sólo quedaban cuatro informes históricos y un conflicto add/add del editor. La reconciliación explícita `2f00c2434166f2ac14d8a5f3d9a80467c772d241` añadió esos informes y conservó por completo el editor más estricto de 06. Su árbol de ejecución es idéntico al commit seleccionado; no hubo fusión indiscriminada de código. El destino actual es ancestro de 06, sin commits del destino pendientes ni archivos del destino eliminados. `detroid` y `main` no se modificaron.

Se preservan los controles del editor sobre métricas, reglas diferidas y destinos de las elecciones aprobadas. El motor y los servicios personales conservan sus revalidaciones de identidad, permisos y huellas; no se sustituyeron por las versiones anteriores del destino. La ruta nueva sigue cerrada por flags sandbox y sesión. Capítulos 2–24 y laboratorio público continúan sin activar.

Una ejecución de TypeScript coincidió con marcadores temporales mientras se cerraba el conflicto. Se invalidó como evidencia del candidato y se repitió el gate completo con el árbol estable. El SHA estable 2f00c243 pasó pruebas, TypeScript y build.

## CI: causa raíz confirmada

Las anotaciones del job `122637264258`, run `40634195609`, para el HEAD del PR #262 indican:

> The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings

Los jobs no tuvieron runner ni pasos ejecutados. El aviso de migración de ubuntu-latest a Ubuntu 26 es informativo. Clasificación: **BLOCKED por facturación de GitHub Actions**, no un fallo de compilación demostrado por ese CI. Las validaciones locales no cambian su conclusión remota FAILURE.

El conector no permitía el endpoint de anotaciones; se leyó la API oficial mediante el proxy autorizado y se guardó el JSON y su SHA-256. No se desactivaron tests/workflows ni se modificaron controles para ocultar el problema. El propietario debe revisar [GitHub Billing](https://github.com/settings/billing), corregir el pago o ajustar su límite según corresponda, y después repetir los checks. No se modificó facturación ni Stripe.

## QA remoto: comprobado sin instalar migraciones

Proyecto único: `garciloga-qa`, `lfbviwinvgcydgcpfezp`. Se consultaron metadatos y advisors, sin leer historiales privados de usuarios ni modificar datos o esquema.

- Las cinco RPC personales existen. Son SECURITY INVOKER, niegan EXECUTE a anon/authenticated y permiten servicio servidor. El límite previsto es sesión del servidor → actor verificado → RPC privada; no acceso directo desde el navegador.
- Se ejecutaron llamadas reales bajo los roles anon y authenticated y se verificó denegación de la RPC privada. Son pruebas de roles de base de datos, **no JWT/Auth real**.
- Una llamada de lectura de servicio con actor ausente también se deniega. La primera prueba usó una transacción READ ONLY y encontró el bloqueo SELECT FOR SHARE; se repitió permitiendo bloqueos y con ROLLBACK, sin modificar filas.
- Advisors informan RLS activado sin políticas en las tablas privadas Detroid. Esto es compatible con el cierre a clientes y el acceso exclusivo del servidor; no se añadieron políticas permisivas. Referencia: [RLS enabled no policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).

La comparación de pg_get_functiondef encontró tres diferencias de defensa adicionales en QA: FOR SHARE al leer titularidad de intentos para entrega/devolución y validación explícita del requestId nuevo. Se reconciliaron **sólo los dos borradores SQL locales** y se añadió un test conductual que rechaza identidad malformada sin persistir revisión parcial. Las tres definiciones normalizadas coinciden ahora con QA; las otras dos RPC ya coincidían en su huella. Commit: `e06d2c693741` (SHA completo en el manifiesto). **No se ejecutó DDL remoto.**

El laboratorio corporativo no tiene RPC instaladas en QA. Su borrador seleccionado está en `supabase/drafts/2026-10/20261027220000_detroid_laboratory_rls_draft.sql`; `npm run test:detroid-db` supera 36 comprobaciones locales PGlite, incluyendo dos organizaciones, permisos, CAS, invariantes editoriales y cohortes selladas. No se certifica el laboratorio remoto ni se instala bajo la prohibición vigente.

## Autenticación real: arnés preparado, credenciales pendientes

`scripts/prisma-authenticated-qa.mjs` no usa mocks. Por defecto realiza preflight y devuelve BLOCKED/exit 2 si faltan variables; con `--run` exige el proyecto QA y un servidor Next local, autentica dos cuentas reales, comprueba perfiles activos y membresías empresariales no solapadas, abre sesiones del servidor, persiste tres intentos sintéticos, compara los propios y verifica denegación del intento de otra persona/empresa y ausencia de cookie. Usa los textos correspondientes al idioma real de la cuenta. Nunca imprime correos, contraseñas o tokens.

El modo --run crea tres intentos sintéticos y conserva su auditoría. No crea cuentas, envía emails, instala migraciones ni activa una función pública. Tampoco afirma probar revocación transaccional, ni el laboratorio corporativo no instalado. No se ejecutó --run sin las credenciales: **no hay PASS de login real**.

Variables secretas del entorno (sin valores en Git o chat):

- `SUPABASE_SECRET_KEY`: clave servidor de **garciloga-qa**. Este es el nombre real consumido por `lib/admin.ts`; no SUPABASE_SERVICE_ROLE_KEY.
- `PRISMA_QA_OWNER_EMAIL`, `PRISMA_QA_OWNER_PASSWORD`: cuenta QA confirmada y activa de una empresa.
- `PRISMA_QA_OTHER_EMAIL`, `PRISMA_QA_OTHER_PASSWORD`: cuenta QA confirmada y activa de otra empresa, sin membresía compartida.

La URL y clave publicable deben corresponder al mismo QA (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`); pueden recuperarse mediante el conector en modo lectura. Aplicar/reiniciar el entorno para que las variables estén disponibles al proceso. No crear usuarios reales ni modificar políticas para hacer pasar la prueba.

## Android: bloqueo de compilación resuelto

Se corrigió el enlace inexistente del Gradle Wrapper en `gradlew` y `tools/prepare-wrapper.ps1`: ahora apunta al archivo oficial de Gradle v8.13.0 en GitHub, conservando la huella SHA-256 fijada `81a82aaea5abcc8ff68b3dfcb58b3c3c429378efd98e7433460610fecd7ae45f`.

Se prepararon herramientas temporales: Gradle 8.13 y JDK 21 completos, Android platform 36 y build-tools 35; se verificaron sus huellas oficiales. Se configuraron proxy, almacén CA de la sesión y cachés escribibles. No se desactivó TLS ni se cambiaron rutas del sistema. Los intentos previos encontraron requisitos concretos: wrapper ausente/URL 404, proxy de Java, directorio de preferencias de sólo lectura, JRE sin javac y CA del JDK portátil. Cada causa se corrigió antes de repetir.

`:app:assembleDebug :app:lintDebug` terminó BUILD SUCCESSFUL. APK `garciloga-prisma-qa-debug.apk`: 2,570,633 bytes; SHA-256 `fd816b3207d3d9dc82d7e4f2222a94b0a57f2cf449a8a88888e1bee6627343cd`. Se verificó firma con apksigner y manifiesto con aapt2. Lint: cero errores, 16 advertencias (incluida habilitación deliberada de JavaScript para la aplicación web). No se cambió comportamiento nativo para silenciar advertencias.

El APK usa `https://prisma-qa.example.test`, dirección reservada de prueba. No es un APK operativo contra un sitio desplegado; no se distribuyó, instaló en dispositivo, firmó para release ni sustituyó una descarga publicada. Siguen pendientes dispositivo/emulador con backend QA autorizado y aceptación física de accesibilidad/sesión.

## Estado de liberación

Código implementado/integrado y reconciliado contra el corte auditado. Gate de servicios/TypeScript/build y compilación/lint Android ejecutados; comprobar el manifiesto para los SHA y resultados finales exactos. Funcionalidad personal probada en arnés local; límites de acceso anónimo ya verificados con Next real. Autenticación remota real y laboratorio corporativo remoto aún no certificados.

El progreso global histórico sigue en 27%; alcance ampliado N/D. Ningún porcentaje se aumenta por archivos, commits o APK. Se mantiene el PR #262 DRAFT. Se puede revisar la preparación hacia detroid, pero no fusionar a detroid/main, desplegar, instalar SQL remoto ni activar funciones públicas sin la autorización correspondiente.

## Gate final verificado

SHA `e06d2c6937411223061fb7659f3700cc38fde53e`: **1444/1444 pruebas PASS**, cero omitidas/canceladas; TypeScript PASS y Next build PASS, 225/225 páginas estáticas. El runner integra 124 archivos de prueba y conserva browser/remoteRls en false porque no ejecuta esas capas; no se le atribuyen los probes remotos independientes ni el APK. Las pruebas focales SQL (23), laboratorio local (36) y móviles (8) se solapan con otras coberturas y no se suman para inventar un total. Todos los cambios posteriores son documentación.

Evidencias y hashes: `RESOLUTION-20261028.json`; logs y APK locales en `/workspace/prisma-resolution`. La preparación está reconciliada y es revisable; CI de GitHub sigue bloqueado por facturación y E2E de usuario real espera las variables solicitadas. No se declara certificación ni aprobación de fusión.

## Preparación de las dos cuentas QA proporcionadas

Se verificaron las dos cuentas indicadas por el usuario: correo confirmado, perfil activo/no eliminado y rol global user. No se leyeron ni almacenaron contraseñas. Se crearon dos organizaciones sintéticas separadas, Prisma QA A y Prisma QA B, y una membresía owner en cada organización para su cuenta correspondiente. No se modificó el rol global ni se añadieron administradores de plataforma.

La primera transacción intentó usar membresías learner, encontró la invariante LAST_ACTIVE_OWNER y se revirtió completa. La preparación definitiva respeta la obligación de un propietario activo por empresa y reconstruye sus accesos mediante la función existente. No hubo DDL, migración, cambio de políticas ni correos.

Verificación remota: dos perfiles confirmados/activos/global user, cero filas de acceso entre usuarios. Probes de RLS bajo rol authenticated y claims de cada cuenta: ambas ven sólo su empresa y no la organización ni membresías de la otra (2/2 PASS). Son pruebas de base de datos con contexto de rol, no login/JWT real.

Estado: fixtures de QA listas. Login y recorrido autenticado aún BLOCKED hasta configurar SUPABASE_SECRET_KEY y las cuatro variables PRISMA_QA_* del entorno. No se aumenta el 27% histórico ni se certifica el producto por esta preparación.

## Decisión posterior: piloto manual sin E2E autenticadas

El usuario decidió permitir experimentación del cliente y posponer las E2E autenticadas. Se dejaron pendientes, sin convertirlas en PASS. Se preparó un Preview protegido en Vercel y la guía CLIENT-PILOT-20261028.md. El build está READY, pero el acceso devuelve 500 por Invalid API key en la configuración servidor de QA; no se entrega como funcional. Sólo falta configurar SUPABASE_SECRET_KEY para Preview/rama 06 y desplegar de nuevo. Las variables de contraseñas del arnés E2E ya no son un requisito del piloto manual. Producción, protección del proyecto y esquema remoto permanecen sin cambios.
