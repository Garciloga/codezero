# detroid · Perfil vivo y decisiones profesionales
Fecha: 26 de octubre de 2026.
Estado: alcance aprobado e implementación parcial en la rama detroid. Incluye motor, recorrido/análisis/alternativas, API personal sandbox, página/formulario y componentes canónicos de competencias con procedencia en las superficies existentes. El análisis también propone prácticas vinculadas a las decisiones recorridas, con objetivo y criterio de revisión, sin asignarlas ni marcarlas completadas. El participante puede consultar la devolución humana y sus correcciones en el historial de su entrega, sin interpretar el registro de revisión como aprobación automática. La lista privada de intentos permite recuperar el recorrido sin conservar su enlace, volviendo a autorizar cada apertura. Inventario focal en [B0-RECONCILIATION-20261026.md](./B0-RECONCILIATION-20261026.md). Estado y límites actuales en [PROGRESS.md](./PROGRESS.md); sin despliegue de este PR.

## Roadmap de integración transversal · 26 octubre 2026

Plan técnico aprobado para incorporar sin duplicidades **G3 mapa universal de competencias, G2 Academia adaptativa, G6 pasaporte profesional, G13 gemelo digital de competencias y G17 laboratorio corporativo**. Contratos, lotes B0–B7, dependencias D1–D14, gates de QA y límites en [INTEGRATION-ROADMAP-20261026.md](./INTEGRATION-ROADMAP-20261026.md). **B1 y el enlace académico B2 tienen componentes implementados; ningún epic completo ni despliegue.** El estado de lectura canónica, candidatos y envío/revisión se documenta en [B1 servidor](./B1-SERVER-READER-20261026.md), [B1 procedencia](./B1-DECISION-EVIDENCE-20261026.md) y [B2 académico](./B2-ACADEMIC-EVIDENCE-20261026.md).

## Objetivo
Conectar decisiones, consecuencias, evidencias, evolución de competencias, recomendaciones y seguimiento. Explorar desarrollo entre puestos, entre todos los puestos del catálogo, con Customer Success → Account Manager como caso inicial de validación, mediante prácticas observables y revisión humana. Marca pública: Garciloga. Nombre del PR: detroid.

## Experiencia visual solicitada
Referencia aportada por el propietario: 80789.jpg, diagrama ramificado con recorrido destacado, alternativas atenuadas, finales y controles de desplazamiento/zoom. Usar una composición original coherente con Garciloga; no reutilizar imágenes ni personajes del videojuego.
- Árbol navegable con inicio, decisiones, alternativas, consecuencias inmediatas y diferidas, convergencias y finales.
- Resaltar la ruta realmente tomada. Diferenciar alternativas no exploradas, bloqueadas y disponibles. No confundir porcentaje explorado con dominio.
- Zoom, desplazamiento, ajustar al contenido, volver a decisión actual, leyenda y filtros por competencia/intento/fecha.
- Seleccionar un nodo muestra contexto, opción elegida, justificación, alternativas consideradas, métricas antes/después, causa de cada consecuencia y evidencia asociada.
- Durante una evaluación ocultar soluciones y consecuencias futuras; desbloquear comparación explicada al finalizar según la política del caso.
- Móvil: navegación por etapas y detalle en panel, además del árbol. Contención del desplazamiento dentro del visor. Alternativa textual accesible con teclado; color acompañado de texto, iconos y valores.

## Perfiles y permisos
Individual: usuario ve exclusivamente sus árboles, resultados, evolución y recomendaciones.
Equipo: team leader autorizado ve árboles y mapas de calor de miembros bajo su alcance activo. Comprobar alcance en servidor y RLS, también en exportaciones; no confiar en IDs del cliente.
Mantener separado el historial personal del corporativo. Definir explícitamente qué retroalimentación propia recibe el empleado; esto no habilita el panel de compañeros.
Cambiar equipo, salir de una organización o revocar permisos debe revocar acceso. No copiar datos personales a notificaciones.

## Aprendizaje y motor de decisiones
1. Casos ramificados versionados con alternativas plausibles y compromisos entre objetivos; evitar una opción evidentemente buena frente a distractores triviales.
2. Registrar decisión, razonamiento, hechos usados, incertidumbre, alternativa descartada, coste de oportunidad y método de comprobación.
3. Consecuencias acumulativas sobre confianza, valor/adopción, ingresos, margen, riesgo, tiempo y capacidad. Son métricas del escenario, no predicciones del desempeño real.
4. Separar conocimiento, criterio demostrado y autonomía; registrar ayuda usada y revisión.
5. Distinguir errores recurrentes, incidentes aislados, mejora sostenida y evidencia insuficiente.
6. Generar hasta tres acciones prioritarias con motivo, práctica vinculada, objetivo y criterio de cierre.
7. Reevaluar con un caso equivalente diferente; comparar antes/después sin inflar niveles por repetir la misma respuesta.
8. Permitir explicación del contexto, intereses declarados y solicitud de revisión del participante.

## CS → Account Manager: primera exploración
Evaluar discovery comercial, valor y resultados del cliente, negociación, expansión responsable, stakeholders, forecast basado en evidencia, manejo de objeciones y equilibrio entre relación y rentabilidad.
Caso inicial: cuenta con baja adopción, renovación próxima, solicitud de descuento y posible expansión. Ramificar entre investigar valor, escalar, ofrecer descuento, negociar compromisos y proponer expansión. Mostrar impactos diferidos: una venta temprana puede aumentar ingresos simulados y dañar confianza si falta valor.
Entregable: propuesta de renovación/expansión con evidencia, alternativas, riesgos y siguiente paso verificable.
Mostrar competencias transferibles, brechas observadas, dimensiones sin evaluar y un recorrido de prueba del puesto destino. El interés declarado se presenta separado del desempeño.
No convertir el porcentaje de afinidad en probabilidad de éxito laboral ni decidir automáticamente promociones, cambios de puesto o compensación. La conclusión debe ser una hipótesis de desarrollo explicable, revisable por la persona y su responsable.
Antes de recomendar una transición exigir cobertura suficiente de las dimensiones relevantes, diversidad de casos y revisión humana de entregables complejos; calibrar umbrales con rúbricas y validación, no inventar precisión.
No emitir una recomendación concluyente si faltan evidencias; proponer el siguiente caso para reducir esa incertidumbre.

