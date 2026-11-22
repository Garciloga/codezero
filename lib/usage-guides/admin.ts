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
   {q:'¿Cómo creo una política de vacaciones?',a:'En Time Off abre el «Constructor de políticas Time Off», elige «Seleccionar plantilla existente» o crea una nueva, define el nombre (de 3 a 150 caracteres) y las reglas, y guárdala.'},
   {q:'¿Cómo personalizo una política existente?',a:'Pulsa «Copiar para personalizar». Se crea una política nueva y la anterior conserva su historial; asigna la nueva cuando esté lista.'},
   {q:'¿Cómo asigno una política a mis empleados?',a:'Los derechos y saldos solo se aplican al asignarla y contabilizarlos. Hazlo desde «Administración de Time Off»; la asignación queda registrada en auditoría.'},
   {q:'¿Qué reglas puedo configurar en una política?',a:'Medios días, permisos por horas, contar días calendario, excluir festivos, excluir días de descanso, antigüedad mínima y rangos de fechas bloqueadas, entre otras.'},
   {q:'¿Puedo dar más días que la ley?',a:'Sí. La normativa es una referencia mínima; tu organización puede crear más días, permisos y reglas propias sin afectar a otras empresas. La revisión legal es responsabilidad de cada empresa.'},
   {q:'¿Puedo configurar permisos con o sin saldo?',a:'Sí. En Time Off › Configuración abre el «Constructor de políticas Time Off» y elige el tipo de permiso. En «Cómo se acumula el beneficio» selecciona una frecuencia de acumulación para beneficios con saldo o «Sin saldo acumulable / sin límite anual» para permisos sin devengo. Pulsa «Crear política personalizada». Guardar las reglas no concede saldos; debes asignar la política y contabilizar los derechos que correspondan.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Time Off › Configuración y entra al constructor de políticas.','Elige una plantilla o crea la política y define sus reglas.','Guarda y asigna la política a las personas que correspondan.']},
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
   {q:'¿GPS y QR garantizan que la persona está en la oficina?',a:'No. Presence Shield reduce marcaciones a distancia combinando GPS y un QR temporal, pero ninguna verificación es infalible: la precisión del GPS varía y un dispositivo puede manipularse. Las marcas que no cumplen quedan para revisión de RH.'},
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
   {q:'¿Cómo defino la frecuencia de nómina y la zona horaria?',a:'En los ajustes generales de asistencia: «Zona horaria (IANA)», «La semana inicia» y «Frecuencia de nómina»; luego «Guardar ajustes».'}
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
   {q:'¿Dónde veo los nuevos planes Garciloga 360°?',a:'Si tu organización tiene habilitada la vista previa, el propietario o un administrador los ve en «Mi plan y mis módulos», en la sección «Nuevos planes Garciloga 360°», con un simulador por seat que recomienda el plan y muestra IVA y ahorro anual. Son precios propuestos, todavía no autorizados para cobro ni activación; tu contrato vigente conserva su precio y derechos.'},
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
 {slug:'retroalimentacion-externa',audience:'administrador',title:'Cómo pedir retroalimentación externa a clientes y proveedores',
  summary:'Invita a clientes, proveedores o consultores a evaluar a una persona del equipo con un enlace de un solo uso; ves solo promedios.',
  keywords:['retroalimentación externa','evaluación externa','revocar invitación de evaluación externa','invitar cliente','invitar proveedor','evaluador externo','360 externo','enlace de un solo uso','revocar invitación','resultados agregados','ciclo 360 incluido'],
  faqs:[
   {q:'¿Cómo invito a un cliente o proveedor a evaluar a alguien de mi equipo?',a:'En Evaluación de desempeño abre «Retroalimentación externa». En «Invitar a una persona externa» elige la «Persona evaluada», escribe el «Correo de la persona invitada», la «Relación» (cliente, proveedor, consultor, socio u otro) y la «Vigencia (días)», de 1 a 14. Pulsa «Crear invitación».'},
   {q:'¿Cómo le envío el enlace de evaluación a la persona externa?',a:'Al crear la invitación aparece un «Enlace de un solo uso». Cópialo con «Copiar enlace» y envíalo tú: por seguridad no se vuelve a mostrar ni se guarda. Garciloga no envía el correo por ti.'},
   {q:'¿Cómo revoco una invitación de evaluación externa?',a:'Sí. En «Invitaciones» pulsa «Revocar» en una invitación pendiente. El enlace deja de funcionar de inmediato.'},
   {q:'¿Dónde veo los resultados de la retroalimentación externa?',a:'En «Resultados agregados». Las respuestas son confidenciales: solo se muestran promedios de comunicación, colaboración, entrega y profesionalismo cuando el ciclo está cerrado y hay al menos 3 respuestas por persona. Nadie ve respuestas individuales.'},
   {q:'¿Las personas externas ocupan una licencia?',a:'No. Los invitados externos no ocupan licencia ni ven datos de la empresa; solo responden cuatro preguntas sobre la persona evaluada.'},
   {q:'¿Cómo uso el ciclo 360 incluido en mi plan?',a:'En un ciclo 360° aparece «Ciclo 360° de grupo». Indica las «Personas evaluadas en este ciclo» (mínimo 12) y pulsa «Usar ciclo incluido en mi plan». Si tu plan no lo cubre, verás el paquete de grupo sugerido y su precio; desde ahí no se cobra nada.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Evaluación de desempeño › Retroalimentación externa.','Elige el ciclo y, en «Invitar a una persona externa», completa persona evaluada, correo, relación y vigencia.','Pulsa «Crear invitación», copia el enlace y envíalo tú a la persona externa.','Cierra el ciclo para ver los «Resultados agregados».']},
   {heading:'Privacidad',paragraphs:['Solo los responsables autorizados de la empresa pueden invitar y ver resultados. Los promedios aparecen únicamente con el ciclo cerrado y al menos 3 respuestas, para que nadie pueda deducir una respuesta individual. Depende de la política de tu empresa quién puede administrar los ciclos.']}
  ]},
 {slug:'verificacion-de-antecedentes',audience:'administrador',title:'Cómo verificar antecedentes de una persona candidata',
  summary:'Abre un caso de verificación, obtén el consentimiento de la persona candidata y documenta cada control con evidencia.',
  keywords:['verificación de antecedentes','hacer verificación de antecedentes','screening','IMSS','background check','candidato','suprimir datos del candidato','consentimiento','controles','CURP','NSS','referencias','evidencia','suprimir datos'],
  faqs:[
   {q:'¿Cómo hago una verificación de antecedentes a un candidato?',a:'En «Verificación de antecedentes», sección «Nuevo caso», escribe el «Nombre de la persona candidata», su «Correo» y el «Puesto», y pulsa «Crear caso». Copia el «Enlace de consentimiento (válido 14 días)» y envíalo tú a la persona candidata.'},
   {q:'¿Puedo empezar la verificación antes de que el candidato autorice?',a:'No. Hasta que la persona candidata pulsa «Autorizo» el caso queda en «Esperando consentimiento» y no se puede actualizar ningún control.'},
   {q:'¿Qué controles incluye la verificación de antecedentes?',a:'Identidad, CURP, NSS, semanas cotizadas IMSS, historial laboral, referencias, estudios, cédula profesional, certificaciones, permiso para trabajar, domicilio declarado y aclaraciones. En cada uno pulsa «Actualizar» para registrar estado, fuente de la evidencia y un resumen, o «Subir evidencia» (PDF o imagen de hasta 10 MB).'},
   {q:'¿Garciloga consulta el IMSS u otras autoridades por mí en el screening?',a:'No. Garciloga no consulta autoridades ni terceros por ti: cada control lo revisa y documenta una persona de tu equipo. Para marcar un control como verificado debes indicar la fuente y un resumen.'},
   {q:'¿Dónde consulto CURP, IMSS, cédula profesional y Maps para un screening?',a:'En Verificación de antecedentes abre el expediente del caso. Cuando la persona candidata haya otorgado su consentimiento, en «Fuentes oficiales de consulta» puedes abrir «Consultar CURP», «Semanas cotizadas IMSS», «Cédula profesional SEP» y «Google Maps (búsqueda manual)». Garciloga no consulta estos portales automáticamente y el mapa no demuestra residencia.'},
   {q:'¿Cómo cierro una verificación de antecedentes?',a:'Cuando la identidad esté verificada y ningún control quede pendiente o en disputa, pulsa «Cerrar revisión». Después ya no se pueden modificar los controles.'},
   {q:'¿Cómo suprimo los datos de un candidato que retiró su consentimiento?',a:'El caso se cancela. Con «Suprimir datos personales» borras nombre, correo, resúmenes y archivos; si no lo haces, se suprimen automáticamente 30 días después. La bitácora conserva solo qué ocurrió y cuándo.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Verificación de antecedentes y crea el caso.','Envía tú el enlace de consentimiento a la persona candidata.','Cuando autorice, documenta cada control con su fuente, resumen y evidencia.','Pulsa «Cerrar revisión» al terminar.']},
   {heading:'Importante',paragraphs:['Solo el owner o los admins de la empresa ven los casos y las evidencias; cada descarga queda en la bitácora. Qué controles aplican a cada puesto depende de la política de tu empresa.']}
  ]},
];
