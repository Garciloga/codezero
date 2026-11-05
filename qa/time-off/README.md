# Garciloga Time Off — complemento de integración QA

> **Candidata técnica en borrador. NO es una migración ni despliegue a producción.**

Este directorio conserva las fuentes de Time Off **activas en el laboratorio aislado Supabase QA** al 5 de noviembre de 2026. Complementa el núcleo de [Time Off PR #584](https://github.com/Garciloga/codezero/pull/584), que sigue en borrador.

## Incluido

- Cinco funciones Edge: API de módulos, portal de empleado, aprobaciones/RR. HH., conciliación de asistencia y expediente privado.
- 35 RPC `public.qa_leave_*` exportadas como **instantáneas SQL**, ordenadas alfabéticamente y ubicadas fuera de `supabase/migrations`.
- Manifiesto de versiones y comprobaciones estáticas de presencia de controles.

## Qué se verificó en QA

- Reservas y devoluciones usando fixtures SQL `BEGIN/ROLLBACK`: 12 días iniciales, 2 reservados, 12 al cancelar.
- Restitución tras cancelar una ausencia aprobada antes de su inicio: 12 → 11 → 12 y turno `ON_LEAVE` → `SCHEDULED`.
- Jornadas divididas: la fecha laboral cuenta una sola vez aunque tenga varios turnos.
- Rechazo de operaciones con identidad ajena a la empresa. **No se certificó el flujo E2E autenticado.**
- La captura de certificados médicos está en cuarentena hasta un escaneo antimalware real. El módulo no ofrece nómina.

Estas verificaciones describen el **laboratorio independiente**, no la funcionalidad disponible en `garciloga.com`.

## PENDIENTE para integrar

1. Reconciliar los modelos, tablas, triggers, índices, permisos y migraciones del PR #584 con las 35 RPC. Las instantáneas NO están listas para ejecución como migraciones: el orden y las dependencias no están garantizados; faltan DDL de tablas y objetos privados.
2. Integrar autenticación de la aplicación de forma real: un token JWT de **Supabase producción no sirve automáticamente para Supabase QA**. No reenviar un JWT sin verificar el issuer, actor, tenant y rol. Nunca entregar `service_role` al navegador.
3. Decidir la arquitectura de despliegue de Edge Functions y rutas Next.js sin copiar enlaces del laboratorio como destinos comerciales.
4. Activar escaneo con ClamAV u otro motor verificado **antes** de validar o descargar archivos médicos; revisar retención/ARCO y eliminación legal.
5. Probar con roles y empresas distintas, confirmar balances reales y compilar/typecheck el código ensamblado. E2E pendientes **no son bloqueo automático** de publicación por política del propietario; reportar el estado sin inventar certificados.
6. Excluir completamente nómina: no reactivar API ni migraciones históricas relacionadas con transferencias de nómina.

Este snapshot no cambia ni fusiona el PR #584, no expone rutas nuevas en `app/api`, no ejecuta migraciones y no modifica producción.

## Aislamiento de Deno y conciliación del PR #584

Los archivos de funciones Edge conservados como `edge-functions/*/index.ts.snapshot` **no se incluyen en el glob TypeScript de Next.js**. Nunca renombrarlos a `index.ts` dentro del repositorio sin excluirlos de `tsconfig.json`. Para desplegar una función, copiar la fuente revisada a su proyecto Edge específico bajo un proceso separado.

La clasificación concreta de migraciones 900–927, 928–939 (nómina excluida), 940–951 y los bloqueos de compilación/rebase están en `CORE_RECONCILIATION_584.md`.
