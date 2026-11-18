# 1,000 preguntas de clientes: integración segura con Nara

**Estado (16 noviembre 2026):** 1,000 preguntas exactas en 50 categorías,
incorporadas a GitHub como datos de evaluación y entrenamiento de *temas*,
no como afirmaciones sobre el producto ni respuestas publicables.

## Archivos

- `docs/nara/customer-questions-1000.json`: banco íntegro, IDs 1–1000;
  metadatos de categoría y audiencia. Sin respuestas inventadas.
- `tests/nara-customer-question-bank.test.mjs`: comprueba estructura,
  unicidad y que no contiene etiquetas de respuesta sin verificar.
- `scripts/nara-customer-question-coverage.mjs`: prueba **local** de
  recuperación contra las guías de uso actualmente versionadas. Produce
  `.cache/nara-customer-question-coverage.json`; **encontrar un extracto no
  demuestra que conteste correctamente** la pregunta.
- `scripts/nara-customer-intents-train.mjs`: clasificador
  multinomial Naive Bayes para 50 categorías (unigramas/bigramas).
  Genera `.cache/nara-customer-intents-candidate.json`, sin conexiones.
- `docs/nara/experiments/customer-intents-candidate-v1.json`:
  artefacto experimental entrenado a partir de las 1,000 preguntas,
  NO cargado por el runtime.
- `tests/nara-customer-intents-training.test.mjs`: prueba de reproducibilidad
  de la estadística base, división y restricciones.

## Resultado observado de entrenamiento de temas

Split estratificado y determinista: 800 preguntas de entrenamiento
(16 por categoría), 200 de validación (4 por categoría).
**57/200 = 28.5 %** de acierto en clasificación de 50 temas.
Después se entrenó el candidato final con las **1,000 preguntas**.
No se afirma que esas 1,000 preguntas estén respondidas, ni precisión de
conocimiento, ni disponibilidad en producción. El clasificador todavía no
alcanza calidad suficiente para enrutar preguntas reales y no está habilitado.

## Cómo medir el progreso real

```sh
node --test tests/nara-customer-question-bank.test.mjs tests/nara-customer-intents-training.test.mjs
node scripts/nara-customer-intents-train.mjs
node scripts/nara-customer-question-coverage.mjs
```

La evaluación debe realizarse sobre una versión fijada del conjunto público
y luego contrastarse con el sitio realmente publicado. Para cada pregunta,
marcar manualmente si la respuesta es correcta y si la fuente pública
vigente realmente respalda cada paso. Etiquetar `guide` solo cuando se haya
verificado la ruta real. Convertir preguntas verificadas (no solo recuperadas)
a `docs/nara/usage-guide-questions.json` y completar las guías
`lib/usage-guides/*` a partir del código de pantallas, cumpliendo `AGENTS.md`.

**No hacer:** introducir las preguntas como párrafos de páginas públicas,
aprender como respuesta que una función existe por estar preguntada,
entrenar el ranker con pares pregunta–respuesta ficticios, usar datos
de clientes/tenants, promocionar pesos al runtime sin evaluación,
publicar en producción o cambiar flags/SQL sin autorización.


## Bloque de calidad 2: mejor clasificación y verificación de evidencia

**Comparación local sobre el mismo conjunto reservado (4 preguntas por cada
una de 50 categorías, 200 en total):**

| Candidato experimental | Temas correctos | Temas incorrectos | Tasa top-1 |
|---|---:|---:|---:|
| v1 unigramas/bigramas | 57 | 143 | 28.5 % |
| v2 n-gramas de caracteres + TF-IDF + Naive Bayes | **83** | 117 | **41.5 %** |

La mejora es de **26 preguntas (+13 puntos porcentuales)**, **solo** en
clasificación de temas. El mismo conjunto reservado se usó para explorar la
alternativa: no es una evaluación ciega independiente ni prueba de generalización.
Se reentrena el candidato final sobre las 1,000 preguntas en modo offline. La
clasificación sigue insuficiente para habilitarse como router de conversaciones
reales. No está conectada al cerebro de Nara ni al selector neuronal.

