# Nara Copilot — cola de publicación segura (histórico y estado actualizado)
**Actualización 5 nov 2026:** el desarrollo avanzó hasta **20 migraciones aplicadas únicamente en QA**; ninguna en producción. El PR #591 continúa en borrador. Ya hay adaptador Buffer de envío controlado, confirmación de estado `sent`, imágenes bilingües de Garciloga, exportación de video local y planificación semanal de propuestas (el último frente está compilándose). **Los publicadores del backend están deshabilitados.** Véanse `docs/nara/BUFFER_SINGLE_ATTEMPT_PUBLISHING_20261105.md` y `docs/nara/ORGANIC_CREATIVE_WEEKLY_PLANNING_20261105.md`.

## Regla vigente: autonomía delegada, no aprobación por pieza
El propietario puede activar **una política permanente y revocable** para que Nara genere contenido y programe trabajos internos **sin solicitar aprobación individual**. La revisión humana por pieza sigue disponible como alternativa opcional, no como requisito para el modo autónomo. La creación interna jamás equivale a publicación externa. El publicador nuevo solo podrá funcionar con un traspaso verificado que garantice que ChatGPT ya no está publicando, con inventarios externos conciliados y sin gastos.

**Nota histórica:** los apartados siguientes describen también las primeras fases de implementación, cuando la aprobación por pieza era obligatoria. Para el funcionamiento vigente prevalecen la política autónoma, el control de ejecutor único y la evidencia de traspaso del PR #591.

## Componentes creados
- `lib/nara/publishing-queue.ts`: lógica de estados, duplicados, reintentos condicionados y conciliación.
- `lib/nara/publication-authoring.ts`: normalización NFC y de saltos de línea, SHA-256 del payload y destino, cuentas autorizadas, idiomas `es/en`, límites y fechas.
- `app/api/admin/nara-publications/route.ts`: `GET` de cola y destinos; `POST` de creación, edición, envío a revisión, aprobación, rechazo y programación; solo propietario con sesión real, validación de origen, rate limit y límite de tamaño.
- `app/admin/nara-publications/page.tsx` y `app/components/nara-publication*.tsx`: panel privado de texto, vista previa, edición y consentimiento explícito.
- `supabase/migrations/20261105090000_nara_publication_queue.sql`: esquema `nara` privado, RLS, índice único parcial y recibos/auditoría inmutables.
- `supabase/migrations/20261105093000_nara_atomic_dispatch_claim.sql`: reserva bloqueada y token de fencing; no llama proveedores.
- `supabase/migrations/20261105094500_nara_dispatch_receipts.sql`: confirmación atómica con comprobante, estado incierto y conciliación manual.
- `supabase/migrations/20261105100000_nara_owner_queue_rpc.sql`: consulta/acciones aprobatorias con rol propietario.
- `supabase/migrations/20261105103000_nara_owner_draft_authoring.sql`: creación y edición transaccional con incremento de versión y retiro de aprobaciones.
- `supabase/migrations/20261105110000_nara_receipt_fk_index.sql`: índice de comprobantes tras revisión de rendimiento.
- `supabase/migrations/20261105113000_nara_owner_receipts.sql`: lectura exclusiva de comprobantes confirmados para el propietario.
- `supabase/migrations/20261105114500_nara_exact_owner_approval.sql`: la autorización compara huella, versión, estado, proveedor, red, cuenta y fecha contra lo visto por el propietario; revoca ejecución de la RPC anterior.
- `supabase/migrations/20261105120000_nara_owner_safe_cancel.sql`: permite cancelar exclusivamente trabajos internos jamás reclamados por un ejecutor, con lock y auditoría.

## Configuración requerida en el SERVIDOR
- `GARCILOGA_NARA_QUEUE_ENABLED=1` habilita el panel y sus endpoints internos **solo después de validación en QA**. La ausencia o valor distinto de `1` lo mantiene cerrado.
- `GARCILOGA_NARA_ALLOWED_TARGETS`: JSON con una lista de **hasta 20 cuentas verificadas**; ejemplo de forma (rellenar únicamente con IDs que haya confirmado el proveedor):
```json
[{"provider":"buffer","channel":"linkedin","accountId":"ID_VERIFICADO_DE_CUENTA","accountIdentity":"linkedin:garciloga","label":"Garciloga LinkedIn"}]
```
  No incluir API tokens ni secretos, únicamente identificadores y etiquetas. Si falta o es inválida, no pueden crearse borradores. No se confía en IDs inventados por el cliente.