## Mapas de calor
- Individual: competencias × casos/periodos, con evolución y objetivos del puesto.
- Equipo: empleados autorizados × competencias; filtros por puesto, equipo, periodo y estado de revisión.
- Separar nivel validado, señal provisional, brecha frente al esperado, tendencia y confianza. No promediarlos en una calificación única de la persona.
- Sin evidencia = gris con etiqueta, nunca rojo ni cero de capacidad.
- Cada celda abre la evidencia y el tramo del árbol que la produjo; mostrar fecha, cantidad de observaciones, rúbrica y versión.
- Vista de cobertura de equipo para formación y mentoría; sin ranking global de empleados ni etiquetas fijas de personalidad.

## Avisos y seguimiento
Eventos: nueva brecha respaldada, error crítico, dificultad persistente, mejora sostenida, refuerzo vencido/sin resultado y recorrido de exploración disponible.
Destino: usuario individual o líder con alcance vigente en contexto corporativo, respetando preferencias y política de visibilidad.
Incluir qué cambió, evidencia resumida, acción recomendada y fecha de seguimiento. Agrupar eventos menores; deduplicar por evento/usuario/contexto y enfriar alertas repetidas.
Persistir outbox transaccional, reintentos acotados y estado de entrega. Validar permisos otra vez antes de enviar. Evitar detalles sensibles en correo/push.
El aviso de revisión existente no sustituye el aviso de cambio de competencias.

## Integración técnica propuesta
Reutilizar y extender competency-matrix, learning_evidence_history, role-training-server, home-insights, assessment-development-feedback y el sistema de notificaciones existente.
Revisar career-guidance y su laboratorio antes de integrar: normalización con datos incompletos, cobertura por puesto, confianza y explicaciones.
No duplicar perfiles ni mezclar autoevaluación con niveles validados.
Contratos propuestos:
- ScenarioVersion: nodos, aristas, condiciones, rúbricas, consecuencias, finales y versión inmutable.
- DecisionAttempt: usuario, contexto individual/organización, escenario/versión, estado y timestamps.
- DecisionEvent: secuencia, nodo/opción, estado anterior/posterior, razón, ayuda y clave idempotente.
- EvidenceLink: evento, competencia, resultado provisional/revisado, fuente y versión de rúbrica.
- ProfileSnapshot: contexto, ventana, cobertura, niveles, confianza y procedencia.
- DevelopmentRecommendation: evidencias, acciones, revisión requerida, vencimiento y resolución.
- NotificationOutbox: evento, destinatario, contexto, deduplicación y estado.
Reproducir y puntuar decisiones en servidor; validar transición legal y estado anterior. No aceptar puntuaciones, consecuencias ni destinatarios calculados por el cliente.
Migraciones y flags con rollback; no activar producción en este PR de planificación. Los nombres son contratos propuestos, sujetos a reconciliación con el esquema real.

## Lotes de implementación
- [ ] D1: catálogo transversal, contratos, rúbricas, permisos y escenarios, empezando por CS/AM.
- [ ] D2: motor ramificado persistente e idempotente con replay.
- [ ] D3: árbol interactivo y alternativa accesible móvil/escritorio.
- [ ] D4: perfil vivo, historial, mapas de calor y recomendaciones.
- [ ] D5: red de desarrollo entre puestos y casos puente con cobertura y revisión humana.
- [ ] D6: avisos individual/equipo, seguimiento y reevaluación.
- [ ] D7: verificación integral, documentación y preparación para zona de abordaje.

## Criterios de aceptación
- [ ] Dos decisiones distintas producen rutas/consecuencias distintas, reproducibles desde eventos.
- [ ] Recargar, reintentar o repetir una petición no duplica decisiones, evidencias ni avisos.
- [ ] Rechazar saltos de nodo, alteración de puntuación, versión incorrecta y acceso cruzado.
- [ ] Cada nodo y celda muestran evidencia real; las alternativas simuladas están identificadas.
- [ ] Falta de datos no se presenta como deficiencia. Repeticiones del mismo caso no fabrican confianza.
- [ ] Revisiones humanas actualizan el perfil con historial auditable y sin borrar evidencia previa.
- [ ] Individual recibe solo sus resultados; líder recibe solo miembros autorizados, incluso tras revocación/cambio de equipo.
- [ ] Caso completo CS → AM ofrece motivos, competencias transferibles, brechas, incertidumbre y siguiente práctica.
- [ ] Un refuerzo termina en reevaluación y comparación; mejora o persistencia produce el aviso correcto.
- [ ] Árbol y mapas funcionan en modo claro/oscuro, teclado y anchos 320/360/390/412 px y escritorio.
- [ ] Pruebas de motor, permisos, persistencia, deduplicación y dos recorridos completos (individual/equipo).
- [ ] Verificar activación/configuración real antes de declarar disponible. Separar código terminado, pruebas y despliegue.

## Ampliación aprobada · profundidad y robustez
Estas incorporaciones complementan los requisitos anteriores y forman parte del alcance pendiente de implementación.

