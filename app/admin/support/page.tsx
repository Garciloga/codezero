import LocalizedContent from '../../components/localization/server';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {createServerSupabase} from '../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../lib/admin';
import {localeContext} from '../../../lib/localization/server';
import {supportOpsCopy,ticketPriorities,ticketStatuses} from '../../../lib/localization/support-ops-copy';
import {supportTicketPlanHistory} from '../../../lib/p0/support-ticket-history.mjs';

type Props={searchParams:Promise<{status?:string;priority?:string}>};
const enabled=()=>process.env.CODEZERO_ENVIRONMENT==='sandbox'&&process.env.GARCILOGA_SUPPORT_OPERATOR_DESK==='1';

export default async function OperatorTickets({searchParams}:Props){
  // The advanced operator desk remains sandbox-only; production uses the existing admin inbox.
  if(!enabled()) redirect('/admin#support-tickets');
  const supabase=await createServerSupabase();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect('/login');
  let operatorRole:string;
  try{operatorRole=(await requireAdmin(user.id)).role;}catch{notFound();}
  const {locale}=await localeContext();
  const t=supportOpsCopy(locale);
  const filters=await searchParams;
  const status=ticketStatuses.find(s=>s===filters.status);
  const priority=ticketPriorities.find(s=>s===filters.priority);
  const admin=createAdminSupabase();
  let query=admin.from('support_tickets')
    .select('id,user_id,subject,category,priority,status,assigned_to,created_at,updated_at,first_response_at,first_response_due_at,resolution_due_at',{count:'exact'})
    .order('updated_at',{ascending:false}).limit(50);
  if(status)query=query.eq('status',status);
  if(priority)query=query.eq('priority',priority);
  if(operatorRole!=="owner")query=query.neq("category","privacidad");
  const {data:tickets,count,error}=await query;
  if(error) return <LocalizedContent><main className="wrap" role="alert">{t.error}</main></LocalizedContent>;
  // Owner-only attribution from trusted profile records; never trust a ticket-supplied plan.
  const customerIds=[...new Set((tickets??[]).map(ticket=>ticket.user_id).filter(Boolean))];
  const {data:customerProfiles,error:customerError}=customerIds.length
    ?await admin.from('profiles').select('id,full_name,email,plan_name').in('id',customerIds)
    :{data:[],error:null};
  const byCustomer=new Map((customerProfiles??[]).map(profile=>[profile.id,profile]));
  const historyEnabled=process.env.CODEZERO_ENVIRONMENT==='sandbox'&&process.env.GARCILOGA_P0_TICKET_HISTORY==='1';
  const ticketIds=(tickets??[]).map(ticket=>ticket.id);
  const history=historyEnabled&&ticketIds.length
    ?await admin.from('support_tickets').select('id,plan_at_creation').in('id',ticketIds)
    :null;
  const historicPlans=new Map((history?.data??[]).map(t=>[t.id,t.plan_at_creation]));
 
  const stamp=(value:string|null)=>value?new Date(value).toLocaleString(locale==='es'?'es-MX':locale):'—';
  const overdue=(value:string|null)=>Boolean(value&&Date.parse(value)<Date.now());
  return <LocalizedContent><main className="wrap">
    <div className="nav"><div className="gx-heading"><p className="gx-eyebrow">SANDBOX · GARCILOGA SUPPORT</p><h1>{t.title}</h1><p className="muted">{t.subtitle}</p></div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="btn secondary" href="/admin/support/reports">Indicadores de SLA</Link><Link className="btn secondary" href="/admin">{t.back}</Link></div></div>
    <p className="muted">{t.sandbox}</p>
    <section className="card" style={{marginTop:18}}>
      <h2>{t.tickets} · {count??0}</h2>
      <form method="get" style={{display:'flex',gap:12,flexWrap:'wrap',alignItems:'end'}}>
        <label>{t.status}<select name="status" defaultValue={status??''} style={{display:'block',padding:9}}>
          <option value="">{t.selected}</option>
          {ticketStatuses.map(s=><option key={s} value={s}>{t[s]}</option>)}
        </select></label>
        <label>{t.priority}<select name="priority" defaultValue={priority??''} style={{display:'block',padding:9}}>
          <option value="">{t.all}</option>
          {ticketPriorities.map(s=><option key={s} value={s}>{t[s]}</option>)}
        </select></label>
        <button className="btn secondary" type="submit">{t.save}</button>
      </form>
      {(tickets??[]).length===0?<p className="muted">{t.empty}</p>:<div style={{display:'grid',gap:12,marginTop:18}}>
        {(tickets??[]).map(ticket=>{
          const responseLate=!ticket.first_response_at&&overdue(ticket.first_response_due_at);
          const resolutionLate=!['resolved','closed'].includes(ticket.status)&&overdue(ticket.resolution_due_at);
          const plan=supportTicketPlanHistory({
            historyEnabled,historyError:Boolean(history?.error),
            planAtCreation:historicPlans.get(ticket.id),
            currentPlan:customerError?null:byCustomer.get(ticket.user_id)?.plan_name
          });
          return <Link prefetch={false} key={ticket.id} href={'/admin/support/'+ticket.id}
            className="card" style={{display:'block'}}>
            <b>#{ticket.id} · <span translate="no">{ticket.subject}</span></b>
            <p className="muted">{t.status}: {t[ticket.status as keyof typeof t]??ticket.status}
              {' · '}{t.priority}: {t[ticket.priority as keyof typeof t]??ticket.priority}
              {' · '}{t.assigned}: {ticket.assigned_to?t.assigned:t.unassigned}</p>
            <p className="muted">Reportado por: <span translate="no">{customerError?'No disponible':(byCustomer.get(ticket.user_id)?.full_name||byCustomer.get(ticket.user_id)?.email||ticket.user_id)}</span>
              {' · '}Plan actual: {plan.currentLabel}
              {' · '}Fecha de reporte: {stamp(ticket.created_at)}
              {historyEnabled&&<> {' · '}Plan al reportar: {plan.historicalLabel}</>}</p>
            <p className="muted">{t.updated}: {stamp(ticket.updated_at)}
              {(responseLate||resolutionLate)&&<strong> · {t.overdue}</strong>}</p>
            <span className="muted">{t.detail} →</span>
          </Link>;
        })}
      </div>}
    </section>
    <p className="muted">{t.response_sla}</p>
  </main></LocalizedContent>;
}
