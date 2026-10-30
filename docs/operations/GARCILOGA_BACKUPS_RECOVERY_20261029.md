# Garciloga · Respaldo cifrado fuera de Supabase (P0)

**Estado:** Infraestructura creada, automatización preparada, **sin copia completa certificada todavía**. No confundir «código desplegado» con «datos recuperables».

## Infraestructura verificada 2026-10-29

- Producción Supabase: `kwfzhpapvpdatdfwhouf` (PostgreSQL 17), QA `lfbviwinvgcydgcpfezp`. **Organización Supabase actualmente en Free:** no hay respaldo diario administrado de Pro. El primer archivo real fuera del proveedor es P0.
- Vercel Blob privado `garciloga-private-backups`, ID `store_HZlxO8qTnP55nD96`, región `iad1`. Conectado al proyecto Vercel `codezero`; los objetos son privados.
- Segunda localización: [inventario de recuperación, Google Drive](https://drive.google.com/drive/folders/12zg-ahrSTY0puVYkiXUMNR-05Hz5kiZq).
- Repositorio GitHub: `Garciloga/codezero`; cada ejecución guarda un `git bundle --all` cifrado fuera de GitHub. También se recomienda un espejo independiente para recuperaciones rápidas.
- Importante: los respaldos Supabase PostgreSQL no contienen el contenido binario de Storage. Hay que respaldarlo también (sin excepciones).

## Qué hace el flujo de backup

El workflow `.github/workflows/garciloga-offsite-backup.yml` (Linux, Postgres 17, Node 22) genera una captura de solo lectura con `pg_dump` en formato custom, con esquemas `public`, `codezero_private`, `auth`, `storage`, `cron`, `net`, `realtime`, `supabase_migrations` y `vault`. Incluye las tablas y la información de autenticación contenida en dichos esquemas. A continuación enumera **todos** los buckets Supabase Storage y descarga cada objeto. Cada archivo se cifra de manera individual con AES-256-GCM y salt/IV nuevos, y se sube al almacén Blob **privado**. El manifiesto con rutas y hashes también se cifra. Se publica `complete.json` **al final y solo después de subir las partes**. Las capturas sin ese marcador no son restaurables y deben descartarse. No se copian contraseñas ni claves al repositorio ni al Drive.

Además cifra y almacena un bundle completo del historial Git. El script limita el total a 512 MiB por captura por defecto, para evitar un crecimiento accidental de costos. Si algún día excede el límite, la ejecución falla y no publica marcador de completitud; ampliar el límite exige revisión de costos. El archivo usa cifrado autenticado y vuelve a descifrar/verificar su dump antes de subirlo. `scripts/backups/verify.mjs` recupera desde el proveedor, valida integridad del dump y opcionalmente de cada objeto de Storage.

**No** cubre por sí solo: contraseñas de servicios, proveedores de correo, archivos privados externos, datos bajo custodia de Stripe, gastos y facturas no registrados en Supabase, DNS, configuración de Auth externa, esquemas gestionados no seleccionados o la compilación/firmado APK. Hay que mantener exportaciones/inventarios independientes de esos proveedores. `pg_dump` de auth/storage requiere una restauración guiada en un entorno compatible: nunca ejecutar restore ciego sobre Supabase producción.

## Configuración obligatoria (GitHub → Settings → Secrets and variables → Actions)

Configurar las siguientes variables **por el propietario** mediante la interfaz segura de GitHub; no pegarlas en chats ni tickets:

| Tipo | Nombre | Valor |
|---|---|---|
| Secret | `GARCILOGA_BACKUP_DATABASE_URL` | Cadena PostgreSQL de producción de Supabase, usuario con permisos mínimos necesarios para cuatro esquemas, obtenida de **Connect** del proyecto. |
| Secret | `GARCILOGA_BACKUP_SUPABASE_KEY` | Clave `service_role` servidor para respaldar Storage, restringida a GitHub Actions. |
| Secret | `GARCILOGA_BACKUP_BLOB_TOKEN` | Token de escritura del almacén Blob privado, desde Vercel Storage. |
| Secret | `GARCILOGA_BACKUP_ENCRYPTION_KEY` | Frase aleatoria única y larga (al menos 24 caracteres); custodiar offline en gestor de contraseñas. Perderla impide descifrar respaldos. |
| Variable | `GARCILOGA_BACKUP_SUPABASE_URL` | `https://kwfzhpapvpdatdfwhouf.supabase.co` |
| Variable | `GARCILOGA_BACKUPS_ENABLED` | Empezar en `0`; cambiar a `1` solo después de confirmar copia y restauración. |

No utilizar llaves de entornos preview ni QA como producción. No registrar variables secretas en el log.

## Primera copia: operación controlada

1. Configurar los secretos/variables. Usar el workflow manual `workflow_dispatch` en GitHub Actions. Al principio, **sin cron habilitado**.
2. Verificar que termina `COMPLETE` con snapshot ID, sin errores, y que el almacén privado muestra las partes y el marcador `complete.json`. Una ejecución fallida NO constituye un respaldo.
3. Registrar el ID impreso de la copia, recuperarlo y ejecutar:
   ```bash
   export GARCILOGA_BACKUP_ID="20261030-042700000-abcd1234"
   export GARCILOGA_BACKUP_VERIFY_FULL=1
   node scripts/backups/verify.mjs
   ```
   Los secretos se mantienen en el entorno seguro; el ID anterior solo es un ejemplo.
4. Validar en un PostgreSQL 17 **descartable**, con seguridad aislada, que `pg_restore --list` y una restauración de laboratorio son exitosas. Documentar tolerancia a datos/cambios y límites del producto.
5. Comprobar objetos de Storage presentes e integridad de sus metadatos, perfiles/organizaciones, RLS y sesiones de prueba. Pruebas de pago solamente en Stripe Test.
6. Solo entonces poner `GARCILOGA_BACKUPS_ENABLED=1` para cron diario a las 10:30 UTC. El cron sigue protegido por secretos y `BACKUP_ALLOW_PRODUCTION`.
7. Mensualmente repetir restauración en un destino aislado. Mantener al menos una copia «último estado bueno» sin borrado automático hasta validar la retención.

## Recuperación de desastre (no automatizar cambios destructivos)

1. Detener nuevas escrituras y conservar Stripe y sistemas externos.
2. Identificar el último `complete.json` válido. Descartar capturas parciales.
3. Recuperar snapshot cifrado y verificar autenticación AES-GCM y hashes con herramienta local, con una clave guardada fuera de Vercel/GitHub.
4. Probar restauración en **un nuevo PostgreSQL de QA**. Importar esquemas en orden, revisar extensiones y tareas post-restauración; manejar auth y storage de Supabase con procedimientos del proveedor.
5. Restaurar cada objeto en su bucket correspondiente; comparar manifest y listados completos.
6. Confirmar versiones, constraints, aislamiento multiempresa, invitaciones, evidencias, Stripe webhooks y políticas de retención. La configuración de Stripe sigue en el proveedor, no en el dump.
7. Solo con aprobación humana, promover nueva infraestructura. Jamás restaurar directamente en producción como ensayo.

## Costos y retención

Vercel Blob tiene almacenamiento y operaciones medidos; la nueva tienda es privada y comienza vacía. No se establece borrado automático ni se sube contenido sin secretos verificados. Reconsiderar la retención (por ejemplo 7 copias diarias + 4 semanales + 3 mensuales) cuando exista una captura válida, volumen observado y una restauración exitosa. La retención debe implementarse sin borrar el último respaldo saludable.

Fuentes:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://vercel.com/docs/vercel-blob/private-storage
