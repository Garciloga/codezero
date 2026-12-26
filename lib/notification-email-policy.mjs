/** Policy-only module: no network and no access to secrets. */
export const EMAIL_NOTICE_TYPES = Object.freeze(['assignment','review','weekly','invitation','ticket','message','mentoring','news']);
const TYPES = new Set(EMAIL_NOTICE_TYPES);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const event = /^[a-z0-9][a-z0-9:._-]{0,159}$/i;
const copy = {
 es: {
  assignment:['Nueva asignación','Tienes una actividad de aprendizaje para revisar.'],
  review:['Actualización de una revisión','Una revisión de aprendizaje tiene novedades.'],
  weekly:['Caso semanal disponible','Hay un caso semanal disponible para ti.'],
  invitation:['Invitación a un equipo','Tienes novedades sobre una invitación de Garciloga.'],
  ticket:['Actualización de soporte','Tu solicitud de soporte tiene novedades.'],
  message:['Nuevo mensaje en tu equipo','Hay un mensaje nuevo en tu espacio de trabajo.'],
  mentoring:['Actualización de mentoría','Tienes novedades sobre tu solicitud de mentoría.'],
  news:['Novedades de Garciloga','Hay novedades disponibles dentro de Garciloga.']
 },
 en: {
  assignment:['New assignment','There is a learning assignment to review.'],
  review:['Review update','A learning review has an update.'],
  weekly:['Weekly case available','A new weekly case is available.'],
  invitation:['Team invitation','There is an update to a Garciloga invitation.'],
  ticket:['Support update','Your support request has an update.'],
  message:['New team message','There is a new message in your workspace.'],
  mentoring:['Mentoring update','There is an update to your mentoring request.'],
  news:['Garciloga news','There are new updates in Garciloga.']
 },
 pt: {
  assignment:['Nova atividade','Há uma atividade de aprendizagem para revisar.'],
  review:['Atualização de revisão','Uma revisão de aprendizagem tem novidades.'],
  weekly:['Caso semanal disponível','Há um novo caso semanal disponível.'],
  invitation:['Convite para equipe','Há novidades sobre um convite do Garciloga.'],
  ticket:['Atualização de suporte','Sua solicitação de suporte tem novidades.'],
  message:['Nova mensagem da equipe','Há uma nova mensagem em seu espaço de trabalho.'],
  mentoring:['Atualização de mentoria','Há novidades sobre sua solicitação de mentoria.'],
  news:['Novidades do Garciloga','Há novidades disponíveis no Garciloga.']
 },
 fr: {
  assignment:['Nouvelle activité','Une activité de formation est à consulter.'],
  review:['Mise à jour de révision','Une évaluation a été mise à jour.'],
  weekly:['Cas hebdomadaire disponible','Un nouveau cas hebdomadaire est disponible.'],
  invitation:['Invitation à une équipe','Votre invitation Garciloga a été mise à jour.'],
  ticket:['Mise à jour du support','Votre demande de support a été mise à jour.'],
  message:["Nouveau message d'équipe",'Un nouveau message est disponible dans votre espace.'],
  mentoring:['Mise à jour du mentorat','Votre demande de mentorat a été mise à jour.'],
  news:['Actualités Garciloga','Des nouveautés sont disponibles sur Garciloga.']
 }
};
export function isEmailNoticeType(value){return typeof value==='string'&&TYPES.has(value);}
export function validNotificationKey(value){return typeof value==='string'&&event.test(value);}
export function validNotificationUser(value){return typeof value==='string'&&uuid.test(value);}
export function normalizeEmailNoticeTypes(values){
 if(!Array.isArray(values)||values.length>EMAIL_NOTICE_TYPES.length||values.some(v=>!isEmailNoticeType(v)))return null;
 return EMAIL_NOTICE_TYPES.filter(type=>values.includes(type));
}
const PRODUCTION_REF='kwfzhpapvpdatdfwhouf';
const LOCAL_HOSTS=['127.0.0.1','localhost','[::1]'];
/** Local or hosted QA database explicitly named by CODEZERO_SANDBOX_PROJECT_REF; never production. */
export function notificationEmailSandboxEnabled(env=process.env){
 if(env.CODEZERO_NOTIFICATION_EMAIL!=='1'||env.CODEZERO_ENVIRONMENT!=='sandbox'||env.VERCEL_ENV==='production')return false;
 try {
  const url=new URL(env.NEXT_PUBLIC_SUPABASE_URL||'');
  if(LOCAL_HOSTS.includes(url.hostname))return ['http:','https:'].includes(url.protocol);
  const ref=env.CODEZERO_SANDBOX_PROJECT_REF;
  return Boolean(ref&&/^[a-z]{20}$/.test(ref)&&ref!==PRODUCTION_REF&&url.protocol==='https:'&&url.hostname===ref+'.supabase.co');
 } catch {return false;}
}
/** Production activation is a separate flag and validates the production database target. */
export function notificationEmailProductionEnabled(env=process.env){
 if(env.CODEZERO_NOTIFICATION_EMAIL_PRODUCTION!=='1'||env.CODEZERO_ENVIRONMENT!=='production'||env.VERCEL_ENV!=='production')return false;
 try {return new URL(env.NEXT_PUBLIC_SUPABASE_URL||'').origin==='https://'+PRODUCTION_REF+'.supabase.co';}
 catch {return false;}
}
export function notificationEmailEnabled(env=process.env){
 return notificationEmailSandboxEnabled(env)||notificationEmailProductionEnabled(env);
}
/** Sandbox/QA delivery is limited to an explicit allowlist; production accepts any verified, opted-in address. */
export function approvedEmailRecipient(email,env=process.env){
 if(typeof email!=='string'||email.length>254||/[\r\n]/.test(email)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return false;
 if(notificationEmailProductionEnabled(env))return true;
 const list=(env.CODEZERO_NOTIFICATION_ALLOWED_EMAILS||'').split(',').map(v=>v.trim().toLowerCase()).filter(Boolean);
 return list.length>0&&list.length<=10&&list.includes(email.toLowerCase());
}
/** Origin used for links inside emails: bare origin only; localhost is allowed outside production. */
export function notificationEmailOrigin(value,env=process.env){
 try{
  const u=new URL(value||'');
  if(u.username||u.password||u.search||u.hash||u.pathname!=='/')return null;
  if(u.protocol==='https:')return u.origin;
  return u.protocol==='http:'&&LOCAL_HOSTS.includes(u.hostname)&&!notificationEmailProductionEnabled(env)?u.origin:null;
 }catch{return null;}
}
export function notificationEmailTemplate(category,locale,appOrigin){
 if(!isEmailNoticeType(category))throw new Error('INVALID_NOTICE_TYPE');
 const lang=Object.hasOwn(copy,locale)?locale:'es';
 const [subject,description]=copy[lang][category];
 const url=new URL('/notifications',appOrigin);
 // No free-form titles, message bodies, query strings or HTML enter emails.
 const footer={
  es:'Puedes cambiar tus preferencias de correo en la configuración de notificaciones.',
  en:'Change your email preferences in notification settings.',
  pt:'Altere suas preferências de e-mail nas configurações de notificações.',
  fr:'Modifiez vos préférences e-mail dans les paramètres de notifications.'
 }[lang];
 return {subject:'Garciloga · '+subject,text:description+'\n\n'+url.href+'\n\n'+footer+'\n'+new URL('/notifications/email-settings',appOrigin).href};
}
