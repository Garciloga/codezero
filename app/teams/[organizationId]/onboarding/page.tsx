import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import { createServerSupabase } from '../../../../lib/supabase-server';
import { EmployeeChecklistClient } from '../../../inventario/employee-checklist-client';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {toolLabsEnabled} from '../../../../lib/tool-labs';
import {MANAGER_KIT,PEOPLE_COPY,evaluateOnboarding,type OnboardingState} from '../../../../lib/people-development';
import {ROLE_WORKFLOWS} from '../../../../lib/career-role-workflows';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import {serverTranslator} from '../../../../lib/localization/server';
import styles from '../team-journey.module.css';
import { Button, TextField } from '../../../ui';

const fill=(template:string,...values:(string|number)[])=>template.replace(/\{(\d+)\}/g,(token,i)=>String(values[Number(i)]??token));
type Row=OnboardingState&{user_id:string;display_name:string|null;position_key:string|null;can_manage:boolean};
/** Lote 6 · onboarding 30-60-90 del equipo y kit del manager. Solo personas visibles; solo quien gestiona confirma hitos. */
export default async function TeamOnboarding({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string}>}){
 if(!toolLabsEnabled())notFound();
 const [{organizationId:org},q]=await Promise.all([params,searchParams]);if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const [{data,error},t]=await Promise.all([createAdminSupabase().rpc('onboarding_state_v2',{p_org:org,p_actor:session.user.id}),serverTranslator()]);
 if(error)notFound();
 const supabase=await createServerSupabase();
 const {data:membership}=await supabase.from("organization_memberships").select("role").eq("organization_id",org).eq("user_id",session.user.id).eq("active",true).maybeSingle();
 const inventoryAssets=(membership?.role==="owner"||membership?.role==="admin")
  && (await supabase.rpc("has_module_access",{p_org:org,p_entitlement:"inventory_assets"})).data===true;
 const c=Object.fromEntries(Object.entries(PEOPLE_COPY).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof PEOPLE_COPY]:string};
 const people=((data??[]) as Row[]).map(r=>({...r,eval:evaluateOnboarding(r,r.position_key)})).sort((a,b)=>(a.display_name??'').localeCompare(b.display_name??''));
 const position=(k:string|null)=>k&&Object.hasOwn(ROLE_WORKFLOWS,k)?t(ROLE_WORKFLOWS[k as keyof typeof ROLE_WORKFLOWS].title):'—';
 return <main className={`wrap ${styles.page}`}>
  <header className={styles.hero}><LocalizedContent><div><p className={styles.eyebrow}>PERSONAS · INCORPORACIÓN</p><h1>Onboarding del equipo</h1><p>Hitos 30-60-90 de cada persona visible. Los hitos automáticos se comprueban con la práctica hecha desde esta compañía; los demás los confirma quien gestiona a la persona, y cada cambio queda auditado.</p></div></LocalizedContent><Link className="btn secondary" href={'/teams/'+org+'/my-onboarding'}>Mi incorporación 30/60/90 →</Link></header>
  {q.result&&<p className={styles.status} role="status">{q.result==='saved'?c.saved:c.failed}</p>}
  {people.length>0&&<nav className={styles.personNav} aria-label="Personas en incorporación">{people.map(p=><a key={p.user_id} href={`#person-${p.user_id}`} className={styles.personLink}><strong translate="no">{p.display_name||p.user_id.slice(0,8)}</strong><small>{position(p.position_key)}</small><span className={styles.progress} role="img" aria-label={fill(c.onboardingSummary,p.eval.done,p.eval.total)}><span style={{width:(p.eval.total?Math.round(p.eval.done/p.eval.total*100):0)+'%'}}/></span><small>{fill(c.onboardingSummary,p.eval.done,p.eval.total)}</small></a>)}</nav>}
  {people.length?people.map(p=><section className={styles.panel} key={p.user_id} id={`person-${p.user_id}`} aria-label={p.display_name??p.user_id}>
   <h2 translate="no">{p.display_name||p.user_id.slice(0,8)}</h2><p>{position(p.position_key)} · {fill(c.onboardingSummary,p.eval.done,p.eval.total)}</p>
   {!p.can_manage&&<p className="muted">{c.noManage}</p>}
   <div className={styles.phaseGrid}>{p.eval.phases.map(ph=><div key={ph.phase} className={styles.phase}><h3>{fill(c.phase,ph.phase)} · {ph.done}/{ph.total}</h3><ul>{p.eval.items.filter(i=>i.phase===ph.phase).map(i=><li key={i.key}>
    <strong>{i.done?c.done:c.pending}</strong> · {t(i.title)} <span className="muted">({i.kind==='manual'?c.manual:i.kind==='plan'?c.planAuto:c.automatic})</span>
    {i.kind==='manual'&&p.can_manage&&<form action="/api/onboarding/milestone" method="post"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="user_id" value={p.user_id}/><input type="hidden" name="milestone" value={i.key}/><input type="hidden" name="action" value={i.done?'revoke':'confirm'}/>
     {!i.done&&<TextField label={c.note} name="note" maxLength={500} />} <Button variant="secondary" type="submit">{i.done?c.revoke:c.confirm}</Button></form>}
   </li>)}</ul></div>)}</div>
   {inventoryAssets&&p.can_manage&&<details className="card gds-kit"><summary>Equipo de incorporación</summary>
    <EmployeeChecklistClient organizationId={org} employeeId={p.user_id} mode="onboarding"/>
   </details>}
  </section>):<LocalizedContent><p>No hay personas visibles para ti en esta compañía.</p></LocalizedContent>}
  <details className={styles.panel}><summary>{c.managerKit}</summary>
   {Object.values(MANAGER_KIT).map(s=><div key={s.title}><h3>{t(s.title)}</h3><ul>{s.items.map(i=><li key={i}>{t(i)}</li>)}</ul></div>)}</details>
  <LocalizedContent><div className="gds-app-actions"><Link className="btn secondary" href={`/teams/${org}/skills`}>Avance por puesto</Link><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></div></LocalizedContent>
 </main>;
}
