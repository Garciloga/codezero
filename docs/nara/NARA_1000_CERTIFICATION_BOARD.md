# Tablero de certificación de las 1,000 preguntas

**Corte:** 2026-11-16 · PR #722, borrador · Resultado de revisión independiente: **0 / 1,000**.

Este tablero representa la cola de calidad, no una certificación del producto. Las respuestas candidatas deben contrastarse con la función real y las guías publicadas; las abstenciones también necesitan dictamen independiente.

## Resumen

| Estado provisional | Cantidad |
|---|---:|
| Extractos candidatos no aprobados | 32 |
| Alcance privado/bloqueado por filtro | 3 |
| Flujo comercial o interno a revisar | 80 |
| Abstención con pistas léxicas de guías | 177 |
| Sin guía pública claramente relacionada | 708 |
| **Total** | **1,000** |
| **Certificados por revisión independiente** | **0** |

## Cobertura por categoría

| # | Tema | Candidatas | Abstenciones | Dictámenes certificados |
|---:|---|---:|---:|---:|
| 1 | Descubrimiento y propuesta de valor | 0 | 20 | 0 |
| 2 | Registro y activación | 0 | 20 | 0 |
| 3 | Inicio de sesión y recuperación | 2 | 18 | 0 |
| 4 | Cuenta personal y perfil | 1 | 19 | 0 |
| 5 | Navegación y espacios de trabajo | 0 | 20 | 0 |
| 6 | Creación de organizaciones | 0 | 20 | 0 |
| 7 | Configuración de empresa y sucursales | 0 | 20 | 0 |
| 8 | Invitaciones y alta de empleados | 0 | 20 | 0 |
| 9 | Roles y permisos | 1 | 19 | 0 |
| 10 | Directorio, departamentos y equipos | 0 | 20 | 0 |
| 11 | Expediente del empleado | 0 | 20 | 0 |
| 12 | Contratos laborales | 0 | 20 | 0 |
| 13 | Documentos y archivos | 2 | 18 | 0 |
| 14 | Experiencia Pocket | 0 | 20 | 0 |
| 15 | Registro de asistencia: Clock In y Clock Out | 2 | 18 | 0 |
| 16 | Turnos, horarios y jornadas | 0 | 20 | 0 |
| 17 | Pausas, comidas y descansos | 1 | 19 | 0 |
| 18 | Control de presencia: GPS y QR | 2 | 18 | 0 |
| 19 | Trabajo remoto y conectividad | 2 | 18 | 0 |
| 20 | Horas extra y solicitudes | 4 | 16 | 0 |
| 21 | Alertas y seguimiento del tiempo | 0 | 20 | 0 |
| 22 | Aprobaciones y responsables | 0 | 20 | 0 |
| 23 | Solicitudes de vacaciones | 1 | 19 | 0 |
| 24 | Políticas de vacaciones y beneficios | 2 | 18 | 0 |
| 25 | Saldos, acumulación y vencimientos | 0 | 20 | 0 |
| 26 | Incapacidades, permisos y ausencias especiales | 2 | 18 | 0 |
| 27 | Festivos y calendarios laborales | 0 | 20 | 0 |
| 28 | Coordinación entre ausencias y asistencia | 0 | 20 | 0 |
| 29 | Reportes de asistencia y control horario | 0 | 20 | 0 |
| 30 | Formación y catálogo de cursos | 0 | 20 | 0 |
| 31 | Formación por puesto y rutas de aprendizaje | 0 | 20 | 0 |
| 32 | Habilidades y competencias | 0 | 20 | 0 |
| 33 | Evaluaciones y evidencia de aprendizaje | 1 | 19 | 0 |
| 34 | Prisma y decisiones basadas en evidencia | 0 | 20 | 0 |
| 35 | Garciloga Talent | 0 | 20 | 0 |
| 36 | Harkat: prospectos y oportunidades | 0 | 20 | 0 |
| 37 | Harkat: clientes y gestión comercial | 0 | 20 | 0 |
| 38 | Centro de comunicaciones y campañas masivas | 0 | 20 | 0 |
| 39 | Correos, plantillas y entregabilidad | 0 | 20 | 0 |
| 40 | Nara: asistente, conocimiento y límites | 1 | 19 | 0 |
| 41 | Paneles, indicadores y analítica | 0 | 20 | 0 |
| 42 | Notificaciones, solicitudes e inbox | 1 | 19 | 0 |
| 43 | Android, móvil y accesibilidad | 0 | 20 | 0 |
| 44 | Idiomas, monedas y operación internacional | 0 | 20 | 0 |
| 45 | Integraciones, importaciones y exportaciones | 1 | 19 | 0 |
| 46 | Seguridad, privacidad y control de datos | 1 | 19 | 0 |
| 47 | Planes, precios y funciones incluidas | 3 | 17 | 0 |
| 48 | Pagos, facturación y suscripciones | 1 | 19 | 0 |
| 49 | Soporte, errores y resolución de problemas | 1 | 19 | 0 |
| 50 | Implementación, migración y salida del servicio | 0 | 20 | 0 |

