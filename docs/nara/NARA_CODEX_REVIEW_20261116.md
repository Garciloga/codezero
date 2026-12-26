# Revisión de Codex — cerebro propio de Nara — PR #717

Fecha: 16 de noviembre de 2026. Base inicial `cc8ac6da`; incorporados sin sobrescribir
los commits de Claude `25bd3ebf`, `aa17479f`, `06590f48` y `0730d803`.

## Resultado y responsabilidades

Claude ya había implementado fases 1–7, incluida la arquitectura modular. Codex no
duplicó el cerebro: revisó y reforzó esa implementación. La rama auxiliar es
`nara/codex-brain-hardening`; sus commits se integran mediante avance lineal en
`nara/guias-de-uso`, sin merge del PR ni despliegue de producción.

| Capacidad | Estado |
|---|---|
| Cerebro propio | Implementado: recuperación léxica, reglas, identidad, abstención y fuentes |
| Aprendizaje estadístico | Implementado: agrupaciones y propuestas de sinónimos/pesos; revisión humana obligatoria |
| Interfaz para motor neuronal propio | Preparada en `brain.ts`: entender, responder, aprender |
| Modelo neuronal real | En la revisión inicial no existía; el incremento posterior incorpora una red auxiliar de ranking. Véase [NARA_NEURAL_MODEL.md](NARA_NEURAL_MODEL.md). No es generativa ni está desplegada. |

Trabajo de Claude conservado: guías por audiencia, cuatro de Carreras/Talent, regla
de `AGENTS.md`, sitemap y regresión en CI. El árbol integrado contiene **62 guías,
136 preguntas y 6 abstenciones**. El manifiesto de rutas tiene backlog vacío y
exenciones explícitas; esto no significa que cada pantalla tenga guía individual.
La regla de cobertura comprueba rutas de primer nivel: no garantiza detectar
cualquier flujo anidado o cambio de interfaz.

Auditoría de fases 1–4: existen las guías, el índice público, sitemap, extracción
citada, verificación del origen, evaluación de confianza y filtro SQL que excluye
fuentes con más de 30 días sin revisar (`20261112203000_nara_native_site_brain.sql`).
Las suites de recuperación y guías comprueban esos contratos. Esto verifica el
código local; no certifica que las guías estén publicadas o indexadas en producción.
Se contrastó el contenido del Kit con su pantalla;
no se realizó una nueva revisión manual exhaustiva de todas las FAQ de Claude.
El último commit de Claude retiró guías de funciones apagadas en producción según
su comprobación de flags: se conserva esa decisión, sin reactivar funciones ni
consultar o cambiar variables remotas desde Codex. Talent candidato y empresas
permanecen documentados. Mis oportunidades y Buscar trabajo quedan pendientes
para cuando se autorice su activación; no se presentan como disponibles.

## Cambios de Codex

- Votos con comprobante HMAC firmado, fuente exacta, caducidad de 10 minutos y
  vínculo criptográfico con el usuario autenticado. Un bucket atómico permite un
  voto por respuesta emitida durante 24 horas, también entre pestañas/instancias.
  El comprobante y el usuario no entran a las tablas de aprendizaje. La UI solo
  ofrece votos para respuestas con comprobante. Un fallo de almacenamiento no
  autoriza nuevos intentos ilimitados con el mismo comprobante.
- Redacción adicional mediante vocabulario público cerrado, generado offline con
  `node --experimental-strip-types scripts/nara-memory-vocabulary.mjs`. Ese archivo
  requiere revisión; nunca se amplía desde preguntas. Se redactan también las
  entradas del reporte offline. No se cambian las preguntas usadas para recuperar.
- El autoconocimiento público deja de consultar y mostrar preguntas aprendidas.
  Informa utilidad de los votos, no una supuesta precisión, reconoce fuentes sin
  fecha válida y entiende las cuatro preguntas explícitas sobre temas, páginas,
  actualización y calidad.
- Retención de preguntas desde `first_seen_on` y de votos a 90 días. Las
  repeticiones no prolongan la vida de un registro. Se elimina la purga aleatoria;
  cada escritura purga. La migración prepara una tarea diaria si ya existe
  `pg_cron`, y el rollback la retira. Sin programador hay un aviso y la activación
  queda pendiente. El reporte remoto excluye registros caducados.
- Los votos sin fecha válida o del futuro no influyen en métricas/pesos; las fuentes
  del reporte deben existir en el corpus usado. Se mantienen umbrales de 3
  repeticiones y 20 votos. Tres repeticiones **no prueban k-anonimato** ni usuarios
  distintos. Ningún peso, guía o sinónimo se publica automáticamente.

## Archivos de Codex

Código: `app/api/nara/conocimiento/route.ts`,
`app/api/nara/conocimiento/feedback/route.ts`,
`app/components/nara-knowledge-chat.tsx`, `lib/nara/feedback-receipt.ts`,
`lib/nara/question-memory.mjs`, `lib/nara/memory-vocabulary.mjs`,
`lib/nara/memory-store.ts`, `lib/nara/self-knowledge.mjs`, `lib/nara/learning.mjs`,
`scripts/nara-aprender.mjs`, `scripts/nara-memory-vocabulary.mjs`, `package.json`.