### Simulación y criterio profesional (D1–D2)
- Descubrimiento activo: permitir consultar métricas, investigar antecedentes y preguntar a actores antes de decidir. Registrar información disponible, consultada y utilizada; evaluar pertinencia según rúbrica, no cantidad de clics.
- Varias alternativas defendibles: admitir soluciones justificadas distintas, con compromisos entre relación, margen, riesgo y capacidad. Evitar una puntuación universal fuera de contexto.
- Consecuencias diferidas: enlazar cada efecto posterior con sus decisiones causales; diferenciar consecuencia inmediata, acumulada y pendiente.
- Actores con objetivos diferentes: cliente, Finanzas, Soporte y Dirección. Incluir negociación, coordinación y comunicación con restricciones explícitas.
- Recuperación: medir detección del error, reconocimiento del impacto, corrección y comprobación. Conservar la decisión original y la recuperación como evidencias separadas.
- Confianza declarada: registrar qué tan segura está la persona antes de recibir retroalimentación. Contrastar con resultados para orientar investigación, apoyo o autonomía; mantenerla separada de la confianza estadística de la evidencia y no usarla como diagnóstico de personalidad.
- Transferencia: casos equivalentes con industria, cliente y condiciones diferentes. Identificar primer intento, repetición, ayudas y dificultad; no atribuir dominio a memorización.

### Recorrido profundo Customer Success → Account Manager (D1, D5)
Construir primero un recorrido completo, con motor reutilizable para otros puestos:
1. Detectar expansión mientras se atiende un problema de adopción.
2. Decidir si ofrecerla ahora o demostrar valor primero.
3. Negociar renovación sin recurrir automáticamente al descuento.
4. Identificar al decisor y elaborar una propuesta económica.
5. Sustentar un pronóstico comercial con hechos verificables.
Salida: señales de preparación demostrada, competencias transferibles, brechas, dimensiones pendientes, interés declarado y siguiente práctica. Presentarlas por separado. Una sugerencia de exploración no implica aptitud laboral definitiva.
Ejemplo de formato, nunca resultado precargado: “Hay señales para explorar Account Management por [evidencias]. Refuerza [competencias]. Completa [casos/entregable] y revisa el resultado con [responsable autorizado]”.

### Tres vistas conectadas y comparación (D3–D4)
- Árbol del caso: decisión, información conocida en ese momento, justificación y consecuencias.
- Mapa de competencias: evidencias, evolución y objetivos; cada celda enlaza al nodo que la sustenta.
- Mapa de desarrollo entre puestos: competencias transferibles, brechas y recorrido de exploración.
- Mantener contexto de persona, organización, intento y permisos al navegar entre vistas.
- Comparar intentos: qué cambió, qué ayuda se utilizó y si la mejora se sostuvo en un caso nuevo; señalar diferencias de dificultad o rúbrica que impidan comparación directa.

### Calidad de evaluación y trazabilidad (D1, D4, D7)
- Validar que cada caso y rúbrica midan las competencias declaradas. Registrar ambigüedades y desacuerdos entre revisores para revisión editorial.
- Versiones inmutables de escenario y rúbrica por intento; conservar procedencia de toda conclusión.
- No mezclar resultados de dificultades distintas sin indicarlo y sin una regla de comparabilidad validada.
- Corrección de evaluación mediante registro auditable, recalculando perfil y recomendaciones afectadas; conservar versiones previas y marcar conclusiones sustituidas.
- Separar primer intento, práctica repetida y desempeño asistido. La repetición no incrementa artificialmente diversidad o confianza.
- Evaluar si las recomendaciones se asocian con mejoras posteriores en casos nuevos; no afirmar causalidad solo por comparar antes/después.

### Verificación adicional y medidas de éxito (D7)
- [ ] Consultar información modifica las opciones/conocimiento del escenario y queda trazado sin filtrar soluciones futuras.
- [ ] Dos alternativas defendibles reciben evaluación coherente con su contexto y justificación.
- [ ] Un efecto diferido permite volver a la decisión que lo causó.
- [ ] Actores con objetivos contrapuestos y recuperación de errores cuentan con rúbricas explícitas.
- [ ] Confianza declarada, nivel demostrado y suficiencia de evidencia aparecen separados.
- [ ] Las tres vistas enlazan la misma evidencia sin ampliar permisos.
- [ ] Comparación entre intentos distingue ayuda, dificultad, versión y familiaridad con el caso.
- [ ] Corregir una revisión recalcula conclusiones afectadas sin destruir el historial.
- [ ] Recorrido completo CS → AM validado antes de extenderlo a más puestos.
- [ ] Registrar indicadores con denominadores y periodos: comprensión del razonamiento mediante debrief revisado; mejora sostenida en casos nuevos comparables; acciones de apoyo del líder completadas y reevaluadas.
- [ ] Reportar datos insuficientes y no presentar indicadores de éxito como resultados reales hasta contar con evidencia.

## Alcance transversal y diseño visual aprobado
Aprobación del propietario: incluir en detroid la propuesta de todos los puestos y el boceto visual mostrado en esta conversación. Esta aprobación define diseño y alcance, no acredita implementación.

### Red de puestos (D1, D5)
El motor debe admitir todos los puestos del catálogo de Garciloga desde su arquitectura. CS → AM es un caso inicial de validación, no el límite del producto. Reconciliar primero claves y disponibilidad con el catálogo real.
- Clientes y cuentas: Customer Support, Onboarding, Customer Success, Account Manager y Key Account Manager.
- Tecnología y soluciones: Technical Support L1/L2/L3, Developer, Solutions Engineer e Implementation Specialist.
- Comercial: SDR/BDR, Account Executive, Pre-sales y Account Manager.
- Proyectos, producto y operaciones: Project Manager, Product Specialist, Product Operations y Business Analyst.
- Liderazgo: Team Lead y gestión por especialidad.
Una posición puede pertenecer a varias familias sin duplicar su identidad.
Añadir al alcance editorial, comprobando antes si ya existe: Customer Success Operations, Revenue Operations, Implementation Specialist, Solutions Engineer, Business Analyst, Data Analyst/BI, QA/Software Tester, Product Operations, Customer Education/Enablement y Renewals Specialist.
Cada incorporación requiere perfil de competencias, niveles esperados, rúbricas, casos, evidencia mínima y estado de publicación. No presentarla como disponible por aparecer en esta lista.

