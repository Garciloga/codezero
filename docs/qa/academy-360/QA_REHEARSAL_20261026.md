# Ensayo real de Academia 360° · 26 octubre 2026

## Dictamen

**PASS en el alcance transaccional ejecutado; aceptación integral pendiente.** Destino: `garciloga-qa` (`lfbviwinvgcydgcpfezp`), PostgreSQL 17.11. Producción `kwfzhpapvpdatdfwhouf` quedó fuera de todas las consultas SQL y cambios.

Candidato de código: PR #254, SHA `7b275689a58f8c9115003afa77c753740b4dd5e1`. Bytes usados para `20261026140000` y `20261026150000`: hashes del manifiesto versionado en este directorio. No se modificó el SQL candidato para conseguir que pasara.

Se aplicaron ambos archivos dentro de `BEGIN` con `lock_timeout=3s` y `statement_timeout=30s`; se ejecutaron aserciones que abortan ante fallo y se terminó con `ROLLBACK`. Una consulta posterior comprobó restauración del estado. Se repitió el ciclo con datos ficticios para probar comportamiento. No se registraron migraciones persistentes ni se habilitaron módulos para usuarios existentes.

## Estado real encontrado

- QA tiene dos organizaciones existentes y cero elementos eco. `cron.job` no tiene filas y no existe schedule `eco.daily` en `ops_schedules`.
- Los objetos iniciales de Academia ya existen; las 18 tablas eco inspeccionadas tienen RLS. Assets y portal invites existen aunque no figuran como migraciones independientes en el historial consultado.
- Historial real relacionado: `20261024180507 learning_ecosystem_360_part1_schema`, `20261024180640 learning_ecosystem_360_part2_functions`, `20261024180712 learning_ecosystem_automation`, `20261024180829 learning_ecosystem_credentials`.
- Faltan inicialmente tabla de miembros de red, columna `eco_posts.author_org`, columna `email_reminder` y firmas ampliadas de Pulse/daily.

Por esta divergencia, **no se reejecutaron las primeras cinco migraciones ni se falsificó el historial para convertirlo al manifiesto**. Este ensayo incremental no acredita la instalación limpia de las siete. Antes de instalación permanente se necesita reconciliar definiciones, objetos e historial, incluida la ausencia del schedule pese al registro de automatización.

## Prueba DDL · 11 aserciones aprobadas

1. Se crea `eco_network_guild_members`.
2. Su RLS está habilitado.
3. `eco_posts.author_org` es NOT NULL.
4. Existe la clave foránea de membresía del autor.
5. Se elimina la firma previa de `eco_daily(timestamptz)`.
6. Existe `eco_daily(timestamptz,text,text)`.
7. Se elimina la firma previa de preferencias Pulse de tres argumentos.
8. Existe la firma Pulse de cuatro argumentos.
9. `anon` y `authenticated` no pueden ejecutar el nuevo daily.
10. `service_role` sí puede ejecutarlo.
11. `anon` y `authenticated` no tienen SELECT directo sobre membresías de red.

No se invocó `eco_daily`, ningún worker de correo/push ni proveedor externo.

## Comportamiento real SQL · 12 grupos aprobados

Datos ficticios creados en la transacción: dos organizaciones, contratos Enterprise y cinco identidades `@example.invalid` (owner, editor, alumno, partner y owner externo). Se empleó `service_role` para las RPC y `authenticated` con `request.jwt.claim.sub` para la comprobación RLS. Son roles PostgreSQL y claims de prueba: **no son sesiones GoTrue ni un recorrido por navegador**.

| Grupo | Resultado observado |
| --- | --- |
| Flags | Guardado rechazado con módulo apagado |
| Autorización | Alumno no puede habilitar módulos |
| Publicación de red | Editor sin rol owner/admin no puede crear Guild público |
| Opt-in de empresa | Empleado externo solo ve Guild público después de habilitar Guilds en su organización |
| Separación | Partner excluido de Guild público; empresa externa no ve Guild privado ni curso interno |
| Autoría | Incorporación y publicación externa conservan `author_org` real |
| Moderación | Owner externo no puede moderar usando su organización |
| Live | Completar evaluación se rechaza sin asistencia y se permite tras registrar asistencia |
| Pulse | Correo apagado por defecto; opt-in explícito queda registrado |
| Offline | Partner no descarga curso interno; al retirarlo del portal se revoca su descarga de cohorte |
| RLS | Con rol authenticated, empresa externa ve el Guild público y cero filas de contenido privado probado |
| RPC | authenticated recibe permission denied al invocar una RPC privilegiada |

## Recuperación verificada

Después de ambos ciclos y en una consulta independiente:

- Cero usuarios y organizaciones de las fixtures, cero elementos eco; permanecen las dos organizaciones previas.
- Desaparecen la tabla nueva y las columnas nuevas; regresan las firmas previas.
- Fingerprint MD5 de firmas, definiciones y ACL de funciones `eco_%` en `public`/`codezero_private`: antes y después `65b2c75424a7fa872f55489c3c9c0683`. Es un comparador de estado de este ensayo, no firma criptográfica de aprobación.
- Cron y schedule eco siguen ausentes; bucket `eco-assets` sigue privado, límite 4 MiB, MIME PDF/WebP.
- El historial relacionado sigue con las cuatro entradas originales.

Una llamada del conector falló con `Invalid or expired requestState`; se verificó que no quedaban fixtures, tablas nuevas ni ensayo activo antes de repetir. La primera ejecución de comportamiento luego detectó que el trigger real de activación limpia `can_brand`. Se corrigió **solo la preparación de la fixture**, concediendo permiso editorial después de activar la membresía. El siguiente ciclo completó los 12 grupos. No se alteraron triggers ni permisos de producto para evitar el fallo.

## Advisors y puertas abiertas

Advisor posterior: 80 hallazgos INFO de [RLS sin políticas](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) y un WARN de [protección de contraseñas filtradas desactivada](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). No se cambió configuración de Auth ni se presume que todas las tablas sin políticas estén correctamente restringidas.

**Sin acreditar todavía:** backup/exportación y restauración completa DB/Auth/objetos Storage en otro destino; aplicación persistente y reconciliación del historial; instalación limpia del lote completo; sesiones Auth/PostgREST y E2E web; concurrencia de cupos, restore de archivos, revisión editorial y dispositivos físicos. No había credenciales de dump/restore ni un destino de restauración confirmado para esa parte, y no se creó infraestructura con costo.

La reversión de una transacción no sustituye restaurar un respaldo. Este informe no autoriza fusionar, desplegar, activar módulos ni aplicar SQL productivo. PR #260 continúa en borrador.
