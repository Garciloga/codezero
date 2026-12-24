import 'server-only';
import Link from 'next/link';
import {createAdminSupabase} from '../../lib/admin';
import {createServerSupabase} from '../../lib/supabase-server';
import {readWorkforcePermission} from '../../lib/workforce-permissions-server';
import {Checada} from '../asistencia/checada';
import {localeContext} from '../../lib/localization/server';
import {clockPanelText} from '../../lib/horizonte/clock-panel';
import FreeHomeClock,{type FreeWidgetSession} from './free-home-clock';

/** Attendance is visible only to an authenticated member. The paid widget
 * delegates ALL punches to the existing /api/v1/punches state machine;
 * Free uses the existing private Free RPC via the session-authenticated API. */
export default async function InicioTimeClock({organizationId,userId,showUnavailable=false,strictOrganization=false}:{
 organizationId:string|null;userId:string;showUnavailable?:boolean;strictOrganization?:boolean
}){
 const t=clockPanelText((await localeContext()).locale);
 const unavailable=showUnavailable?<section role="status" data-jornada-unavailable="true" style={{padding:18,color:"inherit"}}>
  <h2 style={{fontSize:"1.08rem",margin:"0 0 7px",color:"inherit"}}>Clock In</h2>
  <p style={{margin:0,color:"inherit",fontSize:".83rem",lineHeight:1.5}}>{t("Tu contador aparecerá aquí al habilitar el registro de jornada para tu cuenta y empresa. No se mostrarán horas simuladas.")}</p>
 </section>:null;
 const supabase=await createServerSupabase();
 if(organizationId){
  const {data:access,error:accessError}=await supabase.rpc('has_module_access',{
   p_org:organizationId,p_entitlement:'time_tracking'
  });
  if(!accessError&&access===true){
   const {data:tt,error:ttError}=await supabase.rpc('tt_my_context',{p_org:organizationId});
   const role=(tt as {role?:string|null}|null)?.role??null;
   if(!ttError&&role){
    // A home widget must not expose the clock when direct module access is
    // denied, even though the API independently rejects all unauthorized punches.
    const {data:{user}}=await supabase.auth.getUser();
    if(!user||user.id!==userId)return unavailable;
    const permission=await readWorkforcePermission(organizationId,user.id,role,'time_tracking').catch(()=>null);
    if(!permission?.canView)return unavailable;
    const employeeId=(tt as {employee_id?:string|null}|null)?.employee_id;
    if(employeeId){
     if(!permission.canEdit)return <section className="inicio-card" aria-label={t("Asistencia solo consulta")}>
      <h2>{t("Time Tracking · Solo consulta")}</h2>
      <p>{t("Tu administrador desactivó el registro y las modificaciones. Puedes revisar tu historial.")}</p>
      <Link href={'/asistencia?empresa='+encodeURIComponent(organizationId)}>{t("Ver asistencia")}</Link>
     </section>;
     return <Checada organizationId={organizationId} employeeId={employeeId} compact
      showTeam={['owner','admin','manager','supervisor'].includes(role)}/>;
    }
   }
   if(!ttError&&['owner','admin'].includes((tt as {role?:string}|null)?.role??''))
    return <section className="inicio-card" aria-label={t("Activar Time Tracking")}>
     <h2>Clock In · Time Tracking</h2>
     <p>{t("Tienes acceso al módulo de asistencia, pero todavía necesitas una ficha de empleado activa para registrar tus marcas.")}</p>
     <Link className="inicio-btn" href={'/asistencia/configuracion?empresa='+encodeURIComponent(organizationId)}>
      {t("Configurar mi ficha de empleado")}
     </Link>
    </section>;
  }
 }
 // Pocket must never substitute an unrelated Free company when the selected
 // organization has no active paid context. Other callers retain prior behavior.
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
 if(strictOrganization&&!selected&&(organizationId||orgs.length!==1))return unavailable;
 const free=selected??orgs[0];
 const {data:session,error:shiftError}=await admin.from('free_work_sessions')
  .select('clock_in_at,clock_out_at,break_started_at,break_seconds')
  .eq('organization_id',free.id).eq('user_id',userId)
  .is('clock_out_at',null).maybeSingle();
 if(shiftError)return unavailable;
 return <FreeHomeClock key={free.id} organizationId={free.id} organizationName={free.name}
  initialSession={(session??null) as FreeWidgetSession|null}/>;
}
