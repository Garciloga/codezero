/** Navigation only: every destination enforces its own server/RLS permissions.
 * Each entry points to a settings FORM or a configuration anchor, never to a
 * module's operational dashboard. No fictional "coming soon" destinations.
 */
export type SettingLink={key:string;title:string;description:string;href:string};
export type SettingGroup={id:string;title:string;subtitle:string;links:SettingLink[]};
export type SettingsContext={
 orgId?:string|null;orgRole?:string|null;timeTracking?:boolean;academy360?:boolean;
 freeOrgId?:string|null;platformOwner?:boolean;discounts?:boolean;notices?:boolean;emails?:boolean;
 mobilePush?:boolean;mobileWidget?:boolean;
};
const link=(key:string,title:string,description:string,href:string):SettingLink=>({key,title,description,href});
export function settingsCatalog(c:SettingsContext):SettingGroup[]{
 const groups:SettingGroup[]=[];
 groups.push({id:'cuenta',title:'Cuenta y preferencias',subtitle:'Ajustes personales para tus dispositivos y comunicaciones.',links:[
  link('cuenta','Datos y fotografía','Actualiza tu nombre, foto y datos de perfil.','/profile'),
  link('apariencia','Apariencia y colores','Modo claro, oscuro, automático y colores de Garciloga.','#apariencia'),
  ...(c.notices?[link('avisos','Notificaciones internas','Selecciona qué avisos quieres recibir.','#avisos')]:[]),
  ...(c.emails?[link('correos','Correos automáticos','Gestiona los correos opcionales por categoría.','#correos')]:[]),
  ...(c.mobilePush||c.mobileWidget?[link('dispositivo','Configuración del dispositivo','Avisos push y widget privado de la app.','#dispositivo')]:[])
 ]});
 const org=c.orgId;
 const admin=Boolean(org&&['owner','admin'].includes(c.orgRole??''));
 const supervisor=Boolean(org&&['owner','admin','manager','supervisor'].includes(c.orgRole??''));
 if(admin&&org){
  const base='/teams/'+encodeURIComponent(org);
  groups.push({id:'empresa',title:'Empresa y colaboradores',
   subtitle:'Identidad, equipos, permisos y administración interna de tu compañía.',links:[
   link('marca','Marca de la empresa','Logo, portada e identidad de la organización.',base+'/settings#marca'),
   link('equipos','Equipos y departamentos','Crear equipos y organizar a las personas autorizadas.',base+'/settings#equipos'),
   link('permisos','Permisos del equipo','Controlar visibilidad, invitaciones y permisos de marca.',base+'/settings#permisos')
  ]});
 }
 if(supervisor&&org&&c.timeTracking){
  const url='/asistencia/configuracion?empresa='+encodeURIComponent(org);
  groups.push({id:'asistencia',title:'Asistencia, horarios y Time Tracking',
   subtitle:'Configura las reglas que gobiernan las marcaciones; no es el módulo de fichaje.',links:[
    ...(admin?[
     link('horarios','Jornada y horarios laborales','Días laborales, duración, tolerancias, retardos y redondeo.',url+'#politicas'),
     link('descansos','Pausas y descansos','Comida, descansos pagados y descansos mínimos entre jornadas.',url+'#politicas'),
     link('festivos','Calendarios de días festivos','Cargar y editar descansos obligatorios por región.',url+'#festivos'),
     link('parametros','Parámetros de asistencia','Zona horaria, inicio de semana y frecuencia de nómina.',url+'#ajustes')
    ]:[]),
    link('turnos','Turnos programados','Programar días, horas y descansos por empleado.',url+'#turnos'),
    ...(admin?[
     link('empleados','Fichas de empleados','Vincular empleados y configurar su información laboral.',url+'#empleados'),
     link('sucursales','Sucursales y centros','Ubicación, región y zona horaria de cada sucursal.',url+'#sucursales'),
     link('geocercas','Reglas de ubicación','Geocercas y verificaciones que decidas habilitar.',url+'#geocercas'),
     link('proyectos','Proyectos y tarifas','Proyectos facturables y tasas por hora.',url+'#proyectos')
    ]:[])
   ]});
 }
 if(admin&&org&&c.timeTracking){
  groups.push({id:'timeoff',title:'Vacaciones, permisos y Time Off',
   subtitle:'Políticas editables de beneficios y solicitudes, independientes del módulo de ausencias.',links:[
     link('politicas-ausencias','Políticas de vacaciones y permisos',
       'Crear y versionar beneficios superiores a los mínimos legales, reglas de acumulación y aprobaciones.',
       '/time-off/configuracion?empresa='+encodeURIComponent(org))
   ]});
 }
 if(admin&&org&&c.academy360){
  groups.push({id:'academia',title:'Academia y aprendizaje',subtitle:'Preferencias empresariales de los servicios de Academia 360°.',links:[
    link('academia360','Activación de Academia 360°','Configurar los módulos del ecosistema que están habilitados para la empresa.',
      '/teams/'+encodeURIComponent(org)+'/eco/settings')
   ]});
 }
 if(c.freeOrgId){
  const url='/organizations/free/'+encodeURIComponent(c.freeOrgId);
  groups.push({id:'free',title:'Organización gratuita',subtitle:'Configuración básica de tu espacio Free, sin módulos premium.',links:[
    link('nombre-free','Nombre de la organización','Editar el nombre y los datos de tu empresa Free.',url+'#datos-organizacion'),
    link('colaboradores-free','Invitaciones y colaboradores','Administrar invitaciones y los cinco lugares gratuitos.',url+'#invitaciones')
  ]});
 }
 if(c.platformOwner){
  groups.push({id:'plataforma',title:'Administración de plataforma',subtitle:'Controles exclusivos de la cuenta propietaria de Garciloga.',links:[
    link('autorizaciones','Autorizaciones empresariales','Definir qué empresas pueden usar Operaciones e Inteligencia Empresarial.','/admin/business-modules'),
    ...(c.discounts?[link('descuentos','Descuentos comerciales','Autorizar y revocar descuentos con los límites vigentes.','/admin/p0-discounts')]:[])
  ]});
 }
 return groups;
}
