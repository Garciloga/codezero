# Garciloga — Frente 5 — Checkpoint de alertas y reportes (2026-10-16)

**Rama exclusiva:** `workstream/support-operations`. No merge, deploy, cambios a los PR #75/#91/#76, producción ni Supabase QA compartido.

## Base conservada
Inicio de este ciclo: `9e07e6cd1669994c8f0d12826da0963ec62fcd67`. Se mantiene el contrato de tickets y la idempotencia de respuestas del ciclo previo. PR #75/#91 permanecen en sus ramas originales. Este ciclo no instala el SQL DRAFT anterior.

## Implementaciones de este ciclo
1. `lib/support-alert-dispatch.mjs` y `.d.mts`: contrato de **eventos candidatos** para el futuro adaptador de comunicaciones. Acepta los resultados del productor de SLA `buildSupportEscalations`; valida tickets, tipos de evento, marcas de tiempo y claves estables; agrupa duplicados, admite un inventario de claves persistidas, limita los lotes a 100 y calcula backoff acotado (hasta 5 intentos). No resuelve destinatarios, no almacena eventos ni envía comunicaciones. La deduplicación persistente **NO está implementada**.
2. `app/admin/support/reports/page.tsx`: vista previa informativa del contrato de alertas, sin efectos externos; no mostrar como avisos enviados. Agregado enlace de descarga.
3. `lib/support-report-csv.mjs` y `.d.mts`: reporte CSV tabular acotado a 500 registros, con tiempos de primera respuesta y resolución, sin campos de identidad o conversación. Neutraliza prefijos de fórmulas Excel, controles, saltos de línea, comillas y delimitadores.
4. `app/admin/support/reports/export/route.ts`: ruta GET solo para sandbox y mesa de operadores habilitada, autenticación real del endpoint mediante `auth.getUser`, `requireAdmin`, lectura únicamente de columnas del dominio de soporte, `no-store`, `nosniff` y descarga privada. Señala si la muestra histórica es parcial.
5. Se corrigió `lib/support-alert-dispatch.d.mts` para aceptar `priority:string` del productor de SLA existente y mantener validación estricta en runtime.

## Evidencia verificada de ESTE ciclo
- `node --test tests/support-action-idempotency.test.mjs tests/support-alert-dispatch.test.mjs tests/support-report-csv.test.mjs`: **23/23 PASS**, 0 fallidas; 8 pruebas heredadas repetidas + 15 nuevas (8 alertas, 7 CSV) en Node 22.16.0.
- SHA Git blob de los nuevos `.mjs` y tests corroborado contra `git hash-object` local. `lib/support-alert-dispatch.mjs` = `c9a849c7fc978d8d13b5c1ce9e153a1d4d227776`; test = `e59558296da1fcafdc073ca2300b6b3a8a68bcb2`; CSV = `ba6bc1e4a269326d6b844a26944f481c6717aee1`; test CSV = `faa5fa94f2e06c0613e696e12cd554d6c4be1a02`.
- Inspección remota de la ruta y panel: **8/8 invariantes estáticos**, incluyendo bandera, autorización, columnas no PII, lectura acotada, no escrituras, cabeceras y enlaces.
- `tsc --noEmit --strict --module nodenext --moduleResolution nodenext --target ES2022 --skipLibCheck contracts-check.mts`: PASS sobre contrato aislado de consumidor `buildSupportEscalations → planSupportAlerts`. **NO equivale a `npm run typecheck` del repositorio completo**.
- GitHub Actions para esta rama: **0 ejecuciones** visibles. No se realizó instalación limpia, `npm test` completo, build Next, pruebas HTTP autenticadas ni QA de navegadores o datos remotos.

## Pendiente no certificado
1. Ejecutar en worktree real `npm ci`, suites global y PostgreSQL/PGlite de idempotencia y RLS, `npm run typecheck`, `npm run build`, E2E autenticado y accesibilidad.
2. Reconciliación durable de evidencia privada; revocación de sesiones; concurrencia real multiconexión.
3. Cola persistente autorizada y adaptador de notificaciones (contrato con Frente 8), reintentos reales, deduplicación entre procesos, entrega y auditoría; no emitir avisos antes de esas garantías.
4. Contratos de aislamiento organizacional y permisos de personal conciliados con Frente 1.
5. Reporte CSV completo (actualmente 500 tickets más recientes), informes agregados y cobertura de flujos restantes.

Continuación: mantener exclusivamente Soporte y su rama. No declarar el Frente 5 terminado ni certificar producción.