## Prioridad de revisión

Las categorías de privacidad (46), planes y precios (47), pagos (48), Time Tracking (15–22), Time Off (23–29), Nara (40) y comunicaciones/Harkat (36–39) requieren comprobar permisos, exactitud y disponibilidad antes de publicar instrucciones.

**Pruebas de desarrollo disponibles:** 135 regresiones, 24 casos de challenge, 8 negativas; el conjunto de 29 paráfrasis mostró baja generalización. Estas pruebas se analizaron mediante evaluador JavaScript aislado, NO la suite Node/CI en checkout.

**Bloqueadores:** pruebas completas con resultado positivo; verificación HTTP/sitemap de 61 guías; decisión sobre 32 respuestas candidatas; clasificación y revisión de 968 abstenciones; dos revisiones independientes por consulta; aprobación final del propietario.

El control automático está en `scripts/nara-customer-certification-gate.mjs`; el protocolo y las reglas de aceptación están en `docs/nara/NARA_1000_CERTIFICATION_PROTOCOL.md`.

**Estado de liberación:** NO GO. Sin merge ni despliegue.

## Evidencia y prioridades actualizadas

- **61/61 guías previstas en el sitemap del código**, pero **0/61
  verificadas por HTTP externo** en esta conversación.
- **33 extractos públicos literales** quedaron en la cola
  `NARA_CANDIDATE_EVIDENCE_QUEUE.json`; ninguna decisión se ha
  certificado de forma independiente.
- **CI y Security fallan también en main**, con jobs sin pasos ejecutados
  recuperables; la causa es desconocida.
- Crawler de solo lectura y tests añadidos. No se han ejecutado las
  pruebas Node del repositorio ni un crawl completo de producción.

**Estado inalterado: NO GO, 0/1,000 certificadas.**

## Bloque 11 — código real y recuperación de fuentes

- **33** respuestas candidatas y **967** abstenciones tras corregir cuatro citas
  insuficientes (#259, #383, #511, #523). La pregunta #941 sobre contratar
  un plan usa ahora la FAQ literal de mejora de la organización gratuita.
- **86** pares pregunta/cita incorrectos quedaron como controles negativos.
- Siete candidatas tienen **trazas de código**, NO certificaciones:
  #43 (restablecer contraseña), #282 (widget de ficha), #322 (regreso de
  descanso), #381 (solicitar horas extra), #922 (5 empleados Free),
  #924 (asistencia Free) y #941 (mejora de plan).
- Cada traza fija archivos, líneas, literales de interfaz y hash Git;
  `tests/nara-static-source-traces.test.mjs` comprueba su integridad.
- Las fuentes estáticas no demuestran permisos, uso real ni páginas publicadas.

**Certificaciones humanas independientes: 0/1,000.** La PR no está
aprobada para despliegue.

## Bloque 12 — cola exhaustiva de abstenciones (estado vigente)

- **32** respuestas candidatas pendientes y **968** abstenciones pendientes.
- **87** citas no pertinentes documentadas; ninguna responde sin evidencia.
- Se añadió una FAQ real de Time Off para configurar beneficios con
  acumulación y permisos «Sin saldo acumulable / sin límite anual».
- Se bloquearon dos citas que no daban respuesta a «hora incorrecta
  en una checada» ni «notificaciones Android».
- `NARA_ABSTENTION_REVIEW_QUEUE.json` distribuye **las 968** consultas
  en cinco colas de revisión: 3 privadas, 87 citas improcedentes,
  79 internas/comerciales, 138 con pista de guía existente,
  661 que requieren revisión de producto o una guía nueva.