### Conexiones entre posiciones
- Movimientos laterales, especialización y liderazgo; permitir exploración en ambos sentidos, sin suponer que la preparación es simétrica.
- Reutilizar evidencia transferible pertinente; solicitar casos puente para competencias específicas del destino.
- Separar interés, preparación demostrada, brechas y falta de evaluación.
- No habilitar todas las conexiones por similitud de nombres ni como un grafo completo sin evidencia.
- Publicar cada conexión cuando tenga cobertura, rúbricas y casos suficientes.
- Team leader: selector de puesto destino con evidencia relevante y formación pendiente de cada miembro autorizado, sin ranking automático ni decisiones de promoción.
- Ejemplos de exploración: Support → QA/Technical Support por diagnóstico y reproducción; Support → Onboarding/Customer Education por enseñanza; Support → CS por gestión de valor; coordinación transversal → Project Management.
- Mapa con puesto actual, destinos explorables y destinos que requieren desarrollo; cada enlace explica evidencia, brechas y siguiente caso.

### Composición de interfaz aprobada (D3–D4)
Referencia: boceto conceptual generado en esta conversación, encabezado Garciloga, caso “una cuenta en riesgo”, fondo azul marino, conectores cian y paneles de competencias. Sus datos son ficticios. La especificación textual de esta sección es normativa; no copiar errores de texto, numeración o alineación del boceto.
Escritorio:
1. Cabecera con contexto individual/team leader y navegación por casos/puestos/equipo. El selector solo muestra contextos realmente autorizados.
2. Área central dominante: árbol ramificado, ruta tomada destacada en cian, alternativas atenuadas y consecuencias con etiquetas. No depender solo del color.
3. Detalle de nodo: “¿Qué demuestra?”, competencias observadas, información usada, justificación, consecuencias y refuerzo sugerido.
4. Panel derecho: “Puestos para explorar”, con “Ver evidencias y brechas” y “Completar caso puente”. Los cuatro puestos del boceto son ejemplos; usar el catálogo y evidencia reales, no tarjetas fijas ni afinidad precargada.
5. Panel inferior: mapa de calor de competencias del equipo. Una celda abre la evidencia y enfoca la decisión correspondiente.
6. Controles de zoom, desplazamiento, ajustar vista, volver al nodo actual y leyenda.
Individual: sustituir el mapa de empleados por competencias propias × casos/periodos; no enviar datos de compañeros al cliente.
Móvil: pestañas Árbol / Puestos / Competencias, recorrido por etapas y panel de detalle accesible; mantener zoom y desplazamiento contenidos en el visor, sin desbordamiento horizontal de página.
Estilo: azul marino y cian como dirección aprobada de modo oscuro, verde azulado para fortalezas, ámbar para práctica y gris para falta de evidencia; adaptar al modo claro y temas existentes con contraste verificable.
Representar consecuencias según condiciones del caso: escalar no siempre es malo ni investigar siempre basta. Las rutas del boceto no son reglas universales de evaluación.
La exploración alternativa posterior a una evaluación debe identificarse como simulación, sin sobrescribir el recorrido original ni revelar respuestas durante el intento.

### Criterios adicionales
- [ ] Catálogo existente reconciliado y nuevas posiciones identificadas sin duplicados.
- [ ] Motor y navegación funcionan entre familias, no solo CS/AM.
- [ ] Cada conexión publicada tiene casos puente, rúbrica y explicación de cobertura.
- [ ] Selector del líder respeta alcance de equipo y no crea rankings automáticos.
- [ ] Diseño central/derecha/inferior implementado y conectado a evidencias reales.
- [ ] Individual muestra exclusivamente sus datos en las tres vistas.
- [ ] Celda → evidencia → nodo mantiene contexto y permisos.
- [ ] Estados vacío, carga, error, sin evidencia y revisión pendiente son explícitos.
- [ ] Datos ficticios del boceto nunca se presentan como resultados reales.
- [ ] Revisión visual escritorio/móvil y accesibilidad realizada antes de declarar diseño terminado.

## Campaña extensa por etapas y empresa personalizable · ampliación aprobada
### Dimensión y ritmo
Objetivo editorial inicial sujeto a validación de uso: ocho etapas, tres capítulos por etapa (24 capítulos), sesiones de 20–35 minutos y 8–14 horas de recorrido principal. Entre 120 y 192 decisiones significativas por recorrido, con cientos de nodos totales al incluir alternativas, investigaciones, consecuencias y finales. Estas cifras son metas de diseño, no contenido ya creado ni duración garantizada.
Permitir completar a lo largo de varias semanas según ritmo, guardar en cada decisión y continuar en otro dispositivo. Extender por profundidad del trabajo, no por esperas artificiales, clics repetitivos ni obligación de recorrer todas las alternativas.
Cada etapa entrega retroalimentación, actualización del perfil y siguiente paso. El usuario obtiene valor antes de terminar la campaña.

### Ocho etapas, tres capítulos cada una
| Etapa | Propósito | Evidencia |
| --- | --- | --- |
| 1. Comprender | Información incompleta, actores y objetivos | Preguntas, investigación y comprensión |
| 2. Diagnosticar | Síntomas e hipótesis alternativas | Análisis y comprobación |
| 3. Priorizar | Solicitudes y recursos limitados | Impacto, criterio y organización |
| 4. Ejecutar | Solución y entregable | Aplicación, calidad y autonomía |
| 5. Coordinar | Dependencias, desacuerdos y compromisos | Comunicación, negociación y colaboración |
| 6. Afrontar consecuencias | Impactos de elecciones anteriores | Recuperación, responsabilidad y adaptación |
| 7. Explorar otros puestos | Casos puente entre especialidades | Competencias transferibles y brechas específicas |
| 8. Integrar y demostrar | Proyecto final y caso nuevo | Consistencia y transferencia |

