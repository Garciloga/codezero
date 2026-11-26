import type {UsageGuide} from './types.ts';

/**
 * Fase 4 · Administrador de la empresa. Texto tomado de app/asistencia/ausencias,
 * app/asistencia/configuracion, app/teams, app/modules, app/my-modules y app/privacy-requests.
 * Garciloga no define las políticas de cada empresa: cada guía explica dónde se configuran,
 * no qué valores usar.
 */
export const adminGuides:UsageGuide[]=[
 {slug:'politicas-time-off',audience:'administrador',title:'Cómo crear y asignar políticas de Time Off',
  summary:'Crea políticas de vacaciones y ausencias propias de tu empresa y asígnalas a las personas.',
  keywords:['política de vacaciones','políticas time off','constructor de políticas','saldo','asignar política','antigüedad','días personales'],
  faqs:[
   {q:'¿Cómo creo una política de vacaciones?',a:'En Time Off › Configuración selecciona «Vacaciones» en «Tipos de ausencia disponibles» y pulsa «Agregar seleccionadas a políticas», o elige «Personalizar sus reglas» y después «Guardar y agregar a políticas». La creación no asigna empleados ni concede saldos.'},
   {q:'¿Cómo personalizo una política existente?',a:'Pulsa «Copiar para personalizar». Se crea una política nueva y la anterior conserva su historial; asigna la nueva cuando esté lista.'},
   {q:'¿Cómo asigno una política a mis empleados?',a:'Los derechos y saldos solo se aplican al asignarla y contabilizarlos. Hazlo desde «Administración de Time Off»; la asignación queda registrada en auditoría.'},
   {q:'¿Qué reglas puedo configurar en una política?',a:'Configura medios días, permisos por horas y calendario directamente. Abre «Derechos y acumulación», «Ciclos y prorrateos», «Transferencia y vencimientos», «Solicitudes y comprobantes» o «Aprobaciones y equipo» solo si necesitas cambiar esas reglas.'},
   {q:'¿Puedo dar más días que la ley?',a:'Sí. La normativa es una referencia mínima; tu organización puede crear más días, permisos y reglas propias sin afectar a otras empresas. La revisión legal es responsabilidad de cada empresa.'},
   {q:'¿Puedo agregar varias ausencias y configurar permisos con o sin saldo?',a:'Sí. En Time Off › Configuración marca varias casillas en «Tipos de ausencia disponibles» y pulsa «Agregar seleccionadas a políticas»: cada tipo se crea como una política independiente y asignable. Para definir un saldo, entra en «Personalizar sus reglas», abre «Derechos y acumulación» y elige cómo se acumula; «Sin saldo acumulable / sin límite anual» no devenga automáticamente días. Asigna los derechos que correspondan desde administración.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Time Off › Configuración y selecciona los tipos de ausencia que tu organización necesita.','Pulsa «Agregar seleccionadas a políticas» o personaliza uno mediante «Personalizar sus reglas».','Guarda y asigna cada política a las personas que correspondan; guardar no concede saldos.']},
   {heading:'Importante',paragraphs:['Los saldos, aprobadores y plazos dependen de la política que configures. Garciloga no define esos valores por tu empresa.']}
  ]},
 {slug:'calendarios-festivos',audience:'administrador',title:'Cómo configurar calendarios de festivos',
  summary:'Publica calendarios de días festivos por país y región con historial de cambios.',
  keywords:['festivos','días festivos','calendario festivo','calendarios por región','feriados','añadir festivo'],
  faqs:[
   {q:'¿Cómo agrego un día festivo?',a:'En «Calendarios por país y región» abre el calendario, pulsa «Editar nueva revisión», usa «Añadir festivo» y publica con «Publicar con auditoría».'},
   {q:'¿Cómo creo un calendario de festivos nuevo?',a:'En «Calendarios por país y región» crea un nuevo calendario, escribe el «Nombre del calendario» y añade sus festivos.'},
   {q:'¿Un cambio de festivos modifica las ausencias ya aprobadas?',a:'No. Los días publicados se consideran al calcular nuevas solicitudes según su política; cada cambio queda versionado y no recalcula ni borra ausencias aprobadas.'},
   {q:'¿Qué debo escribir en el motivo de publicación?',a:'Describe por qué publicas o cambias el calendario: queda en el historial de auditoría.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre la administración de Time Off › Calendarios por país y región.','Elige el calendario y pulsa «Editar nueva revisión».','Añade o ajusta festivos, escribe el motivo y pulsa «Publicar con auditoría».']}
  ]},
 {slug:'reglas-de-asistencia-qr-ubicacion-wifi',audience:'administrador',title:'Cómo configurar QR, ubicación y Wi‑Fi para registrar asistencia',
  summary:'Activa Garciloga Presence Shield por sucursal con geocercas, QR temporal y redes autorizadas.',
  keywords:['presence shield','geocerca','qr','ubicación','wifi','bssid','gps','sucursal','validar presencia'],
  faqs:[
   {q:'¿Cómo exijo QR y ubicación para checar entrada?',a:'En Configuración de asistencia, en «Garciloga Presence Shield», marca «Requerir GPS + QR para Clock In» en la sucursal y pulsa «Guardar». Se activa por oficina para no interrumpir marcaciones existentes.'},
   {q:'¿Cómo creo una geocerca para mi oficina?',a:'En «Geocercas» elige la sucursal, escribe el nombre, la latitud y longitud y el radio en metros, y pulsa «Agregar geocerca». Sin geocerca no se valida ubicación.'},
   {q:'¿Cómo autorizo una red Wi‑Fi?',a:'Al agregar la geocerca escribe el BSSID de la red en «Wi-Fi autorizadas (BSSID, opcional)». También puedes indicar rangos de IP pública.'},
   {q:'¿Dónde muestro el QR de la oficina?',a:'Con la validación activa aparece el botón «Pantalla QR» en la sucursal; ábrelo en una pantalla de la oficina. El QR es temporal.'},
   {q:'¿Qué radio puedo configurar?',a:'En Presence Shield el radio permitido va de 25 a 300 metros (inicia en 50). Cada geocerca también define su propio radio.'},
   {q:'¿Qué pasa si alguien registra su entrada sin presencia validada?',a:'La marca queda para revisión y, si la conexión falló, se conserva como provisional. Activa «Avisar a RH de marcaciones sin presencia validada» para recibir el aviso.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Crea la sucursal y su geocerca en Configuración de asistencia.','Activa «Requerir GPS + QR para Clock In» y ajusta el radio.','Abre «Pantalla QR» en la oficina para que las personas escaneen al registrar su entrada.']},
   {heading:'Importante',paragraphs:['La verificación presencial no sustituye el registro de tiempo trabajado. Si la persona no cumple una regla, la marca puede quedar para revisión de RH según tu configuración.']}
  ]},
 {slug:'configurar-asistencia-y-horas-extra',audience:'administrador',title:'Cómo configurar sucursales, empleados y flujos de horas extra',
  summary:'Da de alta personas, sucursales y turnos, y define los aprobadores y alertas de horas extra.',
  keywords:['configuración de asistencia','sucursales','dar de alta empleados','turnos','zona horaria','frecuencia de nómina','aprobadores de horas extra','tope semanal'],
  faqs:[
   {q:'¿Cómo doy de alta a un empleado en asistencia?',a:'En Configuración de asistencia agrega a la persona en empleados con «Dar de alta», con su fecha de ingreso y, si quieres que registre desde su cuenta, vincúlala a una persona de la empresa.'},
   {q:'¿Cómo agrego una sucursal?',a:'En Configuración de asistencia pulsa «Agregar sucursal» y define su zona horaria.'},
   {q:'¿Cómo configuro quién aprueba las horas extra?',a:'En «Horas extra · Alertas y flujos de aprobación» elige los niveles (responsable directo, responsable de ausencias o RH, o sin aprobaciones) y pulsa «Guardar alertas y aprobadores». Solo aplica a solicitudes nuevas.'},
   {q:'¿La aprobación de horas extra tiene varios niveles?',a:'Sí, es secuencial: pasa al siguiente nivel solo cuando el anterior aprueba, y un rechazo termina el flujo.'},
   {q:'¿Cómo defino la frecuencia de nómina y la zona horaria?',a:'En los ajustes generales de asistencia: «Zona horaria (IANA)», «La semana inicia» y «Frecuencia de nómina»; luego «Guardar ajustes».'},
   {q:'¿Dónde configuro la política de entrada, descansos y horas extra?',a:'En Asistencia › Configuración baja a «Políticas de asistencia». Crea la política indicando el nombre y «País y plantilla de referencia», luego abre «Entrada, salida y retardos», «Comida y descansos», «Horas extra y banco de tiempo» o «Verificación y controles» para ajustar las reglas. Después guarda y asigna la política a empresa, sucursal o empleado.'}
  ],
  sections:[
   {heading:'Quién puede configurar',paragraphs:['Como supervisor puedes programar turnos; el resto lo configura un administrador. Las reglas laborales dependen de la política y la jurisdicción de tu empresa, y su revisión legal es responsabilidad de cada empresa.']}
  ]},
 {slug:'modulos-de-la-empresa',audience:'administrador',title:'Cómo ver y abrir los módulos de mi empresa',
  summary:'Consulta qué módulos están activos en tu organización y abre cada uno.',
  keywords:['módulos','mis módulos','suite','complementos','módulos de mi organización','activar módulo','acceso'],
  faqs:[
   {q:'¿Dónde veo los módulos de mi organización?',a:'En «Módulos de mi organización» dentro de Mis equipos: lista las áreas disponibles, como Control de asistencia y tiempo, Time Off, Academia empresarial y Desempeño y evaluaciones.'},
   {q:'¿Cómo abro un módulo activo?',a:'Usa el acceso directo de la tarjeta de cada módulo, por ejemplo «Clock In · Time Tracking» o «Time Off · Vacaciones y ausencias».'},
   {q:'¿Por qué no veo un módulo?',a:'Tu acceso depende del plan, la organización y los permisos. Los módulos en preparación permiten registrar interés sin cargos.'},
   {q:'¿Dónde configuro las reglas de asistencia y Time Off?',a:'En «Configurar en Ajustes» y «Configurar políticas de Time Off» dentro de la tarjeta de cada módulo.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Mis equipos y entra a tu organización.','Abre «Módulos».','Elige el módulo y pulsa su acceso.']}
  ]},
 {slug:'invitar-personas',audience:'administrador',title:'Cómo invitar personas a mi organización',
  summary:'Prepara una invitación con correo, puesto y rol de acceso, y comparte el enlace.',
  keywords:['invitar','invitación','agregar empleados','nuevo usuario','correo de invitación','equipo interno','alta de persona'],
  faqs:[
   {q:'¿Cómo invito a una persona a mi empresa?',a:'En «Invitar personas» escribe su correo, su puesto y el rol de acceso, elige un equipo interno si aplica y pulsa «Preparar invitación».'},
   {q:'¿Quién puede invitar personas?',a:'Solo el responsable de la compañía y los administradores.'},
   {q:'¿Cómo recibe la invitación la persona?',a:'Recibe un correo si el proveedor lo acepta; si no está confirmado, comparte el enlace. La persona debe iniciar sesión con el correo invitado y pulsar «Aceptar invitación».'},
   {q:'¿Cuántas personas puedo invitar?',a:'Depende del plan y de los usuarios contratados. La organización gratuita admite hasta 5 empleados; para más, contrata usuarios.'},
   {q:'¿El puesto que escribo cambia los permisos de la persona?',a:'No. El puesto actual no equivale al rol de acceso; el objetivo de carrera es una aspiración, no un ascenso.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre tu organización › «Invitar personas».','Escribe correo, puesto y rol de acceso.','Pulsa «Preparar invitación» y comparte el enlace si el correo no está confirmado.']}
  ]},
 {slug:'roles-y-permisos',audience:'administrador',title:'Cómo funcionan los roles y permisos de la organización',
  summary:'Qué puede ver y hacer cada rol y dónde cambiar puestos y permisos.',
  keywords:['roles','permisos','puestos y permisos','responsable de compañía','administrador','gerente','supervisor','colaborador','organigrama'],
  faqs:[
   {q:'¿Qué roles existen en la organización?',a:'Responsable de compañía, Administrador, Gerente, Supervisor y Colaborador.'},
   {q:'¿Cuál es la diferencia entre propietario, administrador, gerente y empleado?',a:'Los permisos dependen del rol. El Responsable de compañía puede acceder a Facturación; el Responsable y el Administrador acceden a «Puestos y permisos» y «Historial de cambios»; Gerente y Supervisor tienen vistas y tareas de equipo según su alcance, y Colaborador consulta su propio avance. En la organización abre «Puestos y permisos» y revisa «Qué puede ver cada puesto». Otros módulos pueden tener controles específicos.'},
   {q:'¿Dónde cambio el rol o la jerarquía de una persona?',a:'En «Puestos y permisos»: ahí actualizas el puesto, el rol de acceso y la jefatura. Cada cambio queda en «Historial de cambios».'},
   {q:'¿Qué puede ver cada puesto?',a:'La tabla «Qué puede ver cada puesto» lo resume: su propio avance, el avance de sus reportes directos o de toda su rama, las fortalezas del equipo y quién puede asignar aprendizaje o invitar personas.'},
   {q:'¿Dónde veo el organigrama?',a:'En «Organigrama», dentro de tu organización.'},
   {q:'¿Quién puede cambiar permisos?',a:'Quienes tienen permiso para invitar personas y editar el organigrama, y para ver puestos, permisos e historial de cambios; depende del rol de cada persona.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre tu organización › «Puestos y permisos».','Elige a la persona y actualiza su rol de acceso o puesto.','Revisa el cambio en «Historial de cambios».']},
   {heading:'Importante',paragraphs:['Los permisos de acceso se comprueban de nuevo en cada pantalla. Revisa quién ve qué antes de dar acceso amplio.']}
  ]},
 {slug:'facturacion-y-planes',audience:'administrador',title:'Cómo contratar usuarios y revisar facturación y planes',
  summary:'Contrata o ajusta los usuarios de tu organización y entiende qué incluye cada plan.',
  keywords:['facturación','planes','seats','usuarios','suscripción','stripe','contratar usuarios','factura','cambiar plan'],
  faqs:[
   {q:'¿Cómo contrato más usuarios para mi organización?',a:'En «Contratar usuarios para tu organización» escribe el nombre de la organización, los usuarios totales (incluida tu cuenta), acepta el cobro mensual y los términos, y confirma.'},
   {q:'¿Cuál es el mínimo de usuarios?',a:'El mínimo es tu usuario más cuatro seats adicionales: cinco usuarios en total. Cada persona cuenta una vez dentro de la compañía.'},
   {q:'¿Cómo se cobra un cambio de usuarios?',a:'La ampliación se factura proporcionalmente y no afecta renovaciones futuras; verifica el importe en la factura de Stripe. El cambio se habilita después de confirmar el pago.'},
   {q:'¿Dónde veo precios de los planes?',a:'En la página pública de Planes. Los precios y qué incluye cada plan están publicados ahí.'},
   {q:'¿Dónde se administra la facturación de una organización?',a:'En la sección Facturación de la organización; si aún no tiene cuenta de facturación vinculada, se indica y tu suscripción personal se administra por separado.'},
   {q:'¿Cómo contrato Enterprise Base con cinco empleados?',a:'Abre Planes y entra en «Contratar Enterprise Base». Inicia sesión, escribe el nombre de tu empresa, selecciona Enterprise Base y al menos cinco usuarios totales, acepta el cobro y las condiciones y continúa a Stripe. Los módulos premium se solicitan por separado y no se activan con esta compra.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Mis equipos › «Contratar usuarios» (seats).','Elige los usuarios totales y revisa la estimación.','Acepta el cobro mensual y confirma; consulta tu factura en Stripe.']},
   {heading:'Importante',paragraphs:['Debes asignar roles y configurar permisos de visibilidad en tu organización después de contratar. Las cuotas de ejercicios, exámenes y proyectos se mantienen por persona según el plan elegido.']}
  ]},
 {slug:'privacidad-y-exportacion-de-datos',audience:'administrador',title:'Cómo gestionar privacidad y exportación de datos',
  summary:'Solicitudes de acceso, rectificación, cancelación u oposición, y exportaciones disponibles.',
  keywords:['privacidad','datos personales','ARCO','exportar datos','descargar mis datos','eliminar datos','aviso de privacidad','exportar reporte'],
  faqs:[
   {q:'¿Cómo solicito que eliminen mis datos?',a:'Abre «Mis solicitudes de privacidad» en Privacidad, elige qué deseas solicitar (acceso, rectificación, cancelación u oposición), describe cómo localizar tus datos y pulsa «Enviar solicitud de privacidad». No compartas documentos de identidad ahí.'},
   {q:'¿Cómo descargo mis datos?',a:'En tu Perfil pulsa «Descargar mis datos». Es una descarga de tu propia cuenta.'},
   {q:'¿Cómo exporto reportes de mi empresa?',a:'Hay exportaciones por módulo: «Exportar reporte» del resumen mensual, «Descargar CSV» del periodo de nómina o «Exportar evidencias (CSV privado)» de cada persona.'},
   {q:'¿Dónde veo el estado de mi solicitud de privacidad?',a:'En «Mis casos de soporte», donde también llegan las respuestas.'},
   {q:'¿Dónde está el aviso de privacidad?',a:'En la página pública de Aviso de privacidad de Garciloga.'},
   {q:'¿Dónde puedo consultar la política de privacidad?',a:'En el «Aviso de privacidad» público de Garciloga, en /privacy. Ahí se describen el tratamiento y las finalidades de los datos personales y cómo presentar una solicitud de acceso, rectificación, cancelación u oposición. Para iniciar una solicitud desde tu cuenta entra en «Mis solicitudes de privacidad».'}
  ],
  sections:[
   {heading:'Pasos para una solicitud',steps:['Abre «Mis solicitudes de privacidad».','Elige el tipo de solicitud y describe tu caso.','Pulsa «Enviar solicitud de privacidad» y da seguimiento en Soporte.']},
   {heading:'Importante',paragraphs:['No compartas contraseñas ni documentos de identidad en una solicitud. Las exportaciones incluyen solo lo que tu rol tiene permiso de ver.']}
  ]},
 {slug:'privacidad-y-seguridad',audience:'administrador',title:'Cómo consultar seguridad y privacidad de los datos',
  summary:'Revisa las declaraciones públicas sobre conservación, proveedores y tratamiento, y reporta preocupaciones de seguridad sin promesas no verificadas.',
  keywords:['seguridad','privacidad','conservación','retención','alojamiento de datos','proveedores','filtración','incidente','ISO','confianza'],
  faqs:[
   {q:'¿Puedo conocer cuánto tiempo se conserva un documento?',a:'Consulta «Aviso de privacidad» en /privacy, sección «Conservación y seguridad». La conservación depende de la categoría, la finalidad, la relación contractual y las obligaciones legales; no hay un plazo único confirmado para todos los documentos. El inventario y la ejecución efectiva de la retención y eliminación todavía están en verificación. Solicita detalles para tu caso por el contacto de privacidad publicado.'},
   {q:'¿Qué hago si sospecho de una filtración de información?',a:'Consulta /privacy y utiliza el correo de contacto y privacidad publicado ahí para reportar lo ocurrido y solicitar revisión. Indica qué detectaste y cómo localizar el caso, sin enviar contraseñas, datos de tarjeta ni documentos de identidad. También puedes abrir un caso de soporte desde tu cuenta. El registro del reporte no garantiza un plazo de resolución ni confirma que se haya producido una filtración.'},
   {q:'¿Puedo consultar dónde se alojan los datos de mi organización?',a:'En /privacy, lee «Proveedores» y «Transferencias y procesamiento técnico». Allí se indican proveedores de infraestructura y se advierte que parte del tratamiento puede realizarse fuera de México. No se confirma una región exacta para cada organización; solicita información específica mediante el contacto de privacidad publicado.'},
   {q:'¿Qué información ofrece Garciloga para evaluar sus prácticas de seguridad?',a:'Consulta las páginas públicas /confianza y /privacy. Explican el enfoque de permisos, privacidad y referencias a normas, pero aclaran que no se anuncia una certificación ISO ni auditoría de seguridad independiente completada. Si necesitas evidencia verificable sobre un control particular, solicítala mediante el contacto del Aviso de privacidad.'},
  ],
  sections:[
   {heading:'Dónde consultar información verificada',steps:['Abre /privacy para revisar conservación de datos, proveedores y el canal de contacto.','Abre /confianza para conocer los límites declarados de las prácticas de seguridad.','Si necesitas información específica o quieres reportar una preocupación, utiliza el contacto del Aviso de privacidad sin enviar contraseñas ni documentos de identidad.']},
   {heading:'Límites de la información',paragraphs:['La página pública describe controles y compromisos, pero no acredita por sí misma pruebas de penetración, certificaciones técnicas, restauración de respaldos ni regiones exactas de almacenamiento por empresa.','Las solicitudes se revisan; enviar un reporte no demuestra automáticamente que exista un incidente ni asegura un tiempo de resolución.']}
  ]},
 {slug:'organizacion-gratuita',audience:'administrador',title:'Cómo administrar mi organización gratuita',
  summary:'Invita hasta 5 personas sin costo, revisa tus lugares y decide cuándo mejorar el plan.',
  keywords:['organización gratuita','plan gratis','invitar empleados gratis','cupo gratuito','mejorar mi organización'],
  faqs:[
   {q:'¿Cuál es el cupo gratuito de empleados de la organización gratuita?',a:'Hasta 5 empleados sin costo; el responsable no cuenta dentro de esos cinco.'},
   {q:'¿Cómo invito a alguien a mi organización gratuita?',a:'Escribe su correo y pulsa «Crear invitación gratuita»; comparte el enlace con la persona. Las invitaciones expiran en siete días.'},
   {q:'¿Cómo libero un lugar del cupo gratuito?',a:'Usa «Revocar invitación» en las pendientes o «Retirar» a un empleado.'},
   {q:'¿Cómo mejoro mi organización a un plan de pago?',a:'Pulsa «Mejorar mi organización» o «Conocer planes empresariales». La organización sigue gratuita hasta que se confirme el pago.'},
   {q:'¿Qué incluye la operación básica gratuita?',a:'Incluye sin costo el registro de asistencia y Time Off desde «Abrir Clock In · Time Tracking · Time Off».'}
  ],
  sections:[{heading:'Pasos',steps:['Abre «Mis organizaciones gratuitas».','Crea una invitación gratuita con el correo de la persona.','Comparte el enlace y revisa «Cupo gratuito».']}]},
 {slug:'tablero-ejecutivo-bi',audience:'administrador',title:'Cómo leer el tablero ejecutivo de Business Intelligence',
  summary:'Consulta indicadores reales autorizados de la empresa y distingue una demostración simulada.',
  keywords:['business intelligence','bi','tablero ejecutivo','uso y adopción','ingresos confirmados','demostración simulada'],
  faqs:[
   {q:'¿Dónde veo el tablero ejecutivo?',a:'En «Business Intelligence», el «Tablero ejecutivo» de tu organización.'},
   {q:'¿Cómo sé si los datos son reales o simulados?',a:'Verás «Datos reales autorizados» (fuente real autorizada) o «Demostración simulada» con el aviso «DEMOSTRACIÓN — TODOS LOS VALORES SON SIMULADOS».'},
   {q:'¿Por qué no aparecen indicadores?',a:'Si los indicadores reales no están disponibles, el tablero lo indica y no los sustituye por cifras simuladas; muestra un código de diagnóstico para Soporte.'},
   {q:'¿Cómo filtro el tablero?',a:'Elige tus filtros y pulsa «Aplicar filtros». Los cortes desactualizados se marcan como tales.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre Business Intelligence de tu organización.','Aplica filtros.','Revisa uso y adopción y los demás indicadores.']}]},
 {slug:'administrar-contratos-laborales',audience:'administrador',title:'Cómo registrar contratos y condiciones laborales de empleados',
  summary:'Registra contratos por empleado, fechas, tipos y documentos privados; consulta quién puede descargarlos.',
  keywords:['contratos laborales','contrato empleado','contrato de trabajo','contrato por tiempo determinado','fecha de inicio del contrato','adjuntar contrato','expediente laboral','versiones de condiciones','documento contractual'],
  faqs:[
   {q:'¿Cómo cargo el contrato de un empleado?',a:'Con rol de Responsable de compañía o Administrador, abre el perfil del integrante y entra en «Contratos» › «Registrar nuevo contrato». Completa tipo, puesto y fechas, y pulsa «Crear contrato y primera versión». Luego abre «Adjuntar contrato firmado o anexo», selecciona el PDF o DOCX y pulsa «Guardar documento privado». La carga del archivo no crea ni valida una firma.'},
   {q:'¿Puedo vincular distintos contratos a una misma persona?',a:'Sí, el expediente admite contratos consecutivos por empleado, pero no dos contratos con fechas superpuestas. Si ya existe un contrato vigente sin fecha de fin, usa «Promover o actualizar condiciones» para registrar cambios en una nueva versión, no otro contrato simultáneo.'},
   {q:'¿Dónde establezco la fecha de inicio de un contrato?',a:'En el perfil del empleado abre «Contratos» y «Registrar nuevo contrato». En el formulario completa «Fecha de inicio» y, cuando corresponda, «Fecha de finalización». Si después necesitas corregir la fecha original, usa el flujo «Corregir fecha inicial de ingreso», que puede exigir conciliación de registros históricos.'},
   {q:'¿Cómo registro un contrato por tiempo determinado?',a:'En el perfil del empleado entra a «Contratos» › «Registrar nuevo contrato». En «Tipo de contrato» elige «Plazo determinado», completa «Fecha de inicio» y «Fecha de finalización», y pulsa «Crear contrato y primera versión». El sistema rechaza fechas inválidas y periodos superpuestos con otros contratos de esa persona.'},
   {q:'¿Quién está autorizado para descargar contratos laborales?',a:'Los documentos del expediente contractual de RR. HH. pueden consultarlos el propio empleado y el Responsable de compañía o Administrador de su organización. Un gerente o supervisor no obtiene acceso por ser responsable del equipo. La descarga comprueba la sesión y entrega un enlace temporal; no compartas ese enlace fuera del alcance autorizado.'},
   {q:'¿Qué formatos de archivo admite el módulo de contratos?',a:'En «Adjuntar contrato firmado o anexo» se aceptan PDF y DOCX de hasta 10 MB por archivo. Pulsa «Guardar documento privado»; el sistema comprueba tipo y contenido. Los archivos del expediente de RR. HH. son de consulta y descarga desde el archivero, no de edición allí.'}
  ],
  sections:[
   {heading:'Registrar el expediente',steps:['Abre la organización y el perfil de la persona.','Entra a «Contratos» y pulsa «Registrar nuevo contrato».','Elige puesto, tipo, fechas y condiciones, y pulsa «Crear contrato y primera versión».','En el contrato registrado abre «Adjuntar contrato firmado o anexo» para subir PDF o DOCX.']},
   {heading:'Historial, privacidad y límites',paragraphs:['«Promover o actualizar condiciones» crea una nueva versión con fecha efectiva y conserva las anteriores; adjuntar un documento no lo firma digitalmente ni acredita cumplimiento laboral.','Los documentos de RR. HH. se descargan solo por el empleado o la administración autorizada. Para acuses y firmas simples de otros documentos existe un flujo distinto en el archivero general; no debe confundirse con e.firma o firma laboral certificada.','La fecha inicial de ingreso requiere revisión antes de modificar fichajes, saldos, turnos o documentos históricos; no se deben sobrescribir datos sin conciliación.']}
  ]},
 {slug:'seguimiento-de-prospectos-por-correo',audience:'administrador',title:'Cómo avanza el pipeline de prospectos después de un correo',
  summary:'Distingue un envío confirmado de una respuesta humana y consulta el avance comercial sin confundir entrega con contacto.',
  keywords:['pipeline de prospectos','intentando contactar','contactado','correo enviado','respuesta humana','Harkat','Centro de comunicaciones','siguiente prospecto','presentación comercial con dossier','envío automático individual'],
  faqs:[
   {q:'¿Cómo cambia el pipeline después de enviar un correo a un prospecto?',a:'Con la integración habilitada, un envío confirmado por el proveedor cambia Prospecto a Intentando contactar. Preparar o encolar un correo no cambia la etapa. Los fallos no marcan Perdido y las etapas avanzadas, pausas y cierres se conservan.'},
   {q:'¿Cuándo pasa un prospecto a Contactado?',a:'Cuando el lector de correo autorizado verifica una respuesta humana del mismo remitente e hilo. Un correo entregado, abierto o con un clic no basta para marcar Contactado.'},
   {q:'¿Por qué el botón Enviar al siguiente prospecto no envía y dónde veo el motivo?',a:'El recuadro Enviar presentación con dossier comprueba contactos, permisos, país/idioma y configuración antes de habilitar el botón. El motivo y los contadores se ven dentro del mismo recuadro. Usa Registrar permisos reales, Confirmar país e idioma y Volver a comprobar para resolver datos pendientes. Durante un intento muestra Comprobando y enviando; después muestra el resultado allí, sin saltarlo fuera de la pantalla. No inventa correos ni confirma permisos por pulsar.'},
   {q:'¿Cómo envío la presentación comercial con dossier a un solo prospecto?',a:'En la ficha de Harkat selecciona el correo y pulsa Enviar presentación comercial con dossier. Ver presentación y dossier permite revisar sin enviar. Si esa empresa no tiene correo, los botones quedan visibles deshabilitados: usa Enviar al siguiente prospecto, arriba de Harkat, para que seleccione otro contacto habilitado.'},
   {q:'¿Cómo envío al siguiente prospecto sin elegir manualmente empresa y contacto?',a:'El propietario revisa la comprobación arriba de Harkat y, si está habilitado, pulsa Enviar al siguiente prospecto. Elige un contacto con correo, permiso e idioma español registrados y envía la plantilla aprobada, siete imágenes y dossier, uno por clic. Omite pausas, bajas y reservas anteriores. El resultado aparece junto al botón. Si falta algún dato, lo explica y no envía. También se conserva la elección manual en la ficha.'},
   {q:'¿Dónde reviso la trazabilidad del cambio de etapa?',a:'El propietario de Garciloga consulta Harkat, su pipeline y las actividades de la cuenta. La actividad indica la etapa anterior, la nueva y la evidencia de envío o respuesta; el Centro de comunicaciones es privado del propietario.'}
  ],
  sections:[{heading:'Comprobar el estado',steps:['El propietario abre el Centro de comunicaciones y revisa el resultado del lote.','Distingue la aceptación del envío, la entrega y la respuesta humana.','Consulta las actividades de la cuenta antes de hacer un cambio manual.'],paragraphs:['La migración y las integraciones deben estar instaladas y habilitadas. Sin lector de respuestas verificado no se atribuyen respuestas automáticamente. Los mensajes de correo no pueden ordenar cambios al sistema.']}]},
 {slug:'inventario-360',audience:'administrador',title:'Cómo usar Inventory 360°: activos, existencias y ubicaciones',
  summary:'Consulta y opera el inventario de oficina (Inventory Assets) y el inventario comercial (Inventory Operations) según la licencia y los permisos por ubicación de tu empresa.',
  keywords:['inventario','inventory 360','activos','existencias','ubicación activa','ajustes de inventario','transferencias','auditorías de inventario','consumibles','inventario comercial','inventario de oficina','almacén','productos por almacén','existencias de productos','lote','caducidad','fecha de caducidad','registrar lote'],
  faqs:[
   {q:'¿Cómo entro al inventario de mi empresa?',a:'Abre Inventory 360° en el menú lateral. Elige «Inventario de oficina» o «Inventario comercial» según los módulos contratados y después la «Ubicación activa». Si no aparece ninguna, la pantalla dice «No tienes acceso a ubicaciones de inventario»: depende de la licencia y de los permisos que te asigne tu empresa.'},
   {q:'¿Cómo creo la primera ubicación del inventario?',a:'Si tienes permiso de configuración verás el botón «Ajustes de inventario». Ahí se crean ubicaciones y categorías y se asignan permisos por ubicación. Al terminar pulsa «Volver al inventario».'},
   {q:'¿Dónde veo los activos o las existencias de productos por almacén o ubicación?',a:'Con el almacén o la ubicación seleccionada abre la sección «Activos» (inventario de oficina) o «Existencias» (inventario comercial). «Consumibles» muestra los materiales de oficina por cantidad. «Resumen» muestra los indicadores de la ubicación.'},
   {q:'¿Cómo registro una entrada, salida u otra operación de inventario?',a:'Abre «Operaciones» y elige el formulario. Para dar de alta un equipo elige «Registrar activo», y para dar de alta mercancía elige «Registrar producto». Para reservar existencias usa «Registrar movimiento» y selecciona «Reserva». El servidor confirma o rechaza cada operación y comprueba tus permisos; si no ves un formulario es porque tu permiso en esa ubicación no lo incluye. Usa «Actualizar datos» para recargar los catálogos. En «Existencias» o «Consumibles», «Historial de movimientos» muestra el registro por producto. Las transferencias entre ubicaciones y los conteos están en «Transferencias» y «Auditorías».'},
   {q:'¿Cómo registro una entrada o salida de un producto con lote y caducidad?',a:'En «Operaciones» elige «Registrar movimiento» y el producto. Si se controla por lotes, elige el lote de la lista o escribe el código y la fecha y pulsa «Registrar lote». En las salidas se sugiere el lote que caduca primero, y un lote marcado «Caducado» no se puede vender ni consumir. La cantidad acepta decimales según la unidad del producto.'},
   {q:'¿Qué muestra Nara Intelligence en el inventario?',a:'La sección «Nara Intelligence» resume alertas calculadas con los datos de tu inventario, como existencias bajas o próximas a caducar. Nara recomienda y alerta; no compra ni modifica el inventario.'}
  ],
  sections:[
   {heading:'Primeros pasos',steps:['Abre Inventory 360° desde el menú lateral.','Elige «Inventario de oficina» o «Inventario comercial».','Selecciona la «Ubicación activa».','Recorre «Resumen», «Activos» o «Existencias», «Operaciones», «Transferencias», «Auditorías» y «Nara Intelligence».']},
   {heading:'Permisos',paragraphs:['El acceso depende de los módulos contratados, de tu asiento de licencia y de los permisos por ubicación que defina tu empresa. El servidor comprueba los permisos en cada consulta y operación, aunque la pantalla muestre un botón.']}
  ]},

  {slug:'inventario-borradores-sin-conexion',audience:'administrador',title:'Cómo guardar borradores de inventario sin conexión y sincronizarlos',
   summary:'Guarda movimientos, conteos y recepciones como borradores cuando no tienes conexión y sincronízalos al recuperarla; nada se descuenta hasta que el servidor lo confirma.',
   keywords:['borrador sin conexión','offline inventario','sincronizar inventario','sin conexión','pendiente de sincronizar','conflicto de inventario','sincronizar ahora'],
   faqs:[
    {q:'¿Cómo guardo un movimiento de inventario sin conexión?',a:'Registra el movimiento como siempre en «Operaciones». Sin conexión, la pantalla lo guarda como borrador en este dispositivo y muestra «Pendiente de sincronizar». El borrador no descuenta existencias hasta que el servidor lo confirma.'},
    {q:'¿Dónde veo mis borradores pendientes de sincronizar?',a:'En Inventory 360° abre «Borradores sin conexión». Ahí ves cuántos hay pendientes, en conflicto o fallidos, con la fecha en que se guardó cada uno y sus intentos.'},
    {q:'¿Cómo sincronizo los borradores cuando vuelve la conexión?',a:'Con conexión, pulsa «Sincronizar ahora» en «Borradores sin conexión». Cada borrador se envía con su identificador y el servidor lo confirma una sola vez, aunque el envío se repita.'},
    {q:'¿Qué hago si un borrador entra en conflicto?',a:'Si las existencias cambiaron en el servidor desde que guardaste el borrador, verás «Conflicto: revisa antes de sincronizar» con el saldo anterior y el actual. Pulsa «Reintentar con saldo actual» para aceptar el saldo del servidor, o «Descartar borrador» para eliminarlo. Nada se aplica sin que elijas.'},
    {q:'¿Puedo editar o eliminar un borrador sin conexión?',a:'Sí, mientras no esté sincronizado: usa «Editar borrador» o «Eliminar borrador» en la lista. Al editarlo cambia su identificador de envío y vuelve a quedar pendiente. Un borrador sincronizado ya no se edita: el historial no se borra.'},
    {q:'¿Qué pasa si la sincronización falla a medias?',a:'El borrador queda como «Falló: reintenta sin cambiar los datos» con el motivo. Vuelve a pulsar «Sincronizar ahora»: el mismo identificador evita que el servidor lo aplique dos veces.'}
   ],
   sections:[
    {heading:'Pasos',steps:['Sin conexión, registra el movimiento, conteo o recepción: queda guardado como borrador en este dispositivo.','Abre «Borradores sin conexión» y revisa los pendientes.','Con conexión, pulsa «Sincronizar ahora».','Si aparece un conflicto, elige «Reintentar con saldo actual» o «Descartar borrador».']},
    {heading:'Importante',paragraphs:['Los borradores no contabilizan: las existencias solo cambian cuando el servidor confirma la sincronización.','Los borradores viven en este dispositivo y no se comparten con otros dispositivos.']}
   ]},
  {slug:'inventario-kits-recetas',audience:'administrador',title:'Cómo definir kits y producir con consumo de componentes',
   summary:'Define kits con sus componentes y cantidades, produce varios kits en una sola operación transaccional y revierte una producción si hace falta.',
   keywords:['kit inventario','receta inventario','producir kit','componentes kit','revertir producción','versión de kit','consumo de componentes'],
   faqs:[
    {q:'¿Cómo defino un kit o receta de inventario?',a:'En Inventory 360° abre «Kits y recetas» y usa «Definir kit»: escribe el «Nombre del kit», añade cada componente con «Agregar componente» y su «Cantidad por kit», y pulsa «Guardar kit». El kit se guarda como borrador (versión 1).'},
    {q:'¿Puedo cambiar un kit después de crearlo?',a:'No se edita una versión guardada: cada cambio crea una versión nueva del kit y la anterior conserva su historial. Produce siempre con la versión activa que muestra la pantalla.'},
    {q:'¿Cómo ejecuto una producción con un kit?',a:'En «Ejecutar producción» elige el kit activo, escribe la «Cantidad de kits» y el «Motivo» y pulsa «Producir». La pantalla muestra cuánto se consume de cada componente y si alcanza; si falta un componente, no se descuenta ninguno.'},
    {q:'¿Qué pasa si no hay existencias suficientes para producir?',a:'La producción se rechaza entera antes de descontar nada: verás qué componente falta y cuánto hay. Es todo o nada; ningún componente queda descontado a medias.'},
    {q:'¿Cómo revierto una producción?',a:'En «Producciones» busca la producción y pulsa «Revertir» indicando el motivo. Los componentes vuelven a existencias y la producción queda marcada como «Revertida»; el historial conserva la producción y su reversión.'},
    {q:'¿Los kits tienen precios?',a:'No. Un kit solo define componentes y cantidades; no lleva precios ni costos. Los precios comerciales los define tu empresa aparte.'}
   ],
   sections:[
    {heading:'Pasos',steps:['Define el kit en «Kits y recetas» con «Guardar kit».','Activa la versión desde Ajustes de inventario.','En «Ejecutar producción» elige el kit, la cantidad y el motivo, y pulsa «Producir».','Para deshacerla, usa «Revertir» en «Producciones» con su motivo.']},
    {heading:'Importante',paragraphs:['La producción es transaccional: si un componente no alcanza, no se descuenta ninguno.','La reversión no borra historial: añade los movimientos compensatorios y deja constancia.']}
   ]},
 {slug:'inventario-importacion-exportacion-csv',audience:'administrador',title:'Cómo importar y exportar el inventario con CSV',
  summary:'Importa productos y movimientos con un archivo CSV (con simulación y errores por fila) y exporta el inventario con registro de auditoría.',
  keywords:['importar csv','importación csv','exportar inventario','exportación auditada','exportar csv','plantilla csv','simulación csv'],
  faqs:[
   {q:'¿Cómo importo productos con un archivo CSV?',a:'En Inventory 360° abre «Importación CSV» y elige la plantilla «Alta de productos». Pulsa «Descargar plantilla», llena el archivo con SKU, nombre, categoría, unidad, decimales y control por lotes, y elige el archivo. Pulsa «Simular importación»: si hay errores, la pantalla los lista por fila. Solo cuando no hay errores aparece «Confirmar y aplicar lote».'},
   {q:'¿Cómo importo movimientos de existencias con un archivo CSV?',a:'En «Importación CSV» elige la plantilla «Movimientos de existencias». El archivo lleva SKU, código de ubicación, tipo de movimiento (entrada, venta, consumo, merma o devolución), cantidad y motivo. Simula primero: el servidor comprueba el producto, la ubicación, el lote y que haya existencias suficientes. Sin errores, confirma con «Confirmar y aplicar lote».'},
   {q:'¿Qué pasa si mi archivo CSV tiene errores?',a:'La simulación lista cada error con su fila y columna, por ejemplo, en la fila 4, «SKU requerido». No se aplica nada hasta que corrijas el archivo y la simulación salga sin errores: la importación es completa o no se aplica. Si reintentas con el mismo archivo, el lote no se duplica.'},
   {q:'¿Cómo exporto el inventario y dónde veo quién lo exportó?',a:'En «Exportaciones auditadas» elige el tipo (catálogo, movimientos u órdenes), la ubicación, la categoría y el periodo, y pulsa «Exportar CSV». Cada exportación queda registrada en el «Historial de exportaciones» con fecha, quién la pidió, filas y el hash del archivo. Las columnas de costo solo aparecen si tu permiso incluye ver costos.'},
   {q:'¿Cómo descargo un resumen en PDF de la exportación?',a:'En «Exportaciones auditadas», con los mismos filtros, pulsa «Exportar resumen en PDF». El PDF trae el tipo, los filtros, el número de filas y el hash SHA-256 del archivo CSV, y una línea por fila. Es un resumen auditable; el archivo de datos es el CSV.'}
  ],
  sections:[
   {heading:'Importar en dos pasos',steps:['Descarga la plantilla y llena el archivo (máx. 1 MB y 1.000 filas).','Pulsa «Simular importación» y corrige los errores por fila.','Pulsa «Confirmar y aplicar lote» solo cuando no haya errores.']},
   {heading:'Exportar con auditoría',paragraphs:['Cada exportación queda registrada con actor, fecha, filtros, filas y hash. Sin permiso de costos, la exportación de órdenes omite la columna de costo.']}
  ]},
 {slug:'inventario-seguimiento-de-activos',audience:'administrador',title:'Cómo dar seguimiento a equipos: ficha, mantenimiento, préstamos y bajas',
  summary:'Consulta la ficha completa de un equipo y atiende mantenimientos, préstamos, garantías, bajas y reservas desde Inventory 360°.',
  keywords:['ficha del activo','historial de custodia','mantenimiento de equipo','baja de equipo','dar de baja','dar de baja una laptop','baja de laptop','garantía','préstamo vencido','reservas','accesorios vinculados','carta responsiva','responsiva de equipo','carta responsiva de laptop','hacer carta responsiva','acta de daños','acuse de devolución'],
  faqs:[
   {q:'¿Dónde veo la ficha completa y el historial de un equipo?',a:'En «Activos» pulsa «Ver ficha». La «Ficha del activo» muestra estado, condición, fabricante, modelo, número de serie, «Accesorios vinculados» e «Historial de custodia». El costo solo aparece si tu permiso lo incluye. El historial no se edita.'},
   {q:'¿Cómo programo el mantenimiento de un equipo?',a:'Con el equipo en resguardo, abre «Ver ficha» y pulsa «Programar mantenimiento». Elige tipo, responsable y fecha. Después lo inicias o lo terminas desde «Seguimiento» › «Mantenimiento» con «Iniciar» y «Terminar».'},
   {q:'¿Cómo doy de baja un equipo o una laptop de la empresa?',a:'En la ficha pulsa «Solicitar baja» e indica el destino y el motivo. La solicitud aparece en «Seguimiento» › «Bajas». Otra persona con permiso de aprobación usa «Aprobar baja» o «Rechazar baja»; quien la solicita no puede aprobarla.'},
   {q:'¿Dónde veo los préstamos vencidos y las garantías por vencer?',a:'En «Seguimiento» abre «Préstamos»: los vencidos muestran «Vencido». En «Garantías» ves si cada garantía está vigente, por vencer o vencida. Para registrar las fechas, abre «Activos» › «Ver ficha», pulsa «Editar garantía» y después «Guardar garantía». Para ajustar el aviso, usa «Ajustes de inventario» › «Alertas y parámetros» en el inventario de oficina.'},
   {q:'¿Cómo hago la carta responsiva de un equipo o una laptop?',a:'En la «Ficha del activo», sección «Documentos y responsivas», pulsa el botón de la carta que corresponde al estado del equipo; por ejemplo «Generar acuse de devolución» o «Generar acta de baja». Usa «Registrar acta de daños» para dejar constancia de un daño. El PDF se guarda en el archivero privado de la persona y queda pendiente de firma hasta que ella lo confirme.'},
   {q:'¿Cómo libero o surto una reserva de producto?',a:'En «Seguimiento» › «Reservas» pulsa «Surtir» o «Liberar», escribe la cantidad y el motivo y pulsa «Confirmar». La reserva cambia a parcial o cerrada según lo que quede.'}
  ],
  sections:[{heading:'Seguimiento diario',steps:['Abre Inventory 360° y elige la ubicación activa.','Entra a «Seguimiento».','Revisa «Mantenimiento», «Préstamos», «Garantías», «Bajas» y «Reservas».','Atiende cada pendiente con su botón; el servidor confirma o explica el rechazo.']}]},
 {slug:'inventario-custodia-y-accesorios',audience:'administrador',title:'Cómo asignar, prestar y devolver equipos con sus accesorios',
  summary:'Registra el equipo y el cargador, vincúlalos y confirma su custodia desde Inventory 360°.',
  keywords:['asignar equipo','devolver equipo','prestar equipo','registrar cargador','vincular cargador','custodia','incluir accesorios vinculados'],
  faqs:[
   {q:'¿Cómo registro una computadora y su cargador como activos?',a:'En «Inventario de oficina» elige la «Ubicación activa». En «Operaciones» abre «Registrar activo», selecciona «Categoría», «Ubicación inicial», «Código de activo» y «Nombre». Pulsa «Guardar». Repite el alta para el cargador si lo controlas como activo individual.'},
   {q:'¿Cómo vinculo un cargador a una computadora?',a:'En «Operaciones» pulsa «Vincular accesorio». En «Equipo principal» selecciona la computadora y en «Accesorio» selecciona el cargador. Indica el «Motivo» y pulsa «Guardar». Revisa el vínculo desde «Activos» › «Ver ficha» › «Accesorios vinculados».'},
   {q:'¿Cómo asigno o presto un equipo con su cargador?',a:'Abre «Activos» y pulsa «Gestionar custodia». Elige «Asignar» o «Prestar», selecciona el colaborador e indica el motivo. En «Prestar» agrega la fecha límite de devolución. Marca «Incluir accesorios vinculados», revisa la lista y marca «Confirmo que revisé los accesorios» cuando aparezca. Confirma con «Asignar» o «Prestar».'},
   {q:'¿Cómo registro la devolución conjunta de un equipo y sus accesorios?',a:'En «Gestionar custodia» elige «Devolver», selecciona la condición del equipo e indica el motivo. Verifica físicamente cada accesorio, deja marcada la opción «Incluir accesorios vinculados», marca «Confirmo que revisé los accesorios» cuando aparezca y pulsa «Devolver». Cada accesorio conserva su condición registrada.'},
   {q:'¿Cómo guardo una foto o evidencia en la ficha de un equipo?',a:'Desde «Activos» pulsa «Ver ficha» y abre «Fotografías y evidencias». Selecciona «Tipo de evidencia» y «Archivo (máx. 4 MB)» y pulsa «Guardar evidencia». Usa JPEG o PNG para fotos. La consulta depende de tus permisos por ubicación y las facturas requieren acceso a costos.'}
  ],
  sections:[{heading:'Preparar la entrega',steps:['Registra el equipo y el accesorio desde «Registrar activo».','Vincúlalos desde «Vincular accesorio».','Abre «Gestionar custodia» y verifica la entrega antes de confirmar.']}]},
 {slug:'transferencias-y-auditorias-de-inventario',audience:'administrador',title:'Cómo transferir mercancía y conciliar conteos físicos',
  summary:'Despacha mercancía, confirma recepciones parciales y revisa diferencias de inventario con aprobación independiente.',
  keywords:['transferencia parcial','traspaso de almacén','auditoría de existencias','conteo físico','conciliar inventario','saldo de apertura'],
  faqs:[
   {q:'¿Cómo despacho una transferencia de inventario a otro almacén?',a:'En la ubicación de origen abre «Transferencias» y pulsa «Nueva transferencia». Elige «Producto» y «Destino», selecciona «Lote» si corresponde, indica «Cantidad» y «Motivo» y pulsa «Despachar».'},
   {q:'¿Cómo recibo parcialmente una transferencia?',a:'Selecciona el almacén de destino y abre «Transferencias». Pulsa «Recibir» en la transferencia, indica la cantidad realmente recibida y el motivo y pulsa «Recibir mercancía». Lo pendiente queda para otra recepción.'},
   {q:'¿Cómo abro una auditoría de existencias y registro el conteo?',a:'En «Auditorías» pulsa «Nuevo conteo», selecciona producto y lote si aplica, escribe el motivo y pulsa «Abrir conteo». Pulsa «Registrar conteo», indica la cantidad física y pulsa «Enviar conteo».'},
   {q:'¿Cómo apruebo la conciliación de un conteo físico?',a:'Otra persona con permiso de aprobación elige «Aprobar» en «Auditorías», marca la confirmación y pulsa «Aprobar conciliación». Si las existencias cambiaron durante el conteo, revisa el registro antes de volver a intentarlo.'},
   {q:'¿Dónde consulto el historial de movimientos de un producto?',a:'Busca el producto en «Existencias» o «Consumibles» y pulsa «Historial de movimientos». Cada fila muestra fechas, tipo, cantidad, lote, responsable y motivo. Usa «Anterior» y «Siguiente» para recorrer el registro.'}
  ],
  sections:[{heading:'Consultar resultados',steps:['Selecciona la ubicación que quieres comprobar.','Para pendientes de traslado, abre «Transferencias».','Para conteos y conciliaciones, abre «Auditorías».']}]},
 {slug:'compras-de-inventario',audience:'administrador',title:'Cómo crear, autorizar y recibir órdenes de compra de inventario',
  summary:'Registra órdenes con varios productos, envíalas a revisión, obtén la autorización de otra persona y recibe la mercancía por partes.',
  keywords:['orden de compra','compras','autorizar orden','recibir mercancía','recepciones','recepción parcial','proveedor','cantidad mínima','tamaño de empaque','tiempo de entrega'],
  faqs:[
   {q:'¿Cómo creo una orden de compra con varios productos?',a:'En Inventory 360° abre «Compras» y pulsa «Nueva orden». Elige proveedor y moneda, usa «Agregar producto» para cada partida y pulsa «Guardar borrador». Garciloga no envía la orden al proveedor ni hace pagos.'},
   {q:'¿Cómo envío una orden a autorización?',a:'Abre la orden en «Compras» y pulsa «Enviar a revisión». Mientras sea borrador puedes cambiar o quitar partidas con «Guardar partida» y «Quitar».'},
   {q:'¿Quién puede autorizar una orden de compra?',a:'Otra persona con permiso de aprobación y acceso a costos, usando «Autorizar orden». Quien creó la orden no puede autorizarla. Los responsables dependen de la configuración de tu empresa.'},
   {q:'¿Cómo recibo mercancía de una orden por partes?',a:'Abre la orden autorizada en «Recepciones» o «Compras» de la ubicación activa. En «Recibir mercancía», elige la partida, escribe la cantidad, el lote si aplica y la referencia de entrega, y pulsa «Registrar recepción». Cada recepción actualiza las existencias y queda en «Historial de recepciones».'},
   {q:'¿Dónde veo el historial de órdenes recibidas o canceladas?',a:'En «Compras» pulsa «Historial de órdenes». Elige la orden para consultar sus partidas y el «Historial de recepciones». Usa «Anterior» y «Siguiente» para recorrer las páginas.'},
   {q:'¿Dónde configuro la cantidad mínima y el tamaño de empaque de un proveedor?',a:'En «Compras» abre «Condiciones del proveedor», elige producto y proveedor, escribe código del proveedor, tamaño de empaque, cantidad mínima de pedido y tiempo de entrega, y pulsa «Guardar condiciones». Requiere permiso de configuración.'}
  ],
  sections:[{heading:'Ciclo de compra',steps:['«Nueva orden» y «Guardar borrador».','«Enviar a revisión».','Otra persona pulsa «Autorizar orden».','«Registrar recepción» por cada entrega, parcial o completa.'],paragraphs:['«Compras» aparece si puedes consultar costos en la ubicación. Si puedes operar sin ese permiso, «Recepciones» muestra las órdenes autorizadas pendientes de recibir.']},
   {heading:'Altas del proveedor',steps:['En «Operaciones» abre «Registrar proveedor» y pulsa «Guardar» al completar los datos.','Usa «Registrar contacto» para agregar a la persona de contacto del proveedor.','En «Compras» abre «Condiciones del proveedor» para registrar las condiciones por producto.']}]},
 {slug:'etiquetas-qr-y-escaneo',audience:'administrador',title:'Cómo imprimir etiquetas QR y escanear equipos o productos',
  summary:'Genera etiquetas QR para activos y productos, imprímelas en lote y encuentra registros escaneando con la cámara o un lector.',
  keywords:['etiqueta qr','código qr','imprimir etiquetas','escanear','código de barras','lector de código','número de serie','escanear equipo'],
  faqs:[
   {q:'¿Cómo imprimo etiquetas QR para mis equipos?',a:'En Inventory 360° abre «Etiquetas», marca los registros o usa «Seleccionar todos» y pulsa «Imprimir etiquetas». Se abre una hoja lista para imprimir. El QR se genera en tu dispositivo, sin servicios externos.'},
   {q:'¿Qué información guarda el QR de un equipo?',a:'Solo un identificador de Garciloga. No incluye nombres, datos personales ni costos, y no da acceso a nadie que no haya iniciado sesión con permiso para esa ubicación.'},
   {q:'¿Cómo escaneo un equipo con el celular?',a:'Abre «Escanear» y pulsa «Usar cámara». Al leer la etiqueta se abre la ficha del equipo si tienes permiso. Si tu navegador no permite usar la cámara, escribe el código y pulsa «Buscar código».'},
   {q:'¿Puedo buscar un producto por su código de barras o un equipo por su número de serie?',a:'Sí. En «Escanear» lee el código de barras o escribe el número de serie y pulsa «Buscar código». Se abre la lista de la ubicación filtrada por ese código. También funciona con un lector de códigos conectado.'},
   {q:'¿Por qué al escanear una etiqueta dice que pertenece a otra organización?',a:'Cada etiqueta solo se reconoce dentro de la empresa que la creó. Escanear una etiqueta ajena no muestra información.'}
  ],
  sections:[{heading:'Etiquetar y escanear',steps:['Abre «Etiquetas», selecciona los registros y pulsa «Imprimir etiquetas».','Pega cada etiqueta en su equipo.','Para encontrarlo después, abre «Escanear» y pulsa «Usar cámara».']}]},
 {slug:'equipo-en-incorporacion-y-salida',audience:'administrador',title:'Cómo revisar el equipo de una persona al incorporarse o salir',
  summary:'Consulta qué equipo, accesorios y responsivas tiene una persona y qué falta entregar o devolver.',
  keywords:['equipo de nuevo ingreso','entrega de equipo onboarding','devolución de equipo','offboarding equipo','checklist de salida equipo','incidencias de equipo'],
  faqs:[
   {q:'¿Cómo reviso el equipo que debo entregar a una persona nueva?',a:'En Inventory 360° abre «Personas», elige «Incorporación» y busca al colaborador. Si la función está habilitada en tu empresa, también puedes abrir «Equipo de incorporación» bajo la persona en «Onboarding del equipo».'},
   {q:'¿Dónde veo el equipo pendiente de devolución cuando alguien sale de la empresa?',a:'En «Personas» elige «Salida», o abre su checklist de salida: el recuadro «Equipo pendiente de devolución» lista equipos y accesorios por verificar físicamente. Usa «Abrir Inventory 360° para registrar devoluciones».'},
   {q:'¿El checklist de equipo impide cerrar la salida o descuenta de la nómina?',a:'No. Solo informa lo pendiente. No bloquea la salida ni genera descuentos; cualquier seguimiento depende de la política de tu empresa.'},
   {q:'¿Cómo atiendo una incidencia que reportó un colaborador?',a:'En «Seguimiento» abre «Incidencias». Puedes encontrarla por código o nombre del equipo con «Buscar incidencias». Revisa la descripción y pulsa «Marcar como atendida» con una nota. Quien la reportó no puede cerrarla.'}
  ],
  sections:[{heading:'Incorporación y salida',steps:['Abre «Personas» en Inventory 360°.','Elige «Incorporación» o «Salida» y busca al colaborador.','Registra entregas o devoluciones en «Activos» y genera la responsiva o el acuse desde la ficha.']}]},
 {slug:'nara-inventory-intelligence',audience:'administrador',title:'Cómo leer las recomendaciones de Nara en el inventario',
  summary:'Entiende las alertas de abastecimiento, riesgo de desabasto, excedentes, baja rotación y diferencias que calcula Inventory 360°.',
  keywords:['recomendaciones de inventario','abastecimiento','riesgo de desabasto','punto de reorden','baja rotación','exceso de inventario','productos más consumidos','cuánto comprar','nara inventario','cobertura parcial','cargar más productos','ver más alertas'],
  faqs:[
   {q:'¿Cómo sé qué productos tengo que volver a comprar?',a:'En Inventory 360° abre «Nara Intelligence». La sección «Abastecimiento inteligente» muestra por producto «Transferir antes de comprar», «Considerar compra», exceso o «Baja rotación». Pulsa «Ver cálculo» para ver los datos usados.'},
   {q:'¿Cómo calcula Nara cuánto comprar?',a:'Usa el consumo real de la ubicación (venta, consumo y surtido, sin ajustes ni traslados), el tiempo de entrega y el stock de seguridad de la política, lo que viene en camino por compras o transferencias, y redondea al mínimo y al empaque del proveedor. Sin historial suficiente lo indica y no inventa demanda.'},
   {q:'¿Por qué Nara recomienda transferir antes de comprar?',a:'Si otra ubicación que puedes ver tiene existencias sobre su objetivo que cubren la necesidad, aparece «Transferir antes de comprar» con la ubicación y la cantidad. La transferencia la solicitas tú en «Transferencias».'},
   {q:'¿Nara puede comprar mercancía automáticamente?',a:'No. Nara recomienda, explica y alerta. Las compras y transferencias solo ocurren cuando una persona con permiso las registra. No usa modelos generativos externos ni usa datos de tu empresa para su conocimiento público.'},
   {q:'¿Qué significa «Posibles inconsistencias» o «Diferencias de conteo por aprobar»?',a:'Inconsistencia: el saldo no coincide con la suma de movimientos o la reserva supera lo físico. Diferencia de conteo: un conteo enviado que no coincide con el sistema y espera aprobación. Revísalo con un conteo; nada se corrige automáticamente.'},
   {q:'¿Cómo veo todos los productos que Nara analiza para abastecimiento?',a:'En «Nara Intelligence» la sección «Abastecimiento inteligente» muestra el contador de productos elegibles cargados y el total. Si la cobertura es parcial, pulsa «Cargar más productos» hasta completar la lectura; las cifras y el ranking son parciales hasta entonces.'},
   {q:'¿Por qué Nara muestra una cobertura parcial de productos?',a:'Porque analiza los productos por páginas y aún no terminó de leerlos todos. Las cifras y el ranking corresponden solo a los productos cargados. Pulsa «Cargar más productos» hasta ver «Cobertura completa». Si los datos cambian durante la lectura, te pedirá volver a cargar.'}
  ],
  sections:[{heading:'Leer las recomendaciones',steps:['Abre «Nara Intelligence» en la ubicación activa.','Usa «Solo recomendaciones» o «Todos los productos».','Si la cobertura es parcial, pulsa «Cargar más productos» hasta ver «Cobertura completa».','Pulsa «Ver cálculo» para ver la fórmula y los datos.','Actúa desde «Transferencias» o «Compras» si procede.'],paragraphs:['Los productos más consumidos se agrupan por unidad de medida; no se comparan unidades distintas.','Las cifras y el ranking son parciales hasta completar la lectura.','Las garantías por vencer se avisan con el plazo configurado en tu empresa («Aviso de garantía (días)» en «Alertas y parámetros» de «Ajustes de inventario»); el título de la sección muestra ese número de días. Si no lo cambias, el aviso es de 30 días.','En «Nara Intelligence» la sección «Inteligencia operativa» muestra primero las 200 alertas principales. Si Nara detecta más de 200, la sección indica cuántas alertas se muestran del total. Pulsa «Ver más alertas» para cargar las siguientes; las alertas se ordenan por prioridad y las ya cargadas se conservan.']}]},
 {slug:'ajustes-de-inventario',audience:'administrador',title:'Cómo configurar ubicaciones, responsables y permisos del inventario',
  summary:'Crea y edita ubicaciones, asigna responsables y suplentes, revisa y cambia permisos por ubicación y consulta el historial de cambios.',
  keywords:['ajustes de inventario','permisos de inventario','responsable de almacén','suplente','desactivar ubicación','historial de cambios inventario','política de reposición','permisos por ubicación'],
  faqs:[
   {q:'¿Cómo veo quién tiene permisos en un almacén?',a:'En «Ajustes de inventario» › «Administración» abre «Permisos vigentes» y elige la ubicación. Verás a cada persona con Consultar, Operar, Aprobar y Ver costos. Propietario y administración tienen acceso completo por su rol y no se modifican ahí.'},
   {q:'¿Cómo cambio el responsable o el suplente de un almacén?',a:'En «Responsables y ubicación» elige la ubicación, selecciona responsable y suplente y pulsa «Guardar ubicación». Puedes pulsar «Cargar más ubicaciones» o «Cargar más personas» cuando haya opciones adicionales. El suplente debe ser una persona distinta del responsable.'},
   {q:'¿Puedo desactivar una ubicación?',a:'Sí, con «Desactivar ubicación», siempre que no tenga existencias, equipos, sububicaciones ni transferencias abiertas. Si las tiene, el sistema lo rechaza y explica el motivo.'},
   {q:'¿Dónde veo quién cambió un permiso o una política?',a:'En «Historial de cambios» aparece cada alta, cambio o eliminación de permisos, ubicaciones, políticas de reposición y parámetros, con la persona, la fecha y los valores anteriores y nuevos. Usa «Anterior» y «Siguiente» para consultar el historial, que no se puede editar.'},
   {q:'¿Cómo configuro con cuántos días se avisa la caducidad de un lote?',a:'En «Alertas y parámetros» escribe los días de aviso de caducidad y pulsa «Guardar parámetros». Nara Intelligence usará ese valor. En el inventario de oficina también puedes guardar «Aviso de garantía (días)» y «Anticipación de mantenimiento (días)» para los avisos de «Seguimiento».'}
  ],
  sections:[{heading:'Configurar',steps:['Abre «Ajustes de inventario».','Crea ubicaciones, categorías, permisos o reposición con el formulario superior.','En «Administración» revisa «Permisos vigentes», «Responsables y ubicación», «Políticas de reposición» e «Historial de cambios».'],paragraphs:['Solo propietario y administración con licencia del módulo configuran. Los permisos solo se otorgan a personas con asiento y nunca a otra persona administradora.']}]},
{slug:'auditoria-patrimonial-de-inventario',audience:'administrador',title:'Cómo hacer una auditoría patrimonial del inventario',
  summary:'Planifica una auditoría por ubicación y custodio, cuenta los equipos, concilia faltantes y sobrantes y ciérrala con aprobación de otra persona.',
  keywords:['auditoría patrimonial','auditoría de inventario','auditar equipos','faltantes','sobrantes','activos sin uso','cierre de auditoría','conciliar inventario','valor estimado','depreciación estimada'],
  faqs:[
   {q:'¿Cómo planifico una auditoría patrimonial del inventario?',a:'En Inventory 360° abre «Auditoría patrimonial» y en «Planificar auditoría» escribe el título y el motivo. Si la auditoría es de una persona, escribe su identificador en «Custodio»; vacío significa toda la ubicación. Pulsa «Planificar auditoría». Se crea una línea por equipo en resguardo con su costo histórico.'},
   {q:'¿Cómo registro el conteo de un equipo en la auditoría?',a:'Abre la auditoría en «Sesiones» y pulsa «Ver detalle». Con la auditoría en «Contando», en cada línea elige la «Condición contada» (por ejemplo «Perdido» si no aparece), escribe una nota si hace falta y pulsa «Registrar conteo».'},
   {q:'¿Cómo vinculo un conteo ciego de existencias a la auditoría?',a:'En el detalle de la auditoría escribe el identificador de la sesión de conteo ciego en «Vincular conteo» y confirma. Las existencias se concilian desde ese conteo ya aprobado; no se vuelven a contar aquí.'},
   {q:'¿Cómo concilio faltantes y sobrantes y cierro la auditoría?',a:'Cuando todas las líneas tienen conteo, pulsa «Enviar a conciliación» y revisa faltantes, sobrantes y dañados. Después pulsa «Cerrar auditoría», escribe el motivo y confirma. El cierre lo aprueba una persona distinta de quien planificó, y las líneas quedan congeladas.'},
   {q:'¿Dónde veo los activos sin uso?',a:'En «Auditoría patrimonial» abre la pestaña «Activos sin uso» y elige durante cuántos días sin actividad. Muestra los equipos en resguardo sin ningún evento registrado en ese periodo y sin incidencia abierta.'},
   {q:'¿El valor estimado de un equipo es su valor contable?',a:'No. Si la auditoría usa valoración lineal, el valor estimado es solo una estimación opcional a partir del costo histórico, la fecha de adquisición y la vida útil que configures. No es contabilidad oficial y no fija precios. Los valores solo se muestran si tu permiso incluye costos.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre «Auditoría patrimonial» y planifica la sesión con título y motivo.','Pulsa «Abrir auditoría» y después «Iniciar conteo».','Registra la condición contada de cada equipo y vincula los conteos ciegos de existencias.','Pulsa «Enviar a conciliación», revisa faltantes y sobrantes y cierra con aprobación de otra persona.']},
   {heading:'Importante',paragraphs:['El cierre lo aprueba una persona distinta de quien planificó. Una auditoría cerrada no se edita: cualquier corrección posterior es un evento nuevo, no un cambio del historial.']}
  ]},
 {slug:'operaciones-fallidas-de-inventario',audience:'administrador',title:'Cómo revisar y resolver operaciones fallidas del inventario',
  summary:'Consulta los comandos de inventario que el servidor rechazó, reinténtalos desde su pantalla original y marca el resultado como resuelto o muerto.',
  keywords:['operación fallida','error de inventario','reintentar operación','comando fallido','operaciones pendientes','marcar como resuelto','solicitud rechazada'],
  faqs:[
   {q:'¿Dónde veo las operaciones de inventario que fallaron?',a:'En Inventory 360° abre «Operaciones fallidas». Cada fila muestra el tipo de comando, el estado (Pendiente, Reintentando, Muerto o Resuelto), el código de error, cuántos intentos lleva y quién lo intentó. Usa los filtros por estado para encontrar las pendientes.'},
   {q:'¿Cómo reintento una operación fallida?',a:'Desde «Operaciones fallidas» no se re-ejecuta el comando. Repite la operación desde su pantalla original sin cambiar los datos: el mismo identificador de solicitud recupera el resultado si ya se había aplicado. El panel solo registra el fallo y su resolución.'},
   {q:'¿Cómo marco una operación fallida como resuelta?',a:'En «Operaciones fallidas» pulsa «Resolver…» en la fila, escribe cómo se resolvió y pulsa «Marcar como resuelto». Solo puede hacerlo una persona con permiso de aprobación.'},
   {q:'¿Qué significa marcar una operación como muerta?',a:'Significa que se abandona y ya no se reintentará. Pulsa «Resolver…», escribe por qué se abandona y pulsa «Marcar como muerto». Si el mismo envío vuelve a fallar después, se reabre como pendiente.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre «Operaciones fallidas» y filtra por «Pendiente».','Lee el código de error y los intentos de la fila.','Repite la operación desde su pantalla original sin cambiar los datos.','Vuelve y marca la fila como resuelta, o como muerta si se abandona.']},
   {heading:'Importante',paragraphs:['El panel guarda solo un hash del envío, no sus datos, para reconocer reintentos del mismo comando. El reintento con el mismo identificador nunca aplica dos veces la misma operación.']}
  ]},
];
