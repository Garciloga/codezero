import {createServerSupabase} from '../../lib/supabase-server';
import {localeContext} from '../../lib/localization/server';
import {notificationEmailWords} from '../../lib/localization/notification-email-words';
import {EMAIL_NOTICE_TYPES,notificationEmailSandboxEnabled} from '../../lib/notification-email-policy.mjs';


export default async function NotificationEmailPreferences({userId,status}:{userId:string;status?:string}){
 if(!notificationEmailSandboxEnabled())return null;
 const {locale}=await localeContext();
 const w=notificationEmailWords[locale]??notificationEmailWords.es;
 const s=await createServerSupabase();
 const {data,error}=await s.from('notification_email_preferences')
  .select('opted_in,enabled_types').eq('user_id',userId).maybeSingle();
 return <section className="card" style={{marginTop:18}}>
  <h2>{w.title}</h2><p>{w.intro}</p>
  {status==='guardado'&&<p role="status">{w.ok}</p>}
  {(status==='error'||error)&&<p role="alert">{w.error}</p>}
  {!error&&<form action="/api/notifications/email-preferences" method="post">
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
