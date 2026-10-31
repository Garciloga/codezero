const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function naraGuidance(text,org,appUrl){
 if(!UUID.test(org))throw Error('INVALID_ORGANIZATION');
 const base=new URL(appUrl);
 if(base.protocol!=='https:' && !(base.protocol==='http:'&&base.hostname==='localhost'))
  throw Error('INVALID_APP_ORIGIN');
 const input=typeof text==='string'?text.trim().toLowerCase().slice(0,60):'';
 // Do not repeat or interpret free-form text, including PII and secrets.
 const route=input==='tickets'||input==='soporte'?'/help/tickets':
  input==='cursos'||input==='capacitación'?'/teams/'+org+'/courses':
  '/teams/'+org;
 const url=new URL(route,base).toString();
 return input==='tickets'||input==='soporte'
  ?'Soy Nara, asistente de Garciloga. Para consultar o crear un ticket inicia sesión aquí: '+url+'. En Slack todavía no tengo acceso a tus tickets.'
  :input==='cursos'||input==='capacitación'
   ?'Soy Nara. Puedes revisar tus asignaciones iniciando sesión en Garciloga: '+url
   :'Soy Nara, asistente de Garciloga. Por ahora puedo guiarte: escribe /nara cursos o /nara tickets. Tus datos, evaluaciones y tickets permanecen privados. '+url;
}
