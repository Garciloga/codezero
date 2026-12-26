# Garciloga 360° · publicación web en producción

24 de octubre de 2026. Autorización expresa del propietario: «Intengra todo y despliega a produccion».

- Sitio: https://codezero-nine.vercel.app
- PR #76: fusionado a main.
- Revisión publicada: `55cda736558bda4681d0954337088792d0b56566`.
- Vercel: `dpl_4mfdUxktAy1qawhjgojJzM1FFnJ9`, producción, READY.
- Compilación: aproximadamente 95 segundos.
- Dominio confirmado por API de alias sobre el ID publicado, no solo por HTTP 200.
- Revisión anterior disponible para reversión: `dpl_3y6aTCeb4SBc3wXU8aCxtDxqS4KT`.

## Alcance publicado

El árbol completo de Zona: ciclos 1–8 y resoluciones de los 44 conflictos, incluidos los colores originales con relieves/bordes/sombras, dashboard, mapas, gestos, soporte y componentes móviles compartidos. El árbol de código de la revisión fusionada coincide con el candidato `75647883` validado localmente.

No se publicaron APK/IPA ni versiones de tiendas. Se conservan las banderas productivas existentes, incluida la pausa móvil; no se habilitan funciones académicas o comerciales por el mero despliegue. Los criterios funcionales pendientes de los bloques siguen abiertos: publicar el código no implica aceptación de todo el prompt maestro.

Sin cambios de variables productivas, precios, Stripe Live, proveedor de correo o configuración fiscal. Cero migraciones y cero escrituras de datos en producción durante esta publicación. La comprobación de esquema confirmó las tablas/RPC necesarias del núcleo activo y el registro privado de evidencias. F8 y la práctica académica en borrador conservan su control de acceso/activación y sus dependencias pendientes; no se aplica el archivo de migración de los borradores automáticamente.

## Validación

- Candidato combinado: 1.667 pruebas PASS, 0 FAIL, 0 SKIP; TypeScript/build local PASS, 220 páginas; once scripts DB y veinte grupos de capacidad/licencias PASS. Evidencias en `../zona-20261024/`.
- QA Supabase remoto: **35/35** comprobaciones SQL de roles, aislamiento, intentos, confirmación de hitos y denegaciones. Excepción `E2E_RESULT` esperada fuerza rollback. Consulta posterior: cero organizaciones E2E remanentes. No son sesiones HTTP autenticadas.
- Vercel: build de producción READY con variables existentes; dominio asignado a la revisión exacta.
- Producción: **12/12** comprobaciones de navegador PASS: base de datos, seis rutas públicas, enlaces de tickets/WhatsApp/correo, denegación sin sesión, anchos 320/390, muestra axe claro/oscuro y cero errores JS no capturados. Son verificaciones anónimas sin compras, envíos ni mutaciones de negocio.
- `/api/health`: 200, `ok=true`, `database=true`.
- Consulta de logs error/fatal de este despliegue, ventana 15 minutos: sin grupos devueltos. Sin drains externos configurados; se usaron logs de Vercel y comprobaciones de salud. No equivale a monitoreo continuo contratado.

## Incidencia de preview y pendientes

La preview `dpl_r8xdFLetEG2SNhvnaQntcdafunqg` compila y sirve páginas, pero su `/api/health` devuelve 503 con la configuración de QA de esa rama. Se registra pendiente de configuración; no se copian secretos productivos a QA ni se desactiva protección. El conector no expone el modo producción sin asignación de dominio: tras verificar esquema/roles y producción anterior, se ejecutó el despliegue productivo autorizado y se comprobó su salud inmediatamente. No se promovió la preview QA como si hubiera sido compilada con variables productivas.

Pendientes de aceptación integral: sesiones HTTP reales por rol sobre la revisión desplegada, flujos externos Stripe Test/CFDI cuando corresponda, escenarios/conexiones académicas restantes, rendimiento a escala y pruebas nativas/asistivas/físicas. Se mantienen separadas de las comprobaciones realizadas.

Advisor Supabase: tablas RLS sin políticas corresponden al patrón servidor-only y no se les agregaron permisos para silenciar avisos. Advertencias preexistentes: RPC propio con SECURITY DEFINER y protección de contraseñas filtradas desactivada; no se altera configuración de Auth en esta publicación. Referencias: [RPC SECURITY DEFINER](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [protección de contraseñas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

## Reversión

Reasignar producción al despliegue anterior mediante rollback de Vercel si aparecen fallos. Como esta publicación no migró la base, no exige revertir datos. Revertir código en Git solo tras revisar cambios posteriores. No se ejecutó rollback: salud y verificaciones finales pasaron.

Evidencia: `release.json`, `qa-roles.json`, `evidence/browser.json`, `evidence/health.json`. No contiene credenciales, cookies o enlaces temporales de acceso a previews.