- `scripts/nara-abstention-review-queue.mjs` genera reportes JSON y CSV
  seguros para revisión humana. No publica guías ni aprueba preguntas.
- **135/135** regresiones de fuente en evaluación aislada;
  **24/24** del challenge de desarrollo y **8/8** controles negativos.
- QA real de permisos, sitio HTTP, Node CI, doble revisión y aprobación
  independiente siguen pendientes. **0/1,000 certificadas**.

## Bloque 14 — ampliación de trazabilidad, sin aprobación humana

- Nuevas trazas pendientes para **#907** (rectificación de datos),
  **#927** (mínimo de seats), **#175** (historial de roles y permisos)
  y **#787** (citas de fuentes Nara), con 35 anclajes verificados
  contra ocho archivos de código real.
- El total de trazas técnicas aumenta a **14/32** candidatas.
  Fuente: `NARA_7_STATIC_SOURCE_TRACES.json` (7),
  `NARA_TIME_OFF_STATIC_SOURCE_TRACES.json` (3)
  y `NARA_PRIVACY_BILLING_ACCESS_SOURCE_TRACES.json` (4).
- Persisten **32 candidatas sin revisión independiente**, **968 abstenciones
  sin dictamen** y **0/1000 certificaciones**.
- La validación de código fue aislada, las pruebas Node/CI y QA de
  sesiones, permisos/tenant, API y sitio público siguen pendientes.
  Sitio HTTP público: **0/61 verificadas** debido a inaccesibilidad
  desde la herramienta; no equivale a afirmar fallo del sitio.

**Estado: NO GO.** Sin merge ni despliegue.

## Bloque 15 — 31 trazas y una pregunta semánticamente pendiente

- Se incorporaron **17** nuevas trazas de código para #341, #345,
  #365, #366, #292, #382, #385, #395, #44, #61, #442, #504,
  #241, #247, #825, #887 y #961.
- El acumulado es **31/32** candidatas con referencias estáticas,
  sin aprobación: el nuevo test `nara-block15-static-source-traces.test.mjs`
  está escrito pero NO ejecutado en checkout real.
- **#651** sigue en `NARA_651_PRACTICE_ASSESSMENT_REVIEW.json`:
  la práctica guiada no demuestra evaluación oficial ni acreditación
  de habilidades. Se requiere rastrear la evaluación formal antes de
  decidir si la pregunta puede contestarse o necesita abstención.
- **0/1,000 certificaciones**; se mantiene el banco de
  **32 candidatas + 968 abstenciones** sin dictámenes humanos.
  La prueba de código no reemplaza permisos/tenant, QA autenticado,
  validación de HTTP público, CI y revisión independiente.

**Estado: NO GO.** Sin merge ni despliegue.

## Bloque 16 — 32/32 con trazas de código, NO certificadas

- La pregunta #651 se investigó contrastando `/practice` y
  `/role-training`. La práctica libre no acredita competencias;
  la formación por puesto contempla revisión humana condicionada a
  flags de entorno y a los permisos del usuario.
- Paquete nuevo: `NARA_651_FORMAL_ASSESSMENT_SOURCE_TRACE.json`,
  con **31/31 anclajes** cotejados con código real.
- Comprobación transversal de **32/32 IDs únicos** documentados en
  nueve archivos de trazas, con **202 anclajes**. Se añadió
  `tests/nara-all-32-static-source-traces.test.mjs`, NO ejecutado
  aún sobre el checkout completo.
- Todas estas trazas son evidencia estática, no QA de uso real
  ni garantía de publicación, seguridad o corrección semántica.
- **32 candidatas no certificadas + 968 abstenciones sin dictamen
  = 0/1,000 certificaciones independientes.** Continúan pendientes
  controles globales y revisión de dos personas.

**NO GO.** La rama sigue en borrador; sin merge ni despliegue.

## Bloque 17 — primera clasificación de P0 de privacidad

- De **968** abstenciones previas, **76 P0** separadas para revisión:
  **19 roles, 20 contratos, 18 documentos, 19 seguridad y privacidad**.
- Casos originales: **59** sin guía confirmada, **14** con posible guía
  aún no comprobada semánticamente y **3** citas incompatibles.
- **12/76** casos con inspección de código inicial; **49/49** extractos
  de fuente coinciden con sus líneas y SHA en revisión aislada.
  No se ha aprobado ninguna de esas 12 preguntas.
