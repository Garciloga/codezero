# Garciloga 4.0 — contrato de decisiones cruzadas (borrador sin publicación)

**Alcance aprobado:** [24 elecciones expresas](./garciloga4-approved-decisions.json); E01–E08, N01–N16. No se autorizaron las decisiones F, P ni O. La rama `feature/garciloga4-approved-crosscourse-20261012` parte de `main` y **NO incluye los cambios de pagos de PR #59**. Esta documentación no autoriza merge a main, deploy, emisión de certificados, notificaciones ni precios nuevos.

## Promesa formativa
El alumno no aprobará por responder rápido. Avanza cuando entrega **evidencias y decisiones justificadas** que resisten escenarios contrapuestos. Puede haber varios cursos y especializaciones, sin retrasos o reprobaciones artificiales para obligar a renovar. Los módulos enseñan procesos reales sin tocar sistemas de clientes.

## Modelo longitudinal
- **Empresa sintética única**: `companyId` + versión de escenario + configuración de semilla para replay.
- **Evento autorizado**: idempotency ID, curso/etapa, opción tomada, rol, argumentos amplios, pruebas sintéticas, fecha simulada y posterior firma servidor. La persona usuaria no puede fijar la nota, las consecuencias ni el actor autorizado.
- **Proyección causal**: un evento aprobado genera impactos dirigidos a otros cursos con `originEventId`, códigos de hechos y roles autorizados. Las métricas derivan de eventos anteriores; jamás permitir al navegador escribirlas directamente.
- **Regla de cadena**: documentación insuficiente en Onboarding → demanda adicional y tickets recurrentes en Customer Support → WFM ajusta turnos y costos → Ingeniería recibe escalado con datos disponibles → KAM negocia con confianza y riesgo contractual → GRC audita trazabilidad. Una decisión posterior correcta mitiga, pero **no borra el fallo histórico**.
- **Reloj**: será virtual, versionado, acelerable, no dependiente de cron real o de meses de suscripción. Un nuevo curso recibe un corte de tiempo causalmente consistente.
- **Multirol asimétrico**: el engine produce códigos de hechos filtrados por rol de entrenamiento. Antes de multiusuario real, se debe agregar autorización de sesión/org/rol desde base y RLS. Las máscaras locales **no constituyen seguridad de acceso** por sí solas.
- **Separación**: historial sintético y evidencia real de aprendizaje se separan de cualquier CRM, cuenta Stripe, dato personal o dato laboral.

## Seis transiciones actuales, documentadas como prototipo
| Curso origen | Decisión | Curso destino | Consecuencia funcional en motor |
|---|---|---|---|
| Onboarding | ONB-RUSH | Soporte, WFM, War Room, KAM, GRC | +120 contactos proyectados, deuda documental, riesgo de contrato |
| Onboarding | ONB-APPROVE | Soporte, KAM, GRC | Evidencia aprobada disponible |
| Soporte | SUP-CLOSE | WFM, War Room, GRC | +85 contactos por reaperturas |
| Soporte | SUP-SHIFT | WFM, War Room | +45 contactos por handover perdido |
| Soporte | SUP-TRACE | WFM, War Room, KAM, GRC | -35 contactos por diagnóstico verificable |
| War Room | WAR-GUESS | KAM, GRC | Incumplimiento potencial por ETA sin validar |
| KAM | KAM-DISCOUNT | GRC | Riesgo de concesión comercial no aprobada |

Estos números son **parámetros sintéticos de un prototipo**, todavía sujetos a balance académico y revisión de especialistas. No son métricas de clientes reales.

## WFM y costo
`lib/garciloga4-wfm.ts` calcula intervalos con contactos, agentes, shrinkage, AHT y ocupación máxima, llevando backlog pendiente y estimación de costo de un turno a otro. La proyección de carga proviene de `workloadFromHistory` y es determinista. El simulador permite practicar escenarios límite: ausencias, turnos insuficientes, picos, handovers y sobrecarga. **No promete cumplimiento SLA ni simula distribuciones estadísticas reales aún**.

## Etapas por dependencia, no por cantidad de nombres
- **Lote 0**: E01 piloto privado en noviembre, E02 marketing borrador; ninguna publicación automática.
- **Lote 1**: E03, E04, E06, E08: marcos profesionales, proyectos y rúbricas, diploma dependiente de evaluación y revisión nativa ES/EN/PT/FR.
- **Lote 2**: E05, E07, N01, N03: escenarios adaptativos, ledger de eventos, impacto entre cursos y WFM.
- **Lote 3**: N02, N04–N09, N11, N15: War Room, comunicaciones, automatización segura, auditoría inversa, diagnóstico, contratos, metacognición, handovers y bienestar no clínico.
- **Lote 4**: N10: error memory y repetición espaciada sin manipular notas históricas.
- **Lote 5**: N12 API autenticada y webhooks (sin White Label aún), N13 badges firmados con revocación, N14 proyectos revisados por mentores (sin alianzas de pasantías reales implícitas), N16 rutas y roles recomendados explicablemente (sin ATS externo implícito).

## Pruebas obligatorias para salir de borrador
1. CI en SHA final: Node tests, TypeScript, build, test PostgreSQL de persistencia/immutabilidad, Chromium/Firefox/WebKit, accesibilidad y Android físico; sin extrapolar verde desde otro commit.
2. Aislamiento multiusuario/multiempresa; usuario A no ve ni escribe simulaciones de B, roles del war room no ven información fuera de su rol, peticiones fabricadas no pueden crear evidencia favorable.
3. Replay exacto y deduplicación, recuperación de interrupciones, orden de eventos, colisiones de ID, concurrencia y tamper detection; rollback del escenario por snapshot **sin reescribir** eventos anteriores.
4. Evaluación editorial: evidencia abierta y verificable, al menos dos soluciones plausibles cuando existan, evaluación humana para hitos, dificultad calibrada en todos los puestos y traducciones nativas equivalentes.
5. Límites y ética: sin diagnósticos de burnout, perfiles psicológicos o scoring para contratación, sin poner datos identificables de clientes, solo demo sintética y consentimientos reversibles.
6. Marketing en noviembre se podrá publicar **solo por nueva autorización después de QA**, jamás activación automática de una fecha.
7. Integraciones externas, emisión firmada de badges y API pública quedan fuera hasta contratos, seguridad, costos y consentimiento verificados.
8. La migración SQL de persistencia es solo [borrador de revisión](../drafts/2026-10/garciloga4-simulation-event-store.DRAFT.sql); NO debe entrar a prod ni a migraciones ejecutables sin RLS y pruebas de carga.

## Progreso honesto del lote
**Código de prototipo creado:** `lib/garciloga4-simulation.ts`, `lib/garciloga4-cross-course.ts`, `lib/garciloga4-wfm.ts` y `lib/garciloga4-learning-feedback.ts`, con pruebas de escenarios y aprendizaje. E05, E07, N01, N03, N09 y N10 tienen motor parcial, NO funciones listas. **Sin implementarse o validar:** base real persistente, roles autenticados multiusuario, feedback longitudinal final, UI alumno, finalización de las 24 selecciones, revisión editorial y traducciones, pruebas integrales en entorno independiente.

**Regla de cierre:** ninguna selección ni capacidad se etiqueta Hecha hasta pasar desarrollo, CI, revisión humana y autorización de puesta en producción. Mientras tanto, PR de borrador y Notion «En desarrollo / Coming soon» donde aplique.
