import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import LocalizedContent from "../components/localization/server";
import ToolLabPlayer from "../components/tool-lab-player";
import {translatedMetadata} from "../../lib/localization/metadata";
import {localeContext,serverTranslator} from "../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../lib/localization/shared";
import {workspaceUser} from "../../lib/workspace-server";
import {isUuid} from "../../lib/workspace-sandbox";
import {TOOL_LABS_COPY,toolLabsEnabled} from "../../lib/tool-labs";
import {ROLE_SKILLS_COPY,ROLE_SKILL_BLOCKS,prioritySkillKeys,skillsForPosition} from "../../lib/role-skills";
import {COMPETENCIES} from "../../lib/competency-matrix";
import {ROLE_WORKFLOWS} from "../../lib/career-role-workflows";
import type {ProgressRow} from "../../lib/activity-attempts";
import {PREVIEW_FEEDBACK_LABEL,previewFeedbackHref} from "../../lib/preview-feedback";
import {practiceForPosition,type PracticeRow} from "../../lib/role-practice-map";
import {situationSimulatorEnabled} from "../../lib/situation-simulator";

const fill=(template:string,...values:(string|number)[])=>template.replace(/\{(\d+)\}/g,(token,i)=>String(values[Number(i)]??token));
const isPosition=(v:unknown):v is keyof typeof ROLE_WORKFLOWS=>typeof v==="string"&&Object.hasOwn(ROLE_WORKFLOWS,v);
export async function generateMetadata(){return translatedMetadata({title:"Formación por puesto",robots:{index:false,follow:false}});}

