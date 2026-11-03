# Garciloga · Producto, Marketing y valor comercial

Corte editorial: 2 de noviembre de 2026, México. Código revisado: `b4fe1e75a5a0edbbb9d95a303547f6baa593147f`. Este documento actualiza la referencia del 22 de octubre. La fecha oficial de lanzamiento indicada por el propietario es el 3 de noviembre de 2026.

## Identidad y explicación del producto

**Garciloga · Workforce Development & Skills Intelligence Suite.**

**Tu puesto. Tus habilidades. Tu siguiente nivel.**

Garciloga conecta formación por puesto, práctica de decisiones, evidencias de competencias y herramientas de desarrollo para personas, líderes y empresas. Prisma es el nombre público de la experiencia de simulación. Los nombres técnicos internos no se usan en campañas.

La propuesta comercial sigue un recorrido: elegir un puesto → aprender con contexto → practicar decisiones → comprender consecuencias simuladas → presentar evidencias → identificar qué reforzar → acordar el siguiente paso. El valor para las organizaciones consiste en hacer visible ese desarrollo y orientar el acompañamiento con información autorizada.

## Personas, Team Leaders y dirección

| Público | Necesidad | Qué ofrece el recorrido | Valor comercial |
| --- | --- | --- | --- |
| Persona individual | Prepararse para responsabilidades del puesto | Formación, práctica, evaluaciones, proyectos, portafolio y orientación por competencias | Un siguiente paso de aprendizaje con contexto y evidencias |
| Team Leader | Saber a quién acompañar y qué reforzar | Asignaciones, avance, mapa de competencias, alertas y preparación de conversaciones | Priorizar refuerzos y seguimiento de su equipo |
| Empresa / administración | Organizar el desarrollo del talento | Personas, puestos, permisos, licencias, reportes e inteligencia empresarial | Relacionar inversión en formación con participación, evidencias y mediciones de impacto |

## Cobertura académica pública

El catálogo público contiene nueve programas. La publicación del temario y el acceso a cada actividad son conceptos distintos; la matrícula y el plan conservan sus controles.

| Puesto | Responsabilidades que se trabajan | Ejemplo de práctica |
| --- | --- | --- |
| Customer Success | Adopción, salud de cuentas, retención | Elegir una intervención ante una cuenta en riesgo |
| Onboarding | Handoff, implementación y comunicación | Recuperar un hito y acordar responsables |
| Account Manager | Cartera, renovación y crecimiento | Priorizar cuentas y preparar una negociación |
| Customer Support | Clasificación, comunicación y escalación | Delimitar el impacto y documentar una solicitud |
| Tech Support L3 | Diagnóstico, incidentes y causa raíz | Escalar una investigación con evidencia técnica |
| Key Account Manager | Interesados y cuentas estratégicas | Defender un plan ante varios decisores |
| Product Specialist | Descubrimiento, demostraciones y voz del cliente | Traducir una necesidad en requerimientos claros |
| Project Manager | Alcance, presupuesto, riesgos y seguimiento | Replanear un proyecto con restricciones |
| Managers y Team Leads | Delegación, feedback y desarrollo | Preparar una conversación y un refuerzo |

Fuente: `lib/public-program-guide.ts` y catálogo de `/programas`. Las cifras de lecciones y proyectos se consultan desde el catálogo publicado; no se copian como números comerciales permanentes.

## Prisma y posiciones especializadas

El código incorpora un núcleo transversal de 36 capítulos y 576 capítulos especializados para 16 posiciones. El diseño complementario representa 72 capítulos por posición y 612 capítulos únicos en total; no se suman los 36 compartidos dieciséis veces. Las dos historias conservan decisiones y registros independientes.

Las 16 posiciones del contenido especializado son: Customer Success, Customer Support, Onboarding, Administrative Assistant, Executive Assistant, SDR/BDR, Account Executive, Account Manager, Key Account Manager, Managers y Team Leads, Developer, Pre-Sales, Project Manager, Tech Support L1, Tech Support L2 y Tech Support L3.

**Estado interno:** la aprobación editorial del propietario está registrada. `registry.ts` mantiene `draft` y `complementaryCatalogSummary()` devuelve `productionReleased:false`. Estas cifras describen contenido desarrollado y aprobado editorialmente; no se anuncian como capítulos accesibles universalmente. Las nueve rutas académicas y las 16 posiciones especializadas son inventarios distintos y parcialmente superpuestos.

Fuentes: `lib/prisma-evolution/position-content/registry.ts`, `editorial-approval.ts`, `complementary-curriculum.ts` y `lib/prisma-evolution/position-trees.ts`.

## Inventario funcional y mensaje comercial

