import {createServerSupabase} from '../../lib/supabase-server';
import {createAdminSupabase} from '../../lib/admin';
import {localeContext} from '../../lib/localization/server';
import {EMAIL_NOTICE_TYPES,notificationEmailSandboxEnabled} from '../../lib/notification-email-policy.mjs';

const words={
 es:{blocked:'Los correos automáticos están suspendidos después de un rebote o una queja. No se enviarán nuevos mensajes hasta una revisión autorizada.',title:'Correos automáticos',intro:'Opcional: recibe por correo únicamente los tipos seleccionados. Nunca incluimos mensajes, calificaciones ni datos personales en los avisos.',opt:'Quiero recibir correos automáticos',save:'Guardar correos',note:'Los correos de seguridad y recuperación de cuenta son independientes. El servicio de avisos aún está en pruebas.',ok:'Preferencias de correo guardadas.',error:'No pudimos guardar las preferencias de correo.',labels:['Asignaciones','Revisiones','Casos semanales','Invitaciones','Soporte','Mensajes de compañía','Mentorías','Novedades']},
 en:{blocked:'Automatic emails are paused after a bounce or complaint. No new messages will be sent until an authorized review.',title:'Automatic emails',intro:'Optional: receive only the selected types by email. Notifications never include messages, scores, or personal data.',opt:'I want to receive automatic emails',save:'Save email settings',note:'Account recovery and security emails are managed separately. Notice delivery is still in testing.',ok:'Email preferences saved.',error:'Could not save email preferences.',labels:['Assignments','Reviews','Weekly cases','Invitations','Support','Team messages','Mentoring','News']},
 pt:{blocked:'Os e-mails automáticos foram suspensos após uma falha de entrega ou reclamação. Novas mensagens não serão enviadas até uma revisão autorizada.',title:'E-mails automáticos',intro:'Opcional: receba por e-mail apenas os tipos escolhidos. Os avisos nunca incluem mensagens, notas ou dados pessoais.',opt:'Quero receber e-mails automáticos',save:'Salvar preferências',note:'E-mails de segurança e recuperação de conta são independentes. O envio de avisos ainda está em testes.',ok:'Preferências de e-mail salvas.',error:'Não foi possível salvar as preferências.',labels:['Atividades','Revisões','Casos semanais','Convites','Suporte','Mensagens da equipe','Mentoria','Novidades']},
 fr:{blocked:'Les e-mails automatiques sont suspendus après un rejet ou une plainte. Aucun nouvel envoi ne sera effectué avant une vérification autorisée.',title:'E-mails automatiques',intro:'Optionnel : recevez uniquement les types sélectionnés. Les avis ne contiennent ni messages, ni notes, ni données personnelles.',opt:'Je souhaite recevoir des e-mails automatiques',save:'Enregistrer',note:'Les e-mails de sécurité et de récupération du compte sont indépendants. Les avis sont encore en phase de test.',ok:'Préférences e-mail enregistrées.',error:"Impossible d'enregistrer les préférences.",labels:['Activités','Révisions','Cas hebdomadaires','Invitations','Support',"Messages d'équipe",'Mentorat','Actualités']}
} as const;
export default async function NotificationEmailPreferences({userId,status}:{userId:string;status?:string}){
 if(!notificationEmailSandboxEnabled())return null;
 const {locale}=await localeContext();
 const w=words[locale]??words.es;
 const s=await createServerSupabase();
 const [{data,error},suppression]=await Promise.all([
  s.from('notification_email_preferences').select('opted_in,enabled_types').eq('user_id',userId).maybeSingle(),
  createAdminSupabase().from('notification_email_suppressions').select('reason').eq('user_id',userId).maybeSingle()
 ]);
 return <section className="card" style={{marginTop:18}}>
  <h2>{w.title}</h2><p>{w.intro}</p>
  {status==='guardado'&&<p role="status">{w.ok}</p>}
  {(status==='error'||error||suppression.error)&&<p role="alert">{w.error}</p>}
  {suppression.data&&<p role="alert">{w.blocked}</p>}
  {!error&&!suppression.error&&<form action="/api/notifications/email-preferences" method="post">
   <input name="action" type="hidden" value="save_email"/>
   <label className="notice-preference">
    <input type="checkbox" name="opt_in" value="1" defaultChecked={Boolean(data?.opted_in)}/>
    {w.opt}
   </label>
   <fieldset><legend>{w.title}</legend>
    {EMAIL_NOTICE_TYPES.map((type,i)=><label className="notice-preference" key={type}>
     <input type="checkbox" name="enabled" value={type} defaultChecked={Boolean(data?.enabled_types?.includes(type))}/>
     {w.labels[i]}
    </label>)}
   </fieldset>
   <button className="btn" type="submit">{w.save}</button>
  </form>}
  <p className="muted">{w.note}</p>
 </section>;
}
