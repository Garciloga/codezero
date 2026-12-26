import 'server-only';
import {createAdminSupabase} from './admin';
import {organizationView} from './organization-server';
const MANAGERS=['owner','admin','manager','supervisor'];
/**
 * B3.2 context for training managers. People come from organizationView, read with the actor's own
 * RLS client, so only members they may see are listed; the SQL functions re-check can_manage.
 */
export async function trainingPlanContext(org:string){
 const d=await organizationView(org,MANAGERS);
 if(!d||!MANAGERS.includes(d.own.role))return null;
 const catalog=await d.supabase.from('learning_activity_catalog').select('id,title,kind,competencies,content_key').eq('active',true).order('id').limit(500);
 if(catalog.error)throw Error('TRAINING_PLANS_UNAVAILABLE');
 const people=d.people.filter(p=>p.user_id!==d.user.id).map(p=>({user_id:p.user_id,name:p.display_name})).sort((a,b)=>a.name.localeCompare(b.name));
 const owners=d.people.filter(p=>MANAGERS.includes(p.role)).map(p=>({user_id:p.user_id,name:p.display_name})).sort((a,b)=>a.name.localeCompare(b.name));
 return {...d,admin:createAdminSupabase(),people,owners,catalog:catalog.data??[],names:new Map(d.people.map(p=>[p.user_id,p.display_name]))};
}
