import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import {RELATION_LABELS,groupResults,hiddenGroups,pairState,type Pair,type Relation,type ResultRow} from '../../../../lib/feedback-mentoring';
import { Button, Select, TextArea, TextField } from "../../../ui";
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={INVALID_REQUEST:'Revisa la solicitud: un enfoque de 10 a 500 caracteres, de 7 a 30 días y, para 360°, de 3 a 12 colegas.',ALREADY_OPEN:'Ya tienes una solicitud abierta. Ciérrala antes de iniciar otra.',NO_MANAGER:'Necesitas tener un manager asignado para pedir feedback.',
 REVIEWERS_REQUIRED:'El 360° necesita al menos 3 colegas o personas que te reporten.',INVALID_REVIEWER:'Solo puedes invitar a colegas de tu equipo o línea de reporte.',INVALID_ANSWER:'Escribe fortalezas y aspectos a mejorar (10 a 3000 caracteres cada uno).',CLOSED:'Esa solicitud ya está cerrada.',NOT_INVITED:'No tienes invitación para esa solicitud.',
 INVALID_PAIR:'Elige a una persona y escribe el objetivo de la mentoría (10 a 1000 caracteres).',INVALID_PERSON:'Solo puedes proponer mentorías a colegas de tu equipo o línea de reporte.',ENDED:'Esa mentoría ya terminó.',FORBIDDEN:'No tienes permiso para esta acción.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};
const DONE:Record<string,string>={start:'Solicitud enviada. Avisamos a las personas invitadas.',answer:'Gracias. Tu feedback quedó guardado.',decline:'Rechazaste la invitación.',share:'Compartiste los resultados con tu manager.',unshare:'Dejaste de compartir los resultados.',close:'Solicitud cerrada.',propose:'Propuesta enviada.',accept:'Mentoría aceptada.',end:'Mentoría terminada.'};
const PAIR={active:'Activa',waiting_me:'Espera tu respuesta',waiting_other:'Esperando a la otra persona',ended:'Terminada'} as const;

function Results({rows,invited}:{rows:ResultRow[];invited:{relation:Relation;submitted:boolean}[]}){
 const hidden=hiddenGroups(invited,rows);
 return <>{groupResults(rows).map(g=><div key={g.relation}><h4>{g.label}</h4>{g.items.map((r,i)=><blockquote key={i} className="card"><p><strong>Fortalezas:</strong> {r.strengths}</p><p><strong>Para mejorar:</strong> {r.improve}</p>{r.example&&<p><strong>Ejemplo:</strong> {r.example}</p>}</blockquote>)}</div>)}
  {hidden.map(h=><p className="muted" key={h}>{RELATION_LABELS[h]}: se mostrará cuando haya al menos 3 respuestas, para proteger el anonimato.</p>)}
  {!rows.length&&!hidden.length&&<p className="gds-empty-inline">Aún no hay respuestas.</p>}</>;
}

/** B3.6 · Feedback 180°/360° con consentimiento y mentorías internas. */
export default async function Feedback({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams,me=session.user.id,admin=createAdminSupabase();
 const own=await admin.from('organization_memberships').select('reports_to,active').eq('organization_id',org).eq('user_id',me).maybeSingle();
 if(own.error||!own.data?.active)notFound();
 const boss=own.data.reports_to as string|null;
 const [colleagues,mine,invites,reports,pairs]=await Promise.all([
  admin.rpc('my_colleagues',{p_org:org,p_actor:me}),
  admin.from('feedback_requests').select('id,kind,focus,share_with_manager,closes_at,closed_at,created_at').eq('organization_id',org).eq('subject_id',me).order('created_at',{ascending:false}).limit(3),
  admin.from('feedback_reviewers').select('request_id,relation,submitted_at,declined_at,feedback_requests!inner(organization_id,subject_id,focus,closes_at,closed_at)').eq('reviewer_id',me).neq('relation','self').eq('feedback_requests.organization_id',org).limit(50),
  admin.from('organization_memberships').select('user_id').eq('organization_id',org).eq('reports_to',me).eq('active',true),
  admin.from('mentoring_pairs').select('id,mentor_id,mentee_id,goal,mentor_accepted_at,mentee_accepted_at,ended_at').eq('organization_id',org).or(`mentor_id.eq.${me},mentee_id.eq.${me}`).order('created_at',{ascending:false}).limit(20),
 ]);
 if(colleagues.error||mine.error||invites.error||reports.error||pairs.error)throw Error('FEEDBACK_UNAVAILABLE');
 const names=new Map(((colleagues.data??[]) as {user_id:string;display_name:string}[]).map(c=>[c.user_id,c.display_name]));
 const latest=mine.data?.[0]??null,open=latest&&!latest.closed_at&&Date.parse(latest.closes_at)>Date.now()?latest:null;
 const [myResults,myInvited,mySelf]=latest?await Promise.all([
  admin.rpc('feedback_results',{p_org:org,p_actor:me,p_request:latest.id}),
  admin.from('feedback_reviewers').select('relation,submitted_at').eq('request_id',latest.id),
  admin.from('feedback_reviewers').select('submitted_at').eq('request_id',latest.id).eq('reviewer_id',me).maybeSingle(),
 ]):[null,null,null];
 const reportIds=(reports.data??[]).map(r=>r.user_id);
 const shared=reportIds.length?(await admin.from('feedback_requests').select('id,subject_id,kind,focus,created_at').eq('organization_id',org).in('subject_id',reportIds).eq('share_with_manager',true).order('created_at',{ascending:false}).limit(20)).data??[]:[];
 const sharedResults=await Promise.all(shared.map(async s=>({s,rows:((await admin.rpc('feedback_results',{p_org:org,p_actor:me,p_request:s.id})).data??[]) as ResultRow[],
  invited:((await admin.from('feedback_reviewers').select('relation,submitted_at').eq('request_id',s.id)).data??[]).map(i=>({relation:i.relation as Relation,submitted:Boolean(i.submitted_at)}))})));
 type Invite={request_id:string;relation:string;submitted_at:string|null;declined_at:string|null;feedback_requests:{subject_id:string;focus:string;closes_at:string;closed_at:string|null}};
 const pending=((invites.data??[]) as unknown as Invite[]).filter(i=>!i.submitted_at&&!i.declined_at&&!i.feedback_requests.closed_at&&Date.parse(i.feedback_requests.closes_at)>Date.now());
 const answerForm=(request:string,label:string)=><form method="post" action="/api/teams/feedback"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="request_id" value={request}/>
  <TextArea label="Fortalezas que observas" name="strengths" maxLength={3000} minLength={10} isRequired rows={3} />
  <TextArea label="Qué podría mejorar y cómo" name="improve" maxLength={3000} minLength={10} isRequired rows={3} />
  <TextArea label="Un ejemplo concreto (opcional)" name="example" maxLength={3000} rows={2} />
  <Button type="submit" name="action" value="answer">{label}</Button></form>;
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app"><header className="gx-heading"><p className="gx-eyebrow">DESARROLLO</p><h1>Feedback y mentorías</h1>
  <p>Feedback cualitativo para tu desarrollo, siempre iniciado por ti. Las respuestas de colegas y de quienes te reportan son anónimas y solo se muestran si hay al menos 3. Tu manager solo ve los resultados si tú los compartes. No hay puntajes y no se usa para evaluar desempeño, sueldo ni ascensos.</p></header>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">{DONE[q.done]??'Listo.'}</p>}
  {pending.length>0&&<section className="card"><h2>Te pidieron feedback · {pending.length}</h2>{pending.map(i=><article key={i.request_id} style={{marginBottom:20}}>
   <h3>{i.relation==='manager'?'Como manager de ':'Para '}<span translate="no">{names.get(i.feedback_requests.subject_id)??'una persona de tu equipo'}</span></h3><p>Enfoque: {i.feedback_requests.focus}</p><p className="muted">Cierra el {i.feedback_requests.closes_at.slice(0,10)}. {i.relation==='manager'?'Tu respuesta se muestra con tu rol de manager.':'Tu respuesta es anónima.'}</p>
   {answerForm(i.request_id,'Enviar feedback')}
   <form method="post" action="/api/teams/feedback"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="request_id" value={i.request_id}/><Button variant="secondary" type="submit" name="action" value="decline">No puedo responder</Button></form></article>)}</section>}
  <section className="card"><h2>Mi feedback</h2>
   {latest?<><p>{latest.kind}° · {latest.focus} · {open?`abierta hasta ${latest.closes_at.slice(0,10)}`:'cerrada'}</p>
    <p className="muted">Respuestas: {(myInvited?.data??[]).filter(r=>r.submitted_at).length} de {(myInvited?.data??[]).length}</p>
    {open&&!mySelf?.data?.submitted_at&&<details><summary>Escribe tu autoevaluación</summary>{answerForm(latest.id,'Guardar autoevaluación')}</details>}
    <Results rows={(myResults?.data??[]) as ResultRow[]} invited={(myInvited?.data??[]).map(i=>({relation:i.relation as Relation,submitted:Boolean(i.submitted_at)}))}/>
    <div className="ds-state-actions"><form method="post" action="/api/teams/feedback"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="request_id" value={latest.id}/>
     <Button variant="secondary" type="submit" name="action" value={latest.share_with_manager?'unshare':'share'}>{latest.share_with_manager?'Dejar de compartir con mi manager':'Compartir resultados con mi manager'}</Button>
     {open&&<Button variant="secondary" type="submit" name="action" value="close">Cerrar solicitud</Button>}</form></div></>:<p className="gds-empty-inline">Aún no has pedido feedback.</p>}
  </section>
  {!open&&<form className="card" method="post" action="/api/teams/feedback"><h2>Pedir feedback</h2><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="start"/>
   {!boss&&<p role="status" className="gds-callout">Necesitas un manager asignado para pedir feedback.</p>}
   <fieldset className="gds-choice-group"><legend>Tipo</legend><label className="gds-choice"><input type="radio" name="kind" value="180" defaultChecked/>180°: tú y tu manager</label><label className="gds-choice"><input type="radio" name="kind" value="360"/>360°: además de 3 a 12 colegas o personas que te reportan</label></fieldset>
   <TextArea label="¿Sobre qué quieres feedback?" name="focus" maxLength={500} minLength={10} placeholder="Por ejemplo: cómo comunico avances a clientes" isRequired rows={2} />
   <TextField label="Días para responder" name="days" defaultValue={String(14)} isRequired inputMode="numeric" />
   <fieldset className="gds-choice-group"><legend>Colegas para el 360°</legend>{names.size?<div className="gds-choice-grid">{[...names].filter(([id])=>id!==boss).map(([id,n])=><label key={id} className="gds-choice"><input type="checkbox" name="reviewer" value={id}/><span translate="no">{n}</span></label>)}</div>:<p className="muted">No encontramos colegas de tu equipo o línea de reporte.</p>}</fieldset>
   <Button type="submit" disabled={!boss}>Enviar solicitud</Button></form>}
  {sharedResults.length>0&&<section className="card"><h2>Compartido contigo</h2>{sharedResults.map(({s,rows,invited})=><details key={s.id}><summary><span translate="no">{names.get(s.subject_id)??'Persona'}</span> · {s.kind}° · {s.focus}</summary><Results rows={rows} invited={invited}/></details>)}</section>}
  <section className="card"><h2>Mentorías internas</h2>
   {(pairs.data??[]).length?<ul>{((pairs.data??[]) as Pair[]).map(p=>{const st=pairState(p,me),other=p.mentor_id===me?p.mentee_id:p.mentor_id;return <li key={p.id} style={{marginBottom:12}}>
    {p.mentor_id===me?'Mentoras a ':'Te mentora '}<span translate="no">{names.get(other)??'una persona de tu equipo'}</span> · {PAIR[st]}<p className="muted">{p.goal}</p>
    {st!=='ended'&&<form method="post" action="/api/teams/feedback"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="pair_id" value={p.id}/>{st==='waiting_me'&&<Button type="submit" name="action" value="accept">Aceptar</Button>} <Button variant="secondary" type="submit" name="action" value="end">{st==='active'?'Terminar mentoría':'Rechazar o cancelar'}</Button></form>}</li>;})}</ul>:<p>No tienes mentorías internas.</p>}
   {names.size>0&&<form method="post" action="/api/teams/feedback"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="propose"/>
    <Select label="Persona" name="other_id" mark="required" options={[...[...names].map(([id,n]) => ({ id: String(id), label: String(n) }))]} />
    <Select label="Tu papel" name="role" options={[{ id: "mentee", label: "Quiero que me mentore" }, { id: "mentor", label: "Quiero mentorarla" }]} />
    <TextArea label="Objetivo" name="goal" maxLength={1000} minLength={10} isRequired rows={2} /><Button variant="secondary" type="submit">Proponer mentoría</Button></form>}
  </section>
  <div className="gds-app-actions"><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></div>
 </main></LocalizedContent>;
}
