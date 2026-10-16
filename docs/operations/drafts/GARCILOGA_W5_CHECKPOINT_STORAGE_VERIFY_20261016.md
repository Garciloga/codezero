# Garciloga · Frente 5 · checkpoint de verificación de Storage · 2026-10-16

**Rama exclusiva:** `workstream/support-operations`. **Punto de partida:** `69fdf75c1e030b14d98368a1d1150031ad09d22c`. **HEAD antes de este checkpoint:** `ee069f1e1cff8b7bfb57076230668421455800c4`.

## Avance real versionado
1. `lib/support-evidence-storage-inspection.mjs` y `.d.mts`: inspección pura, serial y de **solo metadatos**, con máximo diez rutas `owner_uuid/evidence_uuid.webp` por solicitud. Distingue metadatos compatibles con WebP privado, metadatos incompatibles y resultados **no verificados**. Un 404, fallo de red, sesión caducada o respuesta ambigua siempre es «no verificado», nunca permiso de eliminación. Sin rutas ni mensajes del proveedor en el resultado.
2. `app/api/admin/support/evidence-review/verify/route.ts`: GET aislado tras CUATRO puertas: `CODEZERO_ENVIRONMENT=sandbox`, `GARCILOGA_SUPPORT_OPERATOR_DESK=1`, `GARCILOGA_SUPPORT_EVIDENCE_JOURNAL=1`, `GARCILOGA_SUPPORT_EVIDENCE_VERIFY=1`. Requiere sesión real, `requireAdmin`, rate limit de 3/h por operador; hasta 100 journal entries, referencias de tickets, como máximo 10 lecturas `storage.from('support-ticket-evidence').info(path)`. Responde únicamente con conteos, indicación de muestra parcial y `deletionEnabled:false`. No descarga ni borra nada.
3. `app/api/admin/support/evidence-review/route.ts`: ahora recupera **el conteo exacto** de referencias de tickets y no clasifica nada cuando la consulta retorna menos filas que ese conteo, bloqueando falsos positivos por paginación silenciosa de PostgREST.
4. `app/admin/support/reports/page.tsx`: enlace de diagnóstico de metadatos visible únicamente con flags de sandbox/journal/verificación.
5. Pruebas persistidas: `tests/support-evidence-storage-inspection.test.mjs`, `tests/support-evidence-verify-route.test.mjs`, `tests/support-evidence-storage-contracts.test.mjs`. Las pruebas de ruta usan mocks; no implican conexión real con Supabase.

## Pruebas ejecutadas en ESTE ciclo
- `node --test tests/support-evidence-storage-inspection.test.mjs tests/support-evidence-verify-route.test.mjs` en checkout local aislado con Node 22.16.0: **17/17 PASS**, 0 fallos (9 unitarias y 8 de la ruta). Los tests de la ruta transpilan el archivo TypeScript real y simulan Supabase/Auth/Storage; no realizan conexiones externas.
- SHA local `git hash-object` comprobado idéntico al blob remoto: `lib/support-evidence-storage-inspection.mjs` = `9f5b188e423a30d611fa9c6c1f8544cd4a1240d4`; `tests/support-evidence-storage-inspection.test.mjs` = `3ed72bd8c2d2b7fe6a9ed739b45207c11e866d7b`; `app/api/admin/support/evidence-review/verify/route.ts` = `fd90e6935643f2c111bb31c70444b67d45211a19`; `tests/support-evidence-verify-route.test.mjs` = `132d756d5073beb2fab66959d12d4682d83edc00`.
- `tsc --noEmit --strict --module nodenext --moduleResolution nodenext --target ES2022 --skipLibCheck contract-check.mts`: **PASS** sobre una importación/consumo aislado del contrato `.d.mts` (blob `9e7a0f0edf7dd21428306dd784cb30b48bf4ae2a`). No equivale a `npm run typecheck` global.
- **7/7 verificaciones estáticas remotas** de flags, autenticación, lectura completa, ausencia de borrados, salida permitida y enlace.
- Documentación pública consultada para `supabase.storage.from(bucket).info(path)` (método de metadatos en storage-js). El proyecto fija storage-js 2.117.2 mediante lockfile.

## Límites y bloqueos
- La inspección determina presencia de metadatos en el instante de lectura, **no prueba** que el cuerpo del archivo sea genuino, que coincida con el SHA del journal ni que el objeto siga allí después de la llamada. Cambios concurrentes son posibles; ninguna clase autoriza limpieza.
- El reporte inspecciona solamente una muestra de los primeros 100 registros de journal y a lo sumo 10 candidatos antiguos sin referencia. No incluye evidencias históricas sin journal ni es auditoría exhaustiva.
- Aún NO ejecutados: npm ci, npm test global, npm run typecheck/build, PostgreSQL/PGlite, tests contra sesión Supabase remota, navegador, pruebas multiconexión ni CI para este HEAD.
- La bandera nueva permanece OFF de forma predeterminada. No se hizo deploy, merge, actualización SQL en QA/producción, ni envío de comunicaciones.

## Siguiente continuación («Continúa»)
Priorizar E2E de rutas con permisos y base de datos aislados, revisión de carga masiva/paginación, estado durable de reconciliación y doble autorización antes de una futura limpieza, si se aprueba. No tocar `main`, PR #75/#91/#76 ni otros nueve frentes; respetar contratos de identidad (Frente 1) y comunicaciones (Frente 8). No declarar soporte terminado.