SQL local: `supabase/migrations/20261116120000_nara_own_brain_memory.sql` y
`supabase/rollbacks/20261116120000_nara_own_brain_memory.down.sql`.
Se corrigió la migración pendiente existente, sin crear un mecanismo redundante.

Pruebas: `tests/nara-brain-hardening.test.mjs`,
`tests/nara-own-brain.test.mjs`, `tests/nara-own-brain-routes.test.mjs`,
`tests/nara-native-support-chat.test.mjs`, `tests/helpers/nara-route-harness.mjs`,
`tests/fixtures/nara-learning-anonymous.json`.
Documentación: este reporte y `NARA_OWN_BRAIN_20261116.md`.

## Evidencia de ejecución

| Prueba | Resultado | Evidencia |
|---|---|---|
| Cerebro, privacidad, aislamiento, flag y recibos | PASS | 59/59; handlers reales con dobles de sesión/DB; flag distinto de `1` devuelve 404 sin acceso a datos |
| PostgreSQL local con PGlite | PASS | Incluida en las 59: contadores, caducidad a 90 días aunque haya repetición, entradas inválidas, acceso denegado a anon/authenticated, rollback y reaplicación |
| `test:nara:guides` y regresión | PASS | 16/16, 62 guías, 136 preguntas + 6 abstenciones; corpus local de guías |
| `npm run test:nara:native` | PASS | 17 archivos; recuperación, aislamiento de fuentes, inyección, rutas, autorización y flag |
| `npm run test:nara` | PASS | 19 archivos de las funciones previas de Nara |
| `nara:aprender -- --input=tests/fixtures/nara-learning-anonymous.json` | PASS | Reporte y JSON locales; 4 entradas sintéticas, 3 grupos, 5 propuestas de sinónimos, 1 fuente mal valorada; nada aplicado |
| `npm run nara:site:learn -- --max-pages=1000` | FAIL | `SITEMAP_UNAVAILABLE`; no snapshot real generado, sin sincronización remota |
| `npm run nara:site:evaluate` | FAIL | Intentado; `ENOENT .cache/nara-site-snapshot.json`. Evaluación real de calidad: NOT RUN |
| Job `pg_cron` en Supabase | NOT RUN | No se aplica SQL remoto; PGlite no incluye pg_cron |
| `npm test` completo, build, E2E y Preview autenticado | NOT RUN | Fuera de las suites ejecutadas; no se certifica el flujo desplegado |

TypeScript: **PASS**, exit 0 con
`NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck`. El intento con el
heap predeterminado de Node falló por memoria (exit 134), sin diagnóstico TypeScript.

Los logs locales de esta revisión están en `/tmp/nara-*.log`; no contienen sesiones
ni credenciales. Los reportes generados permanecen en `.cache/nara-learning/`,
excluidos de Git. Las cifras del fixture **no son métricas de usuarios reales**.

## Límites y bloqueos

No hay evaluación real de precisión ejecutada en este entorno. Los sinónimos se
comprueban por recuperación contrafactual, no por equivalencia semántica: pueden
ser malos aunque recuperen la misma página; deben revisarse. El vocabulario cerrado
reduce el aprendizaje de expresiones nuevas. Una palabra común puede coincidir con
un nombre; las reglas no son una garantía universal de anonimización semántica.
La memoria de frases nunca se expone mediante el autoconocimiento público.

La deduplicación depende de la RPC existente de rate limiting y de un secreto
estable en el servidor. Los tests de handlers usan dobles, no sesiones reales de
clientes. La purga durante inactividad exige verificar el programador antes de
activar. La rama no está lista para certificar producción solo con pruebas locales.

## Continuación tras autorización expresa del propietario

1. Revisar los commits y resultados del PR #717. No se hizo merge ni despliegue.
2. Tras aprobar la integración, aplicar en QA la migración pendiente y comprobar
   permisos, rollback y la tarea `nara-learning-retention`. Con `pg_cron`:
   `select jobname, schedule, active from cron.job where jobname='nara-learning-retention';`
   Ese SQL es una instrucción futura: **no se ejecutó remotamente**.
3. Probar QA autenticado y aislamiento. Variables de QA existentes:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY`, `VERCEL_ENV=preview` y
   `GARCILOGA_NARA_SITE_BRAIN_ENABLED=1`. No se añade proveedor ni clave de IA.
   El secreto firma recibos solo en servidor. Cualquier otro valor del flag conserva
   el comportamiento anterior. No se cambió ninguna variable remota.
4. Solo con autorización de producción separada, preparar migración, programador
   y despliegue. La protección existente de almacenamiento exige también
   `GARCILOGA_NARA_SITE_BRAIN_PRODUCTION=1` en producción; no se activó.
5. Cuando las guías estén publicadas, `npm run nara:site:learn` crea una captura
   **local** del sitio; después `npm run nara:site:evaluate` evalúa casos revisados.
   El sync protegido existente es una acción separada: no asumir que `site:learn`
   sincroniza la base ni ejecutar sync de producción sin autorización.
6. `npm run nara:aprender` analiza memoria/votos y escribe propuestas locales;
   difiere de `nara:site:learn` (captura fuentes). Revisar y aprobar cualquier cambio
   en `learned-lexicon.mjs` o guías por PR. Nunca publicar desde el reporte.

No se tocaron pagos, Stripe Live, datos de clientes, sesiones reales ni variables
de producción. No se enviaron datos de Garciloga a modelos externos.