### Historia persistente y ramificación
Una empresa simulada conserva clientes, proyectos, actores, recursos y objetivos entre capítulos. Una promesa sin consultar capacidad puede producir sobrecarga más adelante y requerir renegociación; documentar una causa puede facilitar una solución futura.
Modelar consecuencias inmediatas, acumuladas y diferidas con enlaces causales visibles. Permitir ramificaciones y convergencias conservando diferencias de presupuesto, confianza, información, capacidad y compromisos. No crear copias exponenciales de capítulos ni borrar estado al converger.
Registrar causas de cada transición y mantener replay determinista bajo versiones inmutables. Los eventos pendientes se aplican una sola vez al alcanzar su condición, incluso tras recarga/reanudación.
Mezclar investigación, interpretación de métricas, priorización, conversación, construcción de entregables, decisiones con incertidumbre, recuperación y reflexión. Entregables complejos requieren rúbrica y revisión; no aprobarlos solo por elegir una opción.

### Visor extenso
Tres niveles: campaña completa (etapas/conexiones/finales), capítulo (decisiones e investigación) y decisión (contexto/razonamiento/impacto).
Añadir minimapa, ubicación actual, filtros por competencia/puesto/intento/fecha, indicadores de recuperación y relaciones entre capítulos. Conservar la dirección visual aprobada.
Mostrar por separado avance de campaña, alternativas exploradas y competencias demostradas. El 100% explorado no certifica dominio.
Durante evaluación ocultar soluciones y consecuencias futuras también en las respuestas del servidor, no solo visualmente. Al finalizar, abrir únicamente alternativas permitidas.
Para cientos de nodos: carga progresiva por capítulo, renderizado de elementos visibles, agrupación por nivel de zoom y alternativa textual accesible. Verificar rendimiento con el tamaño objetivo y dispositivos móviles.

### Analítica longitudinal
Observar investigación utilizada, discriminación entre síntomas/causas, priorización, reconocimiento de costes/riesgos, ayudas, recuperación y transferencia a contextos nuevos.
Permitir alternar mapas entre nivel, evolución, autonomía, suficiencia de evidencia y refuerzo. Toda conclusión enlaza ejemplos y fechas.
No interpretar rapidez como capacidad: conservar tiempos solo con finalidad definida y sin penalizar pausas o necesidades de accesibilidad.
Núcleo compartido más capítulos especializados para todas las familias. Una decisión abre una hipótesis; recomendar exploraciones solo con cobertura suficiente y separando interés declarado.

### Modos
Aprendizaje: ayuda, experimentación, explicaciones y nuevos intentos identificados.
Demostración: caso nuevo, ayudas registradas y primer recorrido preservado para revisión.
Ambos alimentan historial diferenciados. Al finalizar etapa, resumen para usuario individual o líder autorizado: cambio observado, evidencia, apoyo y seguimiento.

### Nombre de la empresa simulada
Requisito del propietario: la empresa contratante o el usuario individual puede nombrar la empresa que analiza para aumentar inmersión y sensación de control.
- Individual: propietario de la campaña define y edita su nombre.
- Equipo: administrador o líder con permiso explícito de configuración define el nombre compartido de la campaña; participantes sin ese permiso no lo cambian.
- Nombre sugerido inicial, edición opcional al comenzar y desde configuración. Aplicarlo a cabecera, casos, comunicaciones ficticias, entregables y reportes de esa campaña.
- Mostrar una etiqueta discreta “Empresa simulada” para distinguir el entorno ficticio de la organización contratante y de acciones reales.
- Personalizar el nombre no modifica membresías, razón social, facturación ni datos de organizaciones reales.
- La sensación de control se apoya en decisiones que realmente alteran recursos, prioridades y consecuencias simuladas; no inventar cambios en sistemas externos.
- Persistir nombre por campaña/contexto y registrar cambios; snapshots históricos conservan el nombre mostrado al emitir entregables. Renombrar no reinicia progreso ni altera puntuaciones.
- Validar en servidor texto de 1–80 caracteres tras trim, soportar acentos, rechazar controles y representar como texto escapado. No usarlo como HTML, instrucción ejecutable, clave de autorización ni identificador técnico.
- Evitar nombres personales obligatorios y datos confidenciales en la configuración. No exigir nombre legal.
- Usar una variable de plantilla de nombre, nunca búsqueda/reemplazo global; comprobar consistencia en idiomas y evitar filtración entre campañas.
Extensión futura opcional: sector y objetivos configurables, con versionado del escenario si alteran dificultad; no asumir su implementación por habilitar el nombre.

### Lotes y aceptación ampliada
D1 incluye arquitectura editorial de 24 capítulos, estados persistentes y plantilla de empresa; D2 incorpora eventos diferidos y checkpoints; D3 incorpora zoom semántico/minimapa; D4 analítica longitudinal; D5 casos puente; D6 cierres de etapa; D7 rendimiento, permisos y validación de duración.
Validar primero una etapa completa con toda la profundidad, sin reducir el alcance final aprobado.
- [ ] Inventario de ocho etapas/24 capítulos con competencias, nodos, decisiones, entregables y finales por versión.
- [ ] Duración observada en piloto documentada frente a metas; sin tiempos artificiales.
- [ ] Consecuencia entre capítulos y convergencia preservan estado y causa.
- [ ] Guardado/reanudación multidispositivo no duplica eventos ni pierde decisiones.
- [ ] Modos aprendizaje/demostración no confunden práctica con evidencia independiente.
- [ ] Avance, exploración y dominio aparecen separados.
- [ ] Visor probado con cientos de nodos y anchos móviles definidos.
- [ ] Nombre individual y compartido persiste y se refleja en todas las plantillas previstas.
- [ ] Renombrar preserva progreso/historial y no cambia organización real.
- [ ] Permisos de configuración, aislamiento entre campañas, acentos, entradas vacías y escape de HTML verificados.
- [ ] Notificación de cierre llega únicamente al destinatario autorizado.
- [ ] Resultados y contenido ficticios identificados; no se declara funcionalidad disponible antes de validación y despliegue.

