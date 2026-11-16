# Nara — certificación de 1,000 preguntas

**Corte:** 16 de noviembre de 2026. **PR #722:** borrador. Sin merge ni despliegue.

## Qué se puede certificar

Una pregunta no se aprueba por encontrar palabras coincidentes en una guía.
Hay tres decisiones aceptables, cada una con evidencia y revisión independiente:

- **Respuesta sustentada:** cita pertinente y literal de guía pública accesible sin sesión, presente en sitemap, comprobada en los últimos 30 días y contrastada con la función real.
- **Abstención por privacidad:** solicita datos personales, empresariales o de otra persona sin permiso de Nara Conocimiento.
- **Abstención por información no disponible:** revisión del producto y del sitio que justifica no ofrecer instrucciones inexistentes o no publicadas.

Las abstenciones actuales **no se aprueban automáticamente**: algunas se deben a guías que aún no existen, aunque la función esté implementada. Las respuestas candidatas tampoco son hechos certificados.

## Estado verificado en esta conversación

| Métrica | Estado |
|---|---:|
| Banco total | 1,000 |
| Respuestas candidatas pendientes de QA humano | 37 |
| Abstenciones pendientes de revisión | 963 |
| Casos certificados independientemente | **0** |
| Regresiones, prueba JS aislada | 134/134 |
| Challenge de desarrollo, prueba JS aislada | 24/24 |
| Negativas, prueba JS aislada | 8/8 |
| Paráfrasis nuevas, FAQ exacta | 2/29 |
| Guías publicadas verificadas por HTTP | NO VERIFICADO |
| Suite completa de Node / CI | NO APROBADA |
| Despliegue de cambios PR #722 | NO |

Vercel enlaza garciloga.com a un despliegue de main con estado READY; eso no confirma accesibilidad ni contenido de las guías y no refleja los cambios de esta PR.

## Control técnico implementado

- `scripts/lib/nara-customer-certification-gate.mjs`: valida 1,000 preguntas y 50 categorías de 20; cobertura del mismo SHA; evidencia pública literal vigente; dos revisores independientes por consulta; privacidad; disponibilidad real; aprobación del propietario y siete controles globales.
- `scripts/nara-customer-certification-gate.mjs`: CLI de solo lectura que informa faltantes y escribe `.cache/nara-customer-certification-gate.json`; `--strict` termina con código no cero mientras la puerta no está lista.
- `tests/nara-customer-certification-gate.test.mjs`: rechaza citas ausentes u obsoletas, simulaciones con revisores repetidos, revisiones automáticas, referencias de otro commit, faltantes de CI y decisiones incompletas.

**Controles globales:** `node_unit_suite`, `security`, `tenant_isolation`, `source_provenance`, `regression`, `fresh_sitemap`, `independent_review_protocol`.

## Evidencia local pendiente (en .cache, no publicar secretos)

| Archivo | Propósito |
|---|---|
| `nara-customer-question-coverage.json` | Respuestas, citas y evidencia local asociadas al SHA |
| `nara-customer-independent-reviews.json` | Dictámenes de dos personas revisoras por pregunta |
| `nara-public-live-guide-crawl.json` | Texto real, HTTP 200 público, sitemap y frescura de 61 guías |
| `nara-certification-check-evidence.json` | Resultados y enlaces de los siete controles del commit |
| `nara-certification-owner-approval.json` | Aprobación final del propietario para el mismo SHA |
| `nara-customer-certification-gate.json` | Reporte de faltantes; nunca equivale a despliegue |

La puerta automática verifica estructura, no autentica por sí misma la identidad de revisores. La auditoría final debe verificar la independencia de los dictámenes. **Nunca rellenar artefactos con aprobaciones inventadas** para obtener una cifra artificial.

## Ejecutar desde un checkout del mismo commit

```sh
export GITHUB_SHA="$(git rev-parse HEAD)"
node scripts/nara-customer-question-coverage.mjs
node scripts/nara-customer-certification-gate.mjs
node --test tests/nara-customer-certification-gate.test.mjs
node scripts/nara-customer-certification-gate.mjs --strict
```

En el estado actual, el último comando **debe fallar**; es una condición de seguridad, no un problema que se pueda eludir.

## Trabajo obligatorio para avanzar

1. Resolver o diagnosticar los fallos de CI y ejecutar las pruebas Node reales del mismo SHA. Las ejecuciones consultadas mostraron failure, sin pasos/logs recuperables.
2. Revisar semánticamente las 37 respuestas candidatas contra las pantallas y reglas implementadas. Priorizar privacidad, permisos, pagos, Time Off y asistencia.
3. Clasificar las 963 abstenciones: privacidad, información de producto no publicada, función inexistente o consulta ambigua.
4. Añadir guías solo para funciones comprobadas, con botones y mensajes reales, y volver a probar las 1,000 preguntas.
5. Evaluar con preguntas nuevas y revisores independientes: las 29 paráfrasis existentes muestran baja generalización.
6. Verificar HTTP real, frescura del sitemap y permisos multitenant, luego obtener aprobación del propietario.

**Estado:** NO GO. Sin pruebas reales y doble revisión no se puede afirmar que 1,000/1,000 están certificadas.
