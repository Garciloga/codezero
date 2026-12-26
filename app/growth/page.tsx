import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import LocalizedContent from "../components/localization/server";
import {translatedMetadata} from "../../lib/localization/metadata";
import {serverTranslator} from "../../lib/localization/server";
import {createAdminSupabase} from "../../lib/admin";
import {workspaceUser} from "../../lib/workspace-server";
import {isUuid} from "../../lib/workspace-sandbox";
import {toolLabsEnabled} from "../../lib/tool-labs";
import {ROLE_SKILLS} from "../../lib/role-skills";
import {ROLE_WORKFLOWS} from "../../lib/career-role-workflows";
import {TOOL_LAB_ENTRIES,type ProgressRow} from "../../lib/activity-attempts";
import {PEOPLE_COPY,careerOptions,employabilityEvidence,evaluateOnboarding,playbookFor,type OnboardingState} from "../../lib/people-development";
import "../design-system/tokens.css";
import "../design-system/app-components.css";

const fill=(template:string,...values:(string|number)[])=>template.replace(/\{(\d+)\}/g,(token,i)=>String(values[Number(i)]??token));
export async function generateMetadata(){return translatedMetadata({title:"Desarrollo profesional",robots:{index:false,follow:false}});}

/** Lote 6 · tablero personal: onboarding 30-60-90, playbook del puesto, carrera y evidencia de empleabilidad. */
export default async function GrowthPage({searchParams}:{searchParams:Promise<{organization_id?:string}>}){
 if(!toolLabsEnabled())notFound();
 const session=await workspaceUser();if(!session)redirect("/login");
 const q=await searchParams,org=isUuid(q.organization_id)?q.organization_id:null;
 const [t,memberships,profile,progress]=await Promise.all([serverTranslator(),
  session.supabase.from("organization_memberships").select("organization_id,learning_position_key").eq("user_id",session.user.id).eq("active",true),
  session.supabase.from("profiles").select("learning_position_key").eq("id",session.user.id).maybeSingle(),
  session.supabase.from("activity_progress_v1").select("activity_key,attempts,best_correct,total,mastered,last_at").eq("user_id",session.user.id).eq("activity_kind","tool_lab").then(r=>r.error?[]:(r.data??[]) as ProgressRow[])]);
 const mine=(memberships.data??[]) as {organization_id:string;learning_position_key:string|null}[];
 if(org&&!mine.some(m=>m.organization_id===org))notFound();
 const orgs=mine.length?await createAdminSupabase().from("organizations").select("id,name").in("id",mine.map(m=>m.organization_id)):{data:[] as {id:string;name:string}[]};
 const position=(org?mine.find(m=>m.organization_id===org)?.learning_position_key:(profile.data as {learning_position_key:string|null}|null)?.learning_position_key)??null;
 const c=Object.fromEntries(Object.entries(PEOPLE_COPY).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof PEOPLE_COPY]:string};
 const state=org?await createAdminSupabase().rpc("onboarding_state_v2",{p_org:org,p_actor:session.user.id,p_user:session.user.id}).then(r=>r.error?null:((r.data??[])[0] as OnboardingState|undefined)??null):null;
 const onboarding=state?evaluateOnboarding(state,position):null;
 const masteredAll=progress.filter(r=>r.mastered).map(r=>r.activity_key);
 const labKeys=new Set(TOOL_LAB_ENTRIES.map(e=>e.lab.key));
 const evidence=employabilityEvidence(masteredAll,masteredAll.filter(k=>labKeys.has(k)).length,onboarding?.done??0);
 const playbook=playbookFor(position),careers=careerOptions(position,masteredAll);
 const title=(k:string)=>Object.hasOwn(ROLE_WORKFLOWS,k)?t(ROLE_WORKFLOWS[k as keyof typeof ROLE_WORKFLOWS].title):k;
 const skillName=(k:string)=>t(ROLE_SKILLS.find(s=>s.lab.key===k)?.lab.tool??k);
 const withOrg=(path:string)=>org?`${path}?organization_id=${org}`:path;
 return <main className="wrap gds-app">
  <LocalizedContent><header className="gx-heading"><p className="gx-eyebrow">Mi carrera</p><h1>Desarrollo profesional</h1></header><p>Tu onboarding, el playbook de tu puesto, tus siguientes pasos de carrera y la evidencia que puedes mostrar, todo calculado con tu práctica real.</p></LocalizedContent>
  {orgs.data&&orgs.data.length>0&&<div className="gds-toolbar"><nav aria-label={c.onboarding}>{orgs.data.map(o=><span key={o.id}><Link prefetch={false} className={o.id===org?"btn":"btn secondary"} href={`/growth?organization_id=${o.id}`} translate="no">{o.name}</Link> </span>)}</nav></div>}
  <div className="gds-card-grid">
  <section className="card" aria-labelledby="onboarding"><h2 id="onboarding">{c.onboarding}</h2>
   {onboarding?<><p>{fill(c.onboardingSummary,onboarding.done,onboarding.total)}</p>{onboarding.phases.map(ph=><div key={ph.phase}><h3>{fill(c.phase,ph.phase)} · {ph.done}/{ph.total}</h3><ul>{onboarding.items.filter(i=>i.phase===ph.phase).map(i=><li key={i.key}><strong>{i.done?c.done:c.pending}</strong> · {t(i.title)}: {t(i.detail)} <span className="muted">({i.kind==="manual"?c.manual:i.kind==="plan"?c.planAuto:c.automatic})</span></li>)}</ul></div>)}</>:<p>{c.noCompany}</p>}
  </section>
  <section className="card" aria-labelledby="playbook"><h2 id="playbook">{c.playbook}</h2>
   {playbook?<><h3>{t(playbook.title)}</h3><p>{t(playbook.purpose)}</p><ol>{playbook.steps.map(s=><li key={s}>{t(s)}</li>)}</ol><p><strong>{c.doneWhen}:</strong> {t(playbook.done)}</p><p className="muted">{c.skillsUsed}: {playbook.skills.map(skillName).join(" · ")}</p></>:<p>{c.choosePosition}</p>}
  </section>
  <section className="card" aria-labelledby="career"><h2 id="career">{c.career}</h2>
   {!position?<p>{c.choosePosition}</p>:careers.length?<ul>{careers.map(o=><li key={o.position}><strong>{title(o.position)}</strong> · {fill(c.ready,o.ready,o.priority)}. {o.gaps.length?<>{c.gaps}: {o.gaps.map(skillName).join(" · ")}</>:c.noGaps}</li>)}</ul>:<p>{c.careerNone}</p>}
   <p><Link prefetch={false} className="btn secondary" href={withOrg("/role-skills")}>{c.openSkills}</Link>{org&&<> <LocalizedContent><Link prefetch={false} className="btn secondary" href="/growth/mobility">Movilidad interna</Link></LocalizedContent></>}</p>
  </section>
  <section className="card" aria-labelledby="employability"><h2 id="employability">{c.employability}</h2><p className="muted">{c.employabilityNote}</p>
   {evidence.hasEvidence?<ul>{evidence.skills.length>0&&<li>{c.skillsMastered}: {evidence.skills.map(s=>t(s)).join(" · ")}</li>}<li>{fill(c.labsMastered,evidence.labsMastered)}</li>{org&&<li>{fill(c.milestonesDone,evidence.milestonesDone)}</li>}</ul>:<p>{c.noEvidence}</p>}
   <p><Link prefetch={false} className="btn secondary" href="/employment-kit">{c.openKit}</Link></p>
  </section>
  </div>
  <LocalizedContent><p><Link prefetch={false} className="btn secondary" href="/install">Instalar la aplicación</Link></p></LocalizedContent>
 </main>;
}
