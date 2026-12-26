/** Presentation of existing organization permissions. Destination loaders reauthorize. */
export function teamHubLinks(org:string,role:string){
 const base='/teams/'+encodeURIComponent(org);
 const links=[{title:'Mi aprendizaje',items:[['Mi trayectoria 360',base+'/mi-trayectoria'],['Mi progreso personal','/inicio?vista=alumno'],['Mis tareas',base+'/tasks']]}];
 if(['owner','admin','manager','supervisor'].includes(role))links.push({title:'Gestión de mi alcance',items:[
  ['Suite empresarial 360 · datos reales',base+'/suite-360'],['Red de equipos y competencias',base+'/suite-360?vista=red'],['Personas autorizadas',base+'/people'],['Progreso del equipo',base+'/progress'],['Organigrama',base+'/organization'],
  ['Competencias del equipo',base+'/skills'],['Asignar aprendizaje',base+'/assign'],['Reporte mensual',base+'/monthly'],
 ]});
 if(['owner','admin'].includes(role))links.push({title:'Administración empresarial',items:[
  ['Configuración de equipos',base+'/settings'],['Invitaciones',base+'/invite'],['Puestos y permisos',base+'/permissions'],
  ['Analítica empresarial','/analytics?empresa='+encodeURIComponent(org)],
 ]});
 return links;
}

/** Preserve historical operation feedback without reflecting arbitrary query text. */
export function teamHubResultMessage(result:string){
 if(result==='saved')return 'Cambios guardados.';
 if(result==='mail_queued')return 'El proveedor aceptó el correo; la entrega al buzón no está confirmada.';
 if(result==='mail_failed')return 'Invitación preparada. El correo no está confirmado; comparte el enlace.';
 if(result==='invitation_pending')return 'Invitación preparada. Comparte el enlace con la persona; debe iniciar sesión con el correo invitado.';
 return 'No se pudo completar el cambio. Revisa permisos, roles y jefaturas.';
}
