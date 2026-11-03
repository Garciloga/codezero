# Garciloga · Inventario funcional y comercial

Corte editorial: 2 de noviembre de 2026, America/Mexico_City. Base: `b4fe1e75a5a0edbbb9d95a303547f6baa593147f` de main.

## Propuesta y alcance

Garciloga conecta formación por puesto, práctica de decisiones, evidencias y seguimiento del desarrollo. Personas, líderes y administradores tienen perspectivas diferentes. La operación del negocio Garciloga es interna.

Se inventariaron las entradas app/**/page.tsx de la base, leyendo sus fuentes y controles de entrada, y se contrastaron los catálogos, documentación y superficies públicas e Inicio. El índice está en ROUTE_INVENTORY_20261102.md.

Esta revisión de arquitectura y coherencia comercial no acredita todos los recorridos, escrituras, cobros, jobs o autorizaciones en producción. Los controles pueden delegarse a layouts o loaders; el índice no constituye una auditoría de seguridad.

## Familias funcionales

| Familia | Entradas / capacidades | Valor de uso | Condición |
| --- | --- | --- | --- |
| Orientación | /experiencia, /primeros-pasos, /mi-diagnostico, /diagnostico | Encontrar un punto de partida | Demo y autoexploración separadas de evaluación; diagnóstico público bajo flag |
| Formación | /programas, /positions, /role-training, /role-skills, /learn, /courses | Practicar responsabilidades y procesos | Catálogo, plan, asignaciones y activación |
| Prisma | /detroid y sus capítulos, temporadas, experiencia y conversaciones | Ensayar criterio y comprender efectos simulados | Flags, acceso por motor, historial y antiespoilers |
| Evaluación | Exámenes, proyectos y revisión humana | Demostrar aplicación y recibir retroalimentación | Completar, aprobar y certificar son estados distintos |
| Competencias | /competencies, perfiles, refuerzos y /radar-profesional | Elegir qué reforzar con evidencia | Evidencia suficiente y perfil vigente; ausencia no significa bajo desempeño |
| Trayectoria | /plan-90, /mi-carrera, /mi-evolucion, /growth/mobility | Planificar y observar cambios | Alcance propio, activación y consentimiento al compartir |
| Evidencias | /portfolio, /project-proof, /pasaporte, /logros-compartibles, /skillproof | Explicar aprendizajes con entregables | Titularidad, revisión y publicación voluntaria |
| Documentos | /certificates, /certificate, /diplomas, /verify, /verificar | Consultar y verificar documentos emitidos | Requisitos de emisión por tipo |
| Organización | /teams, personas, jerarquía, permisos, importación y licencias | Estructurar equipos y responsabilidades | Membresía, jerarquía y contrato |
| Academia | Recursos, cursos propios, asignaciones, planes y campañas | Organizar formación por empresa | Flags, autoría, aprobación y destinatarios autorizados |
| Acompañamiento | Feedback, MentorMatch, sesiones, 1:1 y onboarding | Dar continuidad a objetivos y conversaciones | Consentimiento, roles y opciones avanzadas |
| Inteligencia empresarial | Mapa de talento, insights, radar, preparación y reporte mensual | Priorizar capacitación | Fuentes autorizadas y recomendaciones explicables |
| Analítica y BI | /analytics, /analytics/prisma, /bi/{id} e impacto | Consultar indicadores con contexto | Umbrales, procedencia, permisos; simulaciones identificadas |
| Continuidad | Sucesión, salidas, continuidad y playbooks | Conservar conocimiento y preparar desarrollo | Responsables y consentimientos por módulo |
| Colaboración | Mensajes, comunidad, reconocimientos, misiones y liga | Compartir aprendizaje | Activación, visibilidad y moderación |
| Ecosistema | Academia 360°, talleres, recursos y laboratorios | Ampliar materiales y prácticas | Habilitación por módulo y organización |
| Empleabilidad | Kit y oportunidades | Organizar preparación y búsqueda | Acceso individual y condiciones propias |
| Soporte | Ayuda, tickets, avisos y Nara | Resolver dudas y conservar contexto | QA y funciones internas no son soporte público autónomo |
| Suscripciones | Precios, checkout, upgrades, asientos y cancelaciones | Gestionar contratación y acceso | Precios vigentes; Stripe live requiere evidencia independiente |
| Operación interna | CRM, Dirección, finanzas, presupuestos, gastos, Stripe y respaldos | Administrar Garciloga | Solo personal autorizado; no se presenta como CRM/ERP de clientes |
| Integraciones | API empresarial y credenciales | Conectar flujos configurados | Activación y permisos específicos |
| Canales | Web, instalación Android, descargas y ES/EN/PT/FR | Acceder desde distintas pantallas | Distinguir PWA, APK de prueba y tiendas |

