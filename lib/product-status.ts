/** Editorial snapshot. Presence in source does not imply entitlement or activation. */
export const PRODUCT_STATUS_DATE = '2026-10-22';
export const PRODUCT_BASELINE = '7f9af207';
export const PRODUCT_AUDIENCES = [
  {title:'Aprende por tu cuenta',text:'Elige un puesto, identifica qué reforzar, practica casos y reúne evidencias de aprendizaje a tu ritmo.',href:'/programas'},
  {title:'Desarrolla a tu equipo',text:'Organiza integrantes, consulta avances y revisa entregables dentro de los permisos de cada organización.',href:'/companies'},
  {title:'Organiza tu búsqueda de trabajo',text:'Mis oportunidades reúne vacantes, postulaciones, próximos contactos y comparación de ofertas. Su acceso depende de la suscripción y la activación del módulo.',href:'/buscar-trabajo'},
] as const;
export const RELEASE_TRACKS = [
  {id:'RV-1',title:'Experiencia y navegación',current:'Inicio, navegación adaptable, personalización, avisos y modo concentración incorporados al código integrado.',next:'Validar el recorrido completo por perfil y revisar accesibilidad en dispositivos reales.'},
  {id:'RV-2',title:'Academia y práctica',current:'Programas por puesto, práctica, evaluaciones, proyectos y herramientas académicas según permisos y activación.',next:'Revisión editorial de los programas avanzados y equivalencia de idiomas antes de ampliar su publicación.'},
  {id:'RV-3',title:'Personas y equipos',current:'Seguimiento de competencias, evidencias y espacios de equipo con acceso por organización.',next:'Validar matrículas, asignación de rutas completas y aislamiento multiempresa en recorridos autenticados.'},
  {id:'RV-4',title:'Calidad y certificación del release',current:'La certificación local suma recorridos con sesión sintética (acceso, rechazo, cuenta suspendida, permisos por rol y cierre de sesión), regresión móvil de 320 a 412 px y un protocolo de Android físico con validación de evidencia.',next:'Ejecutar la certificación sobre el candidato, completar el registro de Android físico y comprobar una sesión real en el SHA desplegado. Las sesiones sintéticas no certifican producción.'},
  {id:'RV-5',title:'Finanzas y suscripciones',current:'Planes, suscripciones y controles comerciales en el repositorio; contratar depende de la configuración vigente.',next:'Pagos USD, integración fiscal, conciliación y renovaciones requieren comprobación antes de anunciarse como terminados.'},
  {id:'RV-6',title:'Expansión y empleabilidad',current:'Mis oportunidades, recursos y bases de diferenciadores incorporados; cada ruta conserva sus controles de acceso.',next:'Validar SkillProof, Career GPS, BI e integraciones de extremo a extremo. API empresarial condicionada a activación; iOS pendiente y Android en QA privada.'},
] as const;
