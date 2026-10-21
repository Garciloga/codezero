# Garciloga · handoff

## Sprint DAT-01 · 15 octubre 2026
Rama `gpt-work/data-contract-parity-20261015`, base main `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`. Código de producto intacto. HANDOFF no existía en main; se crea para este bloque. PR #94 y #95 siguen separados y Draft.

## Entregables terminados del bloque
1. Hecho · Capturar diccionario QA real: columnas, tipos, nulabilidad, FK, RLS, políticas, grants y firmas RPC, sin leer filas de clientes.
2. Hecho · Extraer mediante AST referencias de aplicación a tablas, columnas y argumentos RPC; cotejarlas con QA.
3. Hecho · Entregar CLI reproducible con pruebas negativas que rechace snapshots inválidos, diferencias y cobertura incompleta.

## Decisión tomada
- El inventario local previo declara uso local: no ampliar su autoridad. Reutilizar su inventario SQL como fuente auxiliar y añadir reconciliación offline del catálogo remoto capturado mediante consulta de metadatos de solo lectura.
- Limitar la consulta remota a garciloga-qa (`lfbviwinvgcydgcpfezp`). No leer filas de Auth/clientes, nombres de personas, emails, documentos, contraseñas, tokens ni objetos Storage.
- Analizar app/lib con TypeScript AST. Las referencias dinámicas y joins sin resolver se declaran sin cobertura; nunca se omiten para inventar compatibilidad.
- La presencia estructural y los grants no certifican permisos efectivos RLS, E2E, idempotencia o autorización productiva. No crear tablas paralelas ni aplicar migraciones.
- Es herramienta interna sin cambios UI: QA visual/móvil del producto no aplica al diff de este bloque. Esto no acredita pruebas móviles de módulos o PR anteriores.

- Desactivar autodeploy solo de esta rama interna para evitar una publicación de producto innecesaria.

## Estado
Código y evidencia terminados en [PR #96](https://github.com/Garciloga/codezero/pull/96) (Draft), commit de implementación `56b19526b2b2f50aa4c6c99b27602b9b292bff5c`. `npm test` 416/416 (22 del bloque), lint TypeScript y build PASS. CLI real exit 1 esperado: 50 relaciones y 17 columnas ausentes, 76 llamadas a 66 RPC distintas ausentes, 2 llamadas con argumentos incompatibles, 21 referencias sin resolver. Catálogo: 76 relaciones/82 FK/23 funciones. Ver [informe y límites](docs/operations/data-contract-parity.md).

DAT-01 permanece En curso: no se cerraron sus cuatro puertas completas (permisos efectivos/PII/responsables/retención, migraciones, errores/idempotencia y flujos). CI remota falla antes de ejecutar pasos: [CI 38809280219](https://github.com/Garciloga/codezero/actions/runs/38809280219) y [Security 38809280084](https://github.com/Garciloga/codezero/actions/runs/38809280084), jobs de 2–3 segundos con steps vacíos. Causa no determinada, sin reintentos. No hay certificación CI, Security, E2E/móvil. Los tres entregables internos sí están terminados y probados.

Reutilizado inventario auxiliar de PR #69; corregido falso public.if al analizar IF NOT EXISTS en schemas privados con prueba de regresión. La configuración Vercel desactiva únicamente el autodeploy de esta rama. No hay cambios app/lib ni acciones sobre claude/*.

Hallazgo para siguiente sprint: diplomas usa p_level integer en código/migración local, QA expone p_level_id bigint. Resolver semántica, no renombrar argumento a ciegas.

Garciloga HQ actualizado y verificado: [DAT-01](https://www.notion.so/3fa52732bf948139a6e2f865206dd964) En curso; tres entregables del bloque marcados hechos y 0/4 puertas amplias certificadas. 16 archivos del commit de implementación verificados contra blobs remotos; app/lib sin cambios.

## Siguientes 3 pendientes
1. Conciliar diplomas y los vacíos de contratos G4/G5 en una migración QA revisable y probar rollback; resolver primero impedimento de CI sin pasos.
2. Auth/SMTP y RLS real de dos organizaciones con cuentas de prueba.
3. Finanzas/CFDI y Stripe Test conforme alcance aprobado.

## Lanzamiento
0/17 E2E comerciales según corte documentado. No estimar avance global con el conteo de tablas o tests.