## Nuevas capacidades y adaptación integral de Garciloga · alcance aprobado
Solicitud del propietario: incorporar todas las propuestas siguientes y adaptar plataforma web, app, presentación de información y avances a esta experiencia. Esta sección amplía el alcance; no acredita cambios de producto ni autoriza por sí sola un despliegue.

### Aprendizaje profundo
- Bitácora: conservar información conocida, supuestos, justificación y resultado esperado al decidir; contrastar después con consecuencias observadas. Versionar correcciones y vincular cada entrada al evento original.
- Sala de análisis al cierre de etapa: reconstruir momentos importantes, causas y consecuencias; acordar como máximo tres acciones con criterio de seguimiento.
- “¿Qué habría pasado si…?”: crear una rama de exploración posterior separada del intento evaluado, comparar costes/riesgos/resultados y no sobrescribir progreso ni otorgar evidencia independiente por repetir.
- Perspectiva desde otro puesto: experimentar una situación desde otro rol con responsabilidades, información y prioridades distintas; usar rúbrica del rol correspondiente, sin comparar puntuaciones no equivalentes.
- Misiones colaborativas: participantes autorizados asumen roles distintos en una empresa simulada, acuerdan compromisos y producen resultados interdependientes. Separar contribución individual, ayuda recibida y resultado colectivo.
- Eventos inesperados: presupuesto, ausencia o información nueva bajo reglas/versiones trazables. Evaluar respuesta y recuperación; no penalizar por la ocurrencia aleatoria fuera del control del participante.
- Portafolio: entregables revisados, decisiones y aprendizaje respaldados por evidencia, con visibilidad y exportación por contexto; diferenciar práctica, revisión y certificación existente.
- Editor de campañas: administradores autorizados configuran objetivos, sector y casos mediante plantillas revisadas. Borrador, validación, publicación y versiones inmutables; editar no cambia intentos iniciados. Comprobar nodos inalcanzables, condiciones inválidas, finales y rúbricas antes de publicar.
- Explicación de recomendaciones: por qué aparece, evidencias favorables, contradicciones, falta de cobertura y siguiente caso. Permitir aportar contexto y solicitar revisión.
- Vista de dependencias: información requerida, responsables, compromisos y bloqueos entre participantes, con conexiones a decisiones causales. Separar resultados colectivos de atribuciones individuales.

Prioridad editorial: sala de análisis, alternativas y perspectivas primero; colaboración y editor en lotes posteriores dentro del alcance, sin omitirlos del plan.
Colaboración requiere invitación/aceptación, permisos activos, turnos o reglas de concurrencia, plazos con pausa, manejo de desconexión/abandono y reasignación auditada; no bloquear indefinidamente al resto del grupo.

### Adaptación transversal de web y app
Detroid debe integrarse como experiencia de aprendizaje conectada al resto de Garciloga, con una fuente común de datos y reglas. Evitar un módulo aislado con contadores diferentes.
| Superficie | Adaptación requerida |
| --- | --- |
| Inicio individual | Continuar capítulo, siguiente acción, cambios de competencias, pendientes de revisión y resumen de campaña |
| Inicio de líder/empresa | Avance del equipo, cobertura de evidencias, apoyos recomendados, bloqueos y cierres de etapa dentro de alcance autorizado |
| Academia y rutas | Vincular lecciones, ejercicios, exámenes, proyectos y casos puente con competencias y etapas; mantener acceso a aprendizaje existente |
| Perfil profesional | Historial, intereses, autonomía, evidencias, fortalezas/brechas y exploración de puestos con procedencia |
| Competencias | Mapas de calor, tendencias y niveles; abrir evidencia y nodo causal desde cualquier resumen |
| Campañas y árbol | Etapas, capítulos, minimapa, bitácora, consecuencias, revisión y exploración posterior |
| Equipos y organización | Asignación, seguimiento, dependencias, revisiones, planes de refuerzo y colaboración según permisos |
| Reportes y exportaciones | Mismas definiciones, periodos, contexto y versiones que la pantalla; incluir cobertura, estado de revisión y fecha |
| Notificaciones | Cambios relevantes, cierre de etapa, apoyos, revisión y compromisos; deduplicación y destino correcto |
| Portafolio y certificados | Vincular evidencias revisadas; no equiparar terminar campaña o explorar ramas con certificación |
| App Android | Paridad funcional según permisos, navegación táctil por etapas, enlaces a nodos, guardado/reanudación y accesibilidad |
| Sitio público, ayuda y novedades | Explicar el nuevo enfoque y cómo leer avances; distinguir previsto de disponible hasta despliegue verificado |
| Configuración | Nombre de empresa simulada, preferencias, contexto individual/corporativo y configuración autorizada de campañas |

