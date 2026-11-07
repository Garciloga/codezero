# Nara Sales Autopilot - Fase 1: núcleo arquitectónico

## Estado verificable

Primer bloque implementado: modelo de prospectos, máquina de estados, contratos TypeScript de origen externo y Harkat, evaluador puro de autorización de contacto y diagnóstico privado de solo lectura. No es un agente de prospección operativo.

No se han activado envíos, anuncios, compras, cron, escrituras de base de datos, integraciones Apollo, ni cambios en el ejecutor de Nara Marketing.

## Separación de módulos

- Nara Marketing mantiene su ejecutor editorial actual; este bloque no lo reemplaza ni escribe en Buffer o Metricool.
- Nara Sales gestionará la prospección B2B y admitirá fuentes autorizadas de Apollo, formularios Garciloga y captación manual.
- Harkat sigue siendo el CRM de registro. HarkatSalesPort es únicamente una interfaz; ningún adaptador persistente está conectado en esta fase.
- Las conexiones de Apollo/ChatGPT no conceden automáticamente credenciales ni acceso al backend Garciloga.

## Flujo comercial definido

discovered -> qualified -> outreach_ready -> contacted -> replied -> demo_requested -> proposal -> won

Una oportunidad no terminal puede terminar en lost o do_not_contact. Los terminales no se reabren automáticamente. La deduplicación inicial usa workspace, origen y referencia externa; todavía falta la deduplicación transaccional real en Harkat.

## Invariantes

1. La política inicial deshabilita todo contacto y fija presupuesto publicitario en 0 MXN.
2. Las verificaciones exigen delegación expresa del propietario, permiso de contacto verificado, ausencia de supresión o duplicado, horario válido, cuota disponible, separación por workspace y emisor configurado.
3. Aunque una simulación devuelva ELIGIBLE, no se envía ningún mensaje: esta fase no incluye remitente.
4. El endpoint GET /api/admin/nara-sales es solo lectura y solo propietario. Permanece oculto si GARCILOGA_NARA_SALES_READONLY_ENABLED no vale 1. Activar esta variable jamás habilita envío.
5. Ninguna credencial de terceros, gasto, migración, escritura CRM o publicación queda habilitada.

## Próximo bloque

Implementar el inventario comercial de Harkat, la reconciliación de clientes y prospectos y la futura adaptación de Apollo con cuota/permiso verificables. Antes de contactos reales, diseñar persistencia idempotente, RLS y auditoría, supresiones, cumplimiento de privacidad y gestión de respuestas.

## Validación

Prueba local sin dependencias nuevas:
node --experimental-strip-types --test tests/nara-sales-architecture.test.mjs

Resultado en entorno aislado: 6/6 casos OK. Verificación TypeScript estricta de los dos archivos de dominio: OK.

Pendiente: compilación Next.js completa, pruebas autenticadas con Supabase, revisión del PR y validaciones E2E. Ninguna E2E bloquea por sí sola la integración, pero no debe afirmarse que la operación comercial real esté certificada.