## Reglas de operación
1. Cada idioma `es` y `en` es un borrador independiente; **no existe traducción automática ni envío de videos o imágenes** en esta entrega.
2. La huella SHA-256 se calcula en servidor sobre workspace, red, `accountIdentity` (independiente del proveedor), idioma, texto normalizado y medios (vacíos por ahora). La restricción SQL de duplicados es la garantía transaccional.
3. Edición bajo `SELECT ... FOR UPDATE`, con revisión y estado esperados para bloquear cambios simultáneos. Borradores editados quedan en `draft` o `pending_approval`, nunca quedan aprobados automáticamente.
4. El propietario puede aprobar únicamente texto no vacío, idioma permitido y medios vacíos; la programación exige aprobación vigente de esa versión y horario futuro.
5. `scheduled` significa **listo en la cola**, no que Buffer o Metricool haya aceptado la programación. `published` requiere comprobación remota y recibo real.
6. Ante timeout o resultado desconocido se usa `reconcile`; nunca repetir automáticamente una operación externa de resultado incierto.
7. Mantener publicaciones ya programadas en Buffer/Metricool. Antes de habilitar workers, contrastar contra su estado remoto y no duplicar publicaciones.

## Validación disponible
- `npm run test:nara:publishing` ejecuta las pruebas de lógica, editor, controles de API y reglas SQL.
- `npm run prebuild` también las incluye. Aun así, las pruebas estáticas de SQL **no sustituyen** una migración de prueba y concurrencia real.

## Bloqueos para producción
- Migraciones aplicadas en QA: completar revisión de permisos con una sesión real de propietario/no propietario y verificar una copia limpia antes de producción. Advisor: sin índice FK pendiente para Nara tras la corrección.
- Recuperar diagnóstico de los workflows GitHub Actions; el registro actual marca fallos, pero el endpoint de logs devuelve BlobNotFound. No afirmar compilación exitosa.
- Probar typecheck, pruebas unitarias y operaciones con sesión real de propietario. Autenticación y aislamiento son obligatorios; E2E completas no son un bloqueo automático.
- Registrar conectores, credenciales secretas del lado servidor, contratos de Buffer/Metricool, idempotencia y conciliación. No hay worker ni cron.
- Desarrollar adjuntos con vista previa completa, comprobantes reales y opciones de cancelación antes de lanzar el sistema de envío.
- Si se necesita más de un usuario/empresa, sustituir el workspace fijo `garciloga-marketing` por una autorización multiempresa probada; por ahora este módulo es **exclusivamente del propietario de la plataforma**, no de los clientes.

**Ninguna publicación autónoma está habilitada. No aplicar migraciones ni habilitar el flag en producción antes de verificar estos puntos.**

## Estado del frente de QA (5 de noviembre)
Se verificaron las operaciones SQL en una transacción revertida, incluyendo revocación de aprobaciones por revisión y rechazo de duplicados entre proveedores. El historial detallado está en `docs/nara/QA-PUBLISHING-QUEUE-20261105.md`. Esto **no** significa que GitHub CI haya aprobado ni que la interfaz real se haya probado.

## Conciliación de proveedores y comprobantes
- La consulta de solo lectura de Buffer y Metricool identificó siete publicaciones externas programadas: ver `docs/nara/EXTERNAL-PUBLISHING-INVENTORY-20261105.md`.
- `lib/nara/external-reconciliation.ts` exige cobertura reciente y completa por cuenta/red/proveedor y nunca permite despacho automático por ausencia de coincidencias.
- La API del panel devuelve `jobs` y `receipts` por separado. Solo los trabajos internos con estado `published` y `proof_id` válido aparecen en comprobantes.
- El estado de un post externo `scheduled` o `PENDING` NO es prueba de publicación.

## Adaptadores externos de solo lectura
`lib/nara/provider-snapshot-parsers.ts` normaliza páginas de Buffer y resultados de publicaciones programadas de Metricool. Ambos devuelven explícitamente `complete:false`: ningún resultado parcial de proveedor permite un envío. Una respuesta `sent` o `PUBLISHED` en esta vista no sustituye un comprobante remoto verificable. `configuredTargets` rechaza configuraciones duplicadas o con identidad canónica de red incorrecta.

## Protección de revisión exacta
La API administrativa ya solo invoca `nara_queue_owner_transition_guarded`. Tanto el navegador como el servidor incluyen/verifican los campos que el propietario revisó: huella SHA-256, revisión, estado, proveedor, canal, cuenta y fecha. `nara_queue_owner_transition` permanece sin permiso de ejecución para `service_role`. En QA se rechazaron las aprobaciones con hash, cuenta u horario diferentes; la prueba fue revertida.

## Cancelación estricta de la cola
Solo el propietario puede cancelar un borrador o trabajo interno aprobado/programado que nunca haya sido reclamado. Si hay un intento, identificador de reserva, lease, comprobante o estado incierto, SQL rechaza la operación. No cambia entradas ya programadas directamente en Buffer/Metricool; eso requeriría un flujo separado y confirmado. Las pruebas SQL con rollback pasaron en QA.
