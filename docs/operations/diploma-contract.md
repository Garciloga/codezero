# Diplomas · contrato por número e ID

Entrega: [PR #97](https://github.com/Garciloga/codezero/pull/97), implementación `69ff47d593b4c0a86c56e642b050867d7626f7e3`.

## Problema y corrección

QA expone `issue_workspace_diploma(p_user uuid, p_level_id bigint)` y guarda diplomas por `(user_id, level_id)`. La aplicación enviaba `p_level`, el número de bloque 1–15 usado por el contrato anterior. Sustituir solo el nombre habría podido emitir el nivel equivocado cuando ID y número difieren.

`lib/workspace-diploma-issuer.ts` resuelve el bloque publicado a un único ID en QA y envía `p_level_id` con sus dígitos exactos. Dos candidatos, ausencia, tipos inválidos o lectura fallida impiden emitir; no se elige un curso arbitrariamente. El contrato legacy productivo mantiene `p_level`, sin consultar el catálogo de QA. Emisión manual y automática usan el mismo emisor.

Una respuesta RPC sin error ya no basta: se exige exactamente una fila con UUID válido, usuario y bloque coincidentes; en QA también debe coincidir level_id. Errores de red, credenciales, RPC, firmas o resultados incoherentes producen estado genérico no exitoso, sin detalles privados. No hay reintento automático ni fallback a una firma distinta.

La ruta manual conserva controles de entorno, origen, sesión y límite de bytes; exige un único número de bloque canónico. Ignora user_id y p_level_id enviados en el formulario y utiliza al alumno autenticado. Responde 303 al diploma o `?saved=failed`. La emisión opcional tras guardar un ejercicio/examen/proyecto no propaga el fallo al flujo que ya guardó la evaluación.

## Selección de contrato

| Entorno verificado por workspaceEnabled | Contrato |
|---|---|
| garciloga-qa, ref lfbviwinvgcydgcpfezp | level-id-v2; número → ID publicado único |
| Producción actual | level-number-v1; comportamiento de firma anterior |
| Otro sandbox autorizado | level-number-v1; comportamiento previo |
| Sandbox local explícito | legacy por defecto; CODEZERO_DIPLOMA_RPC_CONTRACT puede seleccionar level-id-v2 para pruebas |
| Entorno incoherente o desactivado | No se crea cliente administrador |

La selección de QA se basa en el proyecto verificado y la firma observada, no en reintentar errores. El override local no puede modificar el contrato de QA ni producción. Si se migra un entorno, actualizar y probar este contrato explícitamente; no inferirlo de un error de red. La rama desactiva únicamente su autodeploy en vercel.json.

## Evidencia

- Base: main `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`.
- [Captura de función y metadatos QA](../../tests/fixtures/diploma-qa-contract.json): `pg_get_functiondef`/pg_catalog de solo lectura, capturada el 15/oct/2026 a las 21:28 UTC. No se leyeron filas de clientes ni se ejecutó la RPC en cloud.
- Se ejecuta esa definición exacta en PGlite sobre tablas mínimas y datos sintéticos. Roles y grants de la fixture reproducen la frontera de ejecución observada; no reproducen todo el esquema/RLS cloud.
- `npm test`: 429/429. 35 resultados del bloque: 11 emisor, 5 ruta y 19 PostgreSQL/HTTP (incluidos 17 subcasos).
- `npm run lint`: PASS; el script ejecuta TypeScript `tsc --noEmit`, sin ESLint configurado.
- `npm run build`: PASS, Next 16.3.8.
- [Logs y hashes](evidence/diploma-contract-20261015/).

Pruebas: ID 1001 distinto de número 1, bigint exacto, selección de entorno, ambigüedad, errores de consulta/SDK/RPC, origen externo, falta de sesión, formulario excedido/duplicado/forjado, identidad de la respuesta, no fallback, evidencia incompleta, otros alumnos, examen bajo umbral, proyecto pendiente, usuario suspendido, curso/nivel no publicado, ejecución denegada a anon/authenticated, rollback y reintento idempotente. El SDK real de Supabase se conecta por HTTP a un servidor sintético que enlaza con la función capturada en PGlite; no es un servidor PostgREST/GoTrue real.

## CI remota

[CI 38811100178](https://github.com/Garciloga/codezero/actions/runs/38811100178) y [Security 38811100159](https://github.com/Garciloga/codezero/actions/runs/38811100159) fallaron en cinco jobs de 3 segundos con steps=[]: no ejecutaron compilación, navegadores ni seguridad. Causa no determinada. [Metadatos de jobs](evidence/diploma-contract-20261015/ci-runs.json). Sin reintentos. El cierre documental lleva [skip ci], sin alterar código validado. PR Draft.

## Límites y siguientes pasos

No cambia UI ni estilos. Se prueba el formulario del navegador mediante Request/Response y NextResponse; no se certifica layout móvil, navegador real ni dispositivo físico. No hay migración, datos remotos de prueba, emisión cloud, despliegue, cambios de precios ni cambios claude/*. Dependencias reutilizadas del entorno; instalación limpia y escáneres locales no certificados.

El selector por número no incorpora un curso: con números repetidos entre cursos rechaza la emisión. Resolver navegación/selector de curso es trabajo aparte. El helper es un emisor privilegiado interno: solo admite el usuario derivado de sesión/evaluación; no sustituye los controles de autorización de los llamadores. PostgreSQL aislado no acredita RLS multiempresa, concurrencia entre conexiones ni E2E comercial. La función QA devuelve un diploma existente antes de volver a comprobar elegibilidad; el emisor no modifica esa política ni convierte sus snapshots en una reevaluación académica.

Quedan validar en Supabase QA/GoTrue/PostgREST reales y en dispositivo, resolver CI remota y conciliar restantes G4/G5. DAT-01 y las 17 puertas comerciales siguen abiertos; este bloque cierra el defecto de contrato y su manejo de errores con validación local.