### Contrato único de avance
Mantener separados y claramente definidos:
1. Campaña: capítulos/etapas completados sobre los aplicables en su versión.
2. Exploración: alternativas visitadas sobre las explorables, sin exigir totalidad.
3. Aprendizaje académico: progreso de cursos existentes según sus reglas.
4. Competencias: nivel demostrado por evidencia/rúbrica, nunca porcentaje de pantallas vistas.
5. Evidencia: cobertura, diversidad, revisión pendiente y suficiencia por competencia/puesto.
6. Plan de desarrollo: acciones cumplidas y reevaluadas frente a objetivos.
7. Equipo: agregar únicamente participantes elegibles, indicando denominador y datos faltantes; no hacer ranking global.
No inventar un porcentaje general mezclando escalas incompatibles. Mostrar “sin evidencia” y “sin asignación” en vez de 0% de capacidad. Definir ventanas, actualización y versiones comunes para todos los consumidores.
Los datos históricos conservan su significado: no reinterpretar exámenes antiguos como decisiones registradas ni fabricar nodos retrospectivos.

### Continuidad, diseño y acceso
- API y reglas compartidas para web/app; fuentes canónicas reutilizando esquema existente donde corresponda.
- Mismo estado al iniciar desde otro dispositivo; control de versión y conflictos, idempotencia y confirmación de guardado.
- Si no hay conexión, informar claramente del estado de guardado; no simular sincronización. Cualquier cola offline requiere diseño explícito y resolución de conflictos.
- Enlaces profundos a etapa, decisión, recomendación y evidencia con autorización en servidor.
- Diseño coherente en modo claro/oscuro y temas; textos legibles, gestos alternativos con botones, navegación accesible y reducción de movimiento.
- Localización ES/EN/PT/FR respetando los estados beta existentes; no mostrar claves técnicas ni mezclar idiomas.
- Permisos individual/empresa/equipo también al exportar, notificar, colaborar o compartir portafolio.
- Reutilizar flujos de soporte y ayuda para explicar niveles, falta de datos y solicitud de revisión.

### Migración e implementación
- Inventariar pantallas, consumidores, tablas, permisos y métricas existentes antes de modificar.
- Adaptar por lotes con flags, compatibilidad de datos y reversión; preservar aprendizaje, compras, permisos e historial existentes.
- Mapear explícitamente evidencias anteriores utilizables, su procedencia y límites; no alterar resultados sin registro.
- Mantener zona de abordaje única cuando el trabajo esté listo; detroid sigue siendo el PR de desarrollo hasta reconciliación.
- Registrar entregables y estado real por superficie: especificado, implementado, probado y desplegado.
- D8: bitácora, sala de análisis, alternativas, perspectivas y portafolio.
- D9: misiones colaborativas y dependencias.
- D10: editor versionado y validación editorial.
- D11: adaptación transversal de navegación, paneles, métricas, reportes, notificaciones y app.
- D12: migración, pruebas de paridad, rendimiento y preparación de release.
D8–D12 amplían D1–D7; completar una etapa de referencia de extremo a extremo antes de extender contenido. No declarar terminado el conjunto solo por completar el árbol.

### Criterios de aceptación adicionales
- [ ] Bitácora y exploración alternativa conservan intacto el intento evaluado.
- [ ] Sala de análisis y recomendaciones muestran motivos, incertidumbre y siguiente acción verificable.
- [ ] Perspectivas diferentes aplican información/responsabilidades/rúbricas correctas.
- [ ] Misiones colaborativas soportan concurrencia, abandono y reasignación sin duplicar evidencia ni atribuir a todos el trabajo de una persona.
- [ ] Eventos inesperados son reproducibles por versión/semilla/evento y se evalúa la respuesta, no el azar.
- [ ] Editor no publica escenarios inválidos ni modifica evaluaciones en curso.
- [ ] Portafolio respeta permisos, contexto, revisión y exportación.
- [ ] Misma cuenta/contexto/versión/fecha muestra los mismos avances en inicio, perfil, competencias, equipo, reportes y app.
- [ ] Ausencia de datos y revisión pendiente no se presentan como deficiencia ni trabajo completado.
- [ ] Reanudar en web/app preserva decisiones y muestra conflictos de forma explícita.
- [ ] Pruebas de regresión de academia, acceso, suscripción y navegación existentes.
- [ ] Pruebas individual, líder y administrador; revocación y separación entre organizaciones.
- [ ] Revisión móvil 320/360/390/412 px, escritorio, accesibilidad, idiomas y temas.
- [ ] Ayuda/novedades/sitio público describen solo disponibilidad verificada.
- [ ] Documentar código, pruebas y despliegue por separado; no publicar cifras ficticias de avance.

## Widgets funcionales de Garciloga · incorporación aprobada
Integrar en detroid un inicio configurable por cuenta, puesto y campaña. Cada widget debe explicar qué ocurre, por qué y qué acción permite realizar. Alcance documental; no implica widgets ya implementados.

### Catálogo
| Widget | Función | Audiencia |
| --- | --- | --- |
| Continuar mi historia | Capítulo, último compromiso y reanudación exacta | Todos |
| Mi siguiente mejor acción | Hasta tres prioridades justificadas de práctica, investigación, entrega o revisión | Todos |
| Miniárbol de decisiones | Recorrido reciente y acceso al árbol completo | Todos |
| Estado de mi empresa simulada | Presupuesto, capacidad, confianza y objetivos del escenario | Todos |
| Consecuencias por atender | Efectos conocidos, compromisos y recuperación; no revelar eventos futuros | Todos |
| Mi evolución | Cambios de competencias, refuerzo y falta de evidencia | Todos |
| Radar de autonomía | Evidencia de resolución independiente y apoyos necesarios | Usuario y líder autorizado |
| Explorar otro puesto | Motivos, brechas y siguiente caso puente | Usuario y líder autorizado |
| Bitácora rápida | Registrar hipótesis, dudas y motivos | Todos |
| Objetivos de la semana | Metas, fechas y evidencia necesaria | Todos |
| Entregas y revisiones | Pendientes, comentarios y correcciones | Todos según permisos |
| Mi portafolio | Entregables revisados y competencias respaldadas | Todos según permisos |
| Equipo que necesita apoyo | Dificultades persistentes, evidencia y apoyo recomendado | Líder autorizado |
| Mapa de cobertura del equipo | Fortalezas y necesidades de desarrollo | Líder autorizado |
| Dependencias y bloqueos | Información esperada, compromisos y resolución | Equipo y líder según alcance |
| Preparar mi próxima 1:1 | Avances, preguntas y acuerdos con evidencia | Usuario y líder autorizado |
| Centro de campañas | Asignaciones, versiones y publicación | Administrador autorizado |
| Calidad de las evaluaciones | Ambigüedades, pendientes y desacuerdos entre revisores | Administrador autorizado |
| Lo que cambió por tu decisión | Estado anterior/posterior y vínculo causal | Todos según contexto |
| Pon a prueba tu hipótesis | Investigación o caso para reducir incertidumbre | Todos |
| Mira desde otro puesto | Perspectiva de otra función y sus responsabilidades | Todos según acceso |