- Dos nuevas FAQ de la rama: **#161** (alcance de roles) y **#905**
  (dónde está el aviso de privacidad). Añadidas al corpus de regresión;
  todavía **sin Node, HTTP ni revisión independiente**.
- Paquete de auditoría:
  `NARA_P0_PRIVACY_ABSTENTION_TRIAGE.json`;
  prueba `tests/nara-p0-privacy-abstention-triage.test.mjs` (NO RUN).
- Mantener bloqueadas las afirmaciones amplias sobre separación de
  tenants, cifrado, procesamiento de datos por proveedores o
  aprobación automática de documentación.
- **0/1000 certificaciones independientes**. Los **32/968** del tablero
  son el último snapshot ANTERIOR a las FAQ; re-ejecutar cobertura.
  Estado NO GO, sin merge ni despliegue.

## Bloque 18 — contratos y privacidad del expediente

- Revisión técnica de **20/20** abstenciones P0 de contratos laborales,
  con **163/163** referencias de código comparadas con su SHA y línea.
- **10** flujos sustentados en código, **8** con límites/flujos
  distintos y **2** funciones sin confirmar (avisos de vencimiento
  y plantillas de nuevos contratos).
- Guía de borrador `administrar-contratos-laborales` con **6 FAQ** y
  **3** nuevos casos en el corpus de regresión; Node **NOT RUN**,
  sin publicar/verificar la página con HTTP.
- La firma simple del archivero general no debe confundirse con
  firma laboral avanzada ni automatización contractual.
  Responsable/administrador y empleado tienen permisos distintos;
  gerente/supervisor no recibe contratos privados de RR. HH.
  por ser líder.
- Auditoría: `NARA_P0_HR_CONTRACTS_SOURCE_AUDIT.json`;
  prueba `tests/nara-p0-hr-contracts-source-audit.test.mjs` (NO RUN).
- Distintos P0 con inspección estática inicial: **31/76 = 40.8%**;
  los restantes **45** requieren revisión de fuentes. Ninguno
  tiene aprobación independiente.
- Las **968 abstenciones** y **32 candidatas** son conteos del
  último snapshot anterior a las nuevas FAQ. Recalcular cobertura
  del banco completo antes de reportar resultados actualizados.

**Certificaciones formales: 0/1000. NO GO.** Sin merge ni despliegue.

## Bloque 19 — 63/76 P0 inspeccionadas, sin certificación

- Se inspeccionaron **18** abstenciones de documentos:
  **5** flujos en código, **9** con restricciones y
  **4** funciones sin confirmar, con **119/119** anclajes.
- Se inspeccionaron **19** abstenciones de roles:
  **5** flujos en código, **9** limitados y
  **5** controles sin confirmar, con **147/147** anclajes.
- Se añadieron dos FAQ #243 (tamaños de archivo) y
  #245 (archivos por persona/equipo) en guías existentes;
  dos casos nuevos en `usage-guide-questions.json`.
- Dos tests de integridad nuevos, **Node NOT RUN**;
  fuente estática no equivale a verificación de la API,
  RLS, sesión o navegador.
- Mantener bloqueados: apertura vs descarga de archivo;
  notificación automática por vencimiento; compartir
  con una única persona concreta; reemplazo versionado;
  carga masiva de departamento; permisos autoconcedidos,
  revocación de sesiones, autoaprobación y recuperación
  de cuentas sin otro administrador.
- **63/76** P0 con inspección de fuente inicial
  (**82.9%**); **13** casos de seguridad aún pendientes
  de auditoría específica.
- **0/1,000** certificaciones; **32/968** es snapshot
  de cobertura anterior a las FAQ nuevas y se debe
  recalcular. Sin revisión independiente, Node,
  QA multitenant o publicación web.

**PR #722: borrador; NO GO.** Sin merge ni despliegue.

## Bloque 20 — P0 con evidencia inspeccionada al 100%; 0 certificaciones

