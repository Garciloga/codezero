# Academia 360° · preparación de migraciones y reversión

26 octubre 2026. Preparación para la dependencia 2 del plan de Sala #260 y dependencias 1/4 de #235. Candidato inspeccionado: Zona #254, SHA `7b275689a58f8c9115003afa77c753740b4dd5e1`.

**Estado actualizado: ensayo transaccional incremental aprobado en Supabase QA; restauración integral pendiente.** El detalle está en `docs/qa/academy-360/QA_REHEARSAL_20261026.md`: 11 aserciones DDL y 12 grupos de comportamiento pasaron al aplicar/revertir los dos archivos pendientes. No se instalaron migraciones permanentemente. No autoriza SQL productivo, activar flags ni desplegar. El verificador de inventario sigue siendo exclusivamente local.

## 1. Fijar el candidato y revisar historial

El manifiesto `docs/qa/academy-360/migration-manifest.json` conserva las siete versiones, rutas y SHA-256 de los bytes del candidato. Si #254 cambia, revisar el diff SQL, regenerar los hashes desde esa SHA y repetir el ensayo; no actualizar hashes solo para silenciar un fallo.

| Orden | Versión | Cambio relevante para el ensayo |
| --- | --- | --- |
| 1 | 20261026090000 | Tablas eco, RLS, funciones y concesiones de acceso |
| 2 | 20261026100000 | Autoasignación y registro horario `eco.daily` en `ops_schedules` |
| 3 | 20261026110000 | Bucket privado `eco-assets`, metadatos y acceso a archivos |
| 4 | 20261026120000 | Elegibilidad y emisión de credenciales internas |
| 5 | 20261026130000 | Invitaciones de partners y aplicación al aceptar |
| 6 | 20261026140000 | `author_org`, clave foránea, trigger y acceso entre empresas a Guilds públicos |
| 7 | 20261026150000 | Sustituye firmas de Pulse/eco_daily, progreso Live y revocación offline de partners |

El fixture existente `scripts/learning-ecosystem-db-check.mjs` carga primero `20261024150000_internal_credentials.sql` y simula tablas y funciones previas. Su éxito no prueba que el esquema real tenga esas dependencias. Revisar en QA organizaciones, contratos, membresías, equipos, auditoría, invitaciones, catálogo/asignaciones, notificaciones, schedules, Auth y Storage antes de aplicar.

Exportar el historial real de QA por un mecanismo de lectura autorizado a JSON con esta forma:

```json
{"schemaVersion":1,"versions":["20261026090000","20261026100000"]}
```

La lista debe proceder del historial completo de ese entorno; no inventar versiones para superar el control. El verificador ignora versiones ajenas al lote, acepta cualquier orden y exige un prefijo continuo de las siete versiones. No comprueba el proyecto de origen, el contenido de migraciones ya aplicadas ni cambios manuales. Comparar objetos reales y registrar la referencia de QA por separado.

```bash
node scripts/academy-migration-preflight.mjs --root=/ruta/checkout-candidato --history=/ruta/qa-history.json
```

El checkout debe contener el manifiesto y las migraciones exactas de #254; esta rama de preparación no incorpora esas migraciones. La salida `inventory-consistent` solo acredita archivos e inventario local. `databaseVerified` y `deploymentAuthorized` permanecen en false. Sin historial, con huecos, archivos ausentes o bytes cambiados termina con código 1. Un historial completo tampoco concede aprobación de aplicación o publicación.

## 2. Respaldo y aislamiento antes del ensayo

1. Confirmar referencia y URL del proyecto QA contra la configuración autorizada; contrastarlas con producción y bloquear cualquier coincidencia. Preparar esquema equivalente usando datos ficticios. No exportar cuentas productivas a un entorno inseguro.
2. Registrar SHA del candidato, historial, esquema previo, extensiones, permisos, políticas, funciones y configuración necesaria. Guardar respaldos y credenciales fuera de Git y de los reportes públicos.
3. Respaldar base y datos de Auth con el procedimiento admitido por el proyecto. Registrar qué incluye el respaldo y qué requiere exportación independiente: proveedores OAuth, configuración, secretos y demás recursos no se presumen restaurados.
4. Respaldar por separado los objetos binarios de Storage y su inventario (bucket/ruta/tamaño/hash). Un dump de `storage.objects` contiene metadatos, no los archivos. Mantener privado `eco-assets` y verificar descarga con autorización, denegación cruzada y URL expirada tras restaurar.
5. Restaurar en un destino QA desechable autorizado, comprobar recuentos/hashes y probar acceso con identidades sintéticas. Registrar duración real, operador y evidencia; definir objetivos de recuperación antes de aprobar. La existencia de un archivo de backup no acredita recuperación.
6. Mantener `GARCILOGA_ECOSYSTEM` apagado y módulos por organización deshabilitados. Pausar en QA la ejecución de `eco.daily` y los workers de correo/push mediante sus controles documentados; la migración 2 añade un schedule. No habilitar remitentes ni destinatarios reales durante el ensayo.