“Todos” no amplía permisos: cada consulta y acción conserva contexto individual/organización/campaña y alcance real. No trasladar evidencia personal a un equipo mediante personalización.

### Personalización y disposiciones iniciales
- Reordenar, ocultar, añadir y fijar favoritos; tamaños pequeño, mediano y grande según contenido.
- Guardar preferencias por usuario/contexto con sincronización web/app, restaurar disposición inicial y alternativa accesible a arrastrar.
- Individual: Continuar mi historia, Mi siguiente mejor acción, Estado de mi empresa simulada, Mi evolución, Objetivos de la semana, Explorar otro puesto.
- Líder: Resumen de campañas del equipo (variante de Centro de campañas sin permisos de publicación), Equipo que necesita apoyo, Mapa de cobertura, Dependencias y bloqueos, Entregas por revisar, Próximas 1:1.
- Administrador: configuración inicial centrada en campañas, publicación, calidad y revisiones; no asumir acceso global a datos de empleados.
- Mostrar seis widgets inicialmente y catálogo adicional; no saturar la pantalla móvil.
- Móvil: tarjetas compactas y detalle al tocar; mantener orden y preferencias sin forzar el mismo número de columnas que escritorio.

### Contrato común
Cada widget incluye título, contexto, fecha de actualización, procedencia y acción principal pertinente.
Estados explícitos: cargando, vacío, sin evidencia, sin asignación, error, información desactualizada y sin permiso.
Consumir las fuentes canónicas de avance definidas en este documento; no crear contadores paralelos ni rankings globales.
Las recomendaciones muestran motivos y cobertura. Los cambios simulados se identifican como tales y no representan resultados financieros o laborales reales.
Ningún widget muestra soluciones, alternativas ocultas ni efectos futuros de evaluaciones activas.
Usar carga progresiva y consultas compartidas; un widget con error no bloquea el resto del inicio. Validar caché por contexto/permisos y revocación.
Acciones mediante servidor con autorización, confirmación de guardado e idempotencia cuando corresponda; enlaces profundos a evidencia, decisión, campaña o revisión.
Accesibilidad por teclado/lector, contraste, reducción de movimiento, ES/EN/PT/FR según disponibilidad y modo claro/oscuro.

### Widgets nativos de pantalla de inicio Android
Bloque independiente de las tarjetas internas: Continuar, Objetivos y Pendientes.
Implementación nativa específica, tamaños admitidos, actualización compatible con límites del sistema y fecha de actualización visible.
Contenido discreto por defecto, sin nombres de empleados, mapas de calor, valoraciones ni detalles sensibles del equipo.
Tocar abre el destino correcto y valida sesión/permisos; limpiar datos al cerrar sesión, cambiar cuenta o revocar acceso. No mostrar caché de otra cuenta.
No declarar soporte nativo por completar la vista web o el contenedor Android.

### Lotes y aceptación
- D13: catálogo, preferencias y widgets internos integrados con D11.
- D14: widgets nativos Android y verificación del ciclo de sesión.
- [ ] Catálogo completo registrado con audiencia, fuentes, acción y estados.
- [ ] Disposiciones iniciales de individual/líder/administrador implementadas según autorización.
- [ ] Personalización persiste, se restaura y puede operarse sin arrastrar.
- [ ] Mismos indicadores/contexto coinciden con perfil, campaña, reportes y app.
- [ ] Ningún widget revela evidencia ajena ni consecuencias futuras ocultas.
- [ ] Cambio de cuenta/organización, revocación y cierre de sesión invalidan caché.
- [ ] Fallos parciales no bloquean inicio y datos antiguos se identifican.
- [ ] Acciones enlazan a destinos reales, autorizados y accesibles.
- [ ] Widgets internos verificados en móvil/escritorio, temas e idiomas.
- [ ] Widgets nativos probados en Android con sesión expirada y actualización diferida.
- [ ] Estados especificado/implementado/probado/desplegado registrados por widget; no informar todo el catálogo como disponible por publicar algunos.

## Estado de este PR
Implementación parcial, con validación local de motor, servicio, HTTP/SQL, página, formulario, sala de análisis y comparación. La aprobación de QA, formación y contenido por el propietario permite desarrollar; no sustituye los resultados técnicos registrados. La página /detroid y la API solo admiten intentos personales y requieren activación explícita en sandbox; el adaptador SQL es un borrador probado localmente, sin instalación remota. El visor está conectado al formulario, con reanudación, conflictos y textos ES/EN/PT/FR. Al terminar se puede analizar el intento y explorar una rama temporal sin modificar su historial ni generar evidencia independiente. Consultar [avance](./PROGRESS.md) y [validación reproducible](./VALIDATION-20261026.md). Mantener el PR como borrador hasta reconciliar el alcance completo.
