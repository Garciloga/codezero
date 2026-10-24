# Garciloga · Frente 5 · checkpoint aislado · 2026-10-16

**Ámbito:** soporte y Customer Operations. **Estado:** avance de desarrollo, no liberable. Rama exclusiva: `workstream/support-operations`.

## Punto de partida verificado
- Rama ya existente, previamente adelantada seis commits sobre `main`; HEAD previo: `1a239e08a65cbbf91db009a979c8bb9abd734492`.
- Integración existente de PR #75 (mesa avanzada, ciclo, SLA y auditoría) y #91 (módulo afectado y evidencia privada), sin editar PR originales; véase `GARCILOGA_W5_SUPPORT_INTEGRATION_QA_20261015.md`.
- El checkpoint previo registra 39 verificaciones específicas de soporte en su batería final, `npm test` 442/442, TypeScript y build locales, con las limitaciones allí detalladas. Estos resultados **no se atribuyen** a los commits nuevos.

## Trabajo nuevo conservado en esta rama
1. `lib/support-operations-report.mjs` y `.d.mts`: funciones puras para recuentos por estado, prioridad y módulo; carga activa y sin asignar; tiempos medios de primera respuesta y resolución; atrasos activos e históricos.
2. El mismo contrato calcula candidatos deterministas de escalamiento por primera respuesta vencida, resolución vencida, urgencia sin asignar y plazos próximos. Cada candidato posee `dedupeKey`, sin identidad del cliente ni datos personales. **No envía notificaciones ni muta tickets.**
3. `app/admin/support/reports/page.tsx`: panel exclusivamente interno, protegido por sesión, `requireAdmin`, `CODEZERO_ENVIRONMENT=sandbox` y `GARCILOGA_SUPPORT_OPERATOR_DESK=1`; lectura acotada a los 500 tickets más recientes; detalle de alcance y ausencia de cambios transaccionales.
4. En `app/admin/support/page.tsx` (dominio propio) se agregó navegación al panel. No se modificaron configuraciones globales ni archivos de CRM, identidad, RRHH o cobros.
5. `tests/support-operations-report.test.mjs`: ocho pruebas Node nativas sobre cálculo, límites de plazo, alertas, exclusiones de datos inválidos, alcance, estado, aislamiento lógico y guardas estáticas de ruta.

**Commits de implementación:** `d7f89490ef46aea2b14e02eba29d6ed7346484f0`, `4d1ea64f86b167c7e42df200cb0e8f6b8f021ec8`, `863c07357b9e681f911b02f4db6b581668c52bd7`, `5b1b4d4963a056c2c7fa0b3b5acd10b9b892eea4`, `00d31f8a55d5085e965db0aad91c2d4881c7eb52`.

## Pruebas de ESTE ciclo
- `node --test tests/support-operations-report.test.mjs` sobre copia local idéntica a los 4 blobs nuevos: **8/8 PASS** (Node 22.16.0). La identidad se comparó mediante `git hash-object` con los SHA de blob de GitHub.
- Validación de lectura posterior en GitHub: cuatro blobs presentes, navegación presente en rama. No hay estados CI reportados para el último commit al momento de consulta.
- **No ejecutados en este ciclo:** `npm ci`, `npm test` global, `npm run typecheck`, `npm run build`, HTTP real, pruebas con sesión autenticada, navegadores, Supabase remoto, concurrencia multiconexión.

## Restricciones activas y siguiente bloque
- SLA del borrador #75 = horas naturales y objetivo **interno**, no contrato garantizado al cliente. No declarar alertas automáticas implementadas mientras no exista adaptador de notificación persistente, autorizado, idempotente y probado.
- El reporte usa autorizaciones globales de personal (`owner/admin`). No ofrecerlo como reporte delegado por empresa: contrato de identidad y aislamiento organizacional requiere integración y pruebas con el frente de acceso.
- Siguen pendientes recolector durable para posibles evidencias huérfanas, idempotencia de respuestas/notas, notificaciones reales, adjuntos distintos de imagen, pruebas E2E y certificación sobre SHA integrada.
- La siguiente instrucción «Continúa» deberá retomar estos pendientes **solo en Soporte**. Conservar rama exclusiva; no tocar PR #75, #91, #76, `main`, producción, Supabase QA compartido, ni lanzar despliegues.
