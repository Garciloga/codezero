# Garciloga Evolution · Corte 18 · Administración de lotes e historial

**PR maestro:** #293 DRAFT. **Política de trabajo:** por indicación del propietario, **QA, pruebas E2E, pruebas RLS, builds de certificación y validación integral se reservan para la etapa final**. Este corte es de implementación, no de certificación.

## Implementación realizada

Se construyó un módulo de administración de intenciones de importación como extensión aislada de `/evolution/import-preview`. La **previsualización CSV permanece sin escrituras**; el nuevo bloque se muestra únicamente si el laboratorio F4 está habilitado y la bandera de aprobación durable está explícitamente activa.

### Interfaz privada

- `app/evolution/import-preview/import-lifecycle-client.tsx`: flujo de preparar intención → aprobar / rechazar → consultar el estado → anular una aprobación; cuando la tercera bandera permite staging, preparar staging pendiente o revertirlo antes de queue.
- Identificador `batchId` creado una sola vez y reutilizado durante los reintentos. Cada acción mantiene `actionId` por lote y revisión, evitando crear operaciones diferentes cuando se pierde una respuesta.
- Se vuelve a leer el CSV en cada operación explícita de preparación o staging; el contenido personal **no se guarda en React state, localStorage o sessionStorage**. Se muestran solamente estado, UUID de lote, revisión, huella truncada, fechas y cantidad de filas.
- Saber únicamente el UUID del lote permite consultar su estado, pero **NO habilita** aprobar o rechazar: el operador debe volver a preparar el mismo CSV mediante el servidor. Para staging, el backend vuelve a validar la huella y el SQL la recalcula.
- Confirmación explícita antes de aprobar, rechazar, anular, preparar staging o revertir. No se ejecutan invitaciones, altas de Auth ni modificaciones de membresías.
- Diseño Orbit X responsive y accesible, con estados, botones y timeline. Archivos modificados: `page.tsx`, `import-preview.module.css` y nueva vista cliente.

### Consulta de auditoría sin datos personales

- `docs/garciloga-evolution/sql/import_batch_history_staging.sql`: **borrador independiente de SQL**, crea función `evolution_import_batch_history`, concede solo EXECUTE al rol autenticado y revalida propietario/administrador activo de la misma empresa con `auth.uid()`. Retorna acción, revisión, actor UUID y fecha, pero no correos, filas, CSV, fingerprint ni claves de reintento.
- `app/api/evolution/import-audit/route.ts`: GET de solo lectura, sesión actual y membresía activa, doble bandera, respuesta validada por esquema y cabeceras `private, no-store`. No emplea service_role ni puede escribir.
- `app/api/evolution/import-plan/route.ts`: su recibo de estado ahora puede mostrar `rowCount` acotado (1–100), sin filtrar datos personales.

### Protección por banderas (OFF por defecto)

1. Laboratorio seguro: `evolutionFeatureEnabled('F4')`.
2. Aprobaciones: `GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL=1`.
3. Staging adicional, solo cuando 1 y 2 ya están activas: `GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES=1`.

La interfaz no desactiva, sustituye ni reduce las verificaciones server-side de ninguna función SQL. Los tres flags siguen sin activarse. **No se trasladó el SQL borrador a migraciones remotas**.

## QA al final

Se creó `tests/evolution-import-lifecycle-contract.test.mjs` con contratos para permisos, banderas, UUID estable, no persistencia de archivos en el cliente, historial redactado, recibos de tamaño acotado y CSS móvil.

**No se ejecutaron estos tests, Next build, E2E, PostgreSQL ni RLS en este corte**, siguiendo la indicación explícita de reservar QA hasta completar la implementación. Su existencia en GitHub no debe interpretarse como PASS.

El cierre integral deberá incluir prueba de ambas migraciones históricas, idempotencia, flujo UI/API en roles reales, expiración, seguridad de origen, RLS y multiempresa, cuotas concurrentes, revisión visual PC/Android y verificación de que no se invitan colaboradores antes de autorización del operador. La puesta en cola y los envíos siguen fuera del alcance de este corte.

## Seguimiento

- F4-04 permanece **PARCIAL**: rutas de aprobación y staging, más historial API, implementadas pero sin certificación integral.
- F4-05 permanece **PARCIAL**: UI de gestión y timeline de auditoría integrados; falta cerrar flujos operativos y QA integral al final.
- F4-03 permanece PARCIAL: integración SQL con importador canónico, pendiente de validación final.
- **11/25 hitos completos = 44% (+0 puntos completos)**; 8 hitos parciales.
- #293 sigue DRAFT; no merge, no deploy, no Stripe, no Supabase remoto ni costos de Actions de pago.