## Puestos públicos

Fuente: lib/position-curricula/published.json. Las cifras se derivan de positionProgramTotals.

| Programa | Foco y beneficio |
| --- | --- |
| Customer Success | Adopción, riesgos y objetivos; preparar conversaciones de valor |
| Onboarding Specialist | Implementación e hitos; aclarar responsables y dependencias |
| Account Manager | Cartera, negociación y renovación; preparar planes de cuenta |
| Customer Support | Tickets, comunicación y escalación; resolver con trazabilidad |
| Tech Support | Diagnóstico e incidentes; contrastar hipótesis y documentar |
| Key Account Manager | Actores y cuentas estratégicas; conectar objetivos y relaciones |
| Product Specialist | Necesidad y producto; explicar soluciones con contexto |
| Project Manager | Alcance, riesgos y entregables; explicitar decisiones |
| Managers y Team Leads | Delegación, feedback y capacidad; acompañar personas |

## Catálogos diferentes

Las 16 posiciones de Prisma incluyen Developer, Tech Support L1/L2/L3, Customer Support, Onboarding, Customer Success, Account Manager, Key Account Manager, SDR/BDR, Account Executive, Pre-Sales, Project Manager, Administrative Assistant, Executive Assistant y Managers/Team Leads. No son 16 programas públicos equivalentes a los nueve anteriores. Product Specialist sí está en el currículo público; no debe agregarse artificialmente al catálogo de 16.

El complemento suma 36 capítulos comunes y 36 especializados: 72 por recorrido y 612 textos únicos. El registro sigue draft y prismaPositionQaEnabled limita el acceso a QA. La aprobación editorial no levanta ese candado; estos totales no se anuncian como acceso de producción.

## Suite de desarrollo

Fuente: lib/growth-suite/catalog.ts. Las diez entradas son GrowthPlan, Academia Corporativa, Conversation Lab, MentorMatch, Onboarding Empresarial, One-on-One, Learning ROI, ProjectProof, Training Campaigns y Career Mobility.

Cada entrada conserva available, restricted o inactive según su contexto. La presencia de una tarjeta no habilita una función ni garantiza un resultado profesional o financiero.

## Cambios de esta actualización

- Portada, empresas e institucional: seis capacidades con uso y beneficio en ES/EN/PT/FR.
- Inicio: guía desplegable específica para persona, manager, empresa y plataforma.
- Móvil: competencias, desarrollo y analítica conectados con la misma propuesta.
- Metodología: instalación Android remite a las opciones vigentes de Descargas.
- README: sustituye la descripción inicial de CodeZero y los pendientes obsoletos.

Se conservan los loaders y estados de métricas. No cambian permisos, flags, contratos, datos ni facturación. No se agregan precios fijos, capítulos protegidos ni resultados de empleados ficticios.

## Hallazgos documentales y verificación pendiente

Los documentos históricos de inteligencia empresarial y oportunidades aún describían ramas independientes aunque sus archivos ya están en la base revisada. Se añade una nota de contexto a esos documentos sin inventar resultados de QA.

Configuración efectiva, pagos reales, distribución nativa, autonomía del laboratorio QA y E2E requieren evidencia del entorno correspondiente. Esta actualización no los declara resueltos.


## Verificación de esta edición

- 17 pruebas locales aprobadas: beneficios y navegación por contexto, dashboard personal/equipo/plataforma, portada Android y conservación de Premium Glass.
- JSON de traducciones EN/PT/FR válido; nuevo bloque de capacidades con contenido explícito en cuatro idiomas.
- La instalación completa y el build se verifican mediante la Preview del SHA candidato; este entorno solo dispone del snapshot de fuentes y no tiene las dependencias Next instaladas.
- Las ejecuciones CI de la base revisada fallaron antes de ejecutar steps. No se cuentan como pruebas ejecutadas ni se atribuyen a esta edición.
- No se ejecutaron E2E autenticadas de todos los módulos ni pruebas en un Android físico.

Integración concurrente: se conserva el contenido de Marketing y los objetivos por puesto de #439 (f392c73f). Su bloque ProductCapabilities reutiliza la presentación multilingüe de esta edición; se evita duplicar capacidades y guías en Inicio.
