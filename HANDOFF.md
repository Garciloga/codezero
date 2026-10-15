# Garciloga · handoff

## Sprint diplomas · 15 octubre 2026
Rama `gpt-work/diploma-contract-20261015`, base main `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`. Entrega: [PR #97](https://github.com/Garciloga/codezero/pull/97) (Draft), implementación `69ff47d593b4c0a86c56e642b050867d7626f7e3`. No depende de integrar PR #96; utiliza su hallazgo verificado nuevamente con metadatos de QA.

## Entregables del bloque
1. Hecho en código y QA local · Resolver número de bloque a ID interno único para la firma real QA, preservando el contrato legacy productivo.
2. Hecho en código y QA local · Unificar emisión manual/automática, validar respuesta y bloquear ambigüedad/fallback, sin convertir errores en éxito.
3. Hecho en QA local · Ejecutar la función capturada de QA en PostgreSQL aislado: elegibilidad, permisos RPC, idempotencia, rollback y SDK por HTTP sintético.

## Decisión tomada
- No renombrar p_level a p_level_id sin resolver el ID: en las pruebas bloque 1 tiene ID 1001. QA confirma que son conceptos distintos.
- Usar contrato por ID solo en el QA verificado; conservar firma legacy fuera de ese proyecto. Override de pruebas v2 solo en sandbox local explícito.
- Rechazar bloques ambiguos entre cursos; nunca escoger el primer resultado ni probar otra firma tras un error.
- Conservar la RPC remota sin cambios. Solo lectura de definición/metadatos; ejecutar escrituras y rollback exclusivamente en PGlite sintético.
- Conservar UI y diseño. No certificar móvil físico: el diff es de servidor y el formulario se verifica con Request/Response.
- Desactivar autodeploy solo de esta rama. No tocar claude/*, precios ni producción.

## Verificación y límites
429/429 pruebas (35 del bloque), lint TypeScript y build PASS. Ver [informe](docs/operations/diploma-contract.md) y [evidencia](docs/operations/evidence/diploma-contract-20261015/). Sin certificación cloud, RLS multiempresa, concurrencia multiconexión, dispositivo físico ni E2E comercial. [CI 38811100178](https://github.com/Garciloga/codezero/actions/runs/38811100178) y [Security 38811100159](https://github.com/Garciloga/codezero/actions/runs/38811100159) fallaron en 3 segundos con steps=[]: no ejecutaron build/navegadores/security. Causa no determinada; sin reintentos. PR Draft hasta resolver checks e integración.

Garciloga HQ actualizado y verificado: [DAT-01](https://www.notion.so/3fa52732bf948139a6e2f865206dd964) conserva estado En curso, historial PR #96 y tres entregables nuevos marcados hechos con alcance local. 16 archivos del commit de implementación verificados contra blobs remotos.

## Estado previo conservado
PR #96: diccionario/conciliador offline, catálogo real QA y 416/416 pruebas en su rama. Hallazgo base: 50 relaciones/17 columnas ausentes, 76 llamadas a 66 RPC ausentes, 2 incompatibilidades de argumentos y 21 referencias sin resolver, incluyendo código desactivado. Este bloque resuelve las dos llamadas de diplomas mediante un emisor común; no recertifica todo el inventario. DAT-01 permanece En curso (0/4 puertas completas).

## Siguientes 3 pendientes
1. Resolver CI remota y ejecutar este flujo en Supabase QA/GoTrue/PostgREST y dispositivo, conservando evidencia por SHA.
2. Conciliar G4/G5 restante, navegación por curso y permisos efectivos entre dos organizaciones de prueba.
3. Completar alcance de Finanzas/CFDI y Stripe Test aprobado antes de lanzamiento.

## Lanzamiento
Corte de certificación comercial: 0/17 E2E. No deducir porcentaje global de desarrollo de tablas o unit tests.
