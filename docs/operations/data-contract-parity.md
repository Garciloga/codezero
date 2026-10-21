# DAT-01 · conciliación de contrato de datos

Entrega: [PR #96](https://github.com/Garciloga/codezero/pull/96), commit de implementación `56b19526b2b2f50aa4c6c99b27602b9b292bff5c`.

Este bloque entrega un diccionario QA observado y un analizador offline reproducible. No aplica migraciones. El contrato de main **no concuerda** con la captura QA; el informe termina con código 1 deliberadamente. DAT-01 completo continúa en curso.

## Evidencia y alcance

- Fuente de aplicación: main `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`, 414 archivos de app/lib. Este PR no cambia ninguno. `vercel.json` desactiva el autodeploy exclusivamente de esta rama.
- SHA256 del conjunto de fuentes: `40498a591f0386061d47d1adde839593f7b27446cc0180fa4218119b0b24741a`.
- Captura QA: `2026-10-15T21:11:37.078183+00:00`, proyecto `lfbviwinvgcydgcpfezp`, PostgreSQL 17.11. Ejecutada con el conector Supabase, exclusivamente metadatos.
- [Catálogo JSON](evidence/data-contract-20261015/qa-catalog.json), [diccionario legible](evidence/data-contract-20261015/qa-dictionary.md) y [contrato/informe completo](evidence/data-contract-20261015/parity.json).
- 76 relaciones: 39 public, 2 codezero_private, 27 auth, 8 storage; 82 FK; 23 funciones public/codezero_private. Incluye nombres de columnas y políticas, tipos, nulabilidad, firmas, roles y grants. No incluye filas, expresiones de políticas, cuerpos RPC, secretos ni valores por defecto.

## Resultado observado

| Diagnóstico | Cantidad | Interpretación |
|---|---:|---|
| Relaciones de aplicación | 85 | Referencias literales, incluidas rutas desactivadas |
| Relaciones ausentes en QA | 50 | Revisar activación y migración de cada flujo |
| Columnas explícitas ausentes | 17 | Diferencias en relaciones que sí existen |
| Llamadas RPC analizadas | 83 | Sitios de llamada, no funciones distintas |
| Llamadas a RPC ausentes | 76 | 66 nombres schema.función distintos |
| Argumentos RPC incompatibles | 2 | Dos llamadas a issue_workspace_diploma |
| Referencias sin resolver | 21 | Joins, nombres dinámicos, argumentos indirectos, filtros y métodos separados |
| Advertencias RLS/vistas | 0 | Solo chequeo estructural de relaciones referenciadas; no acredita aislamiento |

Caso concreto: `app/api/diplomas/issue/route.ts:15` y `lib/workspace-diploma-server.ts:8` llaman `issue_workspace_diploma(p_user, p_level)`. QA expone `(p_user uuid, p_level_id bigint)`. La migración local `20261007170319_production_workspace_activation.sql` declara `p_level integer`. **No cambiar el nombre en el cliente a ciegas**: también debe conciliarse el significado del identificador frente al número de nivel. Este bloque registra el conflicto sin ejecutarlo ni emitir diplomas.

## Uso

Requiere Node y las dependencias de desarrollo del repositorio (TypeScript AST). No añade paquetes ni necesita credenciales. Desde la raíz:

```sh
node scripts/garciloga-data-contract.mjs --snapshot docs/operations/evidence/data-contract-20261015/qa-catalog.json --source-sha c3c1f8fb7f55daf794e589efd75ec00feeb9ae98
node --test tests/data-contract-parity.test.mjs tests/garciloga-local-schema-inventory.test.mjs
```

La captura se rechaza después de 24 horas y si está más de 5 minutos en el futuro. Para una comprobación nueva, ejecutar `scripts/garciloga-catalog-readonly.sql` mediante acceso autorizado **solo a QA** y guardar su objeto `catalog` bajo el mismo envelope `{schema_version: 1, project_ref: "lfbviwinvgcydgcpfezp", evidence_source: "supabase-mcp-readonly", catalog: ...}`. No alterar timestamps para aparentar vigencia. La consulta es SELECT de pg_catalog/information_schema; no ejecuta funciones de negocio. Esta CLI no realiza conexiones ni ofrece opciones apply/fix.

El argumento source-sha es una anotación del operador, no una comprobación criptográfica del checkout. source_fingerprint identifica el contenido realmente analizado. Los archivos del catálogo tampoco son firmados: conservar procedencia, fecha y hashes; revisar el proyecto en la herramienta de captura.

| Salida CLI | Significado |
|---|---|
| 0 | Sin diferencias dentro del subconjunto estático comparado |
| 1 | Diferencias, revisión de seguridad o referencias sin resolver |
| 2 | Entrada inválida, captura caducada/otro proyecto o fallo de lectura/parsing |

## Qué puede y qué no puede comprobar

Usa TypeScript AST para omitir comentarios y cadenas señuelo; distingue Storage de relaciones, conserva schemas explícitos, coteja columnas escalares de select/filtros y argumentos RPC nombrados con requeridos/defaults. Sobrecargas ambiguas se rechazan. Los métodos separados, joins y referencias dinámicas detectados se muestran como pendientes.

No hace inferencia de tipos de valores, procedencia del cliente, aliases, llamadas entre archivos ni wrappers arbitrarios. No compara columnas de payloads insert/update/upsert ni garantiza la forma de select(*). Las referencias pueden pertenecer a funciones desactivadas. El inventario auxiliar de declaraciones SQL es aproximado y no representa migraciones aplicadas. La lista de políticas/grants no evalúa expresiones, RLS efectivo, búsqueda de schema, bypass de service_role, permisos Storage ni aislamiento multiempresa. Tampoco comprueba índices, triggers, CHECK, retención, dueños de datos, errores o idempotencia de negocios. Un resultado compatible nunca activa E2E ni producción.

## Verificación

- `npm test`: 416/416; 22 pruebas del bloque (17 analizador/CLI y 5 inventario SQL).
- `npm run lint`: PASS. En este repositorio ejecuta TypeScript `tsc --noEmit`; no equivale a ESLint.
- `npm run build`: PASS (Next 16.3.8). Código de producto idéntico al SHA fuente indicado; no requiere QA visual/móvil por este diff. No acredita QA visual de otros módulos.
- CLI contra catálogo real QA: exit 1 esperado; `structurally_compatible=false`, `e2e_certified=false`, `production_approved=false`.
- [Logs y hashes](evidence/data-contract-20261015/). Dependencias reutilizadas del entorno; no se acredita instalación limpia ni escaneo Semgrep/detect-secrets.

El auxiliar de inventario y sus cuatro pruebas originales se reutilizan de PR #69, base `208ffcc5640a0bc31c468e9a314c910fd657e848`. Se corrige una regresión encontrada al integrarlo: IF NOT EXISTS en codezero_private podía retroceder en la regex e inventar una tabla public.if. Una quinta prueba cubre ese caso. No se importan cambios funcionales de aquella rama.

## CI remota

[CodeZero CI](https://github.com/Garciloga/codezero/actions/runs/38809280219) y [Security](https://github.com/Garciloga/codezero/actions/runs/38809280084) terminaron failure en jobs de 2–3 segundos sin pasos ejecutados (steps vacíos). Causa no determinada. [Metadatos de los jobs](evidence/data-contract-20261015/ci-runs.json). No se reintenta ni se afirma que los checks remotos pasaron. El PR permanece Draft.

## Próximos trabajos

1. Conciliar diploma y contratos G4/G5 con el esquema/migraciones QA; priorizar rutas activas y preparar migración con rollback comprobado.
2. Completar matriz de responsables, campos personales y permisos efectivos con dos organizaciones de prueba; Auth/SMTP y Storage.
3. Certificar flujos comerciales de facturación/CFDI/Stripe Test y evidenciar las 17 puertas E2E. No confundir conteo de tablas o unit tests con progreso global de lanzamiento.
