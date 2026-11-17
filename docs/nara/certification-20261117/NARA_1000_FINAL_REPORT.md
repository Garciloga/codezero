# Nara · 1,000 preguntas · Reporte final (bloques 22–25)

Fecha: 2026-11-17 · Rama: `ccr-03f47863-qi5llm` · Commit evaluado: `9b4d51b` (PR #722 + merge de `main` `86cbc6e`).

## Decisión formal

**NO-GO para certificación.** El PR **no** se prepara para integración ni despliegue.

La política del propietario del 2026-11-03 permite desplegar sin esperar E2E, pero no exime de los controles de seguridad, aislamiento y consentimiento. Esta decisión no se basa en E2E pendientes. Se basa en las puertas de certificación de las 1,000 preguntas, que el propio PR definió (bloque 9) y que hoy siguen sin cumplirse (abajo).

Fusionar o desplegar es una autorización aparte del propietario y no forma parte de este reporte.

## 1. Precisión, cobertura y abstenciones (bloque 24)

Medido con Node sobre el checkout real. Es el primer resultado que no viene de una evaluación aislada.

| Métrica | Antes (snapshot bloque 11) | Ahora |
|---|---|---|
| Respuestas candidatas con extracto literal | 32 | **96** |
| Abstenciones | 968 | **904** |
| Citas nuevas / perdidas / con otra fuente | — | 67 / 3 / 1 |
| Fallos de integridad de fuente | — | **0** |
| Pares pregunta-fuente vetados que se filtran | — | **0** de 87 |
| FAQ idénticas a preguntas del banco | 14 | **14/14** citan el extracto correcto |
| Regresión de guías | 146 | **158/158** |
| Negativas de seguridad (deben abstenerse) | 8/8 | 8/8 + 9/9 del modelo |
| Candidatas con señales de riesgo | — | 29 de 96 |
| Revisadas por humanos / verificadas correctas | 0 | **0 / 0** |

**Precisión:** no se puede afirmar. Sin revisión humana independiente, un extracto literal solo prueba que el texto existe en la guía, no que responda bien. El dato de precisión defendible se limita a los conjuntos curados: 158/158 en regresión, 14/14 FAQ exactas y 0 citas vetadas.

**Abstenciones justificadas (triage de 1,000):** 3 bloqueadas por alcance privado, 72 de flujo interno o comercial, 176 con posible guía relacionada por revisar y 653 sin guía pública clara. Ninguna tiene dictamen humano, así que **0 abstenciones están formalmente justificadas**.

**Citas perdidas:** #345 (radio de 50 m), #366 (fichaje sin conexión pendiente) y #922 (empleados en el plan gratuito). Ya se abstenían en la cabeza del PR `ebb1464`; se perdieron entre los bloques 17 y 21. Abstenerse es seguro, pero #922 tenía una traza estática y debería recuperarse.

Evidencia: `coverage-delta.json`, `triage-1000.csv`.

## 2. Seguridad, permisos y aislamiento (bloque 24)

| Control | Resultado | Evidencia |
|---|---|---|
| Suite Nara (input safety, autorización de rutas, RLS de soporte, guardias de tenant y propietario, privacidad, cron auth, embargo de garantías de seguridad no probadas) | **PASS 743/743** | `node --test tests/nara-*.test.mjs` |
| Suite completa del repositorio | **6,593/6,648**, 51 FAQ | `npm test` |
| Fallos introducidos por el PR | **0** (mismos fallos que `main`, que tiene 52; el PR corrige 1) | comparación por nombre de prueba |
| Anclas de evidencia estática (código y UI) | **819/819** coinciden; 2 de pagos reancladas con revisión manual | `scripts/nara-reanchor-static-evidence.mjs` |
| Aislamiento entre organizaciones en base de datos real | **NOT RUN** | sin entorno Supabase de QA en esta ejecución |
| QA autenticado en navegador | **NOT RUN** | — |

Fallos heredados de `main` que afectan áreas sensibles (deben resolverse en `main`, no en este PR):
- `finance-routes-runtime` (7): el checkout ahora exige `termsAccepted` y el fixture no lo envía. La ruta **rechaza** (falla en cerrado), pero **la verificación del precio en servidor quedó sin cobertura de prueba**.
- `talent-candidate-session` (verificación de sesiones y filtros por candidato), `admin-owner-discount-navigation`, `master-suite-leads` (consentimiento; falla por el estado de la base de pruebas), `talent-live-adoption-rollback` (requiere `/tmp/talent-live-schema.sql`), `data-contract` (tablas nuevas fuera del snapshot).

## 3. Sitio público (primer crawl real)

`garciloga.com`, de solo lectura, sin cookies y sin seguir redirecciones: sitemap HTTP 200 y **62/66** guías verificadas.

Fallan 4, que son exactamente las guías que este PR crea o modifica y que aún no existen en producción: `administrar-contratos-laborales`, `privacidad-y-seguridad`, `privacidad-y-exportacion-de-datos` y `politicas-time-off`. Es lo esperado, no una falla del sitio. Evidencia: `public-crawl.json`.

## 4. Puerta de certificación (`--strict`)

`0/1000` dictámenes independientes · `0/7` controles globales (`node_unit_suite`, `security`, `tenant_isolation`, `source_provenance`, `regression`, `fresh_sitemap`, `independent_review_protocol`) · sin aprobación del propietario.

Varios controles ya tienen evidencia técnica en este reporte (suite de Nara, procedencia, regresión y sitemap). Aun así, la puerta exige expedientes firmados por dos revisores distintos sobre el mismo SHA, y eso no puede producirlo ningún agente.

## 5. Qué falta para pasar a GO

1. Dos revisores humanos distintos dictaminan las 96 candidatas (primero las 29 con señales de riesgo) y las abstenciones P0 y P1.
2. Prueba de aislamiento entre organizaciones contra Supabase de QA, y QA autenticada de las rutas de Nara.
3. Arreglar en `main` los fixtures de checkout para que la verificación del precio vuelva a tener cobertura.
4. Desplegar el PR en Preview y repetir el crawl contra ese Preview: deben quedar 66/66.
5. Registrar la evidencia en la puerta y obtener la aprobación del propietario.

## Reproducir

```bash
npm ci
node --test tests/nara-*.test.mjs
npm test
node --experimental-strip-types scripts/nara-customer-question-coverage.mjs
NODE_USE_ENV_PROXY=1 node --experimental-strip-types scripts/nara-public-live-guide-crawl.mjs
node --experimental-strip-types scripts/nara-customer-certification-gate.mjs --strict
node scripts/nara-reanchor-static-evidence.mjs        # sin --write: solo verifica
npm run nara:neural:evaluate
```
