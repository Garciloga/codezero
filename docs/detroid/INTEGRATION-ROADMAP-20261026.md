# Garciloga · Detroid como motor transversal de experiencia profesional
Fecha: 26 octubre 2026 · Plan técnico · **No implementado por este documento**.

**Destino:** PR #262 (`detroid`), mantener **OPEN / DRAFT**. No merge, no producción, no cambios de datos remotos, Stripe, flags ni permisos. La marca pública es **Garciloga**, no “Garciloga 360°”.

## Decisión de arquitectura

Detroid es el **motor de escenarios, decisiones, consecuencias y seguimiento causal** de Garciloga. No reemplaza a la Academia, la matriz de competencias, el pasaporte, la administración de organizaciones, ni sus reglas de certificación. Produce señales de aprendizaje trazables que una capa canónica de evidencia puede consumir, una vez revisadas conforme a rúbricas, autorización y diversidad de casos.

**Principio rector:** un perfil de competencias por usuario + contexto + versión + ventana temporal; múltiples vistas sobre la **misma** fuente autorizada. Mantener separados progreso de campaña, progreso académico, evidencias, nivel validado, autonomía, cobertura, refuerzo y resultados simulados. Un escenario terminado **no** concede por sí solo nivel validado, certificado ni elegibilidad laboral. La carencia de datos es “sin evidencia”, nunca incapacidad.

### Comprobaciones contra la implementación existente (no duplicar)

