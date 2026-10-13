# Garciloga QA Windows · primer registro sintético rechazado (diagnóstico pendiente)

**Evidencia (13/oct/2026, captura aportada por el propietario):** pantalla local `http://127.0.0.1:3000/login?modo=registro` con datos sintéticos, puesto Customer Success, edad opcional 25, correo de pruebas bajo `example.invalid`, contraseña oculta, consentimientos marcados y mensaje genérico: «No pudimos completar el registro. Revisa tus datos o solicita ayuda; si ya tienes cuenta, inicia sesión o recupera tu acceso.».

**Lectura del código de `app/(public)/login/page.tsx`:** ese mensaje se emite después de `supabase.auth.signUp` cuando `result.error` es no nulo y se convierte con `accountEmailFailureMessage`. **Es un error en la ruta Auth**; aún no se conoce su código ni causa exacta. Podría incluir validación del dominio `.invalid`, un error de envío local, un trigger/permisos de base de datos u otro error de Auth. No atribuir causa sin evidencia. No se ha verificado si `auth.users` conservó algún registro de la solicitud.

## Diagnóstico seguro desarrollado y listo en la rama QA (sin writes)

- Script `scripts/garciloga-local-signup-diagnostic.mjs`, exclusivamente `--run`.
- Requiere rama `draft/garciloga-local-qa-windows-20261012`, puertos Docker solo `127.0.0.1`/`::1` y contenedor exacto `supabase_auth_codezero-workspace-sandbox` activo.
- Lee **en memoria** como máximo 500 líneas de registros Auth de los últimos 25 minutos con `docker logs`; **NO imprime** logs, correos, contraseña, hashes, enlaces de correo, tokens, cuerpos de petición o claves; solamente enums de patrones conocidos como `EMAIL_ADDRESS_REJECTED`, `PROFILE_TRIGGER_OR_DATABASE_ERROR`, `EMAIL_SEND_FAILED`, `RATE_LIMITED`, `SIGNUP_DISABLED`.
- Reúne eventos de la ventana, por lo que una categoría detectada no prueba por sí sola que pertenezca a este intento. Si no se detecta ninguna, no significa que Auth no haya fallado: el siguiente paso es revisar solo `status` y `code` de la respuesta Auth desde DevTools, **sin copiar el request/response completo**.
- No realiza registros, no ejecuta SQL, no modifica Docker ni migra la base, no contacta cloud y nunca certifica E2E.

En **segunda** PowerShell, dejando Next.js activo:

```powershell
Set-Location (Join-Path ([Environment]::GetFolderPath('Desktop')) 'garciloga-qa-local')
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'Git no actualizado. Detener' }
node --test tests/garciloga-local-signup-diagnostic.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Pruebas del diagnostico fallidas. Detener' }
node scripts/garciloga-local-signup-diagnostic.mjs --run
```

Compartir **solo el JSON sanitizado del último comando**. No volver a presionar Crear cuenta hasta revisar el código de error y decidir el camino correcto (usar otro correo sintético compatible si el dominio fue rechazado, o remediar Auth/trigger en borrador y ensayar antes de nuevos registros si se detecta problema estructural).

**Restricciones:** las 15 estructuras SQL siguen presentes, los cinco campos sensibles no tienen grant directo de UPDATE, smoke local Web/Auth/Correo aprobados. El primer recorrido registro E2E **falló**; conteo certificado sigue **0/8 piloto, 0/17 comercial**, sin producción, Stripe ni cambios alojados. La página de login sigue ocultando fallos específicos por privacidad.