Referencia oficial consultada: [Storage: archivos y metadatos](https://supabase.com/docs/guides/storage/management/download-objects), [backup y restauración](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

## 3. Ensayo de aplicación

Aplicar únicamente después de verificar precondiciones y autorización para ese QA. Seguir orden ascendente y el historial confirmado. No ejecutar `db push` indiscriminadamente desde una rama con otras migraciones pendientes. Inspeccionar la ayuda de la CLI instalada antes de elegir comandos.

Cada archivo debe ejecutarse mediante una vía que preserve una transacción completa y detenga la ejecución ante error; verificar ese comportamiento en la herramienta elegida. No envolver ciegamente todo el lote ni marcar como aplicada una migración fallida. Ante diferencias entre historial y objetos, detenerse y reconciliar con evidencia antes de reparar historial.

Estas migraciones **no son globalmente reejecutables**: contienen CREATE sin IF NOT EXISTS, reemplazo de constraints y DROP de firmas previas. La deduplicación de tareas o progreso no demuestra idempotencia de DDL. Probar primera aplicación, parada por fallo y reanudación por versiones, sin ejecutar de nuevo versiones ya confirmadas.

Después de cada archivo registrar versión, duración, resultado, esquema/ACL y estado de historial. Revisar especialmente firmas nuevas de `eco_daily` y `eco_pulse_set_preferences`, permisos `service_role`, RLS de tablas expuestas y bucket privado. Ejecutar advisors y resolver hallazgos nuevos antes de continuar.

## 4. Criterios de salida de QA

- Ejecutar el checker PGlite existente desde checkout completo; guardar su salida como prueba local, separada de PostgreSQL/Supabase real.
- E2E con sesiones reales sintéticas de dos empresas: owner, editor, manager, alumno y partner. Verificar lectura/escritura directa denegada, límites de plan, flags apagados, borradores ocultos y autoaprobación rechazada.
- Probar excepción explícita de Guilds públicos: acceso externo solo en condiciones admitidas, sin abrir Guilds privados ni dar moderación a la empresa externa. Partners permanecen excluidos.
- Comprobar progreso duplicado/offline, prerrequisitos, alta concurrente con cupos Live, evaluación solo con asistencia, credencial sin autoemisión y revocación offline al retirar un partner.
- Validar assets privados y permisos de Storage reales; una tabla simulada de buckets no prueba autorización ni almacenamiento de archivos.
- Verificar schedule sin efectos externos; correo de Pulse permanece opt-in. No ejecutar workers con destinatarios reales. La vía de invitaciones/notificaciones se prueba con captura QA.
- Build, pruebas, E2E y revisión de seguridad deben corresponder al candidato final; registrar traducciones, dispositivos y permisos de voz pendientes como tales.

## 5. Reversión y límites

Si un archivo falla antes de commit, verificar rollback de su transacción y del historial. Detener el resto del lote y conservar logs sin secretos.

Si el lote ya confirmó cambios, mantener módulos y procesos apagados. La primera contención es volver a la aplicación anterior compatible con el esquema ampliado, conservando datos. Ensayar esta compatibilidad, especialmente firmas de RPC eliminadas: **no se presume que volver al frontend anterior baste**.

Para recuperar el estado previo en QA, restaurar el respaldo ensayado en un destino aislado y verificar Auth, ACL, historial y objetos Storage antes de redirigir el QA. Comparar las escrituras posteriores al respaldo; documentar pérdida potencial y conciliación. No restaurar automáticamente producción ni borrar tablas eco para simular rollback.

Un rollback SQL de esquema requeriría diseñar y probar restauración de funciones, grants, constraints y datos contra el estado anterior exacto. **No se entrega un script destructivo genérico.** Cualquier intervención productiva conserva aprobación específica pendiente.

## Evidencia de esta entrega

Se revisaron los siete archivos exactos de #254 y se añadió manifiesto + preflight sin dependencias externas. Pasaron siete pruebas funcionales del preflight y cuatro del cierre de certificación. Se ejecutó el CLI contra los archivos reales del candidato con historial **sintético** de cinco versiones: identificó como pendientes 140000 y 150000; sin historial bloqueó la ejecución. Esto no representa el historial de Supabase QA.

Pendientes: ensayo real de aplicación/restauración, advisors del esquema aplicado, E2E autenticado y aceptación para producción. La dependencia 2 queda preparada, no cerrada.
