import LocalizedContent from '../../components/localization/server';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {createServerSupabase} from '../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../lib/admin';
import {localeContext} from '../../../lib/localization/server';
import {supportOpsCopy,ticketPriorities,ticketStatuses} from '../../../lib/localization/support-ops-copy';

type Props={searchParams:Promise<{status?:string;priority?:string;page?:string}>};
const enabled=()=>process.env.CODEZERO_ENVIRONMENT==='sandbox'&&process.env.GARCILOGA_SUPPORT_OPERATOR_DESK==='1';

export default async function OperatorTickets({searchParams}:Props){
  if(!enabled()) notFound();
  const supabase=await createServerSupabase();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect('/login');
  try{await requireAdmin(user.id);}catch{notFound();}
  const {locale}=await localeContext();
  const t=supportOpsCopy(locale);
  const filters=await searchParams;
  const status=ticketStatuses.find(s=>s===filters.status);
  const priority=ticketPriorities.find(s=>s===filters.priority);
  const admin=createAdminSupabase();
  const href=(page:number)=>{const q=new URLSearchParams();if(status)q.set('status',status);if(priority)q.set('priority',priority);q.set('page',String(page));return '/admin/support?'+q.toString();};
  const rawPage=typeof filters.page==='string'&&/^[1-9]\d{0,5}$/.test(filters.page)?Number(filters.page):1;
  let countQuery=admin.from('support_tickets').select('id',{count:'exact',head:true});
  if(status)countQuery=countQuery.eq('status',status);
  if(priority)countQuery=countQuery.eq('priority',priority);
  const {count,error:countError}=await countQuery;
  if(countError||count===null)return <LocalizedContent><main className="wrap" role="alert">{t.error}</main></LocalizedContent>;
  const pages=Math.max(1,Math.ceil(count/25));
  if(rawPage>pages)redirect(href(pages));
  const page=rawPage;
  let query=admin.from('support_tickets')
    .select('id,user_id,subject,category,priority,status,assigned_to,created_at,updated_at,first_response_at,first_response_due_at,resolution_due_at',{count:'exact'})
    .order('updated_at',{ascending:false}).order('id',{ascending:false}).range((page-1)*25,page*25-1);
  if(status)query=query.eq('status',status);
  if(priority)query=query.eq('priority',priority);
  const {data:tickets,error}=await query;
  if(error) return <LocalizedContent><main className="wrap" role="alert">{t.error}</main></LocalizedContent>;
  const stamp=(value:string|null)=>value?new Date(value).toLocaleString(locale==='es'?'es-MX':locale):'—';
  const overdue=(value:string|null)=>Boolean(value&&Date.parse(value)<Date.now());
  return <LocalizedContent><main className="wrap">
    <div className="nav"><div><span className="pill">SANDBOX · GARCILOGA SUPPORT</span>
      <h1>{t.title}</h1><p className="muted">{t.subtitle}</p></div>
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
          return <Link prefetch={false} key={ticket.id} href={'/admin/support/'+ticket.id}
            className="card" style={{display:'block'}}>
            <b>#{ticket.id} · <span translate="no">{ticket.subject}</span></b>
            <p className="muted">{t.status}: {t[ticket.status as keyof typeof t]??ticket.status}
              {' · '}{t.priority}: {t[ticket.priority as keyof typeof t]??ticket.priority}
              {' · '}{t.assigned}: {ticket.assigned_to?t.assigned:t.unassigned}</p>
            <p className="muted">{t.updated}: {stamp(ticket.updated_at)}
              {(responseLate||resolutionLate)&&<strong> · {t.overdue}</strong>}</p>
            <span className="muted">{t.detail} →</span>
          </Link>;
        })}
      </div>}
    </section>
    <nav className="public-actions" aria-label={t.tickets}>
      {page>1&&<Link className="btn secondary" prefetch={false} href={href(page-1)} aria-label={`${t.tickets} ${page-1} / ${pages}`}>←</Link>}
      <span role="status">{page} / {pages}</span>
      {page<pages&&<Link className="btn secondary" prefetch={false} href={href(page+1)} aria-label={`${t.tickets} ${page+1} / ${pages}`}>→</Link>}
    </nav>
    <p className="muted">{t.response_sla}</p>
  </main></LocalizedContent>;
}