| Familia | Qué existe en el código revisado | Cómo comunicar su valor | Acceso y alcance |
| --- | --- | --- | --- |
| Academia por puesto | Temarios, lecciones, evaluaciones y proyectos | Preparar responsabilidades concretas | Publicación, matrícula y plan |
| Prisma | Escenarios, decisiones, consecuencias e historias | Practicar criterio y volver sobre decisiones | Flags, capítulos y permisos |
| Competencias | Evidencias revisadas y referentes formativos | Distinguir fortalezas, refuerzo y falta de evidencia | Evidencia suficiente y organización autorizada |
| Portafolio / certificados | Entregables, perfil público y verificación | Compartir trabajos y logros elegidos por la persona | Requisitos de cada ruta y publicación voluntaria |
| Radar profesional | Comparación con perfiles educativos | Elegir qué practicar después | Perfiles, evidencia y acceso; no predice ascensos |
| Evolución | Historial e indicadores de aprendizaje | Revisar cambios registrados en el tiempo | Activación y registros disponibles |
| Inteligencia empresarial | Fortalezas, desarrollo y personas sin evidencia suficiente | Priorizar acompañamiento con contexto | Owner, admin, manager o supervisor; alcance autorizado |
| Equipos | Personas, asignaciones, mensajes, competencias y reportes | Organizar el desarrollo por puesto y equipo | Organización, rol y contrato |
| Mis oportunidades | Vacantes, postulaciones, contactos y comparación de ofertas | Organizar una búsqueda individual | Acceso individual; no garantiza empleo |
| Nara | Orientación y soporte dentro de sus capacidades habilitadas | Resolver dudas y canalizar ayuda | Nara 0.2 y Nara QA no se anuncian como servicios productivos |
| Finanzas y CRM internos | Gestión del propietario, operación comercial y seguimiento | Apoyar la operación de Garciloga | No vender como módulos generales para clientes |
| Web y móvil | Web adaptable y opciones de instalación en Descargas | Continuar el aprendizaje desde computadora o teléfono | No prometer publicación en tiendas o iOS |

## Las diez herramientas de desarrollo

La página `/suite-desarrollo` resuelve disponibilidad por cuenta, organización, rol y activación. La presencia de una herramienta en el catálogo no concede acceso.

| Herramienta | Utilidad |
| --- | --- |
| GrowthPlan · 90 días | Organizar competencias y próximas prácticas en tres etapas |
| Academia Corporativa | Reunir rutas y recursos propios de la organización |
| Conversation Lab | Practicar conversaciones con alternativas y consecuencias |
| MentorMatch | Coordinar mentorías internas de mutuo acuerdo |
| Onboarding Empresarial | Dar seguimiento a hitos de incorporación 30/60/90 |
| One-on-One | Preparar conversaciones y registrar acuerdos autorizados |
| Learning ROI | Documentar estudios de impacto con línea base y comparación |
| ProjectProof | Relacionar proyectos y entregables aprobados con el portafolio |
| Training Campaigns | Organizar formación por equipo, curso y fecha objetivo |
| Career Mobility | Comparar puestos internos con evidencias propias |

Fuente: `lib/growth-suite/catalog.ts` y `/suite-desarrollo`. MentorMatch no supone emparejamiento automático. Conversation Lab no se presenta como conversación libre con IA. Learning ROI requiere mediciones propias para sostener resultados de negocio.

## Ventajas que se pueden explicar

- **Contexto del puesto:** relacionar cada actividad con responsabilidades y procesos reconocibles.
- **Práctica de criterio:** comparar decisiones y consecuencias dentro de escenarios simulados.
- **Progreso explicable:** combinar actividad, revisión, entregables y competencias.
- **Continuidad:** conectar práctica, orientación profesional y planificación.
- **Acompañamiento empresarial:** usar evidencias para priorizar refuerzos y conversaciones.
- **Perspectivas por rol:** separar el espacio de la persona, el equipo y la administración.

Ejemplo comercial ilustrativo: una persona practica cómo gestionar una renovación en riesgo; conserva su razonamiento y el entregable previsto. El líder revisa la evidencia autorizada y acuerda un refuerzo. Dirección consulta participación y desarrollo por puesto. Este ejemplo describe el uso del producto, no un cliente ni una mejora demostrada de retención.

## Web y dashboards

La portada explica las familias funcionales, puestos y valor; la versión móvil comparte la misma narrativa. Empresas incorpora academia, onboarding, mentoría, conversaciones y medición de impacto según acceso. Sobre Garciloga y Cómo funciona conectan el aprendizaje con la orientación y el seguimiento.

El inicio individual explica cómo enlazar ruta, evidencias, Radar y planificación. El del líder explica cómo usar asignaciones y competencias para acompañar. El empresarial explica cómo interpretar desarrollo y mediciones. Los resúmenes son desplegables para mantener el foco en las tareas. No añaden métricas, permisos ni consultas de datos.

