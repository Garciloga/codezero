# B1 · procedencia de decisiones y candidatos de evidencia · 26 octubre 2026

## Entregado

`proposeDecisionEvidence` reconstruye un intento evaluado desde comandos guardados y produce candidatos pendientes de revisión humana. `attemptService.evidenceCandidates(actor,id,expectedRevision)` lo conecta al servicio existente: verifica actor y acceso vivo, carga escenario confiable, exige revisión actual y resuelve la correspondencia editorial desde dependencias del servidor. Sin correspondencia se deniega la propuesta. La sesión personal sandbox registra la correspondencia del primer capítulo; no se añade endpoint público ni se activa un flag.

La correspondencia cubre los cinco nodos de decisión de `account-in-risk` v1. Usa solo claves actuales de COMPETENCIES: diagnóstico/planeación, diagnóstico/datos, colaboración/priorización, comunicación/negociación y planeación/documentación. Identifica el criterio que debe examinar una revisión; no es un algoritmo de calificación ni una rúbrica de puntuación completa. No se infiere nivel de la opción elegida, confianza declarada o métricas simuladas.

Cada candidato conserva sujeto/contexto, intento, evento y secuencia, nodo causal, versión de escenario y correspondencia/rúbrica, ayuda declarada y clave de diversidad. Los identificadores naturales son serializaciones de tuplas: no colisionan por separadores en los IDs. Reintento o cambio de nombre no crea otro candidato. Cambiar versión de rúbrica crea una identidad de fuente nueva, pero no otro caso independiente.

Todas las decisiones/repeticiones/versiones editoriales de una misma familia de caso mantienen `independentKey` por sujeto y contexto. No multiplican diversidad. Una familia realmente distinta debe declararse editorialmente como tal; no se deriva de attemptId ni de rubricVersion.

## Límites necesarios

- `reviewState=pending_human_review`, `validatedLevel=null`, `provisionalLevel=null`; no hay puntuación ni certificado concedido.
- `observedAt=null`: los Command persistidos no incluyen timestamp de observación. No se inventa una fecha usando el momento de lectura ni se concede recencia o sostenimiento por ella.
- Solo se proyectan eventos de la ruta realmente guardada de un intento terminado. No se serializan escenarios, nodos futuros, razones libres, métricas o alternativas no recorridas.
- Las exploraciones temporales siguen separadas: no entran en comandos guardados y no fabrican evidencia independiente.
- `decision_observation` no es una fila directamente insertable en learning_evidence_history. Ese historial exige submission_id y FK a learning_practice_submissions. El futuro escritor debe reconciliar la fuente, rúbrica completa, fecha auténtica, autorización del revisor y transacción idempotente; no eludir FK ni introducir scores del cliente.
- No se cambia SQL remoto, producción, flags, RLS, Stripe o APK. No hay integración visual nueva ni flujo de revisión persistido.

## Validación de este bloque

Base: `cba931396124d33ecd626c93ac317cc64246b51f`. Node v24.19.0. Se ejecutaron directamente con `node --experimental-strip-types` estos siete archivos:

| Archivo | Resultado |
| --- | --- |
| detroid-evidence-candidates.test.mjs | 12/12 PASS |
| detroid-attempt-service.test.mjs | 8/8 PASS |
| detroid-engine.test.mjs | 8/8 PASS |
| detroid-progress.test.mjs | 5/5 PASS |
| detroid-retrospective.test.mjs | 7/7 PASS |
| detroid-competency-view.test.mjs | 9/9 PASS |
| detroid-training-reader.test.mjs | 12/12 PASS |

**61/61 focales**, no suite global. Este total coincide numéricamente con un corte previo, pero incluye otros archivos: no sumarlos como 122 ni atribuir pruebas de navegador o DB a esta ejecución. El servicio usa un repositorio de prueba en memoria; los tests de lectura académica usan transporte simulado.

Se recorren todas las rutas del primer capítulo y se comprueba procedencia solo de nodos visitados; casos incompletos y versiones inválidas se rechazan. Se verifican claves estables, aislamiento sujeto/contexto, revisión esperada, permiso revocado, rechazo sin correspondencia, ausencia de escrituras y exploración sin efectos en las propuestas. Una fixture hipotética de revisiones demuestra compatibilidad de independentKey con el cálculo actual; no representa revisiones reales ni un adaptador académico instalado.

Typecheck/build completos, navegador, Auth/RLS y transacciones remotos: NO RUN en este bloque. El entorno mantiene un conjunto focal de fuentes, no un checkout completo con dependencias. No se afirma disponibilidad en producción.

## Seguimiento

**Detroid base D1–D14: 20% estimado conservado. Alcance ampliado: N/D.** B1 agrega procedencia y correspondencia de decisiones, pero siguen pendientes el registro canónico completo, adaptación a fuente académica y consumidores. B2 no se declara completo: faltan entregable revisable, revisión autorizada persistida y recomputación del perfil mediante el historial real.

Siguiente: reconciliar la fuente académica y timestamps sin duplicar entregas; definir e implementar el registro de revisión humana con CAS/auditoría y permisos; luego conectar el ciclo a Academia y pasaporte. Mantener separados especificado, implementado, probado y desplegado.
