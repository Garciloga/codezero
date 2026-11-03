# Talent 02 — entrega parcial, integración BLOCKED

Refs #441, #444, #455, #463. Fecha de ejecución: 2026-11-03.
No es un CRM operativo completo ni una certificación de los escenarios solicitados.

## Entregado

- `lib/talent/operations/domain.ts`: validación estricta de borrador y Vacancy Architect,
  alcance organización/cliente y política preliminar de autorización por versión.
- `service.ts`: creación/edición de borrador con CAS, postulación con candidato existente,
  alcance antes de movimiento y delegación al contrato compartido; publicación denegada.
- `server.ts`: adaptador de sesión Supabase, filtros explícitos organización/cliente y
  `requireTalent(..., 'talent.pipeline')`. No utiliza cliente admin para datos operativos.
- 12 pruebas locales de dominio/orquestación con repositorio sustituido y workflow independiente de Nara.
- Propuesta aditiva de entidades, permisos, guard SQL, CRM, workflow y contratos de consumo para 01/12.

El adaptador no está conectado a una ruta, página ni al CRM real. `parseArchitect` valida,
pero no persiste el brief. No hay aprobación ni publicación implementada en SQL. No hay
alta de cliente vinculada a CRM, auditoría/seguimiento operativos nuevos o UI ES/EN/PT/FR.
El servicio actual no certifica carreras entre cierre/postulación, revocación y mutation,
ni restricciones entre clientes para roles que hoy tienen acceso general por tenant.
No interpretar la presencia de funciones como una funcionalidad de producto terminada.

## Investigación ejecutada

Leídos épica #441, issue #444, PR #455 y descripción/informe de #463, más código del CRM
existente y servidores consumidores 03/04/05/09/11 fijados a SHA (ver CONTRACT-PROPOSAL).
Búsqueda de ramas Talent (dos páginas), PR Talent y búsqueda específica CRM+Talent;
búsquedas de commits `talent crm` y `Vacancy Architect`: sin entrega 02 recuperable.
No significa que no exista trabajo no indexado. El frente 07 sigue sin entrega identificada.
No se importaron otros frentes ni se reconstruyó el CRM.

El workspace inicial no contenía checkout. `git clone --filter=blob:none --no-checkout`
falló por conexión a proxy:8080. `curl` de documentación también falló por ese proxy.
La configuración declaraba red unrestricted/enforced, pero esa observación no acredita
conectividad del proceso. Se recuperaron fuentes necesarias por el conector GitHub y
se verificaron sus Git blob SHA antes de entregar. Es un directorio parcial, no un checkout íntegro.
Consultada documentación RLS actual mediante Supabase search_docs; changelog HTTP BLOCKED.
AGENTS.md exige guía Next instalada antes de escribir Next: no existe node_modules/Next;
no se escribieron componentes Next sin leer esa guía. Esto limita la UI, no requiere
aprobación del propietario para la investigación ni para el servicio puro ya ejecutado.

## Evidencia propia

| Ejecución | Resultado | Alcance |
| --- | --- | --- |
| `node --experimental-strip-types tests/talent-operations.test.mjs` | PASS, 12/12 | Dominio y servicio con dobles de repositorio/authz/RPC. NO SQL ni navegador. |
| `node --experimental-strip-types tests/talent-core-contract.test.mjs` | PASS, 9/9 | Contrato estático TS/SQL sobre fuentes recuperadas. NO migración ejecutada. |
| `node --experimental-strip-types --check lib/talent/operations/server.ts` | PASS | Sintaxis; NO typecheck de SDK ni ejecución del adaptador real. |
| Checkout completo, npm ci, typecheck/build | BLOCKED | Proxy inaccesible, sin checkout/dependencias completos. |
| SQL/RLS real, carreras concurrentes, Supabase QA | BLOCKED | Propuesta no adoptada; no hay entorno/actores QA configurados para esta entrega. |
| E2E autenticadas, móvil/teclado/a11y, cuatro idiomas | BLOCKED | UI y flujo completo aún no implementados. No atribuirlo solo a Nara. |
| Workflow remoto | BLOCKED / sin ejecución verificada | No se presume PASS remoto. |

Los 12 PASS no demuestran aislamiento RLS ni publicación autorizada. La denegación
unitaria de publicación no protege por sí misma la tabla base. Ver bloqueo P0 en propuesta.

## Capacidades y E2E para frente 12

El registro `capabilities.json` conserva todos los escenarios de aceptación como BLOCKED,
con criterios y dependencias. Umbral: cada escenario aplicable ejecutado en baseline QA
real, cero fallos críticos, evidencia de comando/actor/scope/SHA y artefacto sin secretos.
PGlite con stub puede complementar, no reemplazar, autenticación y RLS del baseline real.
Usar ejecución independiente de Nara; Nara ausente no puede convertirse en PASS implícito.

## Plan de cierre

1. Recuperar checkout/dependencias y guía Next; validar foundation con baseline QA real.
2. 01/12 revisa propuesta CRM/scope de cliente/publicación, integra migración+rollback,
   contrato versionado y pruebas SQL, sin activar flags ni tocar producción.
3. Completar transacciones y conectar adaptador a API con sesión, límites de payload,
   CSRF/origen, rate limit y errores estables; implementar UI usando navegación/localización existentes.
4. Integrar proyección de publicación de 04 y vínculos autorizados de 03/11; comprobar
   que 05/07/09 consumen los mismos IDs y alcance, sin duplicación ni exportaciones de PII.
5. Ejecutar matriz adjunta, typecheck/build, SQL real y navegador; revisar evidencia por SHA
   antes de certificar o habilitar el frente. Esta entrega permanece BLOCKED.

## Riesgos y reversión

P0: publicación directa permitida por fundación; CRM sin RLS de lectura ordinaria;
roles recruiter/owner sin límite por cliente; SQL aditivo aún sin implementar/adoptar.
P1: adaptador real sin typecheck/build; autorización de alta/postulación no atómica con
revocación/cierre en esta versión; falta UI, auditoría y proyecciones.

Reversión de esta entrega: abandonar rama o revertir exclusivamente sus archivos aditivos;
mantener flags globales/organización OFF. No hay esquema ni datos que revertir porque no
se ejecutó SQL. No ejecutar foundation.down: elimina datos de todos los frentes Talent.
La futura migración exige rollback de extensión probado en QA y preservación del baseline.

Sin merge a main, despliegue, migración remota, Stripe, cobros, permisos otorgados o flags activados.
