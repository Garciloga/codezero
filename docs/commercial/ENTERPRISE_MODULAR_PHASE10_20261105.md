# Enterprise Modular · Fase 10 · Persistencia y concurrencia

Corte técnico: 2026-11-05. PR #589, sin fusión ni despliegue.

## Entregables añadidos
- `lib/enterprise-quote-persistence-server.ts`: adaptador **server-only** para registrar borradores y transiciones de cotización. Solo funciona si se cumplen simultáneamente `workspaceSandboxEnabled()`, `GARCILOGA_ENTERPRISE_QUOTE_WRITES=1` y `GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED=1`.
- `docs/commercial/sql/enterprise_modular_quotes_REVIEW_ONLY.sql`: tablas de encabezado y eventos; snapshots, idempotencia, RLS y prohibición de escritura directa para `anon` y `authenticated`.
- `docs/commercial/sql/enterprise_modular_quote_commit_REVIEW_ONLY.sql`: **propuesta** de función transaccional `enterprise_quote_commit`; bloqueo `FOR UPDATE`, CAS por revisión, replay idempotente, permisos del actor verificados también en DB y único salto atómico de encabezado + historial.
- `tests/enterprise-quote-persistence-guards.test.mjs`: pruebas estáticas de las garantías anteriores.
- Refuerzo de comparación de snapshots: precio coincidente no basta si cambiaron bundle, módulos, plan, cuota o propiedades contractuales.

## Diagnóstico read-only del entorno de QA
Proyecto `garciloga-qa`, consultado únicamente mediante `information_schema`, sin leer expedientes personales ni escribir SQL.

Confirmadas las tablas `organizations`, `organization_memberships` y `profiles`. No aparece `platform_internal_organizations` ni las nuevas tablas o la función de cotizaciones. Este desajuste impide realizar una prueba segura de la función de aprobación en QA actualmente. No asumir que QA y producción tienen el mismo esquema ni que todas las migraciones están aplicadas.

## Garantías diseñadas
1. Un administrador empresarial verificado puede crear, revisar y enviar su propia cotización; no puede aprobarla en nombre de Garciloga.
2. Solo el propietario real de Garciloga, verificado mediante contexto interno, puede aprobar o rechazar cotizaciones de clientes.
3. Todos los cambios precisan identidad, organización, identificador UUID de petición y número de revisión esperado.
4. Un mismo `request_key` no debe producir aprobaciones ni eventos duplicados.
5. Un cambio que no sea recotización conserva la solicitud y el importe previos; tras variar el paquete debe solicitarse nuevo consentimiento.
6. El histórico no acepta UPDATE/DELETE por los canales comerciales. No es inmutabilidad criptográfica.
7. Ninguna aprobación equivale a dinero recibido o licencia activada. Stripe y entitlements siguen separados.

## Validaciones obligatorias antes de poder activar la persistencia
- Reconciliar migraciones reales del proyecto de QA o preparar una base *desechable* con esquema equivalente.
- Aplicar el SQL ahí, confirmar tipos/FK/índices/permisos y ejecutar los dos flujos RPC.
- Probar dos transacciones concurrentes con misma revisión, reintentos idempotentes y accesos cruzados.
- Obtener reporte de `get_advisors` de seguridad y revisar fugas de información.
- Rehabilitar CI, ejecutar pruebas unitarias, typecheck y compilación.
- Validar rutas de lectura/creación/cambio con identidades reales; implementar interfaz de aprobación y logs auditables.
- Solo después considerar migración controlada y posterior Stripe Test con aprobación final de los precios.

**No hacer:** activar las dos banderas fuera de QA, ejecutar SQL de revisión en producción, habilitar checkout de cobro o migrar contratos heredados automáticamente.

## Estado honesto
Los archivos SQL son propuestas revisables en `docs/`, no migraciones aplicadas. El adaptador está dormido y no hay ruta HTTP para confirmar operaciones de persistencia. La fase prepara el contrato transaccional, pero el almacenamiento real y las pruebas sobre PostgreSQL permanecen pendientes.