- 13 preguntas de seguridad/privacidad faltantes revisadas
  con **139/139** anclajes de fuente correctos:
  3 con información documental, 7 con alcance limitado,
  3 con garantía no confirmada (#904 TLS, #913 terceros,
  #914 respaldos/restauración).
- Cuatro FAQ propuestas en la guía de privacidad ya
  existente (#908, #915, #917, #920) y cuatro entradas
  de regresión; nuevas pruebas:
  `tests/nara-p0-security-remaining13-source-audit.test.mjs`
  (**Node NO RUN**).
- **76/76** preguntas P0 con análisis técnico inicial
  y una limitación o referencia registrada, sin
  duplicados ni huecos de ID. Ninguna cuenta con
  dos revisores ni pruebas autenticadas de seguridad.
- **No anunciar** certificación ISO, residencia fija
  de datos, cifrado específico, restauración garantizada,
  retención uniforme, revocación inmediata de sesiones
  o investigación de incidentes con SLA.
- Cifras **32 candidatas / 968 abstenciones**:
  snapshot anterior a todas las FAQ nuevas;
  volver a correr el banco completo para conocer
  la cobertura actual. La validación pública de
  las guías y Node/CI sigue pendiente.

**CERTIFICACIÓN GLOBAL 0/1,000 — NO GO.**
PR #722 sigue en borrador, sin merge ni despliegue.

## Bloque 21 — 14 coincidencias exactas, no 14 certificaciones

- Se comparó la lista **completa de 1,000 preguntas**
  con las preguntas de FAQ escritas en las guías:
  **14/1,000 coincidencias textuales exactas**
  bajo normalización; **986** carecen de
  coincidencia *literal* (lo que NO equivale
  automáticamente a abstención).
- Inventario actualizado: **63 guías, 302 FAQ,
  146 preguntas de regresión**.
- Se dividió la guía de privacidad de
  **10** preguntas en dos guías (6 y 4).
  Cada guía cumple el límite del test (4–7),
  y todas tienen regresión asignada.
- Gate y crawler HTTP corregidos de **61 a
  63** guías; test de certificación corregido
  de **7 a 32** trazas.
- La excepción de 87 citas erróneas ahora
  bloquea cada **par pregunta/fuente**,
  no toda recuperación posterior para esa
  pregunta. La fuente errónea de #221
  sigue explícitamente rechazada.
- Evidencia estática:
  `NARA_1000_BLOCK21_EXACT_FAQ_ALIGNMENT.json`
  y `tests/nara-block21-faq-alignment.test.mjs`
  (**no ejecutado en Node**).
- El reporte real de recuperación de 1,000
  preguntas requiere ejecutar
  `node --experimental-strip-types scripts/nara-customer-question-coverage.mjs`
  en checkout de la misma rama. Ni Node ni
  HTTP se ejecutaron aquí. GitHub no reportó
  workflow/checks en el commit consultado.
- 76/76 P0 con investigación estática inicial,
  0/1,000 dictámenes de certificación, sin
  verificación de permisos o tenants en sesión real.
  **32/968** es un snapshot *anterior* a los cambios.

**NO GO — PR #722 sigue en borrador y sin despliegue.**

## Bloque 22 — QA real preparada, todavía no ejecutada

- El runner de **1,000 preguntas** ahora
  genera `.cache/nara-customer-question-coverage-delta.json`,
  con conteos de nuevas fuentes, citas
  perdidas, retención de citas,
  abstenciones, integridad y parejas
  de fuentes ya descartadas.
- **14** coincidencias FAQ de fuente
  del bloque 21 pasan a una prueba
  real del motor con exigencia de guía
  exacta y respuesta completa;
  no se afirma que hayan pasado.
- Las **3 preguntas P0** sin garantía
  técnica real verificada (#904, #913,
  #914) tienen abstención estricta
  en el motor y una prueba específica;
  no se bloquearon preguntas ordinarias
  sobre privacidad.
- **3 archivos nuevos de pruebas**
  y módulo comparador de 1,000,
  todos guardados en el PR.
- **No se ejecutaron pruebas Node** ni
  la recuperación de 1,000 preguntas:
  no existe un checkout privado disponible
  en el entorno; el commit observado no
  expuso runs de GitHub Actions.
- El histórico **32/968** no se promueve
  a nuevo resultado. La cobertura
  estática **14/1,000 FAQ textualmente
  coincidentes** tampoco es métrica
  de recuperación. El resultado vivo
  del motor sigue **NO MEDIDO**.
- **0/1,000 certificadas** y
  **0/76 P0 con revisión independiente**.
  Espera evidencia en el mismo SHA,
  revisión de QA por tenant, HTTP y
  dos personas antes de habilitar producción.

**PR #722: abierto en draft, NO GO.
Sin merge ni despliegue.**
