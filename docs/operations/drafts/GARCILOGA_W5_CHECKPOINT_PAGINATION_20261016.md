# Garciloga · Frente 5 · checkpoint de paginación del journal · 2026-10-16

**Rama exclusiva:** `workstream/support-operations`.
**Punto de partida confirmado:** `4afca9c0860e517e0f1d03b0ae8d6479e20ff36c`.
**Estado:** avance implementado y probado localmente, NO liberable comercialmente. Sin merge ni despliegue.

## Problema corregido
El diagnóstico de evidencias anterior leía solamente los primeros 100 registros. Si el journal crece, el operador no puede revisar manualmente los registros posteriores. Además, un límite del servidor puede truncar una consulta sin que el código lo advierta.

## Cambios versionados exclusivamente en Soporte
1. `lib/support-evidence-pagination.mjs` y `.d.mts`: cursores validados `<snapshot>.<last_scan_id>`; orden por clave numérica `scan_id`, máximo 100 registros y una fila de anticipación. Valida filas estrictamente crecientes, rechaza números inseguros, posiciones imposibles y cursores malformados. Contrato inmutable.
2. `docs/operations/drafts/garciloga-support-evidence-pagination.DRAFT.sql`: **solo borrador** para agregar `scan_id` a la tabla privada de Soporte, respaldado por una secuencia exclusiva, inicialización y actualización de filas previas, índice único y permiso de secuencia **solo** para `service_role`. Conserva SHA256, propietario, ruta y referencias originales; no incluye borrados. La incorporación de la columna requiere bloqueo exclusivo; coordinar con el propietario del release si alguna vez se autoriza una migración.
3. `app/api/admin/support/evidence-review/pages/route.ts`: nueva GET de revisión paginada con autenticación, `requireAdmin`, límite 30 solicitudes/h, `CODEZERO_ENVIRONMENT=sandbox`, `GARCILOGA_SUPPORT_OPERATOR_DESK=1`, `GARCILOGA_SUPPORT_EVIDENCE_JOURNAL=1` y **nueva bandera OFF por defecto** `GARCILOGA_SUPPORT_EVIDENCE_PAGES=1`. Toma el máximo `scan_id` como punto de referencia, lee páginas de 101 para devolver 100, usa conteo exacto para rechazar truncamientos silenciosos y valida también el conteo de referencias de tickets. No consulta Storage ni devuelve rutas, actores o hashes. Devuelve totales, cursor y `deletionEnabled:false`.
4. `app/admin/support/reports/page.tsx`: acceso administrativo al endpoint condicionado a banderas sandbox.
5. Se ajustó `lib/support-evidence-journal.d.mts` a argumentos `readonly`, congruente con la función pura que no muta entradas y con los lotes inmutables del paginador.
6. Tests persistidos en `tests/support-evidence-pagination.test.mjs`, `tests/support-evidence-pages-route.test.mjs` y `tests/support-evidence-pagination-contracts.test.mjs`.

## Pruebas realmente ejecutadas en este ciclo
- `node --test tests/support-evidence-pagination.test.mjs tests/support-evidence-pages-route.test.mjs tests/support-evidence-pagination-contracts.test.mjs`: **23/23 PASS**, Node 22.16.0, 0 fallos, en copia local aislada. Incluye 225 registros sintéticos recorridos en tres páginas, paginación con registros nuevos concurrentes, permisos y límites simulados, inyección de cursores, lectura truncada de filas y de referencias, chequeos estáticos del SQL y prohibición de escrituras.
- `tsc --noEmit --strict --module nodenext --moduleResolution nodenext --target ES2022 --skipLibCheck contracts-check.mts`: PASS sobre importación y consumo aislados de los contratos paginación→revisión. No equivale a typecheck global del repositorio.
- Identidad de los cuatro archivos clave con GitHub confirmada por `git hash-object`:
  - paginador `078a9df0125afec74803d526a9cf27972f80a827`;
  - ruta paginada final `61709b6e974e94a41a47946203ea13d645b0388b`;
  - pruebas de ruta final `b9cd71f62ae4cb064eda7b04f332669b46477b46`;
  - SQL DRAFT `d15227b0c2cfb464b674c7c30b55a908f6671038`.
- Se verificaron blobs de tests y tipos adicionales. No se alteraron pruebas ni módulos de otros frentes.

## Puertas restantes y límites
- **NO se ejecutó el SQL DRAFT** en PostgreSQL o Supabase remoto. Antes de activarlo se requieren pruebas reales de backfill, RLS, permisos de secuencia, concurrencia y evaluación del bloqueo en una base desechable.
- **NO se ejecutaron** `npm ci`, `npm test` completo, `npm run typecheck`/build Next completo, navegadores, E2E autenticado o CI en este HEAD.
- La secuencia de `scan_id` no equivale a orden de commit: una transacción tardía podría generar una fila con ID inferior a la última página. La revisión operativa debe reiniciarse periódicamente desde el inicio. No presentar un escaneo como cobertura histórica exhaustiva ni como autorización para eliminación.
- El endpoint procesa **solo registros posteriores a la activación del journal** y responde agregados; `nextCursor` permite consultas posteriores con `?cursor=<token>`. No envía mensajes, no borra archivos, no comprueba contenido de imágenes ni modifica tickets.
- En ausencia del esquema o bandera, la ruta no se habilita.

## Continuación («Continúa»)
Priorizar prueba PostgreSQL local real de los dos borradores SQL, pruebas HTTP auténticas, compatibilidad de Next16 con documentación instalada, cargas y concurrencia; después estado durable de reconciliación con auditoría y aprobación manual antes de siquiera considerar limpieza. Mantener aislados CRM, Identidad, RRHH, Stripe y demás nueve frentes, PR #75/#91/#76, `main`, producción y QA compartido. **NO declarar terminado el Frente 5.**