/** Lote 5 · mapa de habilidades por puesto con práctica calificada en servidor (motor del Lote 4). */
export default async function RoleSkillsPage({searchParams}:{searchParams:Promise<{organization_id?:string;position?:string}>}){
 if(!toolLabsEnabled())notFound();
 const session=await workspaceUser();if(!session)redirect("/login");
 const q=await searchParams,org=isUuid(q.organization_id)?q.organization_id:null;
 const own=org?await session.supabase.from("organization_memberships").select("learning_position_key").eq("organization_id",org).eq("user_id",session.user.id).eq("active",true).maybeSingle()
  :await session.supabase.from("profiles").select("learning_position_key").eq("id",session.user.id).maybeSingle();
 if(org&&!own.data)notFound();
 const saved=(own.data as {learning_position_key:string|null}|null)?.learning_position_key??null;
 const position=isPosition(q.position)?q.position:isPosition(saved)?saved:null;
 const [t,{locale},progress,practiceRows]=await Promise.all([serverTranslator(),localeContext(),
  session.supabase.from("activity_progress_v1").select("activity_key,attempts,best_correct,total,mastered,last_at").eq("user_id",session.user.id).eq("activity_kind","tool_lab").like("activity_key","skill-%").then(r=>r.error?null:(r.data??[]) as ProgressRow[]),
  // AC-05/06: own labs and simulations (RLS); shown as practice next to the human-reviewed evaluation.
  session.supabase.from("activity_progress_v1").select("activity_kind,activity_key,attempts,mastered").eq("user_id",session.user.id).in("activity_kind",["tool_lab","situation_sim"]).then(r=>r.error?null:(r.data??[]) as PracticeRow[])]);
 const practice=practiceForPosition(position,practiceRows??[],situationSimulatorEnabled());
 const mine=new Map((progress??[]).map(r=>[r.activity_key,r]));
 const priority=prioritySkillKeys(position),mastered=priority.filter(k=>mine.get(k)?.mastered).length;
 const labCopy=Object.fromEntries(Object.entries(TOOL_LABS_COPY).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof TOOL_LABS_COPY]:string};
 const copy=Object.fromEntries(Object.entries(ROLE_SKILLS_COPY).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof ROLE_SKILLS_COPY]:string};
 const list=skillsForPosition(position).map(({skill,weight})=>{const lab=skill.lab;return {skill,weight,
  lab:{...lab,tool:t(lab.tool),title:t(lab.title),intro:t(lab.intro),columns:lab.columns.map(c=>({...c,label:t(c.label)})),
   tasks:lab.tasks.map(task=>task.kind==="choice"?{...task,prompt:t(task.prompt),explanation:t(task.explanation),options:task.options.map(x=>t(x))}:{...task,prompt:t(task.prompt),explanation:t(task.explanation)})},
  cells:lab.rows.map(row=>row.map((cell,i)=>{const kind=lab.columns[i].kind;return {name:kind==="name",text:typeof cell==="number"?cell.toLocaleString(LANGUAGE_TAGS[locale]):kind==="name"?cell:t(cell)};}))};});
 return <main className="wrap">
  <LocalizedContent><h1>Formación por puesto</h1><p>Once habilidades transversales con práctica calificada en el servidor. Tu puesto define cuáles son prioritarias.</p><p className="muted">Datos ficticios. Es práctica para medir tu avance; no es una evaluación, una competencia validada ni un diploma.</p></LocalizedContent>
  <section className="card" aria-labelledby="skill-map"><h2 id="skill-map">{copy.map}</h2>
   {position?<><p>{copy.position}: <strong>{t(ROLE_WORKFLOWS[position].title)}</strong></p><p>{fill(copy.mapSummary,mastered,priority.length)}</p></>:<p>{copy.noPosition}</p>}
   <p><Link prefetch={false} className="btn secondary" href={`/role-training${org?`?organization_id=${org}`:""}`}>{copy.choosePosition}</Link></p>
   <ul>{list.map(({skill,weight})=><li key={skill.lab.key}><a href={`#${skill.lab.key}`}>{t(skill.lab.tool)}</a> · {weight==="high"?copy.priority:weight==="medium"?copy.recommended:copy.optional}{mine.get(skill.lab.key)?.mastered?` · ${labCopy.mastered}`:""}</li>)}</ul>
  </section>
  {position&&practice.items.length>0&&<LocalizedContent><section className="card" aria-labelledby="role-practice" style={{marginTop:20}}><h2 id="role-practice">Laboratorios y simulaciones de tu puesto</h2>
   <p>Práctica que ya existe en Garciloga, ordenada para este puesto. {practiceRows?`Practicaste ${practice.practiced} de ${practice.items.length}; dominas ${practice.mastered}.`:"No pudimos cargar tu avance; puedes practicar igual."}</p>
   <p className="muted">Complementa tu evaluación integral por competencias, que solo cambia cuando una persona revisa tus entregables. No es una calificación del puesto ni decide contrataciones.</p>
   <ul>{practice.items.map(i=><li key={i.kind+i.key}><Link prefetch={false} href={i.href}>{t(i.title)}</Link> · {i.kind==="tool_lab"?"Laboratorio":"Simulación"}: {t(i.tool)}{i.mastered?" · Dominado":i.attempts>0?" · Practicado":""}</li>)}</ul>
   <p><Link prefetch={false} className="btn secondary" href={`/role-training${org?`?organization_id=${org}`:""}`}>Ver mi evaluación con revisión humana</Link></p>
  </section></LocalizedContent>}
  {list.map(({skill,weight,lab,cells})=>{const p=mine.get(skill.lab.key);return <section key={skill.lab.key} id={skill.lab.key} aria-label={lab.tool}>
   <p><span className="pill">{weight==="high"?copy.priority:weight==="medium"?copy.recommended:copy.optional}</span> <span className="pill">{t(ROLE_SKILL_BLOCKS[skill.block])}</span></p>
   <p><strong>{copy.concept}:</strong> {t(skill.concept)}</p>
   <p className="muted">{copy.competencies}: {skill.competencies.map(k=>t(COMPETENCIES[k])).join(" · ")}</p>
   <ToolLabPlayer lab={lab} cells={cells} copy={labCopy} organizationId={org} progress={p?{attempts:p.attempts,best:p.best_correct,total:p.total,mastered:p.mastered}:null}
    report={{label:t(PREVIEW_FEEDBACK_LABEL),href:previewFeedbackHref("role-skills",skill.lab.key,locale)}}/></section>;})}
  <LocalizedContent><p><Link className="btn secondary" href={`/growth${org?`?organization_id=${org}`:""}`}>Desarrollo profesional</Link> <Link className="btn secondary" href="/tool-labs">Laboratorios de herramientas</Link></p></LocalizedContent></main>;
}
