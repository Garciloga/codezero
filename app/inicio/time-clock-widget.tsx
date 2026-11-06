import 'server-only';
import Link from 'next/link';
import {createAdminSupabase} from '../../lib/admin';
import {createServerSupabase} from '../../lib/supabase-server';
import {Checada} from '../asistencia/checada';
import FreeHomeClock,{type FreeWidgetSession} from './free-home-clock';

/** Attendance is visible only to an authenticated member. The paid widget
 * delegates ALL punches to the existing /api/v1/punches state machine;
 * Free uses the existing private Free RPC via the session-authenticated API. */
export default async function InicioTimeClock({organizationId,userId,showUnavailable=false,strictOrganization=false}:{
 organizationId:string|null;userId:string;showUnavailable?:boolean;strictOrganization?:boolean
}){
 const unavailable=showUnavailable?<section role="status" data-jornada-unavailable="true" style={{padding:18,color:"inherit"}}>
  <h2 style={{fontSize:"1.08rem",margin:"0 0 7px",color:"inherit"}}>Clock In</h2>
  <p style={{margin:0,color:"inherit",fontSize:".83rem",lineHeight:1.5}}>Tu contador aparecerá aquí al habilitar el registro de jornada para tu cuenta y empresa. No se mostrarán horas simuladas.</p>
 </section>:null;
 const supabase=await createServerSupabase();
 if(organizationId){
  const {data:access,error:accessError}=await supabase.rpc('has_module_access',{
   p_org:organizationId,p_entitlement:'time_tracking'
  });
  if(!accessError&&access===true){
   const {data:tt,error:ttError}=await supabase.rpc('tt_my_context',{p_org:organizationId});
   if(!ttError&&(tt as {employee_id?:string|null}|null)?.employee_id)
    return <Checada organizationId={organizationId} compact
      showTeam={['owner','admin','manager','supervisor'].includes((tt as {role?:string}|null)?.role??'')}/>;
   if(!ttError&&['owner','admin'].includes((tt as {role?:string}|null)?.role??''))
    return <section className="inicio-card" aria-label="Activar Time Tracking">
     <h2>Clock In · Time Tracking</h2>
     <p>Tienes acceso al módulo de asistencia, pero todavía necesitas una ficha de empleado activa para registrar tus marcas.</p>
     <Link className="inicio-btn" href={'/asistencia/configuracion?empresa='+encodeURIComponent(organizationId)}>
      Configurar mi ficha de empleado
     </Link>
    </section>;
  }
 }
 // Pocket must never substitute an unrelated Free company when the selected
 // organization has no active paid context. Other callers retain prior behavior.
 if(strictOrganization&&!organizationId)return unavailable;
 // Free company members have a separate tenant-safe attendance store. Only
 // active organizations are eligible; upgraded companies use the paid module.
 const admin=createAdminSupabase();
 const {data:members,error:membershipError}=await admin.from('free_organization_memberships')
  .select('organization_id').eq('user_id',userId).limit(12);
 if(membershipError||!members?.length)return unavailable;
 const ids=members.map(m=>m.organization_id);
 const {data:orgs,error:orgError}=await admin.from('free_organizations')
  .select('id,name').in('id',ids).eq('active',true).limit(12);
 if(orgError||!orgs?.length)return unavailable;
 const selected=orgs.find(o=>o.id===organizationId);
 if(strictOrganization&&!selected)return unavailable;
 const free=selected??orgs[0];
 const {data:session,error:shiftError}=await admin.from('free_work_sessions')
  .select('clock_in_at,clock_out_at,break_started_at,break_seconds')
  .eq('organization_id',free.id).eq('user_id',userId)
  .is('clock_out_at',null).maybeSingle();
 if(shiftError)return unavailable;
 return <FreeHomeClock key={free.id} organizationId={free.id} organizationName={free.name}
  initialSession={(session??null) as FreeWidgetSession|null}/>;
}
