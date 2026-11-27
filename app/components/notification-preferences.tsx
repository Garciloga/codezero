import {NOTICE_TYPES} from '../../lib/notification-types';
import {createServerSupabase} from '../../lib/supabase-server';
import LocalizedContent from './localization/server';
import { Button } from "../ui";
export default async function NotificationPreferences({userId}:{userId:string}){
 const s=await createServerSupabase();
 const {data,error}=await s.from('notice_preferences').select('disabled_types').eq('user_id',userId).maybeSingle();
 if(error)throw Error('NOTICE_PREFERENCES_UNAVAILABLE');
 const disabled=new Set(Array.isArray(data?.disabled_types)?data.disabled_types:[]);
 return <LocalizedContent><section className="card">
  <h2>Preferencias de avisos</h2>
  <p>Marca los avisos que deseas recibir dentro de Garciloga. Desmarca los que prefieras silenciar.</p>
  <form action="/api/notifications" method="post">
   <input type="hidden" name="action" value="preferences"/>
   <fieldset><legend>Tipos de avisos que deseas recibir</legend>
    {Object.entries(NOTICE_TYPES).map(([key,label])=><label key={key} className="notice-preference">
      <input type="checkbox" name="enabled" value={key} defaultChecked={!disabled.has(key)}/>{label}
    </label>)}
   </fieldset>
   <Button type="submit">Guardar preferencias</Button>
  </form>
  <p className="muted">Estas preferencias controlan los avisos dentro de Garciloga; no activan notificaciones push ni correos electrónicos.</p>
 </section></LocalizedContent>;
}
