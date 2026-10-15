# Recuperación: sesión fija, mensajes neutros y limpieza de credenciales

## Problema y resultado

En la fuente exacta de PR #69 (`208ffcc`), la guarda comprobaba getUser y después llamaba a updateUser sobre el mismo cliente compartido. Si la sesión cambiaba durante la espera, la actualización podía dirigirse a la cuenta sustituta. El fallo se reprodujo sobre esa función original; baseline.log conserva el resultado usando nombres y credenciales sintéticos.

Ahora el componente conserva en memoria una prueba de identidad y token obtenida del evento PASSWORD_RECOVERY o de OTP explícitamente recovery verificado. La guarda comprueba que la sesión actual coincida con ambos, captura sus valores antes de esperar, valida getUser con el token explícito y vuelve a comprobar la sesión. La actualización usa un cliente SDK por operación, sin persistencia ni actualización automática de fondo ni detección de URL. Ese cliente no comparte almacenamiento con el cliente de navegación. Un cambio posterior de sesión no puede redirigir la actualización. No se usan service keys, privilegios admin ni signOut del cliente temporal.

Los códigos de proveedor relativos a existencia de cuenta se muestran exactamente como una solicitud aceptada, tanto en recuperación como en registro. Los fallos operativos de servicio y límites mantienen mensajes saneados. Esto elimina esa diferencia de texto; no certifica inmunidad frente a todos los canales laterales o al comportamiento del proveedor.

La URL pierde códigos, hashes OTP, tokens de acceso/refresh/proveedor, tiempos y errores descriptivos incluso cuando el enlace se rechaza. Se conservan locale y anclas no sensibles. La inicialización Auth puede procesar la URL antes de su limpieza. Un JWT auténtico o una sesión ordinaria por sí solos no se aceptan como prueba del flujo de recuperación; Supabase sigue siendo la autoridad para aceptar la credencial.

## Validación y límites

```sh
node scripts/localization-sections.mjs
npm test
npm run lint
npm run build
node --test tests/account-recovery-guard.test.mjs tests/recovery-session-boundary.test.mjs
```

701/701 Node, 16/16 focales, lint/TypeScript y build PASS. El total incluye pruebas heredadas de #69; no son 701 nuevas. Los casos cubren sustitución de sesión durante la verificación, cambio después del control final, ausencia/expiración, token distinto para el mismo usuario, errores, password insuficiente, mensajes equivalentes y credenciales repetidas en query/fragmento.

Tres pruebas usan el SDK Supabase real contra un servidor HTTP local sintético: la actualización sigue ligada al usuario capturado, identidad inesperada bloquea PUT y error del proveedor nunca devuelve éxito. No constituyen GoTrue real, recuperación por correo recibido, revocación, cookies SSR, RLS multiempresa o E2E comercial.

El primer pase encontró dos fallos: diccionarios generados todavía ausentes y traducciones omitidas por el borrador base. Se regeneraron catálogos, se completaron diez textos en EN/PT/FR y la suite final pasó sin omisiones. Las aserciones estructurales antiguas se adaptaron al nuevo contrato; las pruebas de carrera ejecutan comportamiento y tráfico HTTP.

Navegador/móvil no ejecutados. CDN bloquea Chromium; el navegador remoto no accede al loopback aislado y su política impide archivos locales. No se intentó eludir estas restricciones. detect-secrets no está instalado y su fallo se conserva. npm ci limpio y CI/Security final no acreditados. La aceptación total sigue pendiente.

## Entrega

PR dependiente de #69; solo este diff, no sus 230 archivos heredados. Rama `gpt-work/auth-recovery-session-20261015`, despliegue automático desactivado en vercel.json. Sin modificaciones a #69, main, Zona #76, ramas claude/*, Supabase remoto, precios o producción. Reversión: revertir el PR, sin migraciones. SEC-AUTH-01 permanece En curso; certificación comercial 0/17 sin cambio.

Referencias de implementación: documentación oficial [setSession](https://supabase.com/docs/reference/javascript/auth-setsession), opciones [createClient](https://supabase.com/docs/reference/javascript/initializing) y código instalado de @supabase/auth-js para setSession/getUser/updateUser. El índice changelog.md no pudo leerse con el proveedor web (content-type no soportado); no se introducen API nuevas ni dependencias.
