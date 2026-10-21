# Soporte, archivos y operación interna · 21 octubre 2026

La base de este cambio es main `00b7c082` (producción READY). Soporte F5 con módulo y captura ya fue publicado por `0ae01f07`; Excel, licencias y bajas se integraron por #150. No se atribuye esa implementación al presente cambio.

Este cambio añade el monitor `/admin/operations/monitoring`, API privada y eventos estructurados para tickets, archivos, equipos, importaciones, activación, cierre de sesión, progreso, webhooks y proceso operativo. Solo owner/admin con operaciones habilitadas pueden consultar agregados. No se cambian cobros ni destinatarios; no se envían notificaciones externas.

Los eventos contienen hora UTC, UUID de correlación, resultado HTTP, duración y HMAC de actor/organización cuando están disponibles. No contienen cuerpos, URLs, correos, nombres, tokens ni errores completos. La clave HMAC es la credencial privada ya disponible en servidor; al rotarla cambia la correlación de identidades. Las fallas del sumidero no sustituyen la respuesta comercial. Los errores que las APIs expresan como redirección también se clasifican, sin almacenar la URL.

Ventana: 15 minutos. Umbrales por área: 5 respuestas 5xx o 10 denegaciones 401/403. Backup, integridad y conciliación: 1 fallo. El monitor muestra umbral y responsable; Vercel conserva los logs. El cron diario resume la ventana actual y purga eventos con más de 30 días. El panel evalúa continuamente al consultarlo; el cron diario no es una alarma externa continua. El login directo a GoTrue, respaldos y conciliaciones necesitan conectores propios; ausencia de señales no significa salud. No se certifican esas fuentes ni E2E por este monitor.

La foto personal solo admite escritura a través de la API con cuenta activa y decodificación Sharp. Se eliminan las políticas de escritura directa por cliente para evitar eludir normalización y límites. El SELECT propio se intersecta con una política restrictiva de cuenta activa. La lectura de capturas también comprueba cuenta activa y borrado lógico antes de autorizar al titular/administrador. Los tres buckets existentes permanecen privados, sin duplicarlos.

## Respuesta y limpieza

1. Correlacionar área y hora UTC con `correlation_id` en logs. No pegar cuerpos ni datos personales en incidencias.
2. Ingeniería: errores 5xx/integridad; Seguridad: denegaciones/revocación; Operación: respaldo; Finanzas: divergencias. Revisar si las denegaciones son esperadas antes de tratarlas como ataque.
3. Reproducir con fixtures en QA, comprobar permisos y proveedor, contener y revertir el cambio si procede. No reintentar una transacción ambigua sin conciliación.
4. Registrar resolución y verificar una ventana nueva. Los eventos expiran a 30 días; este borrado no toca progreso, tickets, certificados, clientes ni auditoría de negocio.

## Aplicación y reversión

Aplicar migración aditiva en QA, verificar permisos y clasificación; después producción antes del código. El cron reutiliza CRON_SECRET. Revertir el commit revierte aplicación/cron y restaura el camino anterior. Para volver al código anterior de fotos, restaurar expresamente sus políticas de INSERT/UPDATE/DELETE propias: el camino nuevo usa service_role solo después de autenticar y comprobar usuario activo. Mantener tabla de telemetría sin lectura pública; no borrar incidentes para revertir el frontend.

## Pendientes que no se cierran

OFF-01 completo requiere fecha efectiva, programación, RELEASE_AT_RENEWAL, reasignación CRM y coherencia con contrato/Stripe Test/legal. El código previo de baja inmediata no acredita ese contrato. LIC-02 conserva pendiente reserva voluntaria y cancelación de liberación futura. STO-01 conserva pendiente simulacro de restauración/retención de archivos. Login fallido directo, sesión revocada en Auth, backups y conciliación automática no están conectados. Se actualizarán como Por validar, con hechos observados; no como Hecha ni con porcentajes inventados.

## Verificación de este corte

- Instalación limpia con lockfile: 51 paquetes. `npm test`: 118/118 archivos de pruebas PASS. En ejecución sin aislamiento: 17/17 casos del observador y evidencia PASS.
- `npm run typecheck` PASS. Auditoría de traducciones: 6803 ocurrencias, 0 faltantes activos; advertencias de contenido inactivo preexistentes conservadas.
- PostgreSQL PGlite: 4 grupos nuevos de permisos/entornos/retención/fotos PASS; 13 grupos de operación (importación atómica, límites, permisos, baja, reasignación y conservación) PASS.
- Migración aplicada en Supabase QA y producción. QA remoto con transacción revertida registra 5xx y excluye Preview del agregado. En ambos entornos, RLS activo, sin SELECT de clientes/anónimo, RPC solo de servidor y 0 políticas de escritura directa de fotos. Producción conserva los tres buckets privados.
- La compilación local compila Turbopack pero el proceso de verificación TypeScript de Next termina con `Could not parse output from TypeScript's --showConfig`; no se considera build completo. Typecheck independiente PASS. La compilación completa se comprobará en Vercel sobre el commit publicado.
- Sin E2E con cuenta real ni simulacro de restauración de archivos en este corte.

Preview Vercel del candidato `8b49ceef`: `dpl_28dtJh99VjWEuhYGUCpbbLEErUdS` READY, build completo terminado en 1 minuto. GitHub Actions del PR #155 figura fallido sin pasos y sin logs recuperables (BlobNotFound); no se declara CI aprobada ni causa conocida. GitGuardian PASS. Se conservan las pruebas locales y el build independiente de Vercel como evidencia distinta.

La fuente SVG aprobada se preserva en `docs/roadmap/roadmap-before-block-a-20261021.svg`; `scripts/update-roadmap-block-a.py` regenera el bloque A conservando jerarquía, colores, posiciones y el resto del corte. La imagen vigente y su evidencia productiva se adjuntan en Notion después de comprobar producción.
