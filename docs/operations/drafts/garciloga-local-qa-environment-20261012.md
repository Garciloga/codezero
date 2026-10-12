# Garciloga · QA local aislado y desechable · 12/oct/2026

**Solo borrador, PR #67.** La infraestructura se ejecuta con GitHub Actions o en un equipo Windows con Docker Desktop y Supabase CLI. No crea proyectos Supabase alojados ni toca Stripe Live, Vercel o la base productiva.

## Validación soportada
La acción GitHub `garciloga-local-auth-qa.yml` arranca Auth/Postgres/API local y Mailpit. Prueba dos cuentas ficticias del dominio reservado `example.invalid`: registro con confirmación necesaria, captura local y activación de enlaces, login, logout, dos identidades únicas y solicitud y recepción de recuperación. Nunca imprime claves, enlaces de correo, ni contraseñas.

**No equivale a E2E comercial.** En `supabase/config.toml` están desactivadas las migraciones automáticas porque falta la línea base original del esquema MVP. Solo se valida Supabase Auth nativo y entrega local Mailpit, no perfiles reales de Garciloga, la aplicación Next, aislamiento completo entre organizaciones, correos SMTP reales, Android o Stripe Test. Por tanto ninguna de las 17 puertas de lanzamiento se considera aprobada con esta prueba.

## Ejecución en Windows
1. Instalar Docker Desktop y Supabase CLI conforme a [la documentación oficial](https://supabase.com/docs/guides/local-development/cli/getting-started). Iniciar Docker Desktop, abrir una copia de la PR #67 **sin archivos .env productivos**.
2. Ejecutar `npm ci`, `supabase --help`, `supabase start --help`; luego iniciar `supabase start -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor`.
3. En PowerShell: `$env:GARCILOGA_QA_SCOPE="isolated-local"`; ejecutar `node scripts/garciloga-local-auth-qa.mjs --preflight` y después `node scripts/garciloga-local-auth-qa.mjs --run`.
4. Revisar los correos locales en `http://127.0.0.1:54324`. Al terminar, `supabase stop --no-backup` **borra el almacenamiento local**; usarlo solo cuando se quiera descartar el entorno.

El guard solo acepta API `http://127.0.0.1:54321`, Mailpit `http://127.0.0.1:54324` y app `http://127.0.0.1:3000`. Nunca enlazar a proyecto Supabase hospedado ni ejecutar `db push`, `supabase link` o deploy. Clave pública local obtenida de `supabase status -o env` solo en memoria.

**Próximos criterios:** reconstruir el esquema origen sin datos reales, habilitar migraciones locales solo después de revisión; probar dos organizaciones, soporte y progreso con el frontend conectado al stack local; Stripe Test requiere conexión independiente. E2E comerciales se mantienen 0/17 hasta contar con evidencia, SHA y revisión humana.