## Mensajes listos para adaptar por canal

**Bio institucional:** Garciloga conecta formación por puesto, decisiones en Prisma y evidencias de competencias. Desarrollo profesional para personas y equipos. Tu puesto. Tus habilidades. Tu siguiente nivel.

**LinkedIn · presentación:** El desarrollo profesional necesita contexto: un puesto, una decisión y una oportunidad de practicar. Garciloga conecta formación por puesto, práctica en Prisma y evidencias de competencias. Para las personas, un recorrido para aprender y reconocer qué reforzar. Para los líderes, información autorizada para acompañar el desarrollo del equipo. Explora los programas y conoce cómo funciona Garciloga. #Garciloga #DesarrolloProfesional #Competencias #AprendizajeCorporativo

**LinkedIn · empresa:** ¿Tu equipo necesita más contenido o necesita practicar una situación concreta? En Garciloga puedes relacionar formación por puesto, actividades y evidencias para orientar el acompañamiento. La vista empresarial ayuda a distinguir fortalezas revisadas, necesidades de desarrollo y falta de evidencia. Conoce el recorrido para empresas y las herramientas disponibles para tu organización. #Garciloga #DesarrolloDeTalento #Liderazgo #Capacitacion

**Instagram / Facebook:** Tu puesto trae decisiones nuevas cada día. Practica con contexto, explora consecuencias simuladas y reúne evidencias de lo que aprendes. Garciloga conecta tu formación con tu siguiente paso profesional. Explora los programas desde el enlace de la bio. #Garciloga #TuSiguienteNivel #DesarrolloProfesional

**Reel / TikTok · guion de 25 segundos:** 0–5 s: «Un cliente quiere una solución inmediata. Aún faltan datos. ¿Qué decides?» 5–12 s: mostrar alternativas de un caso ficticio, sin datos de clientes. 12–20 s: «En Garciloga Prisma practicas decisiones y analizas consecuencias simuladas. Conecta lo aprendido con evidencias y próximos pasos». 20–25 s: «Tu puesto. Tus habilidades. Tu siguiente nivel. Explora Garciloga». Grabar la voz aparte; usar subtítulos y pantalla final con CTA.

**Mensaje comercial para consulta entrante:** Garciloga ayuda a organizar el desarrollo por puesto mediante formación, práctica y evidencias. Para tu equipo podemos revisar objetivos, integrantes, alcance y herramientas disponibles antes de elegir las licencias. ¿Qué puesto y qué situación necesitan reforzar primero?

## Launch day: 3–6 de noviembre

| Día | Tema principal | LinkedIn prioritario | Adaptación visual | CTA |
| --- | --- | --- | --- | --- |
| Martes 3 | Qué es Garciloga hoy | Presentación del recorrido completo | Carrusel: puesto, práctica, evidencia, siguiente paso | Explorar programas |
| Miércoles 4 | Una decisión del puesto | Caso ilustrativo de soporte o renovación | Reel con alternativas; sin cifras ficticias de impacto | Conocer Prisma |
| Jueves 5 | Equipo y liderazgo | Evidencias para orientar refuerzos | Carrusel de tres perspectivas por rol | Conocer Empresas |
| Viernes 6 | Progreso y siguiente paso | Cómo usar evidencias y orientación | Video del recorrido habilitado o ejemplo rotulado | Crear cuenta / consultar planes |

Estas son piezas preparadas y una secuencia editorial; no se han enviado ni programado publicaciones. Reutilizar imágenes y videos existentes cuando coincidan con el producto actual. No atribuirles capturas ni resultados nuevos sin revisar sus archivos.

## Conversión y medición

Embudo individual: contenido → programas → registro → primera actividad → primera evidencia → continuidad. Embudo empresarial: contenido → Empresas → consulta → alcance y licencias → equipo activo → revisión de desarrollo.

Medir visitas, clics por CTA, registros, primera actividad, evidencias revisadas y consultas cualificadas con la telemetría disponible. Para cada resultado registrar periodo y denominador. Los estudios de impacto requieren línea base y condiciones comparables. Precios, moneda, asientos y condiciones se consultan en las páginas comerciales vigentes: este documento no crea tarifas ni presupuestos publicitarios.

## Control editorial interno

Mantener Garciloga y Prisma como marcas públicas. Conservar el lema institucional. No inventar clientes, testimonios, mejoras porcentuales, ahorro, ROI, certificación externa, empleos ni ascensos. No anunciar como accesibles los capítulos especializados que siguen bajo publicación controlada. No incluir avisos de certificación comercial en la interfaz.

El código, la aprobación de contenido, las pruebas y el despliegue son evidencias diferentes. Registrar el PR, la SHA y el resultado de despliegue de esta actualización sin atribuirle validaciones anteriores. No usar Nara QA como dependencia para publicar textos.