| Mejora | Ya existe en repositorio / roadmap | Extensión que sí falta |
| --- | --- | --- |
| **G3: mapa universal de competencias** | `lib/competency-matrix.ts`: 10 claves canónicas, niveles 0–4, perfiles por puesto y evidencia; `learning_evidence_history`; `lib/role-training-server.ts`; `lib/home-insights.ts`. Detroid D1/D4/D5 y mapas de calor. `lib/career-guidance.ts` posee dimensiones exploratorias **distintas**. | Registro versionado de definiciones + vínculos comprobados de actividades/rúbricas/decisiones → competencias, adaptadores por fuente y proyecciones de cobertura. No crear una matriz paralela. |
| **G2: academia adaptativa** | Cursos/rutas, actividades, entregas, revisiones, asignaciones, `lib/development-plan.ts`, `/practicar`; Detroid D4/D5/D11. 19 cursos / 351 unidades importados como borradores (PR #263), no implica activación funcional. | Recomendador determinista, explicable y revisable que elige entre actividades *realmente publicadas y permitidas*. No crear un segundo motor de contenido ni saltarse locks comerciales. |
| **G6: pasaporte profesional** | **`/pasaporte` ya funciona como superficie web** y usa `lib/professional-passport`, `trainingPerson`, `certificates` y `/portfolio`; PR #187 fusionado. Detroid D8 portafolio. | Ampliar con procedencia, comparabilidad, cobertura, revisión, sello/verificación y exportaciones revocables. No recrear `/pasaporte`. |
| **G13: gemelo digital de competencias** | `home-insights.ts` calcula filas autorizadas, brechas, metas y tendencias; Detroid D4/D9/D11 ya prevé equipos, mapas y dependencias. | Modelo agregado de **capacidad cubierta y escenarios de desarrollo**, con denominadores, incertidumbre, ventanas y permisos; no simulación de productividad real, ranking ni decisión automática de personal. |
| **G17: laboratorio corporativo** | Detroid D1/D2 motor de escenarios, empresa simulada y D10 editor/versionado; D9 colaboración. `/simulator` es práctica separada. | Editor guiado B2B basado en plantillas aprobadas, prepublicación validada, asignación, ejecución multirol y revisión. **No** duplicar motores ni mezclar evaluaciones del simulador antiguo con Detroid. |

**Estado de corte técnico:** PR #262 abierto/draft con 16% estimado de alcance global anterior; motor/primer capítulo, página personal, API sandbox, recorrido, reanudación y pruebas locales parciales. SQL DRAFT sin instalar en Supabase remoto; contexto corporativo, 23 capítulos adicionales, app Android, integración de evidencias y editor pendientes. Typecheck reportado PASS; Next build completo reportado FAIL por lectura de `tsc --showConfig`. Estos cinco epics **no** aumentan artificialmente ese 16% ni alteran el denominador sin descomponer entregables. Recalcular cuando exista inventario verificable.

## Modelo de datos y contratos comunes (diseño candidato; reconciliar contra esquema antes de SQL)

1. **Catálogo**: `competency_definitions` (key estable; label localizado; descripción; versión; activo), `competency_aliases` (alias de fuentes/puestos/dimensiones, tipo de relación, decisión editorial, versión), `activity_competency_links` (activity_key + source_type + source_version + competency_key + rubric_version + criterio).
2. **Hechos observables**: conservar `learning_evidence_history` como origen actual de los niveles. Establecer adaptador `DetroidDecisionEvidenceCandidate` con `event_id`, `attempt_id`, `scenario_version`, `rubric_version`, `organization_id|null`, `subject_user_id`, `competency_key`, `evidence_kind`, `assistance`, `review_state`, `independent_key`, `observed_at`, `causal_node_ref` y `provenance`. Crear un registro nuevo solo si las columnas existentes no alcanzan; nunca insertar evidencias validadas por completar una escena.
3. **Separación práctica/evaluación**: actividad de práctica = `practice_only`; envío complejo = `pending_human_review`; evidencia validada = `reviewed`. Las decisiones ramificadas producen datos simulados y observaciones provisionales; un resultado validado exige rúbrica e independencia de casos conforme a `competency-matrix`. Revisiones corregidas deben conservar historial y recalcular vistas afectadas.
4. **Proyecciones versionadas**: `profile_snapshot` y `team_coverage_snapshot` como read models regenerables, **no fuente de verdad**. Clave lógica: `context_type + context_id + user_id + profile_version + as_of` (equipo incluye cohorte + filtros + fecha + versión). Cuando falten datos, devolver estados `insufficient_evidence`, `not_assigned`, `review_pending` o `unavailable`, no números fabricados.
5. **Recomendación**: `recommendation_id`, `context`, `target_competency`, `evidence_refs`, `reason_codes`, `uncertainty`, `candidate_activity`, `catalog_version`, `state`, `created_at`, `expires_at`, `reviewed_at`; propuesta no equivale a asignación. Eventos de aceptación/rechazo/cierre con auditoría.
6. **Campañas corporativas**: `organization_scenario_drafts`, `scenario_versions`, `campaign_assignments`, `scenario_reviews` y `scenario_publication_audit` **solo si no existe equivalente** tras inventario. Escenarios publicados inmutables; crear versión nueva para cambios relevantes. Un intento retiene versión/rúbrica original incluso tras reedición.
7. **Outbox y auditoría**: reutilizar infraestructura existente de avisos/outbox. Deduplicación por fuente + clave de evento + contexto, reintentos idempotentes, logs sin datos personales. Revocación de permisos también invalida exportaciones y cachés de equipo.

**Contrato de lectura recomendado (API de dominio, no endpoint público comprometido):**
```ts
type CompetencyView = {
  context: {kind: 'individual'|'organization'; id: string|null};
  profileVersion: number; readAt: string;
  competencies: Array<{
    key: string; validatedLevel: 0|1|2|3|4|null;
    provisionalLevel: number|null;
    evidenceCount: number; coverageState: 'sufficient'|'insufficient'|'pending_review';
    requiredLevel: number|null; independentCaseCount: number;
    sourceRefs: string[]; lastReviewedAt: string|null;
  }>;
};
type RecommendationView = {
  targetCompetency: string; reasonCodes: string[];
  evidenceRefs: string[]; uncertainty: 'low'|'medium'|'insufficient';
  activityKey: string|null; requiresReview: boolean;
};
```
Usar versión/estructura existente si ya satisface el contrato; los nombres anteriores son propuestas sujetas a inventario. No exponer `sourceRefs` de otros usuarios ni narrativas de ramas futuras. Toda mutación exige identidad y permisos del servidor, control de revisión e idempotencia.

## Epics y entregables técnicos

### G3 / E1 · Mapa universal de competencias (P0; **primero**; extiende Detroid D1, D4, D5, D11)

**Dependencia:** inventario real de `COMPETENCIES`, `CAREER_DIMENSIONS`, `learning_job_profiles`, `learning_evidence_history`, `role-training-server`, perfiles de puesto, cursos y rúbricas. La taxonomía de carrera es exploratoria; **no equiparar 26 dimensiones de preferencia a 10 competencias validadas**.

- E1.1 Auditar y publicar tabla de correspondencias, aliases y valores sin equivalencia; decision log editorial por puesto.
- E1.2 Registro canónico con identificadores estables, traducciones ES/EN/PT/FR, semántica nivel 0–4 y versionado de definiciones, rúbricas y objetivos por puesto.
- E1.3 Adaptadores de evidencias existentes (lecciones, entregables, exámenes, revisión humana) y futuras de Detroid; anticolisión por `independent_key` y origen; no migrar autoevaluaciones como nivel demostrado.
- E1.4 API de lectura `competencyProfile` común y consultas paginadas para inicio, perfil, Detroid, pasaporte, Academia, equipos, notificaciones y Android. Cada celda enlaza fuente visible bajo permiso actual.
- E1.5 Comparación y pruebas de paridad con el cálculo actual; marcha atrás = desactivar proyección nueva y volver al lector existente (sin pérdida ni reescritura de historia).

**DoD:** 10/10 claves actuales conservadas; claves nuevas solo tras revisión editorial; un intento no genera múltiples evidencias independientes; ausencia de evidencia etiquetada; misma persona/contexto/fecha = misma lectura web/app; casos de tenant cruzado denegados.

### G2 / E2 · Academia adaptativa (P1, depende de E1 + contenido publicado; D4/D5/D6/D11)

- E2.1 Inventario de actividades elegibles y estado real de publicación: catálogo borrador o flag OFF **nunca** recomendado como accesible.
- E2.2 Política inicial **determinista, explicable y sin tutor IA obligatorio**: priorizar (a) acción pendiente aceptada, (b) evidencia insuficiente, (c) brecha observada bajo revisión válida, (d) refuerzo vencido; máxima exposición sugerida de 3 actividades con `reason_codes`, evidencia, elegibilidad y criterio de cierre.
- E2.3 Contratos `RecommendationCandidate` y `LearningAssignment`; una recomendación **no** asigna automáticamente actividad corporativa sin política del líder; respetar plan, pago, catálogo, rol, idioma y desbloqueos actuales.
- E2.4 Ciclo: evidencia → regla → recomendación → práctica/aprendizaje → entrega → revisión → reevaluación con caso distinto → nueva señal. Seguimiento por causa sin afirmaciones de mejora causal automática.
- E2.5 UI en /inicio, /learn y Detroid; botón de ignorar/posponer, explicación “por qué”, informe para líder autorizado; protección contra repeticiones y recomendaciones contradictorias.
- E2.6 Pruebas de regresión de progreso/compra/cuotas y UX si un curso está bloqueado, retirado, beta, sin traducción o sin evidencia.

**DoD:** explicación verificable de cada sugerencia; ausencia de datos resulta en actividad exploratoria, no “bajo desempeño”; módulo desactivado no produce enlaces rotos; recomputación idempotente; sin degradar el progreso histórico de Academia.

### G6 / E3 · Pasaporte profesional enriquecido (P1, depende de E1; D4/D8/D11)

- E3.1 **Extender** `app/pasaporte/page.tsx` y `lib/professional-passport`, conservar su contrato actual de habilidades validadas y la separación /portfolio.
- E3.2 Fichas con competencia, nivel validado, fecha, cantidad/diversidad de evidencias, revisión, rúbrica, contexto, procedencia, autonomía e indicador “sin información suficiente”.
- E3.3 Línea de tiempo y versiones de cada afirmación; reconciliar evidencias de cursos + Detroid sin otorgar competencia por decisiones no revisadas.
- E3.4 Exportación PDF/JSON opcional con consentimiento explícito, alcance limitado, fecha, estado de revisión y firma/verificador **solo después** de definir amenaza y mecanismo criptográfico; enlaces revocables y de vencimiento. Nunca exponer por defecto historial corporativo a terceros.
- E3.5 Separar certificación existente (`certificates`) de pasaporte y práctica; un certificado no nace de una exploración de ramas.
- E3.6 Pruebas de generación bajo control de permisos y revocación, descarga de otro usuario, organización anterior, versiones antiguas y falsificación de identificadores.

**DoD:** /pasaporte actual sigue funcionando; datos del mismo contexto coinciden con /competencies; solo revisión autorizada puede cambiar nivel; compartir siempre opt-in y revocable.

### G13 / E4 · Gemelo digital de competencias de equipo (P2, depende de E1 + autorización organizacional; D4/D9/D11)

- E4.1 Reutilizar `home-insights`, afiliación/roles/equipos y objetivos de `learning_job_profiles`. Presentar **modelo de cobertura formativa**, no rendimiento laboral real ni “réplica de la persona”.
- E4.2 Read model por equipo/puesto/periodo: integrantes elegibles, integrantes con evaluación suficiente, competencias revisadas, nivel esperado, cobertura, pendientes, datos ausentes y rango de incertidumbre. Denominadores visibles y ventanas homogéneas.
- E4.3 Simulador de planificación “si capacito en X, ¿qué cobertura podría mejorar?” como **escenario hipotético** distinto de resultados observados, sin predicciones individuales de éxito ni decisiones automáticas de contratación, salario o promoción.
- E4.4 Mapa de dependencia de competencias por proceso y plan de acompañamiento: mentoría, prácticas y revisión humana; agregar solo miembros accesibles al líder, sin rankings.
- E4.5 Política de mínimos agregados/supresión de segmentos pequeños y exclusión de contexto personal; revocar lectura y caché en cambios de equipo.
- E4.6 Auditoría de agregación: misma ventana, misma población autorizada, mismo resultado en BI y panel. Pruebas de autorización horizontal, vertical y multiempresa.

**DoD:** ninguna persona aparece fuera del alcance del líder; cero datos = desconocido; agregados excluyen retirados/inactivos; no exporta identidades no autorizadas; planes hipotéticos visualmente separados.

### G17 / E5 · Laboratorio corporativo (P2, depende de D2/D3, E1 y políticas de organización; D1/D2/D9/D10/D11)

- E5.1 **Reutilizar el motor/versionado de Detroid**, no un segundo árbol corporativo. Plantillas por familia profesional y escenarios sobre datos ficticios/sintéticos de la empresa simulada.
- E5.2 Editor de formulario guiado: empresa simulada (1–80 caracteres), sector/objetivos aprobados, actores, métricas, recursos, eventos, nodos, condiciones, rúbricas, competencias y resultados esperados. No requerir datos de clientes reales.
- E5.3 Pipeline editorial: `draft → validated → in_review → published → archived`; validaciones de nodos alcanzables, ciclos no intencionados, finales, condiciones, exposición anticipada de soluciones, rúbrica y traducciones. Versión publicada inmutable.
- E5.4 Roles: admin/autor con permiso de edición; revisor distinto cuando corresponda; líder asigna si autorizado; empleado consume caso y envía entregables. Cada petición verifica membership activa y tenant; pruebas de cambio de organización.
- E5.5 Asignaciones a equipo y ejecución multirol; locks/revisión optimista, eventos idempotentes, manejo de desconexión/ausencia, reasignación auditada y contribución individual distinguible del resultado compartido.
- E5.6 Plantillas predeterminadas y pilotaje CS→AM (cuenta en riesgo de renovación, adopción baja) antes de sectores adicionales; rúbricas de validez y revisión humana.
- E5.7 Seguridad editorial: contenido ingresado es dato, no instrucciones ejecutables; escapar/sanitizar, acotar tamaños y archivos, escanear PII si se ingresa texto real, prohibir importación de datos secretos a entornos demostrativos, no exponer ramas futuras.
- E5.8 Incluir solo laboratorios autorizados por plan/organización. No ofrecer demos comerciales como requisito ni publicitar laboratorios como disponibles hasta gates completos.

**DoD:** no se publican grafos inválidos, la edición posterior no cambia intentos iniciados, rol empleado no publica, una empresa nunca accede a otra, resultados de equipo no se atribuyen por igual a individuos, reintento no duplica evidencia.

## Plan de ejecución por dependencias (integrar al D1–D14 existente)

| Orden | Lote candidato | Depende de | Conecta con | Entregable y gate |
| --- | --- | --- | --- | --- |
| **0 / P0** | B0 · Congelar contratos y reconciliar `main` | PR #262 + inventario DB/roles/superficies actuales | D1/D2/D7/D12 | Mapa de fuentes; análisis de conflictos con #187, #231, #261, #263; sin SQL ni flags en producción. |
| **1 / P0** | B1 · Fundamento canónico E1 | B0 | D1/D4/D5/D11 | Catálogo/versiones, adaptadores y comparativa de lecturas + seguridad. |
| **2 / P0** | B2 · Una etapa Detroid completa E2/E3 parcial | B1 + Detroid D2/D3 | D2/D3/D4/D6/D8 | Decisiones → evidencia provisional → revisión → recomputación → aprendizaje y pasaporte; caso CS→AM con datos sintéticos. |
| **3 / P1** | B3 · Academia adaptativa E2 | B1/B2 + publicaciones reales | D4/D5/D6/D11 | Recomendador explicable, compatibilidad con Academia y reglas de visibilidad/planes. |
| **4 / P1** | B4 · Pasaporte enriquecido E3 | B1/B2 | D4/D8/D11 | Misma identidad de evidencia, evolución y exportación opcional segura. |
| **5 / P2** | B5 · Gemelo de competencias E4 | B1 + permisos empresa | D4/D9/D11 | Cobertura y escenario hipotético agregados con incertidumbre. |
| **6 / P2** | B6 · Laboratorio corporativo E5 | D2/D3 estabilizados + B1/B5 parcial | D1/D2/D9/D10 | Editor validado, permisos y versión inmutable; piloto multirol aislado. |
| **7 / P0 release** | B7 · Integración transversal y QA | B1–B6 según banderas | D7/D11/D12/D13/D14 | Paridad web/Android, matriz de permisos, rendimiento, accesibilidad, reversibilidad y decisión release separada. |

**Paralelización segura:** inventario editorial y UX pueden avanzar junto a B0; E2 reglas con fixtures sintéticos mientras E1 estabiliza; E3 diseño sobre /pasaporte existente. No escribir tablas de evidencias compartidas ni activar B2/B3/B5/B6 antes de consolidar identidad/contextos/RLS. B5 y B6 no bloquean el primer ciclo individual de valor. Evitar cinco PR independientes que dupliquen esquemas; documentar lotes dentro de #262 y preparar PR integrable separado **solo** cuando pase gates.

## Superficies y rutas de integración

- **Inicio individual / Android:** una acción prioritaria Detroid + una sugerencia formativa explicada; progreso de curso y campaña separados, etiquetas de datos insuficientes; el error de widget no bloquea inicio.
- **Academia y cursos:** preservar rutas, aprobación de entregables, progreso, planes, permisos, suscripciones y flags actuales. Recomendaciones solo a actividades elegibles y publicadas.
- **Competencias y perfil:** lector canónico de niveles y cobertura, nodos Detroid como fuente navegable con controles de acceso.
- **/pasaporte y /portfolio:** reutilizar pantallas existentes, admitir histórico/revisiones y exportación opt-in.
- **/detroid y /practicar:** navegación coherente pero motor de práctica antiguo aislado; etiquetar claramente qué evidencia es provisional o solo práctica.
- **Empresa / equipos / BI:** cohortes autorizadas, cobertura y decisiones de capacitación, filtros con denominadores, modelo hipotético etiquetado.
- **Campañas / editor:** crear, versionar, revisar, publicar y asignar con auditable; no delegar a identidad del navegador.
- **Avisos y reportes:** eventos deduplicados, resúmenes sin información sensible en push/email, resultados calculados desde la misma versión y contexto.
- **Android nativo:** paridad de datos con WebView; deep links y widgets nativos (D14) como lote independiente, caché invalidada al cambiar cuenta; no confundir actualización web con APK nuevo.

## Contratos de seguridad, privacidad y arquitectura

- **Autorización:** resolver `user_id`, `organization_id`, membresía activa y rol en cada acceso desde sesión servidor; RLS por origen/contexto en las tablas expuestas; las views compartidas requieren `security_invoker`; funciones privadas con privilegios mínimos. No usar `user_metadata` como autoridad.
- **No dual-write ciego:** primero adaptador idempotente/proyecciones regenerables, luego migración expand → backfill verificable → lectura controlada por flag → consolidación → eliminación posterior con rollback. Mantener event log y evidencia original.
- **Sin doble puntuación:** `source_type + source_event_id + competency_key + rubric_version` como clave natural candidata y el `independent_key` actual como regla de diversidad; reevaluar su suficiencia real.
- **Integridad:** Detroid calcula transiciones/métricas en servidor; no aceptar del cliente niveles, rúbricas, consecuencias o puntajes; narrativa futura retenida hasta autorización.
- **Privacidad:** contextos personal y corporativo separados; RLS, caché, búsquedas, exports, reportes, logs y notificaciones limitados al alcance activo; borrar cachés al perder autorización. Para agregados pequeños, suprimir desglose reidentificable.
- **Fiabilidad:** `requestId` estable en reintento, optimistic concurrency/CAS, readback confirmado, mensajes de conflicto y draft local preservado; fallos parciales de recomendaciones no impiden completar cursos o casos.
- **Observabilidad:** evento emitido, evidencia propuesta, revisión y recomendación con correlación e idempotencia; métricas sin nombres ni razonamiento sensible en telemetría.
- **Compatibilidad:** ES/EN/PT/FR según disponibilidad, modo claro/oscuro, web 320/360/390/412/1280 px, lector, teclado, reducción de movimiento; no penalizar tiempos de pausa.
- **Reversión:** flags separados por epic/contexto; migraciones aditivas y reversibles por procedimiento probado; si un reader nuevo falla, regresar a lectura estable sin borrar eventos.

## Matriz de validación (antes de declarar “listo”)

1. **Integridad académica:** una decisión no acredita nivel ni certificado; múltiples reintentos no fabrican independencia; rúbrica versionada; corrección posterior preserva auditoría.
2. **Paridad:** misma evidencia/persona/contexto/fecha en /inicio, /competencies, /pasaporte, Detroid, panel de equipo y Android; comparaciones solo cuando versiones/dificultad lo permitan.
3. **Autorización:** individual, empleado, líder, admin, exmiembro, cambio de empresa, sin sesión, multiempresa, caché antigua, exportaciones y enlaces compartidos; denegación verificable.
4. **Concurrencia:** dos pestañas, conexiones PostgreSQL distintas, respuesta perdida post-commit, reintento idéntico, conflicto entre dispositivo web/Android, eventos diferidos exactamente una vez.
5. **Academia:** actividad sin publicar/no elegible/no pagada/no asignada no aparece como accesible; entrega/revisión y matrícula históricas no cambian.
6. **Laboratorio:** validar drafts rotos, editor concurrente, cross-tenant, XSS/entrada maliciosa, contención de secretos, versión histórica, abandono y reasignación.
7. **Agregados:** conjuntos vacíos, pequeños, cambios de membresía y retirada de permisos; no usar ranking global ni probabilidad de aptitud.
8. **UX/performance:** apertura, memoria y scroll de cientos de nodos; pruebas móviles/PC, idiomas, temas, lector y navegación táctil/teclado.
9. **Entrega:** `npm test`, `npm run typecheck`, `npm run build`, QA SQL/advisors, E2E por rol y sesión real, QA Android físico y plan de rollback. Reportar FAIL/NOT RUN sin sustituirlos por resultados de componentes.
10. **Release:** `#262` sigue **DRAFT y fuera de producción**. Evidencia y revisión para futura Zona de abordaje, más autorización explícita antes de merge, activación o despliegue.

## Riesgos y decisiones abiertas de implementación

1. **Compatibilidad de taxonomías:** `CAREER_DIMENSIONS` incluye señales de preferencias/afinidad; requiere mapa editorial con niveles de fiabilidad, no un merge automático con `COMPETENCIES`.
2. **Conteo real de evidencias:** revisar impacto de eventos Detroid frente a `summarizeCompetency` y provisionales históricos; backfill **solo** con procedencia comprobable.
3. **Curso disponible ≠ contenido importado:** verificar flags/matrículas, internacionalización y catálogo publicado. No recomendar borradores.
4. **Verificación pública de pasaporte:** definir amenaza, alcance, expiración y revocación antes de URLs externas o QR.
5. **Gemelo:** sin fuente de resultados de desempeño real, limitarse a cobertura formativa y escenarios teóricos, evitando atribuciones de productividad y predicción de personas.
6. **Laboratorio corporativo:** revisar privacidad contractual, permisos de creación y modelo de revisión; comenzar con contenido sintético y plantillas cerradas.
7. **Recursos/ETA:** este documento agrega alcance, no ejecuta pruebas ni cuantifica esfuerzos con denominador validado. Desglose en tickets, tamaños relativos y responsables tras B0; sin ETA ficticia.
8. **Actualización de ramas:** #262 debe reconciliarse con `main` reciente (PR #187 y #263 fusionados y otros releases) antes de implementar sobre nuevas migraciones.

## Estado de seguimiento

| Epic | Alcance | Código nuevo de epic | QA de epic | Despliegue |
| --- | --- | --- | --- | --- |
| G3 | Aprobado para roadmap | No iniciado en este plan | No ejecutada | No |
| G2 | Aprobado para roadmap | No iniciado en este plan | No ejecutada | No |
| G6 | Extender /pasaporte existente | No iniciado en este plan | No ejecutada | No |
| G13 | Aprobado para roadmap | No iniciado en este plan | No ejecutada | No |
| G17 | Aprobado para roadmap | No iniciado en este plan | No ejecutada | No |

**Siguiente acción ejecutable:** B0 de reconciliación/inventario de tablas, APIs, flags, rutas y matrices de permisos; entregar matriz firmada de reutilización y estructura de tickets. Solo luego codificar B1 y la etapa CS→AM integrada. Mantener separado **especificado / implementado / probado / desplegado**.
