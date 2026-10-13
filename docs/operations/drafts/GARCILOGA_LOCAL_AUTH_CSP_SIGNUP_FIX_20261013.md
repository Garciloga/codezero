# Garciloga QA Windows · Solucionado bloqueo CSP de signup en Supabase local

**Incidente diagnosticado con evidencia del navegador (13/oct/2026):** DevTools Chrome, página `http://127.0.0.1:3000/login?modo=registro`, mostró `Fetch API cannot load http://127.0.0.1:54321/auth/v1/signup. Refused to connect because it violates the document's Content Security Policy`. No aparece solicitud HTTP real a Auth en Network debido al bloqueo preventivo del navegador. Anteriormente el usuario ficticio consultado en `auth.users` no existía. El error no demuestra rechazo del correo `.invalid` ni fallo de trigger SQL: el intento observado **no llegó a Supabase Auth**.

## Causa y corrección en GitHub DRAFT

La política `Content-Security-Policy` definida en `next.config.ts` tenía `connect-src 'self' https://*.supabase.co wss://*.supabase.co`, sin el origen `http://127.0.0.1:54321`. La aplicación web local tiene puerto 3000 y Supabase local usa 54321; **distinto origen**, por lo que `'self'` no lo autoriza.

Se incorpora `lib/local-qa-csp.mjs` (tipado con `lib/local-qa-csp.d.mts`): solo devuelve ` http://127.0.0.1:54321 ws://127.0.0.1:54321` cuando se cumplen simultáneamente **TODAS** las condiciones:

- `NODE_ENV=development`;
- `GARCILOGA_LOCAL_QA=1`;
- `CODEZERO_ENVIRONMENT=sandbox`;
- `VERCEL_ENV` distinto de `production`;
- `NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000` exacto;
- `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` exacto.

**No usa orígenes arbitrarios de variables de entorno**, no agrega dominios externos, no incorpora `unsafe-eval` ni modifica las demás directivas CSP. En producción este permiso adicional es vacío. `tests/garciloga-local-csp.test.mjs` comprueba casos positivos, URL hostil, puertos distintos, producción y restricciones de cabeceras. Job de GitHub Actions verifica el test y build.

## Revalidación desde Lenovo (sin modificar la base de datos)

1. En ventana que mantiene Next.js, pulsar `Ctrl+C` para detener exclusivamente servidor dev.
2. En esa PowerShell:

```powershell
Set-Location (Join-Path ([Environment]::GetFolderPath('Desktop')) 'garciloga-qa-local')
git pull --ff-only
if ($LASTEXITCODE -ne 0) { throw 'No se pudo actualizar Git. Detener.' }
node --test tests/garciloga-local-csp.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'CSP local no validada. Detener.' }
npm run dev -- --hostname 127.0.0.1 --port 3000
```

3. Con `Ready`, mantener servidor abierto. En otra PowerShell comprobar la cabecera de la página, sin secretos:

```powershell
curl.exe --silent --show-error --max-time 20 -I http://127.0.0.1:3000/login | Select-String -Pattern 'content-security-policy'
```

Debe aparecer `connect-src` con `http://127.0.0.1:54321`, sin comodines nuevos ni `unsafe-eval`. No basta con HTTP 200.
4. Refrescar `http://127.0.0.1:3000/login?modo=registro` (Ctrl+R) con DevTools Network → Fetch/XHR → Preserve log activado. Enviar **una sola vez** el mismo usuario ficticio y contraseña exclusiva de pruebas. Ahora debe verse la solicitud `/auth/v1/signup` con respuesta HTTP. Si recibe 4xx/5xx, compartir solo **status y propiedad code**; no headers, cuerpo, tokens, contraseña ni URL con valores personales.
5. Solo si registro devuelve éxito, verificar correo en Inbucket `http://127.0.0.1:54324`, confirmación, perfil y uso sin revelar credenciales. Certificación E2E sigue pendiente hasta evidencia completa.

**Otros mensajes vistos en DevTools:** `eval() is not supported in this environment` (herramienta de desarrollo y política `script-src`) y `/api/metrics/visit` HTTP 503 se evalúan aparte si persisten. No se debe debilitar CSP para resolverlos automáticamente; **el bloqueo de `connect-src` es la causa sustentada del fallo signup actual**.

**Límites:** el cambio existe solo en la rama QA draft. No tocar Vercel, Stripe, producción, permisos SQL ni bases alojadas. Piloto E2E 0/8 y comercial E2E 0/17 hasta validar registro funcionalmente.
