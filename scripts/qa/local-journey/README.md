# Recorrido local del alumno y de empresas

Construye una base PostgreSQL 16 local aplicando **todas** las migraciones de
`supabase/migrations` (equivalentes a producción) y recorre, con cuentas
sintéticas, los mismos RPC y roles que usan las rutas de Next.js: alta,
lecciones, ejercicios, examen, progreso, diploma, empresas A/B, invitaciones,
cupos, soporte y el caso de dos cursos del issue #86.

No se conecta a Supabase, Stripe ni a ningún servicio externo.

```bash
# 1. PostgreSQL 16 local (como usuario postgres)
initdb -D /var/tmp/garciloga-pg/data -U postgres -A trust
pg_ctl -D /var/tmp/garciloga-pg/data -o '-p 54329 -k /var/tmp/garciloga-pg' start
# 2. Esquema completo + recorrido (pg no es dependencia del proyecto)
scripts/qa/local-journey/migrate.sh
npm i --no-save pg@8 && node scripts/qa/local-journey/journey.mjs
```

`PGHOST` y `PGPORT` cambian el socket/puerto. `shim.sql` imita lo mínimo de
Supabase (roles, `auth.uid()`, permisos por defecto, `pg_cron` registrado sin
ejecutar). Es una prueba de base de datos y permisos; no sustituye un E2E por
navegador con Supabase Auth real.

`qa_checks.sql` es el bloque que se corre en **garciloga-qa**: termina siempre
con `RAISE EXCEPTION`, así que PostgreSQL revierte todo lo que escribió.
