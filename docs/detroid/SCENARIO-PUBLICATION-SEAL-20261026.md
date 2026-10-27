# Detroid · Sello de contenido y aprobación humana · Bloque D (candidato)

Fecha: 26 octubre de 2026. Candidato aislado para el Laboratorio Corporativo (G17/E5). Rama auxiliar del PR #268, basada en `detroid` (#262). **No fusionado ni desplegado.**

## Alcance exclusivo

- `lib/detroid/scenario-publication-seal.ts`
- `tests/detroid-scenario-publication-seal.test.mjs`
- `docs/detroid/SCENARIO-PUBLICATION-SEAL-20261026.md`

No cambia motor, APIs, páginas, Android, SQL, permisos, configuración, migraciones, Stripe ni producción. Reutiliza la máquina de estados del bloque C y `validateScenario`. No reconstruye otro motor ni almacena resultados por persona.

## Motivo y contrato

Si el contenido de un escenario cambia después de su validación o aprobación, el revisor ya no estaría aprobando exactamente lo que se publica. Para evitarlo, este bloque prepara un sellado por contenido:

1. `scenarioContentDigest(scenario)`: obtiene SHA-256 sobre JSON canónico con prefijo de dominio `detroid/scenario/content/v1`. Ordena claves de objetos, preserva el orden de arreglos, cubre campos presentes y futuros, y rechaza valores que no pueden representarse fielmente en JSON (funciones, propiedades con getter, arrays incompletos, ciclos, etc.).
2. `createScenarioContentSeal(validatedSnapshot,scenario)`: crea una referencia al contenido validado. Incluye organización, escenario, versión y `contentRevision`; no la escribe.
3. `createScenarioReviewSeal(approvedSnapshot,scenario,contentSeal)`: solo prepara el registro de revisión si el estado aprobado conserva exactamente el mismo contenido y el revisor no participó como contribuidor de esa versión.
4. `checkScenarioPublicationGate(approvedSnapshot,scenario,contentSeal,reviewSeal)`: detecta contenido alterado, otra organización, otra versión, revisor cambiado, reapertura o revisión obsoleta. Devuelve un diagnóstico con `expectedEditorialRevision`, `requiresAtomicWrite: true` y `authorizesPublication: false`. **Jamás publica ni concede permisos.**

El digest **no es una firma**: no demuestra identidad del revisor ni origen de datos. Tanto sello como aprobación deben recuperarse de almacenamiento autorizado del servidor; **nunca** confiar en sellos, política o editor/revisor provenientes del cliente.

## Secuencia obligatoria para la futura integración de Codex

1. Recuperar del servidor la sesión, membresía activa, rol/tenant, borrador y `Scenario` versionado desde la misma organización. Aplicar permisos de edición. Validar escenario y usar bloque C para pasar a `validated`.
2. Crear sello de contenido validado y guardar **escenario + sello + revisión del editor** mediante CAS, en una misma transacción, registrando auditoría durable.
3. Enviar a revisión. Identificar contribuyentes reales de la versión en base de datos (no desde el navegador). Exigir revisor distinto; antes de aceptar su decisión leer/recomprobar el sello y contenido.
4. Guardar el sello de revisión en el mismo commit transaccional en que se acepta la aprobación humana. Bloquear cambios de contenido sin incrementar `contentRevision` y anular sellos al reabrir.
5. Antes de publicar, volver a cargar todos los objetos desde el servidor y ejecutar `checkScenarioPublicationGate`. Combinarlo con permisos de publicador, rúbrica, validaciones editoriales, políticas de organización y el transition planner C. Confirmar publicación y guardar snapshot inmutable **en la misma transacción y con compare-and-swap de `expectedEditorialRevision`**.
6. Conservar las versiones usadas por intentos previos; el archivo de la versión publicada no elimina evidencia histórica. Los errores no deben transformarse en aprobación o permiso implícitos.

Pruebas de integración pendientes: sesiones JWT/RLS reales, revisión/estado desde conexiones independientes, dos publicadores simultáneos, cambio de tenant o rol entre lectura y commit, edición concurrente, cambios entre sello y publicación, revocación del revisor, validación de integridad del escenario en BD y consulta de versiones históricas.

## Evidencia

Validación realizada localmente sobre un entorno aislado con Node v22.16.0 y copias del motor/primer escenario recuperadas de GitHub:

```bash
node --experimental-strip-types --test tests/detroid-scenario-*.test.mjs
# 34/34 PASS: 9 nuevos (bloque D) + 25 de A/B/C.

tsc --noEmit --allowImportingTsExtensions --module nodenext --moduleResolution nodenext --target ES2022 --lib ES2022,DOM lib/detroid/engine.ts lib/detroid/campaign.ts lib/detroid/scenario-*.ts
# PASS en este entorno aislado.
```

**No es certificación del repositorio completo**. Codex debe ejecutar `npm run typecheck`, pruebas Detroid + matriz/academia, `npm run build`, CI y E2E HTTP/PostgreSQL/Auth/RLS antes de integrar. Los tres nuevos archivos están aislados para que los otros frentes no dupliquen modificaciones.

**Estado:** PR #268 OPEN/DRAFT, destino `detroid`; PR #262 OPEN/DRAFT. Sin fusión ni despliegue, SQL o API nuevos. Avance oficial original D1–D14: **27% sin incremento**; alcance ampliado N/D hasta inventario y validación integrada.