Archivos adicionales:

- \`scripts/lib/nara-customer-intents-v2.mjs\`: entrenamiento y evaluación
  deterministas sin librerías externas.
- \`scripts/nara-customer-intents-v2-train.mjs\`: genera únicamente
  \`.cache/nara-customer-intents-character-v2.json\` (no comiteado).
- \`scripts/lib/nara-customer-evidence.mjs\`: audita si los extractos candidatos
  son **literales y pertenecen a una fuente citada**; eso **no** demuestra
  relevancia semántica ni corrección.
- \`scripts/nara-customer-question-coverage.mjs\`: ahora genera informe JSON
  y cola de revisión \`.cache/nara-customer-question-review.csv\`. Toda fila
  comienza con \`reviewed:false\` y etiqueta humana nula. Da prioridad a
  citas sospechosas, seguridad, privacidad, facturación y legislación laboral.
- \`tests/nara-customer-quality-v2.test.mjs\`: pruebas de entrenamiento,
  citas, abstenciones y prohibición de autoaprobar respuestas.

\`\`\`sh
node --test tests/nara-customer-question-bank.test.mjs \
  tests/nara-customer-intents-training.test.mjs \
  tests/nara-customer-quality-v2.test.mjs
node scripts/nara-customer-intents-v2-train.mjs
node scripts/nara-customer-question-coverage.mjs
\`\`\`

La cola de revisión permite etiquetar cada respuesta con:
\`correct_with_public_evidence\`, \`incorrect_or_misleading\`,
\`wrong_source\`, \`unanswered_with_available_evidence\`,
\`unsupported_feature\` o \`needs_follow_up\`.

**Política de promoción:** ninguna métrica de clasificación sustituye la
evaluación de respuesta/fuente correcta. Antes de promover algo a runtime,
hacer revisión independiente de casos reales, ampliar las guías desde pantallas
verificadas, ejecutar regresiones existentes y un nuevo conjunto ciego de
preguntas, y comprobar las URLs públicas y sus fechas. Una respuesta incorrecta
o una cita errónea no se transforma en respuesta válida por aparecer en una FAQ.

**Estado de esta contribución:** revisión humana de las 1,000 respuestas
pendiente; comprobación del sitio en vivo y tests del repositorio completo
NO EJECUTADOS. No se hizo merge, despliegue, SQL remoto ni flags de producción.


## Bloque de calidad 3: tres fuentes históricamente equivocadas

El challenge congelado de 24 consultas ya documentaba **tres citas
incorrectas**: (1) datos para corregir asistencia, (2) responsable de esa
corrección y (3) inicio de sesión antes de preguntarle a Nara. Las guías
correctas YA existían; el problema era recuperación/enrutamiento, no
ausencia de contenido.

Se añadieron:

- `lib/nara/faq-intent-disambiguation.mjs`: tres intenciones explícitas
  de alta precisión que apuntan a una FAQ de la guía correcta, usando solo
  el texto LITERAL de una página pública válida y examinada. No hay
  respuestas inventadas ni nuevas dependencias.
- `lib/nara/site-retrieval-v2.mjs`: aplica esta comprobación únicamente
  después del rechazo de preguntas privadas. Si la FAQ citada no existe,
  cambia o desaparece del índice, **se abstiene** en vez de contestar con
  una guía ajena.
- `tests/nara-faq-intent-disambiguation.test.mjs`: comprueba las tres
  preguntas del challenge, cita literal, abstenciones al retirar/modificar
  la fuente, protección de otros temas y regresión básica.
- `scripts/nara-customer-quality-challenge.mjs`: evalúa las 24 preguntas
  del challenge congelado y sus ocho casos negativos; informa por
  separado la fuente correcta, coincidencia de FAQ, abstención y
  fuentes incorrectas. Solo genera
  `.cache/nara-customer-quality-challenge.json` y retorna fallo de
  calidad si no supera todos los casos. No se utiliza el challenge
  para entrenar pesos ni clasificar las 1,000 preguntas.

```sh
node --test tests/nara-faq-intent-disambiguation.test.mjs
node --test tests/nara-usage-guides-questions.test.mjs
node scripts/nara-customer-quality-challenge.mjs
node scripts/nara-customer-question-coverage.mjs
```

**Ejecución de pruebas:** los tres patrones de intención fueron comprobados
contra las frases normalizadas y coinciden; no equivale a ejecutar la
aplicación ni al challenge completo. Los controles GitHub Actions reportaron
`failure` para el commit de la PR, pero devolvieron trabajos sin pasos ni
logs utilizables; **no se atribuye el fallo al código ni se declara PASS**
sin pruebas. La evaluación completa, QA autenticado y verificación de
páginas publicadas siguen pendientes. La PR permanece en borrador y no
se activa ninguna variante en producción.

Para graduar esta corrección se exige al menos: pruebas Node del repositorio,
regresión existente de 134 preguntas, challenge de 24 preguntas con cero
citas erróneas y ninguna regresión, y evaluación del contenido publicado.
Los aciertos de selección de guía no sustituyen exactitud semántica.


## Bloque 3.1: ampliación conservadora con 61 guías (resultado aislado)

Después de las tres correcciones de fuente se añadieron **cuatro** intenciones
adicionales cuyos procedimientos ya aparecían de forma literal en las
FAQ públicas: confirmar salida, firma de horas del periodo, abrir el
comprobante de un documento firmado y guardar el nombre del perfil.

Se recompiló el texto fuente real de las **61 guías** de la rama, se construyó
el corpus local con el mismo formato que usa el recuperador y se ejecutó
su código actual en un entorno JS aislado, con los módulos de URL/seguridad
sustituidos por equivalentes mínimos para esta comprobación (por tanto **no**
es una prueba de seguridad de producción ni el test Node completo).

| Evaluación aislada | Resultado |
|---|---:|
| Regresión de guías: fuente admitida | **134/134** |
| Challenge: fuente esperada | **16/24** |
| Challenge: fuente incorrecta | **0/24** |
| Challenge: sin evidencia | **8/24** |
| Extractos hallados fuera de su página citada | **0** |

Las ocho abstenciones pendientes son:

- Solicitar vacaciones: procedimiento y razones por las que se bloquea el envío.
- Horas extra: autorización previa y rango permitido por solicitud.
- Documentos: agregar archivo, pasos de firma e información del comprobante.
- Modo sin conexión: sincronización de marcas al recuperar conectividad.

Son oportunidades de mejora de recuperación de guías **existentes**, no
pruebas de que Nara esté certificada para responderlas. No se han inventado
respuestas ni se han reducido los criterios de abstención.

Pruebas versionadas en `tests/nara-faq-intent-disambiguation.test.mjs`:
siete intenciones corregidas, ausencia/mutación de FAQ, fuentes exactas
y controles negativos. Para contrastar en un checkout real:

```sh
node --test tests/nara-faq-intent-disambiguation.test.mjs
node --test tests/nara-usage-guides-questions.test.mjs
node scripts/nara-customer-quality-challenge.mjs
```

GitHub Actions todavía no aporta ejecución válida: los trabajos consultados
terminaron como fallo sin pasos ni registros útiles. No declarar PASS de CI.
No hay merge, despliegue, cambios de configuración remota ni entrenamiento
de un modelo conversacional generativo.

## Bloque 4 — auditoría de 1,000 preguntas y rutas seguras

Evaluación aislada del código de recuperación contra las 61 guías locales.
El módulo de URL se sustituyó para la prueba; NO es QA Node/CI ni validación HTTP real.

| Métrica | Resultado |
|---|---:|
| Preguntas del banco | 1,000 |
| Con extracto candidato (no necesariamente correcto) | **133** |
| Abstenciones sin evidencia suficiente | **867** |
| Extractos ajenos a la fuente citada | **0** |
| Casos del banco dirigidos por reglas específicas | **1** |
| Respuestas verificadas por personas | **0** |

Se corrigieron tres rutas imprecisas detectadas al ampliar el conjunto:
- #269: vacaciones desde Pocket no equivale al flujo general de Time Off.
- #402: alerta de exceso de horas extra no equivale al rango de solicitud.
- #466: configurar antigüedad mínima no equivale a solicitar vacaciones.

El test tests/nara-customer-question-routing-bank.test.mjs impide nuevos
desvíos sobre las 1,000 preguntas sin revisión explícita; el evaluador
scripts/nara-customer-question-coverage.mjs registra routeRuleId en su
cola CSV y reporte JSON. Solo #43 (recuperación de contraseña) activa
una regla específica en el banco tras la corrección.

En la misma evaluación aislada, regresión 134/134; challenge 24/24
con la FAQ exacta; ocho negativas mantienen abstención. El challenge
se utilizó para ajustar las reglas y NO es evaluación independiente.

Categorías sin extractos candidatos (0/20): #31 formación por puesto,
#36 Harkat prospectos, #37 Harkat clientes, #38 campañas masivas.
Las preguntas sobre funciones internas o hipotéticas no autorizan
publicar procesos privados en la web.

Se dejó un registro estructurado en
docs/nara/customer-1000-quality-audit-20261116.json.

Comandos pendientes de ejecutar en un checkout real:

```sh
node --test tests/nara-faq-intent-disambiguation.test.mjs tests/nara-customer-question-routing-bank.test.mjs tests/nara-usage-guides-questions.test.mjs
node scripts/nara-customer-quality-challenge.mjs
node scripts/nara-customer-question-coverage.mjs
```

Las 133 candidatas requieren revisión semántica y las 867 abstenciones
requieren clasificación humana: documentación faltante, dato privado,
producto no disponible o consulta verdaderamente fuera de alcance.
Sin pruebas Node, sitemap en vivo, QA autenticado, merge ni despliegue.

## Bloque 5 — control de pertinencia y cola completa

Además de verificar que una cita exista en una página, Nara ahora aplica
un control conservador de tema/fuente (`lib/nara/evidence-topic-guard.mjs`).
En la auditoría local de las 1,000 consultas había 14 extractos de guía
literalmente auténticos pero claramente ajenos a la pregunta. Ejemplos:
- Crear una cuenta respondido con crear una política Time Off (#21).
- Registrar cuenta con correo personal respondido con una invitación (#22).
- Cambiar nombre visible respondido con publicar un portafolio (#62).
- Horario laboral respondido con crear una carpeta (#301).
- Tamaño máximo de archivo sin ningún tamaño concreto (#243).

Si se detecta un conflicto fuerte, se devuelve **sin evidencia** sin
sustituirlo por otra fuente adivinada. `tests/nara-evidence-topic-guard.test.mjs`
congela 14 errores detectados fuera del challenge y conserva consultas
que sí son propias de la guía. No se ha demostrado que todos los
extractos restantes respondan correctamente.

### Auditoría provisional de las 1,000 preguntas

| Clasificación de trabajo | Casos |
|---|---:|
| Extracto candidato: requiere validar respuesta y fuente | 119 |
| Bloqueada por filtro de alcance de pregunta | 3 |
| Posible flujo comercial/interno: revisar antes de documentar | 79 |
| Abstención con palabras relacionadas a alguna guía pública | 138 |
| Abstención sin guía pública claramente relacionada | 661 |
| **Total** | **1,000** |

Estos grupos son **etiquetas preliminares**, no datos de entrenamiento
supervisados ni verificación de funcionalidades. Las coincidencias léxicas
no se conectan al recuperador y no se muestran como fuentes a usuarios.

Archivos: `scripts/lib/nara-customer-triage.mjs`,
`tests/nara-customer-triage.test.mjs` y
`docs/nara/customer-1000-triage-20261116.json` (las 1,000 filas).
Al ejecutar `node scripts/nara-customer-question-coverage.mjs` en un
checkout del repositorio se regeneran los reportes y las colas CSV/JSON
en `.cache` sin alterar el producto.

### Regresiones observadas en el evaluador aislado

- 134/134 fuentes de la regresión existente.
- 24/24 FAQ exactas del challenge de desarrollo (no ciego).
- 8/8 preguntas negativas sin respuesta ni fuentes.
- 119 extractos candidatos; 881 abstenciones.
- 0 etiquetas de respuesta aprobadas por revisión independiente.

**Limitaciones:** prueba JS aislada con adaptador simplificado de URL;
no se ha ejecutado la suite Node del checkout, QA autenticado ni
verificación de URLs del sitio publicado. Sin merge ni despliegue.

### Siguiente puerta de calidad

Revisar las 119 respuestas candidatas con el contenido de las
pantallas reales; distinguir las 881 abstenciones por disponibilidad
del módulo, documentación faltante o alcance privado antes de
publicar nuevas guías. Congelar un conjunto nuevo de validación
independiente: el challenge utilizado durante desarrollo no prueba
generalización ni certificación de Nara.

## Bloque 6 — revisión de pertinencia de preguntas con citas incorrectas

Se examinó el banco de respuestas candidatas del bloque anterior y se
encontraron **45 pares pregunta/fuente adicionales** cuyas citas eran
reales, pero su contenido no respondía a la consulta. Estos diagnósticos
son revisión asistida por IA y NO verificación humana independiente.

Ejemplos: cambiar el correo de registro → recuperar contraseña (#33);
cargar un contrato de empleado → ver contratos en Perfil (#221);
consultar la jerarquía de responsables → encuesta trimestral (#185);
cálculo de horas extra en festivos → política Time Off (#399);
capacitar a responsables antes que empleados → kit de empleabilidad (#988).

Se creó `lib/nara/known-mismatched-question-sources.mjs`, que conserva
las 45 preguntas exactas, sus fuentes rechazadas y la razón. Es una
lista de controles negativos (no contiene respuestas ficticias).
`lib/nara/evidence-topic-guard.mjs` la utiliza para abstenerse SOLO si
se repite el mismo par pregunta y fuente. Un cambio de contenido en la
guía rechazada exige reevaluación; NO se afirma generalización a
paráfrasis ni se bloquean todas las consultas del módulo.

`tests/nara-known-mismatched-sources.test.mjs` comprueba las 45
abstenciones y que varias preguntas comunes siguen respondiéndose.

### Resultado de comprobación aislada, NO certificación

| Señal | Resultado |
|---|---:|
| Candidatas iniciales | 133 |
| Rechazadas por filtros temáticos generales | 14 |
| Rechazadas por revisión preliminar de fuente | 45 |
| **Candidatas todavía por validar** | **74** |
| **Abstenciones sobre las 1,000 preguntas** | **926** |
| Regresión de fuentes esperadas | 134/134 |
| Challenge de desarrollo, FAQ esperadas | 24/24 |
| Seguridad, negativas sin fuente | 8/8 |
| Respuestas certificadas con revisión independiente | **0** |

El registro `docs/nara/customer-1000-quality-audit-20261116.json`
y la cola `docs/nara/customer-1000-triage-20261116.json` se actualizaron.
Triaging provisional: 74 candidatas, 3 fuera de alcance, 80 para
revisión comercial/interna, 156 con pistas léxicas de guías, 687 sin
guía relacionada clara. Estas pistas no autorizan publicaciones ni
respuestas en producción.

**Pendiente:** pruebas Node y verificación del código del navegador,
diagnóstico de fallos de GitHub Actions (sin pasos/logs útiles),
validación semántica independiente de las 74 candidatas, revisión de
926 abstenciones, contraste con guías realmente publicadas y
evaluación nueva de paráfrasis nunca utilizada para ajustar reglas.

Esta rama sigue en borrador: no merge, despliegue, SQL remoto,
cambios de permisos ni activación neuronal.

## Bloque 7 — revisar 74 candidatas, rescatar 6 y probar lenguaje nuevo

Se revisaron las 74 candidatas del bloque previo con sus extractos
públicos. En 6 casos había FAQ existentes más apropiadas, pero la
recuperación general daba un extracto demasiado amplio o incompleto:
- #44: enlace de recuperación caducado.
- #61: ubicación del Perfil personal en PC y teléfono.
- #241: subir archivos personales desde Documentos.
- #292: quién aprueba una corrección de asistencia.
- #381: cómo pedir autorización de horas extra.
- #385: quién autoriza una solicitud de tiempo extra.

Se añadieron reglas de alta precisión que solo devuelven la FAQ literal
de la guía pública correcta; si la FAQ se retira se abstienen.
Tests: `tests/nara-bank-faq-recovery.test.mjs`; se actualizó también
`tests/nara-customer-question-routing-bank.test.mjs` para requerir
las siete reglas conocidas del banco (incluida #43 ya existente).

Se catalogaron **37 cruces pregunta-fuente adicionales** cuya respuesta
no demostraba el dato preguntado (p. ej. editar vacaciones pendientes,
importar calendarios, acceso a la API, reducción de usuarios y canales
de avisos). El registro negativo de
`lib/nara/known-mismatched-question-sources.mjs` suma **82** pares
observados: ningún veto concede información nueva ni se extrapola de
forma automática a toda paráfrasis. Las pruebas de ese inventario se
ampliaron a 82 casos.

### Evaluación del banco, aislada (NO independiente ni producción)

| Señal | Resultado |
|---|---:|
| Preguntas totales | 1,000 |
| Extractos candidatos restantes | **37** |
| Abstenciones | **963** |
| Citas evidentemente ajenas bloqueadas desde la primera revisión | 96 |
| Fuente esperada en regresiones existentes | 134/134 |
| FAQ esperada en challenge usado durante el desarrollo | 24/24 |
| Preguntas negativas sin respuesta | 8/8 |
| Correctas certificadas por evaluadores independientes | 0 |

La cola completa se recalculó en
`docs/nara/customer-1000-triage-20261116.json`: 37 candidatas,
3 preguntas bloqueadas por alcance, 80 de revisión comercial/interna,
172 con pista léxica de guía pública y 708 sin guía relacionada clara.
La clasificación es provisional. No demuestra que una función esté
implementada y ninguna pista genera respuestas.

### Nuevas paráfrasis: límite real de generalización

Se creó `docs/nara/paraphrase-shadow-v1.json` con **29 preguntas
nuevas y sin coincidencias literales** con las 1,000 del banco, las
134 de regresión y las 24 del challenge anterior.
Es un conjunto redactado por el asistente; **NO es ciego ni revisado
independientemente**. No se utilizó para ajustar el motor.

Resultado de la prueba aislada del motor actual:
- **2/29** FAQ exactas esperadas.
- **6/29** con fuente esperada (de esas, 4 no recuperaron la FAQ).
- **2/29** con fuente equivocada.
- **21/29** abstenciones.

Esto demuestra que el 24/24 del challenge de desarrollo refleja
una muestra conocida y NO prueba comprensión de nuevas redacciones.
El nuevo script `scripts/nara-paraphrase-shadow-eval.mjs` genera
el informe en `.cache/nara-paraphrase-shadow-report.json` sin
entrenamiento ni publicación. Para exigir su cumplimiento manualmente:

```sh
node scripts/nara-paraphrase-shadow-eval.mjs
node scripts/nara-paraphrase-shadow-eval.mjs --strict
node --test tests/nara-bank-faq-recovery.test.mjs tests/nara-known-mismatched-sources.test.mjs tests/nara-paraphrase-shadow.test.mjs
```

Un prototipo exploratorio de similitud TF-IDF de caracteres sobre las
287 FAQ públicas, sin integración ni despliegue, obtuvo 4/29 FAQ
exactas en esas paráfrasis pero mostró tres fuentes incorrectas en
134 regresiones; **NO se recomienda integrarlo** sin más control
de calidad y validación humana independiente.

Bloque pendiente: mejorar recuperación con un candidato independiente
sin sobreajustar el nuevo conjunto y validar en checkout Node,
sitemap HTTP y sesión real. GitHub Actions sigue sin dar una suite
usable; PR borrador, SIN merge ni despliegue.

## Bloque 8 — paráfrasis seguras y sugerencias para revisión

Se corrigieron dos confusiones de citas en preguntas nuevas:
comprobantes de firma confundidos con archiveros de equipo y avisos
generales confundidos con alertas de asistencia. El recuperador
continúa siendo extractivo y se abstiene ante ambas fuentes erróneas.

Evaluación aislada de 29 paráfrasis nuevas, después del cambio:
6 fuentes esperadas, **2 FAQ exactas**, **0 fuentes equivocadas** y
23 abstenciones. Esto mejora la seguridad, no la comprensión.

Se desarrolló un experimento **exclusivamente offline** para sugerir
FAQ a revisores, basado en n-gramas y términos de las 287 FAQ públicas.
Con los umbrales experimentales (.40 de similitud, .20 de margen):
114/134 fuentes aceptadas entre las sugerencias de regresión;
12/24 fuentes esperadas en el challenge; 4/29 en paráfrasis;
8/8 negativas sin pistas revisables. En el banco completo:
47 pistas para revisión (33 eran abstenciones actuales).

**NO integrar el candidato**: entre esas 47 pistas hay falsos
parecidos evidentes, como #26 (activación→Mentorías), #297
(marcar salida→Offboarding) y #314 (turnos→Kit de empleabilidad).
Ni un número de similitud alto ni la fuente pública bastan para
contestar de forma segura.

Artefactos:
- `scripts/lib/nara-faq-review-candidate.mjs` y
  `scripts/nara-faq-review-candidate-eval.mjs`: sugerencias offline;
  no importados por Nara en ejecución.
- `tests/nara-faq-review-candidate.test.mjs`: integridad y seguridad
  del candidato sin generación de respuestas.
- `docs/nara/FAQ_REVIEW_CANDIDATE_EXPERIMENT_20261116.md`: resultados,
  errores reales y condiciones de promoción.

Verificaciones de código: JS aislado con fuentes de GitHub,
sin tests Node completos ni QA independiente. Estado PR: borrador.
Sin merge, despliegue, envíos, SQL remoto ni modelo generativo nuevo.

## Bloque 11 — comprobación de pertinencia y reparación de pruebas

Se rescata la pregunta #941 («¿Cómo contrato un plan de pago?») con la
FAQ pública exacta «¿Cómo mejoro mi organización a un plan de pago?»,
no con instrucciones de invitaciones. Si la FAQ deja de estar publicada,
la regla se abstiene en vez de inventar un paso. Se agregaron tests
de extracción y ruta del banco.

Se bloquean cuatro respuestas incompletas: #259 (registro de aperturas
de documentos), #383 (horas extra antes de iniciar el turno), #511
(permisos con/sin saldo) y #523 (festivos de otro país). Las guías
existentes no respaldaban la afirmación exacta.

Se corrigió un fallo comprobable en
`tests/nara-known-mismatched-sources.test.mjs`: validaba 82 elementos
pero exigía 45 identificadores únicos. Ahora comprueba 86/86 casos.

**Reevaluación aislada del código de GitHub:** 33 candidatas,
967 abstenciones, 134/134 regresiones de fuente, 24/24 casos del
challenge, 8/8 controles negativos y 0 fuentes equivocadas en
29 paráfrasis (solo 2/29 FAQ exactas). **No** son pruebas Node completas
ni validación humana independiente.

Se creó la cola canónica
`docs/nara/NARA_CANDIDATE_EVIDENCE_QUEUE.json` para evitar
filenames obsoletos por cada cambio de conteo.
Estado: **0/1,000 certificadas**; PR draft, sin merge ni despliegue.
